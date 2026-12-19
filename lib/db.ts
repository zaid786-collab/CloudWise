import { randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import type { FullEstimateResponse } from "./estimate-service";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "DATABASE_URL is not configured. Add your Neon or Supabase Postgres connection string to .env.local (local) or Vercel Environment Variables."
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

export interface SavedScenarioRecord {
  id: string;
  name: string;
  workload: Record<string, unknown>;
  estimate: FullEstimateResponse;
  createdAt: string;
}

function getSqlClient() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new DatabaseNotConfiguredError();
  }
  return neon(databaseUrl);
}

let schemaInitialized = false;

/**
 * Ensures the `scenarios` table exists on first query without requiring a
 * separate manual migration step during evaluation or redeploys.
 */
async function ensureSchema() {
  const sql = getSqlClient();
  if (schemaInitialized) return sql;

  await sql`
    CREATE TABLE IF NOT EXISTS scenarios (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      workload_json JSONB NOT NULL,
      estimate_json JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  schemaInitialized = true;
  return sql;
}

function generateScenarioId(): string {
  return `cw-${randomBytes(4).toString("hex")}`;
}

export async function saveScenario(params: {
  name: string;
  workload: Record<string, unknown>;
  estimate: FullEstimateResponse;
}): Promise<SavedScenarioRecord> {
  const sql = await ensureSchema();
  const id = generateScenarioId();
  const cleanName = params.name.trim() || "Untitled Scenario";

  const rows = await sql`
    INSERT INTO scenarios (id, name, workload_json, estimate_json)
    VALUES (
      ${id},
      ${cleanName},
      ${JSON.stringify(params.workload)}::jsonb,
      ${JSON.stringify(params.estimate)}::jsonb
    )
    RETURNING id, name, workload_json, estimate_json, created_at
  `;

  const row = rows[0];
  return {
    id: String(row.id),
    name: String(row.name),
    workload: row.workload_json as Record<string, unknown>,
    estimate: row.estimate_json as FullEstimateResponse,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export async function listScenarios(limit = 25): Promise<SavedScenarioRecord[]> {
  const sql = await ensureSchema();
  const rows = await sql`
    SELECT id, name, workload_json, estimate_json, created_at
    FROM scenarios
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;

  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    workload: row.workload_json as Record<string, unknown>,
    estimate: row.estimate_json as FullEstimateResponse,
    createdAt: new Date(String(row.created_at)).toISOString(),
  }));
}

export async function getScenarioById(
  id: string
): Promise<SavedScenarioRecord | null> {
  const sql = await ensureSchema();
  const rows = await sql`
    SELECT id, name, workload_json, estimate_json, created_at
    FROM scenarios
    WHERE id = ${id}
    LIMIT 1
  `;

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    id: String(row.id),
    name: String(row.name),
    workload: row.workload_json as Record<string, unknown>,
    estimate: row.estimate_json as FullEstimateResponse,
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}
