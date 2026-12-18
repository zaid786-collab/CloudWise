import { NextRequest } from "next/server";
import { parseWorkloadDescription } from "@/lib/nl-workload-parser";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const description =
    body && typeof body === "object" && "description" in body
      ? (body as { description?: unknown }).description
      : undefined;

  if (typeof description !== "string" || description.trim().length < 5) {
    return Response.json(
      { error: "Please enter a workload description of at least 5 characters." },
      { status: 400 }
    );
  }

  const parsed = await parseWorkloadDescription(description);
  return Response.json(parsed, { status: 200 });
}
