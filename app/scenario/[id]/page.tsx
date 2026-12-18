"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { ScenarioReportView } from "@/components/scenario-report-view";
import type { SavedScenarioRecord } from "@/lib/db";

function SavedScenarioContent() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const [scenario, setScenario] = useState<SavedScenarioRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    fetch(`/api/scenarios/${encodeURIComponent(id)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Scenario could not be loaded.");
        }
        return data.scenario as SavedScenarioRecord;
      })
      .then((rec) => {
        if (!cancelled) setScenario(rec);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <DashboardShell
      title={scenario ? scenario.name : `Scenario ${id}`}
      subtitle={
        scenario
          ? `Saved ${new Date(scenario.createdAt).toLocaleString()} · Shareable CloudWise report`
          : "Loading saved scenario..."
      }
      headerActions={
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link
            href="/compare"
            className="rounded-xl border border-[#292D29]/15 bg-[#FBF9F4] px-3.5 py-2 text-[12.5px] font-semibold text-[#292D29] hover:bg-[#E6E9DF]"
          >
            Compare
          </Link>
          <Link
            href="/"
            className="rounded-xl bg-[#315C48] px-4 py-2 text-[12.5px] font-semibold text-[#F5F2E9] hover:bg-[#244536]"
          >
            New Scenario
          </Link>
        </div>
      }
    >
      {loading && (
        <div className="cw-card p-8 text-[14px] text-[#5A6059]">
          Loading scenario <code className="font-mono">{id}</code> from cloud Postgres...
        </div>
      )}

      {!loading && error && (
        <div className="cw-card border-[#D98B55]/40 bg-[#F3E5D8]/60 p-7">
          <h2 className="font-editorial text-lg font-bold text-[#9C5727]">
            Unable to load scenario
          </h2>
          <p className="mt-2 text-[14px] text-[#292D29]">{error}</p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-xl bg-[#315C48] px-4 py-2 text-[13px] font-semibold text-[#F5F2E9]"
          >
            Back to Advisor
          </Link>
        </div>
      )}

      {!loading && scenario && (
        <ScenarioReportView
          estimate={scenario.estimate}
          scenarioId={scenario.id}
          shareUrl={`/scenario/${scenario.id}`}
        />
      )}
    </DashboardShell>
  );
}

export default function SavedScenarioPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#F5F2E9] p-8 text-[14px] text-[#5A6059]">
          Loading saved scenario...
        </div>
      }
    >
      <SavedScenarioContent />
    </Suspense>
  );
}
