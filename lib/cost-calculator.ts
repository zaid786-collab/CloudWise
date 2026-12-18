import { ABES_RATE_CARD } from "./config";
import type {
  CostComparisonSummary,
  ModelCostBreakdown,
  NormalizedWorkload,
  ValidationIssue,
  ValidationResult,
  VmSelectionMode,
  VmTierKey,
  WorkloadInput,
} from "./types";

export * from "./types";
export { ABES_RATE_CARD } from "./config";

const VALID_VM_TIERS: readonly VmSelectionMode[] = [
  "auto",
  "small",
  "medium",
  "large",
];

/**
 * Error thrown when a workload input fails ABES Cloud validation rules.
 */
export class WorkloadValidationError extends Error {
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    const summary = issues.map((issue) => `${issue.field}: ${issue.message}`).join("; ");
    super(`Invalid workload input: ${summary}`);
    this.name = "WorkloadValidationError";
    this.issues = issues;
  }
}

function roundInr(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function validateNonNegativeNumber(
  raw: unknown,
  field: keyof WorkloadInput,
  issues: ValidationIssue[],
  options?: { integer?: boolean; max?: number }
): number | null {
  if (raw === undefined || raw === null) {
    issues.push({
      field,
      code: "REQUIRED",
      message: `${field} is required.`,
    });
    return null;
  }

  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    issues.push({
      field,
      code: "NOT_A_NUMBER",
      message: `${field} must be a finite number.`,
    });
    return null;
  }

  if (raw < 0) {
    issues.push({
      field,
      code: "NEGATIVE_VALUE",
      message: `${field} cannot be negative.`,
    });
    return null;
  }

  if (options?.integer && !Number.isInteger(raw)) {
    issues.push({
      field,
      code: "NOT_AN_INTEGER",
      message: `${field} must be a whole integer.`,
    });
    return null;
  }

  if (options?.max !== undefined && raw > options.max) {
    issues.push({
      field,
      code: "EXCEEDS_MONTH_HOURS",
      message: `${field} cannot exceed ${options.max} hours in a 30-day month.`,
    });
    return null;
  }

  return raw;
}

/**
 * Validates and normalizes a raw workload payload without throwing.
 */
export function validateWorkload(input: unknown): ValidationResult {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      errors: [
        {
          field: "workload",
          code: "INVALID_OBJECT",
          message: "Workload input must be a non-null object.",
        },
      ],
    };
  }

  const candidate = input as Record<string, unknown>;
  const issues: ValidationIssue[] = [];

  const requestsPerSecond = validateNonNegativeNumber(
    candidate.requestsPerSecond,
    "requestsPerSecond",
    issues
  );
  const storageGb = validateNonNegativeNumber(
    candidate.storageGb,
    "storageGb",
    issues
  );
  const dataTransferGb = validateNonNegativeNumber(
    candidate.dataTransferGb,
    "dataTransferGb",
    issues
  );
  const users = validateNonNegativeNumber(candidate.users, "users", issues, {
    integer: true,
  });

  let hoursPerMonth: number = ABES_RATE_CARD.hoursPerMonth;
  if (candidate.hoursPerMonth !== undefined) {
    const parsedHours = validateNonNegativeNumber(
      candidate.hoursPerMonth,
      "hoursPerMonth",
      issues,
      { max: ABES_RATE_CARD.hoursPerMonth }
    );
    if (parsedHours !== null) {
      hoursPerMonth = parsedHours;
    }
  }

  let trafficCurve24h: number[] | undefined;
  if (candidate.trafficCurve24h !== undefined) {
    if (
      !Array.isArray(candidate.trafficCurve24h) ||
      candidate.trafficCurve24h.length !== 24 ||
      candidate.trafficCurve24h.some(
        (v) => typeof v !== "number" || !Number.isFinite(v) || v < 0
      )
    ) {
      issues.push({
        field: "trafficCurve24h",
        code: "NOT_A_NUMBER",
        message: "trafficCurve24h must contain exactly 24 finite numbers >= 0.",
      });
    } else {
      trafficCurve24h = [...candidate.trafficCurve24h];
    }
  }

  let vmTier: VmSelectionMode = "auto";
  if (candidate.vmTier !== undefined) {
    if (
      typeof candidate.vmTier !== "string" ||
      !VALID_VM_TIERS.includes(candidate.vmTier as VmSelectionMode)
    ) {
      issues.push({
        field: "vmTier",
        code: "INVALID_VM_TIER",
        message: "vmTier must be one of 'auto', 'small', 'medium', or 'large'.",
      });
    } else {
      vmTier = candidate.vmTier as VmSelectionMode;
    }
  }

  if (
    issues.length > 0 ||
    requestsPerSecond === null ||
    storageGb === null ||
    dataTransferGb === null ||
    users === null
  ) {
    return { valid: false, errors: issues };
  }

  const rawName =
    typeof candidate.name === "string" ? candidate.name.trim() : "";

  return {
    valid: true,
    value: {
      name: rawName || "Untitled Workload",
      requestsPerSecond,
      storageGb,
      dataTransferGb,
      users,
      hoursPerMonth,
      ...(trafficCurve24h ? { trafficCurve24h } : {}),
      vmTier,
    },
  };
}

function assertValidWorkload(input: WorkloadInput): NormalizedWorkload {
  const result = validateWorkload(input);
  if (!result.valid) {
    throw new WorkloadValidationError(result.errors);
  }
  return result.value;
}

export interface IaasSizingResult {
  tier: VmTierKey;
  instanceCount: number;
  hourlyRateInr: number;
  effectiveCapacityPerInstanceRps: number;
}

export interface PaasSizingResult {
  instanceCount: number;
  hourlyRateInr: number;
  effectiveCapacityPerInstanceRps: number;
}

function getEffectiveCapacityRps(nominalCapacityRps: number): number {
  return (
    Math.round(nominalCapacityRps * ABES_RATE_CARD.targetUtilization * 1e6) / 1e6
  );
}

/**
 * Shared sizing formula for IaaS, PaaS, and the elastic-scaling simulator:
 * instances = max(minimumInstances, ceil(rps / (nominalCapacityRps * targetUtilization))).
 * Scale-up lag (new instances serving traffic from the next hour) is applied
 * separately by the hourly scaling simulator.
 */
export function calculateRequiredInstances(
  requestsPerSecond: number,
  nominalCapacityRps: number
): number {
  const effectiveCapacity = getEffectiveCapacityRps(nominalCapacityRps);
  return Math.max(
    ABES_RATE_CARD.minimumInstances,
    Math.ceil(requestsPerSecond / effectiveCapacity)
  );
}

/**
 * Selects either the explicitly requested VM tier or the lowest-cost tier
 * capable of serving `requestsPerSecond` at 70% target utilization
 * (with at least `minimumInstances = 1`, preferring fewer instances on tie).
 */
export function resolveIaasSizing(
  requestsPerSecond: number,
  vmTier: VmSelectionMode = "auto"
): IaasSizingResult {
  const vms = ABES_RATE_CARD.iaas.vms;

  const sizeForTier = (key: VmTierKey): IaasSizingResult => {
    const spec = vms[key];
    const effectiveCapacityPerInstanceRps = getEffectiveCapacityRps(
      spec.capacityRps
    );
    const instanceCount = calculateRequiredInstances(
      requestsPerSecond,
      spec.capacityRps
    );
    return {
      tier: key,
      instanceCount,
      hourlyRateInr: instanceCount * spec.hourlyRateInr,
      effectiveCapacityPerInstanceRps,
    };
  };

  if (vmTier !== "auto") {
    return sizeForTier(vmTier);
  }

  const candidates: IaasSizingResult[] = (
    ["small", "medium", "large"] as VmTierKey[]
  ).map(sizeForTier);

  candidates.sort((a, b) => {
    if (a.hourlyRateInr !== b.hourlyRateInr) {
      return a.hourlyRateInr - b.hourlyRateInr;
    }
    return a.instanceCount - b.instanceCount;
  });

  return candidates[0];
}

/**
 * Sizes PaaS instances at 70% target utilization (150 * 0.70 = 105 req/s effective)
 * with at least `minimumInstances = 1`.
 */
export function resolvePaasSizing(requestsPerSecond: number): PaasSizingResult {
  const effectiveCapacityPerInstanceRps = getEffectiveCapacityRps(
    ABES_RATE_CARD.paas.capacityRps
  );
  const instanceCount = calculateRequiredInstances(
    requestsPerSecond,
    ABES_RATE_CARD.paas.capacityRps
  );
  return {
    instanceCount,
    hourlyRateInr: instanceCount * ABES_RATE_CARD.paas.hourlyRateInr,
    effectiveCapacityPerInstanceRps,
  };
}

function calculateSharedDataCosts(workload: NormalizedWorkload) {
  const storageCostInr = roundInr(
    workload.storageGb * ABES_RATE_CARD.storage.monthlyRatePerGbInr
  );
  const dataTransferCostInr = roundInr(
    workload.dataTransferGb * ABES_RATE_CARD.dataTransfer.ratePerGbInr
  );
  return { storageCostInr, dataTransferCostInr };
}

function computeOnDemandIaas(workload: NormalizedWorkload): ModelCostBreakdown {
  const sizing = resolveIaasSizing(workload.requestsPerSecond, workload.vmTier);
  const spec = ABES_RATE_CARD.iaas.vms[sizing.tier];

  let computeCostInr: number;
  let elasticDailyInstanceHours: number | undefined;

  if (workload.trafficCurve24h) {
    elasticDailyInstanceHours = workload.trafficCurve24h.reduce(
      (sum, rps) => sum + calculateRequiredInstances(rps, spec.capacityRps),
      0
    );
    const monthFactor =
      (workload.hoursPerMonth / ABES_RATE_CARD.hoursPerMonth) *
      ABES_RATE_CARD.daysPerMonth;
    computeCostInr = roundInr(
      elasticDailyInstanceHours * monthFactor * spec.hourlyRateInr
    );
  } else {
    computeCostInr = roundInr(sizing.hourlyRateInr * workload.hoursPerMonth);
  }

  const { storageCostInr, dataTransferCostInr } = calculateSharedDataCosts(workload);

  return {
    model: "on-demand-iaas",
    label: "On-Demand IaaS",
    computeCostInr,
    storageCostInr,
    dataTransferCostInr,
    otherMonthlyCostInr: 0,
    totalMonthlyCostInr: roundInr(
      computeCostInr + storageCostInr + dataTransferCostInr
    ),
    instanceCount: sizing.instanceCount,
    vmTierUsed: sizing.tier,
    billedHours: workload.hoursPerMonth,
    applicableComponents: {
      compute: true,
      storage: true,
      dataTransfer: true,
    },
    assumptions: [
      `Sized at ${Math.round(ABES_RATE_CARD.targetUtilization * 100)}% target utilization (${sizing.effectiveCapacityPerInstanceRps} req/s effective per ${sizing.tier} VM) with minimum ${ABES_RATE_CARD.minimumInstances} instance.`,
      elasticDailyInstanceHours !== undefined
        ? `Pay-as-you-go elastic billing across the 24-hour curve (${elasticDailyInstanceHours} instance-hrs/day × ${ABES_RATE_CARD.daysPerMonth} days); storage at ₹2/GB-month and data transfer at ₹5/GB.`
        : `Compute billed for ${workload.hoursPerMonth} active hours in a 30-day month; storage at ₹2/GB-month and data transfer at ₹5/GB.`,
    ],
    details: {
      effectiveCapacityPerInstanceRps: sizing.effectiveCapacityPerInstanceRps,
      targetUtilization: ABES_RATE_CARD.targetUtilization,
      ...(elasticDailyInstanceHours !== undefined
        ? { elasticDailyInstanceHours }
        : {}),
    },
  };
}

function computeReservedIaas(workload: NormalizedWorkload): ModelCostBreakdown {
  const sizing = resolveIaasSizing(workload.requestsPerSecond, workload.vmTier);
  const discount = ABES_RATE_CARD.iaas.reservedDiscountRate;
  const billedHours = ABES_RATE_CARD.iaas.reservedBillingHours;
  const computeCostInr = roundInr(
    sizing.hourlyRateInr * (1 - discount) * billedHours
  );
  const { storageCostInr, dataTransferCostInr } = calculateSharedDataCosts(workload);

  return {
    model: "reserved-iaas",
    label: "Reserved IaaS",
    computeCostInr,
    storageCostInr,
    dataTransferCostInr,
    otherMonthlyCostInr: 0,
    totalMonthlyCostInr: roundInr(
      computeCostInr + storageCostInr + dataTransferCostInr
    ),
    instanceCount: sizing.instanceCount,
    vmTierUsed: sizing.tier,
    billedHours,
    applicableComponents: {
      compute: true,
      storage: true,
      dataTransfer: true,
    },
    assumptions: [
      `Sized at ${Math.round(ABES_RATE_CARD.targetUtilization * 100)}% target utilization (${sizing.effectiveCapacityPerInstanceRps} req/s effective per ${sizing.tier} VM) with minimum ${ABES_RATE_CARD.minimumInstances} instance.`,
      "40% reserved discount applied across the full 720-hour billing month regardless of active hours; storage billed at ₹2/GB-month and data transfer at ₹5/GB.",
    ],
    details: {
      effectiveCapacityPerInstanceRps: sizing.effectiveCapacityPerInstanceRps,
      targetUtilization: ABES_RATE_CARD.targetUtilization,
      reservedDiscountApplied: discount,
    },
  };
}

function computePaas(workload: NormalizedWorkload): ModelCostBreakdown {
  const sizing = resolvePaasSizing(workload.requestsPerSecond);

  let computeCostInr: number;
  let elasticDailyInstanceHours: number | undefined;

  if (workload.trafficCurve24h) {
    elasticDailyInstanceHours = workload.trafficCurve24h.reduce(
      (sum, rps) =>
        sum + calculateRequiredInstances(rps, ABES_RATE_CARD.paas.capacityRps),
      0
    );
    const monthFactor =
      (workload.hoursPerMonth / ABES_RATE_CARD.hoursPerMonth) *
      ABES_RATE_CARD.daysPerMonth;
    computeCostInr = roundInr(
      elasticDailyInstanceHours * monthFactor * ABES_RATE_CARD.paas.hourlyRateInr
    );
  } else {
    computeCostInr = roundInr(sizing.hourlyRateInr * workload.hoursPerMonth);
  }

  const { storageCostInr, dataTransferCostInr } = calculateSharedDataCosts(workload);

  return {
    model: "paas",
    label: "PaaS",
    computeCostInr,
    storageCostInr,
    dataTransferCostInr,
    otherMonthlyCostInr: 0,
    totalMonthlyCostInr: roundInr(
      computeCostInr + storageCostInr + dataTransferCostInr
    ),
    instanceCount: sizing.instanceCount,
    vmTierUsed: null,
    billedHours: workload.hoursPerMonth,
    applicableComponents: {
      compute: true,
      storage: true,
      dataTransfer: true,
    },
    assumptions: [
      `Sized at ${Math.round(ABES_RATE_CARD.targetUtilization * 100)}% target utilization (${sizing.effectiveCapacityPerInstanceRps} req/s effective per PaaS unit at ₹6/hr) with minimum ${ABES_RATE_CARD.minimumInstances} instance.`,
      elasticDailyInstanceHours !== undefined
        ? `Pay-as-you-go elastic scaling across the 24-hour curve (${elasticDailyInstanceHours} instance-hrs/day × ${ABES_RATE_CARD.daysPerMonth} days); storage at ₹2/GB-month and data transfer at ₹5/GB.`
        : `Compute billed for ${workload.hoursPerMonth} active hours; storage billed at ₹2/GB-month and data transfer at ₹5/GB.`,
    ],
    details: {
      effectiveCapacityPerInstanceRps: sizing.effectiveCapacityPerInstanceRps,
      targetUtilization: ABES_RATE_CARD.targetUtilization,
      ...(elasticDailyInstanceHours !== undefined
        ? { elasticDailyInstanceHours }
        : {}),
    },
  };
}

function computeSaas(workload: NormalizedWorkload): ModelCostBreakdown {
  const saasSeatCostInr = roundInr(
    workload.users * ABES_RATE_CARD.saas.monthlyRatePerUserInr
  );

  return {
    model: "saas",
    label: "SaaS",
    computeCostInr: 0,
    storageCostInr: 0,
    dataTransferCostInr: 0,
    otherMonthlyCostInr: saasSeatCostInr,
    totalMonthlyCostInr: saasSeatCostInr,
    instanceCount: null,
    vmTierUsed: null,
    billedHours: null,
    applicableComponents: {
      compute: false,
      storage: false,
      dataTransfer: false,
    },
    assumptions: [
      "Calculated strictly from the ABES SaaS rate card (₹150/user/month).",
      "No separate compute, storage, or data transfer charges are defined for SaaS in the ABES rate card, so those line items remain ₹0 without assumed inclusions or exclusions.",
    ],
    details: {
      saasSeatCostInr,
    },
  };
}

function computeOnPremise(workload?: NormalizedWorkload): ModelCostBreakdown {
  const {
    hardwareCapexInr,
    amortizationMonths,
    monthlyMaintenanceInr,
    capacityRps,
  } = ABES_RATE_CARD.onPremise;
  const amortizedCapex = roundInr(hardwareCapexInr / amortizationMonths);
  const maintenance = roundInr(monthlyMaintenanceInr);
  const totalMonthlyCostInr = roundInr(amortizedCapex + maintenance);
  const peakRps = workload?.requestsPerSecond ?? 0;
  const serversNeededAtPeak = calculateRequiredInstances(peakRps, capacityRps);

  const assumptions = [
    "Calculated strictly from the ABES On-Premise rate card: ₹2,40,000 hardware CapEx amortized over 36 months (₹6,666.67/month) plus ₹3,000/month recurring maintenance.",
    "No separate cloud compute, per-GB storage, or per-GB data transfer charges are defined for on-premise in the ABES rate card, so those line items remain ₹0 without assumed inclusions or exclusions.",
  ];

  if (peakRps > capacityRps) {
    assumptions.push(
      `Capacity note: 1 on-premise server (= VM Large) is rated for ${capacityRps} req/s; peak traffic of ${peakRps} req/s exceeds single-server capacity (${serversNeededAtPeak} servers needed at 70% target utilization).`
    );
  }

  return {
    model: "on-premise",
    label: "On-Premise",
    computeCostInr: 0,
    storageCostInr: 0,
    dataTransferCostInr: 0,
    otherMonthlyCostInr: totalMonthlyCostInr,
    totalMonthlyCostInr,
    instanceCount: null,
    vmTierUsed: null,
    billedHours: null,
    applicableComponents: {
      compute: false,
      storage: false,
      dataTransfer: false,
    },
    assumptions,
    details: {
      onPremiseAmortizedCapexInr: amortizedCapex,
      onPremiseMaintenanceInr: maintenance,
      onPremiseServersNeededAtPeak: serversNeededAtPeak,
    },
  };
}

export function calculateOnDemandIaasCost(input: WorkloadInput): ModelCostBreakdown {
  return computeOnDemandIaas(assertValidWorkload(input));
}

export function calculateReservedIaasCost(input: WorkloadInput): ModelCostBreakdown {
  return computeReservedIaas(assertValidWorkload(input));
}

export function calculatePaasCost(input: WorkloadInput): ModelCostBreakdown {
  return computePaas(assertValidWorkload(input));
}

export function calculateSaasCost(input: WorkloadInput): ModelCostBreakdown {
  return computeSaas(assertValidWorkload(input));
}

export function calculateOnPremiseCost(input: WorkloadInput): ModelCostBreakdown {
  const workload = assertValidWorkload(input);
  return computeOnPremise(workload);
}

/**
 * Calculates and compares monthly costs across all five ABES Cloud
 * deployment models for a validated workload over a 30-day (720-hour) month.
 */
export function calculateMonthlyCosts(input: WorkloadInput): CostComparisonSummary {
  const workload = assertValidWorkload(input);

  const onDemandIaas = computeOnDemandIaas(workload);
  const reservedIaas = computeReservedIaas(workload);
  const paas = computePaas(workload);
  const saas = computeSaas(workload);
  const onPremise = computeOnPremise(workload);

  const allModels = [onDemandIaas, reservedIaas, paas, saas, onPremise];
  let cheapest = allModels[0];
  let priciest = allModels[0];

  for (const item of allModels) {
    if (item.totalMonthlyCostInr < cheapest.totalMonthlyCostInr) {
      cheapest = item;
    }
    if (item.totalMonthlyCostInr > priciest.totalMonthlyCostInr) {
      priciest = item;
    }
  }

  return {
    workload,
    currency: ABES_RATE_CARD.currency,
    hoursPerMonth: ABES_RATE_CARD.hoursPerMonth,
    models: {
      onDemandIaas,
      reservedIaas,
      paas,
      saas,
      onPremise,
    },
    recommendedModel: cheapest.model,
    lowestMonthlyCostInr: cheapest.totalMonthlyCostInr,
    highestMonthlyCostInr: priciest.totalMonthlyCostInr,
    maxMonthlySavingsInr: roundInr(
      priciest.totalMonthlyCostInr - cheapest.totalMonthlyCostInr
    ),
  };
}
