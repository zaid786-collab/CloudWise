import { NextRequest } from "next/server";
import { DatabaseNotConfiguredError, getScenarioById } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  context: RouteContext<"/api/scenarios/[id]">
) {
  const { id } = await context.params;
  if (!id || !/^[a-zA-Z0-9_-]{3,64}$/.test(id)) {
    return Response.json({ error: "Invalid scenario ID." }, { status: 400 });
  }

  try {
    const scenario = await getScenarioById(id);
    if (!scenario) {
      return Response.json({ error: "Scenario not found." }, { status: 404 });
    }
    return Response.json({ scenario }, { status: 200 });
  } catch (error) {
    if (error instanceof DatabaseNotConfiguredError) {
      return Response.json(
        { error: error.message, configured: false },
        { status: 503 }
      );
    }
    return Response.json(
      { error: "Failed to retrieve scenario." },
      { status: 500 }
    );
  }
}
