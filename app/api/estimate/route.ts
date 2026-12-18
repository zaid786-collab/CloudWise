import { NextRequest } from "next/server";
import { WorkloadValidationError } from "@/lib/cost-calculator";
import { buildFullEstimate } from "@/lib/estimate-service";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        error: "Invalid JSON request body.",
      },
      { status: 400 }
    );
  }

  try {
    const result = buildFullEstimate(body);
    return Response.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof WorkloadValidationError) {
      return Response.json(
        {
          error: error.message,
          issues: error.issues,
        },
        { status: 400 }
      );
    }

    return Response.json(
      {
        error: "Failed to compute cost estimate.",
      },
      { status: 500 }
    );
  }
}
