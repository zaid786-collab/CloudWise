export type ServiceModelRecommendation = "IaaS" | "PaaS" | "SaaS";
export type DeploymentModelRecommendation =
  | "Public"
  | "Private"
  | "Hybrid"
  | "Community";

export interface RecommendationRule {
  id: string;
  dimension: "Service Model" | "Deployment Model";
  condition: string;
  outcome: ServiceModelRecommendation | DeploymentModelRecommendation;
  rationale: string;
}

export interface RecommendationInput {
  users: number;
  trafficCurve24h: number[];
  storageGb: number;
  dataTransferGb: number;
  osControlNeeded: boolean;
  dataMustStayOnCampus: boolean;
  isOffTheShelfApp?: boolean;
  isSharedAcrossInstitutions?: boolean;
}

export interface ArchitectureRecommendation {
  serviceModel: ServiceModelRecommendation;
  deploymentModel: DeploymentModelRecommendation;
  iaasPurchasingOption?: "On-Demand" | "Reserved" | "Mixed";
  reasons: string[];
  matchedRuleIds: string[];
  metrics: {
    peakRps: number;
    avgRps: number;
    burstRatio: number;
  };
}

/**
 * Single source of truth for CloudWise recommendation rules.
 * Rendered verbatim on `/how-we-decide` and evaluated in `recommendArchitecture`.
 */
export const RECOMMENDATION_RULES: readonly RecommendationRule[] = [
  {
    id: "S1",
    dimension: "Service Model",
    condition: "OS-level control is required (`osControlNeeded = true`).",
    outcome: "IaaS",
    rationale:
      "Full virtual machines are needed when the team must configure kernels, system packages, custom daemons, or legacy OS dependencies.",
  },
  {
    id: "S2",
    dimension: "Service Model",
    condition:
      "No OS control is needed AND the workload is an off-the-shelf/turnkey application (`isOffTheShelfApp = true`) or has light traffic (`peakRps <= 60`) with active seats (`users >= 10`).",
    outcome: "SaaS",
    rationale:
      "Per-user subscription removes server provisioning, runtime patching, and scaling overhead when standard software satisfies the use case.",
  },
  {
    id: "S3",
    dimension: "Service Model",
    condition:
      "No OS control is needed AND custom application code serves dynamic request traffic (`peakRps > 60` or `isOffTheShelfApp = false`).",
    outcome: "PaaS",
    rationale:
      "Managed PaaS instances handle scaling and OS updates automatically so startup engineers only deploy application code.",
  },
  {
    id: "D1",
    dimension: "Deployment Model",
    condition:
      "Shared across multiple partner institutions (`isSharedAcrossInstitutions = true`) regardless of individual campus residency.",
    outcome: "Community",
    rationale:
      "A community cloud pools governance, compliance, and costs across universities or consortium members with shared policies.",
  },
  {
    id: "D2",
    dimension: "Deployment Model",
    condition:
      "Data must stay on campus (`dataMustStayOnCampus = true`) AND traffic is highly bursty (`peakRps / avgRps >= 2.2`).",
    outcome: "Hybrid",
    rationale:
      "Keep sensitive campus databases on-premise/private while bursting stateless frontends or peak traffic onto public cloud nodes.",
  },
  {
    id: "D3",
    dimension: "Deployment Model",
    condition:
      "Data must stay on campus (`dataMustStayOnCampus = true`) with steady traffic (`burstRatio < 2.2`).",
    outcome: "Private",
    rationale:
      "Strict data residency without extreme traffic spikes is best served on dedicated private or on-campus infrastructure.",
  },
  {
    id: "D4",
    dimension: "Deployment Model",
    condition:
      "Data does not have to stay on campus (`dataMustStayOnCampus = false`) and is not a multi-institution consortium.",
    outcome: "Public",
    rationale:
      "Public cloud offers zero upfront CapEx, pay-as-you-go elasticity, and the lowest unit cost for startup workloads.",
  },
];

export function recommendArchitecture(
  input: RecommendationInput
): ArchitectureRecommendation {
  const curve = input.trafficCurve24h.length > 0 ? input.trafficCurve24h : [0];
  const peakRps = Math.max(...curve);
  const sumRps = curve.reduce((acc, v) => acc + v, 0);
  const avgRps = sumRps / curve.length;
  const burstRatio = avgRps > 0 ? Number((peakRps / avgRps).toFixed(2)) : 1;

  const reasons: string[] = [];
  const matchedRuleIds: string[] = [];

  // 1. Service Model selection
  let serviceModel: ServiceModelRecommendation;
  let iaasPurchasingOption: "On-Demand" | "Reserved" | "Mixed" | undefined;

  if (input.osControlNeeded) {
    serviceModel = "IaaS";
    matchedRuleIds.push("S1");
    reasons.push(
      "OS-level control is required, so IaaS virtual machines are necessary for kernel, runtime, and system configuration."
    );
    if (burstRatio >= 2.2) {
      iaasPurchasingOption = "Mixed";
      reasons.push(
        `Traffic has a ${burstRatio}x peak-to-average burst ratio, making a Mixed plan (Reserved base + On-Demand peaks) or elastic scaling ideal.`
      );
    } else {
      iaasPurchasingOption = "Reserved";
      reasons.push(
        `Steady load (${burstRatio}x burst ratio) favors Reserved IaaS for the 40% hourly discount.`
      );
    }
  } else if (
    input.isOffTheShelfApp === true ||
    (input.isOffTheShelfApp === undefined &&
      peakRps <= 60 &&
      input.users >= 10)
  ) {
    serviceModel = "SaaS";
    matchedRuleIds.push("S2");
    reasons.push(
      `No OS control is needed and the workload fits turnkey per-user software (${input.users} users, peak ${peakRps} req/s), favoring SaaS.`
    );
  } else {
    serviceModel = "PaaS";
    matchedRuleIds.push("S3");
    reasons.push(
      `Custom application traffic (peak ${peakRps} req/s) without OS-level lock-in fits managed PaaS instances (₹6/hr, 150 req/s nominal).`
    );
  }

  // 2. Deployment Model selection
  let deploymentModel: DeploymentModelRecommendation;

  if (input.isSharedAcrossInstitutions) {
    deploymentModel = "Community";
    matchedRuleIds.push("D1");
    reasons.push(
      "Workload is shared across partner institutions, matching a Community Cloud governance model."
    );
  } else if (input.dataMustStayOnCampus && burstRatio >= 2.2) {
    deploymentModel = "Hybrid";
    matchedRuleIds.push("D2");
    reasons.push(
      `Data must stay on campus while traffic spikes ${burstRatio}x above average (${avgRps.toFixed(0)} -> ${peakRps} req/s), indicating a Hybrid architecture.`
    );
  } else if (input.dataMustStayOnCampus) {
    deploymentModel = "Private";
    matchedRuleIds.push("D3");
    reasons.push(
      `Data residency requires keeping records on campus with relatively steady demand (${burstRatio}x burst ratio), favoring Private deployment.`
    );
  } else {
    deploymentModel = "Public";
    matchedRuleIds.push("D4");
    reasons.push(
      "No campus data residency restriction applies, so Public cloud maximizes elasticity and avoids ₹2,40,000 upfront hardware CapEx."
    );
  }

  return {
    serviceModel,
    deploymentModel,
    iaasPurchasingOption,
    reasons,
    matchedRuleIds,
    metrics: {
      peakRps,
      avgRps: Number(avgRps.toFixed(1)),
      burstRatio,
    },
  };
}
