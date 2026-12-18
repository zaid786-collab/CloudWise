import { NextRequest } from "next/server";
import { WorkloadValidationError } from "@/lib/cost-calculator";
import { DatabaseNotConfiguredError, listScenarios, saveScenario } from "@/lib/db";
import { buildFullEstimate } from "@/lib/estimate-service";

export async function GET() {
  try {
    const scenarios = await listScenarios();
    return Response.json({ scenarios }, { status: 200 });
  } catch (error) {
    if (error instanceof DatabaseNotConfiguredError) {
      return Response.json(
        { error: error.message, configured: false, scenarios: [] },
        { status: 503 }
      );
    }
    return Response.json(
      { error: "Unable to load saved scenarios from database." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  try {
    const estimate = buildFullEstimate(body);
    const saved = await saveScenario({
      name: estimate.costComparison.workload.name,
      workload: body as Record<string, unknown>,
      estimate,
    });

    return Response.json(
      {
        scenario: saved,
        shareUrl: `/scenario/${saved.id}`,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof WorkloadValidationError) {
      return Response.json(
        { error: error.message, issues: error.issues },
        { status: 400 }
      );
    }
    if (error instanceof DatabaseNotConfiguredError) {
      return Response.json(
        { error: error.message, configured: false },
        { status: 503 }
      );
    }
    return Response.json(
      { error: "Failed to save scenario." },
      { status: 500 }
    );
  }
}
