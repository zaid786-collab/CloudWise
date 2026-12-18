"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard-shell";
import type { SavedScenarioRecord } from "@/lib/db";

function formatInr(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(val);
}

export default function CompareScenariosPage() {
  const [scenarios, setScenarios] = useState<SavedScenarioRecord[]>([]);
  const [leftId, setLeftId] = useState<string>("");
  const [rightId, setRightId] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/scenarios")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load scenarios.");
        }
        return (data.scenarios ?? []) as SavedScenarioRecord[];
      })
      .then((list) => {
        setScenarios(list);
        if (list.length >= 1) setLeftId(list[0].id);
        if (list.length >= 2) setRightId(list[1].id);
        if (list.length < 2) {
          setStatusMessage(
            list.length === 0
              ? "No saved scenarios yet. Save two workloads in the Estimator to compare them side by side."
              : "Save one more scenario in the Estimator to compare two scenarios side by side."
          );
        }
      })
      .catch((err: Error) => {
        setStatusMessage(err.message);
      })
      .finally(() => setLoading(false));
  }, []);

  const left = scenarios.find((s) => s.id === leftId) ?? null;
  const right = scenarios.find((s) => s.id === rightId) ?? null;

  const comparisonRows =
    left && right
      ? [
          {
            label: "Recommended Architecture",
            a: `${left.estimate.recommendation.serviceModel} · ${left.estimate.recommendation.deploymentModel}`,
            b: `${right.estimate.recommendation.serviceModel} · ${right.estimate.recommendation.deploymentModel}`,
          },
          {
            label: "Peak Traffic",
            a: `${left.estimate.recommendation.metrics.peakRps} req/s`,
            b: `${right.estimate.recommendation.metrics.peakRps} req/s`,
          },
          {
            label: "On-Demand IaaS / mo",
            a: formatInr(left.estimate.costComparison.models.onDemandIaas.totalMonthlyCostInr),
            b: formatInr(right.estimate.costComparison.models.onDemandIaas.totalMonthlyCostInr),
          },
          {
            label: "Reserved IaaS / mo",
            a: formatInr(left.estimate.costComparison.models.reservedIaas.totalMonthlyCostInr),
            b: formatInr(right.estimate.costComparison.models.reservedIaas.totalMonthlyCostInr),
          },
          {
            label: "PaaS / mo",
            a: formatInr(left.estimate.costComparison.models.paas.totalMonthlyCostInr),
            b: formatInr(right.estimate.costComparison.models.paas.totalMonthlyCostInr),
          },
          {
            label: "SaaS / mo",
            a: formatInr(left.estimate.costComparison.models.saas.totalMonthlyCostInr),
            b: formatInr(right.estimate.costComparison.models.saas.totalMonthlyCostInr),
          },
          {
            label: "On-Premise / mo",
            a: formatInr(left.estimate.costComparison.models.onPremise.totalMonthlyCostInr),
            b: formatInr(right.estimate.costComparison.models.onPremise.totalMonthlyCostInr),
          },
          {
            label: "Mixed Plan / mo",
            a: formatInr(left.estimate.mixedPlan.totalMonthlyCostInr),
            b: formatInr(right.estimate.mixedPlan.totalMonthlyCostInr),
          },
          {
            label: "Fixed-Peak Waste",
            a: `${left.estimate.elasticity.overProvisioningWastePct.toFixed(1)}%`,
            b: `${right.estimate.elasticity.overProvisioningWastePct.toFixed(1)}%`,
          },
          {
            label: "SLA Breach Hours (1h lag)",
            a: `${left.estimate.elasticity.slaBreachCount} hrs`,
            b: `${right.estimate.elasticity.slaBreachCount} hrs`,
          },
          {
            label: "On-Prem Break-Even",
            a: left.estimate.breakEven.breakEvenMonth
              ? `Month ${left.estimate.breakEven.breakEvenMonth}`
              : "Never (36m)",
            b: right.estimate.breakEven.breakEvenMonth
              ? `Month ${right.estimate.breakEven.breakEvenMonth}`
              : "Never (36m)",
          },
        ]
      : [];

  return (
    <DashboardShell
      title="Compare Two Scenarios"
      subtitle="Side-by-side comparison of any two scenarios saved in your cloud database."
      headerActions={
        <Link
          href="/"
          className="rounded-xl bg-[#315C48] px-4 py-2 text-[13px] font-semibold text-[#F5F2E9] hover:bg-[#244536]"
        >
          New Scenario
        </Link>
      }
    >
      <div className="space-y-6">
        {loading && (
          <div className="cw-card p-6 text-[14px] text-[#5A6059]">
            Loading saved scenarios...
          </div>
        )}

        {!loading && statusMessage && (
          <div className="cw-card border-[#D98B55]/35 bg-[#F3E5D8]/60 p-6 text-[14px] text-[#292D29]">
            <p>{statusMessage}</p>
            <Link
              href="/"
              className="mt-3 inline-block font-semibold text-[#315C48] underline underline-offset-4"
            >
              Go to CloudWise Advisor
            </Link>
          </div>
        )}

        {!loading && scenarios.length >= 2 && (
          <>
            <section className="cw-card grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
              <label className="block">
                <span className="text-[12px] font-semibold uppercase tracking-wider text-[#315C48]">
                  Scenario A
                </span>
                <select
                  value={leftId}
                  onChange={(e) => setLeftId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#292D29]/15 bg-[#F5F2E9] px-3.5 py-2.5 text-[13.5px] text-[#292D29]"
                >
                  {scenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.id})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[12px] font-semibold uppercase tracking-wider text-[#9C5727]">
                  Scenario B
                </span>
                <select
                  value={rightId}
                  onChange={(e) => setRightId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#292D29]/15 bg-[#F5F2E9] px-3.5 py-2.5 text-[13.5px] text-[#292D29]"
                >
                  {scenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.id})
                    </option>
                  ))}
                </select>
              </label>
            </section>

            {left && right && (
              <section className="cw-card overflow-hidden">
                <div tabIndex={0} role="region" aria-label="Scenario comparison table" className="cw-table-region">
                  <table className="cw-comparison-table text-[13.5px]">
                    <thead>
                      <tr className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5A6059]">
                        <th scope="col" className="px-5 py-3.5">Metric</th>
                        <th scope="col" className="px-5 py-3.5">
                          <Link href={`/scenario/${left.id}`} className="text-[#315C48] hover:underline">
                            {left.name}
                          </Link>
                        </th>
                        <th scope="col" className="px-5 py-3.5">
                          <Link href={`/scenario/${right.id}`} className="text-[#9C5727] hover:underline">
                            {right.name}
                          </Link>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#292D29]/8">
                      {comparisonRows.map((row) => (
                        <tr key={row.label}>
                          <th scope="row" className="px-5 py-3.5 font-semibold text-[#292D29]">
                            {row.label}
                          </th>
                          <td data-label={left.name} className="px-5 py-3.5 tabular-nums text-[#292D29]">
                            {row.a}
                          </td>
                          <td data-label={right.name} className="px-5 py-3.5 tabular-nums text-[#292D29]">
                            {row.b}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </DashboardShell>
  );
}
