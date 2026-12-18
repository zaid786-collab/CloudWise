import {
  WorkloadValidationError,
  calculateMonthlyCosts,
} from "./cost-calculator";
import {
  calculateBreakEven,
  optimizeMixedPlan,
  type BreakEvenAnalysis,
  type MixedPlanResult,
} from "./bonus-analytics";
import {
  simulateElasticity,
  type ElasticitySimulationResult,
} from "./elasticity-simulator";
import {
  recommendArchitecture,
  type ArchitectureRecommendation,
} from "./recommender";
import type {
  CostComparisonSummary,
  ValidationIssue,
  VmSelectionMode,
  WorkloadInput,
} from "./types";

export interface EstimateRequestInput {
  name?: string;
  users: number;
  requestsPerSecond?: number;
  trafficCurve24h?: number[];
  storageGb: number;
  dataTransferGb: number;
  hoursPerMonth?: number;
  vmTier?: VmSelectionMode;
  osControlNeeded?: boolean;
  dataMustStayOnCampus?: boolean;
  isOffTheShelfApp?: boolean;
  isSharedAcrossInstitutions?: boolean;
  elasticityModel?: "iaas" | "paas";
}

export interface FullEstimateResponse {
  costComparison: CostComparisonSummary;
  recommendation: ArchitectureRecommendation;
  elasticity: ElasticitySimulationResult;
  mixedPlan: MixedPlanResult;
  breakEven: BreakEvenAnalysis;
  trafficCurve24h: number[];
}

export function buildFullEstimate(
  rawInput: unknown
): FullEstimateResponse {
  if (rawInput === null || typeof rawInput !== "object" || Array.isArray(rawInput)) {
    throw new WorkloadValidationError([
      {
        field: "workload",
        code: "INVALID_OBJECT",
        message: "Request body must be a JSON object.",
      },
    ]);
  }

  const body = rawInput as Record<string, unknown>;

  let trafficCurve24h: number[];
  if (body.trafficCurve24h !== undefined) {
    if (!Array.isArray(body.trafficCurve24h) || body.trafficCurve24h.length !== 24) {
      throw new WorkloadValidationError([
        {
          field: "requestsPerSecond",
          code: "NOT_A_NUMBER",
          message: "trafficCurve24h must be an array of exactly 24 hourly numbers.",
        },
      ]);
    }
    const issues: ValidationIssue[] = [];
    const parsedCurve: number[] = [];
    for (let i = 0; i < 24; i++) {
      const val = body.trafficCurve24h[i];
      if (typeof val !== "number" || !Number.isFinite(val) || val < 0) {
        issues.push({
          field: "requestsPerSecond",
          code: typeof val !== "number" || !Number.isFinite(val) ? "NOT_A_NUMBER" : "NEGATIVE_VALUE",
          message: `trafficCurve24h[${i}] must be a finite number >= 0.`,
        });
      } else {
        parsedCurve.push(val);
      }
    }
    if (issues.length > 0) {
      throw new WorkloadValidationError(issues);
    }
    trafficCurve24h = parsedCurve;
  } else {
    const rps = body.requestsPerSecond;
    if (typeof rps !== "number" || !Number.isFinite(rps) || rps < 0) {
      // Let calculateMonthlyCosts emit the standard field validation error
      trafficCurve24h = new Array(24).fill(0);
    } else {
      trafficCurve24h = new Array(24).fill(rps);
    }
  }

  const peakRps =
    typeof body.requestsPerSecond === "number" && Number.isFinite(body.requestsPerSecond)
      ? body.requestsPerSecond
      : Math.max(...trafficCurve24h);

  const workloadInput: WorkloadInput = {
    name: typeof body.name === "string" ? body.name : undefined,
    requestsPerSecond: peakRps,
    storageGb: body.storageGb as number,
    dataTransferGb: body.dataTransferGb as number,
    users: body.users as number,
    hoursPerMonth: body.hoursPerMonth as number | undefined,
    trafficCurve24h:
      body.trafficCurve24h !== undefined ? trafficCurve24h : undefined,
    vmTier: body.vmTier as VmSelectionMode | undefined,
  };

  const costComparison = calculateMonthlyCosts(workloadInput);

  const osControlNeeded = Boolean(body.osControlNeeded);
  const dataMustStayOnCampus = Boolean(body.dataMustStayOnCampus);
  const isOffTheShelfApp =
    typeof body.isOffTheShelfApp === "boolean"
      ? body.isOffTheShelfApp
      : undefined;
  const isSharedAcrossInstitutions = Boolean(body.isSharedAcrossInstitutions);

  const recommendation = recommendArchitecture({
    users: costComparison.workload.users,
    trafficCurve24h,
    storageGb: costComparison.workload.storageGb,
    dataTransferGb: costComparison.workload.dataTransferGb,
    osControlNeeded,
    dataMustStayOnCampus,
    isOffTheShelfApp,
    isSharedAcrossInstitutions,
  });

  const elasticityModel =
    body.elasticityModel === "paas" || body.elasticityModel === "iaas"
      ? body.elasticityModel
      : recommendation.serviceModel === "PaaS"
        ? "paas"
        : "iaas";

  const elasticity = simulateElasticity({
    trafficCurve24h,
    model: elasticityModel,
    vmTier: costComparison.workload.vmTier,
  });

  const mixedPlan = optimizeMixedPlan({
    trafficCurve24h,
    storageGb: costComparison.workload.storageGb,
    dataTransferGb: costComparison.workload.dataTransferGb,
    vmTier: costComparison.workload.vmTier,
  });

  const bestCloudMonthly = Math.min(
    costComparison.models.onDemandIaas.totalMonthlyCostInr,
    costComparison.models.reservedIaas.totalMonthlyCostInr,
    costComparison.models.paas.totalMonthlyCostInr,
    costComparison.models.saas.totalMonthlyCostInr,
    mixedPlan.totalMonthlyCostInr
  );

  const breakEven = calculateBreakEven(bestCloudMonthly);

  return {
    costComparison,
    recommendation,
    elasticity,
    mixedPlan,
    breakEven,
    trafficCurve24h,
  };
}
