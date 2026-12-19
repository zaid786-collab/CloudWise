import { ABES_RATE_CARD } from "./config";
import {
  calculateRequiredInstances,
  resolveIaasSizing,
} from "./cost-calculator";
import { roundInr } from "./format";
import type { VmSelectionMode, VmTierKey } from "./types";

export interface BreakEvenPoint {
  month: number;
  onPremiseCumulativeInr: number;
  cloudCumulativeInr: number;
}

export interface BreakEvenAnalysis {
  monthlyCloudCostInr: number;
  onPremiseUpfrontCapexInr: number;
  onPremiseMonthlyOpexInr: number;
  breakEvenMonth: number | null;
  horizonMonths: number;
  points: BreakEvenPoint[];
}

export interface MixedPlanResult {
  vmTier: VmTierKey;
  hourlyRatePerInstanceInr: number;
  reservedInstances: number;
  maxInstancesNeeded: number;
  reservedComputeCostInr: number;
  onDemandBurstComputeCostInr: number;
  storageCostInr: number;
  dataTransferCostInr: number;
  totalMonthlyCostInr: number;
  allReservedCostInr: number;
  allOnDemandElasticCostInr: number;
  savingsVsAllReservedInr: number;
  savingsVsAllOnDemandInr: number;
}

/**
 * Bonus 1: Computes cumulative 36-month TCO so startups see if and when
 * upfront on-premise CapEx (₹2,40,000 + ₹3,000/mo) breaks even against cloud.
 */
export function calculateBreakEven(
  monthlyCloudCostInr: number,
  horizonMonths = ABES_RATE_CARD.onPremise.amortizationMonths
): BreakEvenAnalysis {
  const { hardwareCapexInr, monthlyMaintenanceInr } = ABES_RATE_CARD.onPremise;
  const points: BreakEvenPoint[] = [];
  let breakEvenMonth: number | null = null;

  for (let m = 1; m <= horizonMonths; m++) {
    const onPremiseCumulativeInr = roundInr(
      hardwareCapexInr + monthlyMaintenanceInr * m
    );
    const cloudCumulativeInr = roundInr(monthlyCloudCostInr * m);

    if (breakEvenMonth === null && onPremiseCumulativeInr <= cloudCumulativeInr) {
      breakEvenMonth = m;
    }

    points.push({
      month: m,
      onPremiseCumulativeInr,
      cloudCumulativeInr,
    });
  }

  return {
    monthlyCloudCostInr: roundInr(monthlyCloudCostInr),
    onPremiseUpfrontCapexInr: hardwareCapexInr,
    onPremiseMonthlyOpexInr: monthlyMaintenanceInr,
    breakEvenMonth,
    horizonMonths,
    points,
  };
}

/**
 * Bonus 2: Searches every possible Reserved base count (0..peak) so steady
 * base load captures the 40% discount while peak spikes pay hourly On-Demand.
 */
export function optimizeMixedPlan(options: {
  trafficCurve24h: number[];
  storageGb: number;
  dataTransferGb: number;
  vmTier?: VmSelectionMode;
}): MixedPlanResult {
  const { trafficCurve24h, storageGb, dataTransferGb, vmTier = "auto" } = options;

  const peakTrafficRps = Math.max(...trafficCurve24h);
  const sizing = resolveIaasSizing(peakTrafficRps, vmTier);
  const spec = ABES_RATE_CARD.iaas.vms[sizing.tier];

  const hourlyInstancesNeeded = trafficCurve24h.map((rps) =>
    calculateRequiredInstances(rps, spec.capacityRps)
  );
  const maxInstancesNeeded = Math.max(...hourlyInstancesNeeded);

  const storageCostInr = roundInr(
    storageGb * ABES_RATE_CARD.storage.monthlyRatePerGbInr
  );
  const dataTransferCostInr = roundInr(
    dataTransferGb * ABES_RATE_CARD.dataTransfer.ratePerGbInr
  );

  const discount = ABES_RATE_CARD.iaas.reservedDiscountRate;
  const billedHours = ABES_RATE_CARD.iaas.reservedBillingHours;
  const days = ABES_RATE_CARD.daysPerMonth;

  const evaluateReservedCount = (reservedCount: number) => {
    const reservedComputeCostInr = roundInr(
      reservedCount * spec.hourlyRateInr * (1 - discount) * billedHours
    );
    const dailyBurstInstanceHours = hourlyInstancesNeeded.reduce(
      (sum, needed) => sum + Math.max(0, needed - reservedCount),
      0
    );
    const onDemandBurstComputeCostInr = roundInr(
      dailyBurstInstanceHours * days * spec.hourlyRateInr
    );
    const totalMonthlyCostInr = roundInr(
      reservedComputeCostInr +
        onDemandBurstComputeCostInr +
        storageCostInr +
        dataTransferCostInr
    );

    return {
      reservedCount,
      reservedComputeCostInr,
      onDemandBurstComputeCostInr,
      totalMonthlyCostInr,
    };
  };

  let best = evaluateReservedCount(0);
  const allOnDemandElastic = best;
  const allReserved = evaluateReservedCount(maxInstancesNeeded);

  for (let r = 1; r <= maxInstancesNeeded; r++) {
    const candidate = evaluateReservedCount(r);
    if (candidate.totalMonthlyCostInr < best.totalMonthlyCostInr) {
      best = candidate;
    }
  }

  return {
    vmTier: sizing.tier,
    hourlyRatePerInstanceInr: spec.hourlyRateInr,
    reservedInstances: best.reservedCount,
    maxInstancesNeeded,
    reservedComputeCostInr: best.reservedComputeCostInr,
    onDemandBurstComputeCostInr: best.onDemandBurstComputeCostInr,
    storageCostInr,
    dataTransferCostInr,
    totalMonthlyCostInr: best.totalMonthlyCostInr,
    allReservedCostInr: allReserved.totalMonthlyCostInr,
    allOnDemandElasticCostInr: allOnDemandElastic.totalMonthlyCostInr,
    savingsVsAllReservedInr: roundInr(
      allReserved.totalMonthlyCostInr - best.totalMonthlyCostInr
    ),
    savingsVsAllOnDemandInr: roundInr(
      allOnDemandElastic.totalMonthlyCostInr - best.totalMonthlyCostInr
    ),
  };
}
