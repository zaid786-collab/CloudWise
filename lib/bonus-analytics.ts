import { ABES_RATE_CARD } from "./config";
import {
  calculateRequiredInstances,
  resolveIaasSizing,
} from "./cost-calculator";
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
}

function roundTwo(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/**
 * Bonus Feature 1: Break-even chart over 36 months comparing upfront On-Premise
 * hardware CapEx (₹2,40,000) + ₹3,000/mo maintenance vs. recurring monthly Cloud spend.
 */
export function calculateBreakEven(
  monthlyCloudCostInr: number,
  horizonMonths = ABES_RATE_CARD.onPremise.amortizationMonths
): BreakEvenAnalysis {
  const { hardwareCapexInr, monthlyMaintenanceInr } = ABES_RATE_CARD.onPremise;
  const points: BreakEvenPoint[] = [];
  let breakEvenMonth: number | null = null;

  for (let m = 1; m <= horizonMonths; m++) {
    const onPremiseCumulativeInr = roundTwo(
      hardwareCapexInr + monthlyMaintenanceInr * m
    );
    const cloudCumulativeInr = roundTwo(monthlyCloudCostInr * m);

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
    monthlyCloudCostInr: roundTwo(monthlyCloudCostInr),
    onPremiseUpfrontCapexInr: hardwareCapexInr,
    onPremiseMonthlyOpexInr: monthlyMaintenanceInr,
    breakEvenMonth,
    horizonMonths,
    points,
  };
}

/**
 * Bonus Feature 2: Finds the cheapest combination of Reserved IaaS instances
 * for the base load (40% off across all 720h) plus On-Demand IaaS instances
 * for peak hours over a 24-hour curve scaled to 30 days.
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

  const storageCostInr = roundTwo(
    storageGb * ABES_RATE_CARD.storage.monthlyRatePerGbInr
  );
  const dataTransferCostInr = roundTwo(
    dataTransferGb * ABES_RATE_CARD.dataTransfer.ratePerGbInr
  );

  const discount = ABES_RATE_CARD.iaas.reservedDiscountRate;
  const billedHours = ABES_RATE_CARD.iaas.reservedBillingHours;
  const days = ABES_RATE_CARD.daysPerMonth;

  const evaluateReservedCount = (reservedCount: number) => {
    const reservedComputeCostInr = roundTwo(
      reservedCount * spec.hourlyRateInr * (1 - discount) * billedHours
    );
    const dailyBurstInstanceHours = hourlyInstancesNeeded.reduce(
      (sum, needed) => sum + Math.max(0, needed - reservedCount),
      0
    );
    const onDemandBurstComputeCostInr = roundTwo(
      dailyBurstInstanceHours * days * spec.hourlyRateInr
    );
    const totalMonthlyCostInr = roundTwo(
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
    savingsVsAllReservedInr: roundTwo(
      allReserved.totalMonthlyCostInr - best.totalMonthlyCostInr
    ),
  };
}
