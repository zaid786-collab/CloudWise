import { ABES_RATE_CARD } from "./config";
import {
  calculateRequiredInstances,
  resolveIaasSizing,
} from "./cost-calculator";
import { roundInr } from "./format";
import type { VmSelectionMode, VmTierKey } from "./types";

export interface ElasticityHourPoint {
  hour: number;
  hourLabel: string;
  trafficRps: number;
  requiredInstances: number;
  activeInstances: number;
  fixedPeakInstances: number;
  effectiveCapacityRps: number;
  nominalCapacityRps: number;
  slaBreach: boolean;
  rawCapacityBreach: boolean;
  shortfallRps: number;
  elasticHourlyCostInr: number;
  fixedHourlyCostInr: number;
}

export interface SlaBreachEvent {
  hour: number;
  hourLabel: string;
  trafficRps: number;
  activeInstances: number;
  requiredInstances: number;
  effectiveCapacityRps: number;
  shortfallRps: number;
}

export interface ElasticitySimulationResult {
  model: "iaas" | "paas";
  vmTier: VmTierKey | null;
  hourlyRatePerInstanceInr: number;
  nominalCapacityPerInstanceRps: number;
  effectiveCapacityPerInstanceRps: number;
  scaleUpDelayHours: number;
  minimumInstances: number;
  peakTrafficRps: number;
  fixedPeakInstances: number;
  hourlyTimeline: ElasticityHourPoint[];
  slaBreachHours: SlaBreachEvent[];
  slaBreachCount: number;
  totalNeededInstanceHours: number;
  totalElasticActiveInstanceHours: number;
  totalFixedPeakInstanceHours: number;
  overProvisioningWastePct: number;
  dailyElasticCostInr: number;
  dailyFixedPeakCostInr: number;
  dailyMoneySavedInr: number;
  monthlyElasticComputeInr: number;
  monthlyFixedPeakComputeInr: number;
  monthlyMoneySavedInr: number;
}

/**
 * Simulates 24-hour elastic scaling using ABES Cloud system parameters:
 * - targetUtilization = 0.70 (maintains 30% headroom against traffic spikes)
 * - minimumInstances = 1 (never scales to zero so cold-start outage is avoided)
 * - scaleUpDelayHours = 1 (newly added instances serve traffic from the next hour)
 */
export function simulateElasticity(options: {
  trafficCurve24h: number[];
  model?: "iaas" | "paas";
  vmTier?: VmSelectionMode;
}): ElasticitySimulationResult {
  const { trafficCurve24h, model = "iaas", vmTier = "auto" } = options;

  if (!Array.isArray(trafficCurve24h) || trafficCurve24h.length !== 24) {
    throw new Error("trafficCurve24h must contain exactly 24 hourly values.");
  }
  for (let i = 0; i < 24; i++) {
    const val = trafficCurve24h[i];
    if (typeof val !== "number" || !Number.isFinite(val) || val < 0) {
      throw new Error(`Hour ${i} traffic must be a finite number >= 0.`);
    }
  }

  const peakTrafficRps = Math.max(...trafficCurve24h);

  let chosenTier: VmTierKey | null = null;
  let nominalCapacityPerInstanceRps: number;
  let hourlyRatePerInstanceInr: number;

  if (model === "paas") {
    nominalCapacityPerInstanceRps = ABES_RATE_CARD.paas.capacityRps;
    hourlyRatePerInstanceInr = ABES_RATE_CARD.paas.hourlyRateInr;
  } else {
    const sizing = resolveIaasSizing(peakTrafficRps, vmTier);
    chosenTier = sizing.tier;
    const spec = ABES_RATE_CARD.iaas.vms[sizing.tier];
    nominalCapacityPerInstanceRps = spec.capacityRps;
    hourlyRatePerInstanceInr = spec.hourlyRateInr;
  }

  const effectiveCapacityPerInstanceRps =
    Math.round(
      nominalCapacityPerInstanceRps * ABES_RATE_CARD.targetUtilization * 1e6
    ) / 1e6;

  const fixedPeakInstances = calculateRequiredInstances(
    peakTrafficRps,
    nominalCapacityPerInstanceRps
  );

  const requiredPerHour = trafficCurve24h.map((rps) =>
    calculateRequiredInstances(rps, nominalCapacityPerInstanceRps)
  );

  const delay = ABES_RATE_CARD.scaleUpDelayHours;
  const activePerHour: number[] = new Array(24).fill(
    ABES_RATE_CARD.minimumInstances
  );

  // Track scheduled scale-ups arriving at hour `h + delay`
  const scheduledCapAtHour: number[] = new Array(24 + delay).fill(0);
  // Hour 0 starts warmed at hour 0's required baseline (min 1)
  activePerHour[0] = requiredPerHour[0];

  for (let h = 0; h < 24; h++) {
    if (h > 0) {
      const bootedNow = scheduledCapAtHour[h];
      const prevActive = activePerHour[h - 1];
      const availableCapacity = Math.max(prevActive, bootedNow);
      const desiredNow = requiredPerHour[h];

      if (desiredNow <= availableCapacity) {
        // Scale-down (or staying flat) happens immediately, never below minimumInstances
        activePerHour[h] = Math.max(
          ABES_RATE_CARD.minimumInstances,
          desiredNow
        );
      } else {
        // Scale-up requested, but new instances only serve from h + delay
        activePerHour[h] = availableCapacity;
      }
    }

    const desiredNext = requiredPerHour[h];
    if (desiredNext > activePerHour[h]) {
      const arrivalHour = h + delay;
      if (arrivalHour < scheduledCapAtHour.length) {
        scheduledCapAtHour[arrivalHour] = Math.max(
          scheduledCapAtHour[arrivalHour],
          desiredNext
        );
      }
    }
  }

  const hourlyTimeline: ElasticityHourPoint[] = [];
  const slaBreachHours: SlaBreachEvent[] = [];

  for (let h = 0; h < 24; h++) {
    const trafficRps = trafficCurve24h[h];
    const activeInstances = activePerHour[h];
    const requiredInstances = requiredPerHour[h];
    const effectiveCapacityRps = roundInr(
      activeInstances * effectiveCapacityPerInstanceRps
    );
    const nominalCapacityRps = activeInstances * nominalCapacityPerInstanceRps;
    const slaBreach = effectiveCapacityRps < trafficRps;
    const rawCapacityBreach = nominalCapacityRps < trafficRps;
    const shortfallRps = slaBreach
      ? roundInr(trafficRps - effectiveCapacityRps)
      : 0;
    const hourLabel = `${String(h).padStart(2, "0")}:00`;

    hourlyTimeline.push({
      hour: h,
      hourLabel,
      trafficRps,
      requiredInstances,
      activeInstances,
      fixedPeakInstances,
      effectiveCapacityRps,
      nominalCapacityRps,
      slaBreach,
      rawCapacityBreach,
      shortfallRps,
      elasticHourlyCostInr: roundInr(
        activeInstances * hourlyRatePerInstanceInr
      ),
      fixedHourlyCostInr: roundInr(
        fixedPeakInstances * hourlyRatePerInstanceInr
      ),
    });

    if (slaBreach) {
      slaBreachHours.push({
        hour: h,
        hourLabel,
        trafficRps,
        activeInstances,
        requiredInstances,
        effectiveCapacityRps,
        shortfallRps,
      });
    }
  }

  const totalNeededInstanceHours = requiredPerHour.reduce((s, n) => s + n, 0);
  const totalElasticActiveInstanceHours = activePerHour.reduce(
    (s, n) => s + n,
    0
  );
  const totalFixedPeakInstanceHours = fixedPeakInstances * 24;

  const overProvisioningWastePct =
    totalFixedPeakInstanceHours > 0
      ? roundInr(
          ((totalFixedPeakInstanceHours - totalNeededInstanceHours) /
            totalFixedPeakInstanceHours) *
            100
        )
      : 0;

  const dailyElasticCostInr = roundInr(
    totalElasticActiveInstanceHours * hourlyRatePerInstanceInr
  );
  const dailyFixedPeakCostInr = roundInr(
    totalFixedPeakInstanceHours * hourlyRatePerInstanceInr
  );
  const dailyMoneySavedInr = roundInr(
    dailyFixedPeakCostInr - dailyElasticCostInr
  );

  const days = ABES_RATE_CARD.daysPerMonth;

  return {
    model,
    vmTier: chosenTier,
    hourlyRatePerInstanceInr,
    nominalCapacityPerInstanceRps,
    effectiveCapacityPerInstanceRps,
    scaleUpDelayHours: delay,
    minimumInstances: ABES_RATE_CARD.minimumInstances,
    peakTrafficRps,
    fixedPeakInstances,
    hourlyTimeline,
    slaBreachHours,
    slaBreachCount: slaBreachHours.length,
    totalNeededInstanceHours,
    totalElasticActiveInstanceHours,
    totalFixedPeakInstanceHours,
    overProvisioningWastePct,
    dailyElasticCostInr,
    dailyFixedPeakCostInr,
    dailyMoneySavedInr,
    monthlyElasticComputeInr: roundInr(dailyElasticCostInr * days),
    monthlyFixedPeakComputeInr: roundInr(dailyFixedPeakCostInr * days),
    monthlyMoneySavedInr: roundInr(dailyMoneySavedInr * days),
  };
}
