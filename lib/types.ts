export type VmTierKey = "small" | "medium" | "large";
export type VmSelectionMode = VmTierKey | "auto";

export type DeploymentModel =
  | "on-demand-iaas"
  | "reserved-iaas"
  | "paas"
  | "saas"
  | "on-premise";

export interface VmTierSpec {
  readonly key: VmTierKey;
  readonly label: string;
  readonly vcpu: number;
  readonly ramGb: number;
  readonly hourlyRateInr: number;
  readonly capacityRps: number;
}

export interface AbesRateCardConfig {
  readonly currency: "INR";
  readonly currencySymbol: "₹";
  readonly hoursPerMonth: 720;
  readonly daysPerMonth: 30;
  readonly targetUtilization: number;
  readonly minimumInstances: number;
  readonly scaleUpDelayHours: number;
  readonly iaas: {
    readonly vms: Readonly<Record<VmTierKey, VmTierSpec>>;
    readonly reservedDiscountRate: number;
    readonly reservedBillingHours: 720;
  };
  readonly paas: {
    readonly hourlyRateInr: number;
    readonly capacityRps: number;
  };
  readonly saas: {
    readonly monthlyRatePerUserInr: number;
  };
  readonly storage: {
    readonly monthlyRatePerGbInr: number;
  };
  readonly dataTransfer: {
    readonly ratePerGbInr: number;
  };
  readonly onPremise: {
    readonly hardwareCapexInr: number;
    readonly amortizationMonths: number;
    readonly monthlyMaintenanceInr: number;
    readonly capacityRps: number;
  };
}

export interface WorkloadInput {
  /** Optional descriptive workload name. */
  name?: string;
  /** Peak or sustained throughput requirement in requests/second (>= 0). */
  requestsPerSecond: number;
  /** Persistent storage volume in GB (>= 0). */
  storageGb: number;
  /** Monthly outbound/egress data transfer in GB (>= 0). */
  dataTransferGb: number;
  /** Active user count for SaaS licensing (non-negative integer). */
  users: number;
  /** Active runtime hours in a 30-day month (0..720). Defaults to 720. */
  hoursPerMonth?: number;
  /** Optional 24-hour traffic curve (req/s per hour) for elastic On-Demand/PaaS billing. */
  trafficCurve24h?: number[];
  /** Preferred IaaS VM tier or 'auto' for lowest-cost tier selection. Defaults to 'auto'. */
  vmTier?: VmSelectionMode;
}

export interface NormalizedWorkload {
  name: string;
  requestsPerSecond: number;
  storageGb: number;
  dataTransferGb: number;
  users: number;
  hoursPerMonth: number;
  trafficCurve24h?: number[];
  vmTier: VmSelectionMode;
}

export interface ValidationIssue {
  field: keyof WorkloadInput | "workload";
  code:
    | "INVALID_OBJECT"
    | "REQUIRED"
    | "NOT_A_NUMBER"
    | "NEGATIVE_VALUE"
    | "EXCEEDS_MONTH_HOURS"
    | "NOT_AN_INTEGER"
    | "INVALID_VM_TIER";
  message: string;
}

export type ValidationResult =
  | { valid: true; value: NormalizedWorkload }
  | { valid: false; errors: ValidationIssue[] };

export interface ModelCostBreakdown {
  model: DeploymentModel;
  label: string;
  /** Compute/platform cost in INR (0 when not applicable, e.g. SaaS / On-premise). */
  computeCostInr: number;
  /** Storage cost in INR (0 when not applicable). */
  storageCostInr: number;
  /** Data transfer cost in INR (0 when not applicable). */
  dataTransferCostInr: number;
  /** Additional model-specific monthly cost (e.g. SaaS seats, On-prem CapEx + OpEx). */
  otherMonthlyCostInr: number;
  /** Total monthly cost in INR. */
  totalMonthlyCostInr: number;
  /** Number of provisioned compute instances/units (null for SaaS/On-premise). */
  instanceCount: number | null;
  /** VM tier used for IaaS models (null for non-IaaS). */
  vmTierUsed: VmTierKey | null;
  /** Effective billed compute hours (720 for Reserved IaaS, hoursPerMonth for On-demand/PaaS, null otherwise). */
  billedHours: number | null;
  /** Indicates which standard cloud cost components apply to this model. */
  applicableComponents: {
    compute: boolean;
    storage: boolean;
    dataTransfer: boolean;
  };
  /** Transparent pricing basis and rate-card assumptions for this model. */
  assumptions: string[];
  /** Model-specific details for reporting clarity. */
  details: {
    effectiveCapacityPerInstanceRps?: number;
    targetUtilization?: number;
    elasticDailyInstanceHours?: number;
    saasSeatCostInr?: number;
    onPremiseAmortizedCapexInr?: number;
    onPremiseMaintenanceInr?: number;
    onPremiseServersNeededAtPeak?: number;
    reservedDiscountApplied?: number;
  };
}

export interface CostComparisonSummary {
  workload: NormalizedWorkload;
  currency: "INR";
  hoursPerMonth: 720;
  models: {
    onDemandIaas: ModelCostBreakdown;
    reservedIaas: ModelCostBreakdown;
    paas: ModelCostBreakdown;
    saas: ModelCostBreakdown;
    onPremise: ModelCostBreakdown;
  };
  recommendedModel: DeploymentModel;
  lowestMonthlyCostInr: number;
  highestMonthlyCostInr: number;
  maxMonthlySavingsInr: number;
}
