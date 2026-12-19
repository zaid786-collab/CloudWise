import { validateWorkload } from "./cost-calculator";
import {
  WORKLOAD_TEMPLATES,
  type WorkloadScenarioFormInput,
} from "./workload-templates";

export interface ParsedWorkloadResult {
  workload: WorkloadScenarioFormInput;
  source: "huggingface" | "deterministic";
  notes: string[];
}

function buildScaledCurve(
  peakRps: number,
  pattern: "daytime" | "meal-peaks" | "steady"
): number[] {
  if (peakRps <= 0) {
    return new Array(24).fill(0);
  }
  const safePeak = Math.round(peakRps);
  const weights =
    pattern === "meal-peaks"
      ? [
          0.05, 0.04, 0.03, 0.02, 0.03, 0.05, 0.1, 0.18, 0.25, 0.3, 0.4, 0.75,
          0.9, 0.7, 0.38, 0.28, 0.32, 0.44, 0.65, 0.92, 1.0, 0.8, 0.42, 0.15,
        ]
      : pattern === "steady"
        ? [
            0.65, 0.6, 0.6, 0.6, 0.65, 0.7, 0.75, 0.82, 0.9, 0.95, 1.0, 0.98,
            0.95, 0.98, 1.0, 0.96, 0.9, 0.85, 0.8, 0.75, 0.72, 0.7, 0.68, 0.65,
          ]
        : [
            0.05, 0.04, 0.03, 0.03, 0.05, 0.09, 0.16, 0.32, 0.62, 0.9, 1.0,
            0.95, 0.72, 0.82, 0.92, 0.86, 0.72, 0.46, 0.3, 0.2, 0.15, 0.12,
            0.09, 0.06,
          ];

  return weights.map((w) => Math.max(0, Math.round(safePeak * w)));
}

/**
 * Validates generated form values against the core workload validator so
 * neither AI hallucinations nor malformed inputs reach the form state.
 */
function ensureValidFormWorkload(
  candidate: WorkloadScenarioFormInput,
  fallback: WorkloadScenarioFormInput
): WorkloadScenarioFormInput {
  const check = validateWorkload({
    name: candidate.name,
    users: candidate.users,
    requestsPerSecond: Math.max(...candidate.trafficCurve24h),
    trafficCurve24h: candidate.trafficCurve24h,
    storageGb: candidate.storageGb,
    dataTransferGb: candidate.dataTransferGb,
    vmTier: candidate.vmTier ?? "auto",
  });
  return check.valid ? candidate : fallback;
}

/**
 * Deterministic natural-language parser for startup workload descriptions.
 * Keeps the AI bonus 100% functional offline or without a Hugging Face token.
 */
export function parseWorkloadDescriptionDeterministic(
  description: string
): ParsedWorkloadResult {
  const text = description.trim();
  const lower = text.toLowerCase();
  const notes: string[] = [];

  let base = { ...WORKLOAD_TEMPLATES[0].workload };
  let pattern: "daytime" | "meal-peaks" | "steady" = "daytime";

  if (/food|delivery|restaurant|order|lunch|dinner/.test(lower)) {
    base = { ...WORKLOAD_TEMPLATES[1].workload };
    pattern = "meal-peaks";
    notes.push("Detected meal-peak traffic profile (Food Delivery pattern).");
  } else if (/crm|saas|office|team|collab/.test(lower)) {
    base = { ...WORKLOAD_TEMPLATES[2].workload };
    pattern = "daytime";
    notes.push("Detected office collaboration profile.");
  } else if (/consortium|inter-college|multi-college|university/.test(lower)) {
    base = { ...WORKLOAD_TEMPLATES[3].workload };
    pattern = "daytime";
    notes.push("Detected multi-institution consortium workload.");
  } else if (/24x7|steady|constant|iot|stream/.test(lower)) {
    pattern = "steady";
    notes.push("Detected steady 24x7 traffic profile.");
  }

  const usersMatch = lower.match(/(\d[\d,]*)\s*(?:users?|students?|seats?)/);
  if (usersMatch) {
    base.users = Math.max(0, parseInt(usersMatch[1].replace(/,/g, ""), 10));
    notes.push(`Extracted ${base.users} users.`);
  }

  const rpsMatch = lower.match(/(\d[\d,]*)\s*(?:req\/s|rps|requests?\s*(?:per|\/)\s*sec)/);
  if (rpsMatch) {
    const peakRps = Math.max(0, parseInt(rpsMatch[1].replace(/,/g, ""), 10));
    base.trafficCurve24h = buildScaledCurve(peakRps, pattern);
    notes.push(`Scaled 24h traffic curve to ${peakRps} req/s peak.`);
  }

  const storageMatch = lower.match(/(\d[\d,]*)\s*gb\s*(?:of\s*)?(?:storage|disk|db|database)/);
  if (storageMatch) {
    base.storageGb = Math.max(0, parseInt(storageMatch[1].replace(/,/g, ""), 10));
    notes.push(`Extracted ${base.storageGb} GB storage.`);
  }

  const transferMatch = lower.match(
    /(\d[\d,]*)\s*gb\s*(?:of\s*)?(?:transfer|egress|bandwidth|data[-\s]*out)/
  );
  if (transferMatch) {
    base.dataTransferGb = Math.max(
      0,
      parseInt(transferMatch[1].replace(/,/g, ""), 10)
    );
    notes.push(`Extracted ${base.dataTransferGb} GB data transfer out.`);
  }

  if (/\bno\s+os\b|without\s+os|no\s+os[-\s]*(?:level|control)|serverless|managed|paas/.test(lower)) {
    base.osControlNeeded = false;
    base.elasticityModel = "paas";
    notes.push("Set OS control not needed (managed PaaS fit).");
  } else if (/\bos\s*(?:level|access|control)\b|kernel|custom\s*vm|root\s*access/.test(lower)) {
    base.osControlNeeded = true;
    base.elasticityModel = "iaas";
    notes.push("Enabled OS-level control requirement.");
  }

  if (/on\s*campus|campus\s*only|stay\s*local|private\s*data|residency/.test(lower)) {
    base.dataMustStayOnCampus = true;
    notes.push("Enabled campus data residency constraint.");
  } else if (/public\s*cloud|no\s*residency|anywhere/.test(lower)) {
    base.dataMustStayOnCampus = false;
  }

  if (/turnkey|off[-\s]*the[-\s]*shelf|ready[-\s]*made|saas/.test(lower)) {
    base.isOffTheShelfApp = true;
  }

  if (/shared\s*across|consortium|multiple\s*colleges/.test(lower)) {
    base.isSharedAcrossInstitutions = true;
  }

  if (text.length > 0 && text.length <= 60) {
    base.name = text;
  } else {
    base.name = base.name || "Custom AI-Parsed Workload";
  }

  return {
    workload: ensureValidFormWorkload(base, WORKLOAD_TEMPLATES[0].workload),
    source: "deterministic",
    notes:
      notes.length > 0
        ? notes
        : ["Applied default CloudWise template with extracted parameters."],
  };
}

/**
 * Optional AI Bonus: Queries the free Hugging Face Inference API when
 * HF_TOKEN is configured, validating the output and falling back cleanly.
 */
export async function parseWorkloadDescription(
  description: string
): Promise<ParsedWorkloadResult> {
  const fallback = parseWorkloadDescriptionDeterministic(description);
  const hfToken = process.env.HF_TOKEN?.trim();

  if (!hfToken) {
    return fallback;
  }

  try {
    const prompt = `Extract JSON with keys: name (string), users (integer), peakRps (integer), storageGb (number), dataTransferGb (number), osControlNeeded (boolean), dataMustStayOnCampus (boolean), isOffTheShelfApp (boolean), pattern ("daytime"|"meal-peaks"|"steady"). Return ONLY valid JSON. Input: ${description}`;

    const res = await fetch(
      "https://router.huggingface.co/hf-inference/models/Qwen/Qwen2.5-7B-Instruct/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${hfToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "Qwen/Qwen2.5-7B-Instruct",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 260,
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) return fallback;
    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return fallback;

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;
    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;

    const peakRps =
      typeof parsed.peakRps === "number" &&
      Number.isFinite(parsed.peakRps) &&
      parsed.peakRps >= 0
        ? parsed.peakRps
        : Math.max(...fallback.workload.trafficCurve24h);
    const pattern =
      parsed.pattern === "meal-peaks" || parsed.pattern === "steady"
        ? parsed.pattern
        : "daytime";

    const aiWorkload: WorkloadScenarioFormInput = {
      ...fallback.workload,
      name:
        typeof parsed.name === "string" && parsed.name.trim()
          ? parsed.name.trim()
          : fallback.workload.name,
      users:
        typeof parsed.users === "number" &&
        Number.isFinite(parsed.users) &&
        parsed.users >= 0
          ? Math.floor(parsed.users)
          : fallback.workload.users,
      storageGb:
        typeof parsed.storageGb === "number" &&
        Number.isFinite(parsed.storageGb) &&
        parsed.storageGb >= 0
          ? parsed.storageGb
          : fallback.workload.storageGb,
      dataTransferGb:
        typeof parsed.dataTransferGb === "number" &&
        Number.isFinite(parsed.dataTransferGb) &&
        parsed.dataTransferGb >= 0
          ? parsed.dataTransferGb
          : fallback.workload.dataTransferGb,
      osControlNeeded:
        typeof parsed.osControlNeeded === "boolean"
          ? parsed.osControlNeeded
          : fallback.workload.osControlNeeded,
      dataMustStayOnCampus:
        typeof parsed.dataMustStayOnCampus === "boolean"
          ? parsed.dataMustStayOnCampus
          : fallback.workload.dataMustStayOnCampus,
      isOffTheShelfApp:
        typeof parsed.isOffTheShelfApp === "boolean"
          ? parsed.isOffTheShelfApp
          : fallback.workload.isOffTheShelfApp,
      trafficCurve24h: buildScaledCurve(peakRps, pattern),
    };

    const validated = ensureValidFormWorkload(aiWorkload, fallback.workload);
    if (validated === fallback.workload && aiWorkload !== fallback.workload) {
      return fallback;
    }

    return {
      workload: validated,
      source: "huggingface",
      notes: ["Parsed via free Hugging Face Inference API."],
    };
  } catch {
    return fallback;
  }
}
