"use client";

import React from "react";
import Link from "next/link";
import type { FullEstimateResponse } from "@/lib/estimate-service";
import { ElasticityChart } from "./elasticity-chart";
import { BreakEvenChart } from "./breakeven-chart";
import { formatInr } from "@/lib/format";

interface ScenarioReportViewProps {
  estimate: FullEstimateResponse;
  scenarioId?: string;
  shareUrl?: string;
  showPrintButton?: boolean;
}

export function ScenarioReportView({
  estimate,
  scenarioId,
  shareUrl,
  showPrintButton = true,
}: ScenarioReportViewProps) {
  const { costComparison, recommendation, elasticity, mixedPlan, breakEven } =
    estimate;

  const modelRows = [
    costComparison.models.onDemandIaas,
    costComparison.models.reservedIaas,
    costComparison.models.paas,
    costComparison.models.saas,
    costComparison.models.onPremise,
  ];

  return (
    <div className="space-y-7">
      {/* Recommendation Summary Card */}
      <section className="cw-card p-5 sm:p-7" aria-labelledby="rec-heading">
        <div className="flex flex-col gap-4 border-b border-[#292D29]/10 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
              Architecture Recommendation
            </p>
            <h2
              id="rec-heading"
              className="font-editorial mt-1 text-2xl font-bold text-[#292D29]"
            >
              {recommendation.serviceModel} · {recommendation.deploymentModel} Cloud
              {recommendation.iaasPurchasingOption
                ? ` (${recommendation.iaasPurchasingOption})`
                : ""}
            </h2>
            {scenarioId && (
              <p className="mt-1 text-[12.5px] text-[#787E76]">
                Scenario ID:{" "}
                <code className="rounded bg-[#E6E9DF] px-1.5 py-0.5 text-[#292D29]">
                  {scenarioId}
                </code>
                {shareUrl && (
                  <>
                    {" · "}
                    <Link
                      href={shareUrl}
                      className="font-medium text-[#315C48] underline underline-offset-4"
                    >
                      {shareUrl}
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Link
              href="/how-we-decide"
              className="rounded-xl border border-[#292D29]/15 bg-[#F5F2E9] px-3.5 py-2 text-[12.5px] font-semibold text-[#292D29] hover:bg-[#E6E9DF]"
            >
              How We Decide
            </Link>
            {showPrintButton && (
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl border border-[#315C48]/25 bg-[#E6E9DF] px-3.5 py-2 text-[12.5px] font-semibold text-[#315C48] hover:bg-[#DCE1D4]"
              >
                Export PDF
              </button>
            )}
          </div>
        </div>

        <ul className="mt-4 space-y-2 text-[13.5px] leading-relaxed text-[#292D29]">
          {recommendation.reasons.map((reason, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#315C48]" />
              <span>{reason}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap gap-3 text-[12px] text-[#5A6059]">
          <span className="rounded-full bg-[#E6E9DF] px-3 py-1 font-medium text-[#315C48]">
            Peak: {recommendation.metrics.peakRps} req/s
          </span>
          <span className="rounded-full bg-[#F5F2E9] px-3 py-1 font-medium border border-[#292D29]/10">
            24h Avg: {recommendation.metrics.avgRps} req/s
          </span>
          <span className="rounded-full bg-[#F3E5D8] px-3 py-1 font-medium text-[#9C5727]">
            Burst Ratio: {recommendation.metrics.burstRatio}x
          </span>
        </div>
      </section>

      {/* 5-Model Cost Comparison Table (Compute, Storage, Transfer separate) */}
      <section className="cw-card overflow-hidden" aria-labelledby="abes-cost-heading">
        <div className="border-b border-[#292D29]/10 px-5 py-5 sm:px-7">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
            ABES Cloud Rate Card (30-Day / 720-Hour Month)
          </p>
          <h3
            id="abes-cost-heading"
            className="font-editorial mt-1 text-xl font-bold text-[#292D29]"
          >
            Monthly Cost Breakdown by Model
          </h3>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="abes-cost-heading"
          className="cw-table-region px-0 pb-2 sm:px-2"
        >
          <table className="cw-comparison-table text-[13.5px]">
            <thead>
              <tr className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5A6059]">
                <th scope="col" className="px-5 py-3.5">Model</th>
                <th scope="col" className="px-4 py-3.5">Sizing / Basis</th>
                <th scope="col" className="px-4 py-3.5 text-right">Compute</th>
                <th scope="col" className="px-4 py-3.5 text-right">Storage</th>
                <th scope="col" className="px-4 py-3.5 text-right">Data Transfer</th>
                <th scope="col" className="px-4 py-3.5 text-right">Seat / CapEx+OpEx</th>
                <th scope="col" className="px-5 py-3.5 text-right">Monthly Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#292D29]/8">
              {modelRows.map((row) => {
                const isLowest =
                  row.totalMonthlyCostInr === costComparison.lowestMonthlyCostInr;
                return (
                  <tr key={row.model}>
                    <th scope="row" className="px-5 py-4 font-semibold text-[#292D29]">
                      <div className="flex items-center gap-2">
                        <span>{row.label}</span>
                        {isLowest && (
                          <span className="rounded-full bg-[#E6E9DF] px-2 py-0.5 text-[10.5px] font-semibold text-[#315C48]">
                            Lowest
                          </span>
                        )}
                      </div>
                    </th>
                    <td data-label="Sizing / Basis" className="px-4 py-4 text-[12.5px] text-[#5A6059]">
                      {row.details.elasticDailyInstanceHours !== undefined
                        ? `Elastic 24h curve (peak ${row.instanceCount}× ${row.vmTierUsed ?? "PaaS"})`
                        : row.instanceCount !== null
                          ? `${row.instanceCount}× ${row.vmTierUsed ?? "PaaS"} (${row.billedHours}h)`
                          : row.model === "saas"
                            ? `${costComparison.workload.users} users × ₹150`
                            : "₹2,40,000 / 36m + ₹3k/mo"}
                    </td>
                    <td data-label="Compute" className="px-4 py-4 text-right tabular-nums">
                      {row.applicableComponents.compute
                        ? formatInr(row.computeCostInr)
                        : "N/A"}
                    </td>
                    <td data-label="Storage" className="px-4 py-4 text-right tabular-nums">
                      {row.applicableComponents.storage
                        ? formatInr(row.storageCostInr)
                        : "N/A"}
                    </td>
                    <td data-label="Data Transfer" className="px-4 py-4 text-right tabular-nums">
                      {row.applicableComponents.dataTransfer
                        ? formatInr(row.dataTransferCostInr)
                        : "N/A"}
                    </td>
                    <td data-label="Seat / CapEx+OpEx" className="px-4 py-4 text-right tabular-nums">
                      {row.otherMonthlyCostInr > 0
                        ? formatInr(row.otherMonthlyCostInr)
                        : "—"}
                    </td>
                    <td data-label="Monthly Total" className="px-5 py-4 text-right tabular-nums font-bold text-[#292D29]">
                      {formatInr(row.totalMonthlyCostInr)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 24-Hour Elasticity Simulator */}
      <ElasticityChart simulation={elasticity} />

      {/* Bonus Features Row: Mixed Plan + Break-Even Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="cw-card flex flex-col justify-between p-5 sm:p-6 xl:col-span-5">
          <div>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
              Bonus · Automated Mixed Plan
            </p>
            <h3 className="font-editorial mt-1 text-lg font-bold text-[#292D29]">
              Reserved Base + On-Demand Peaks
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#5A6059]">
              Automatically evaluated all combinations of Reserved base instances (0..
              {mixedPlan.maxInstancesNeeded}) with hourly On-Demand burst capacity.
            </p>

            <dl className="mt-4 space-y-2 rounded-xl bg-[#F5F2E9] p-4 text-[13px] tabular-nums border border-[#292D29]/8">
              <div className="flex justify-between">
                <dt className="text-[#5A6059]">Optimal VM tier</dt>
                <dd className="font-semibold capitalize text-[#292D29]">
                  {mixedPlan.vmTier} (₹{mixedPlan.hourlyRatePerInstanceInr}/hr)
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5A6059]">Reserved base instances</dt>
                <dd className="font-semibold text-[#315C48]">
                  {mixedPlan.reservedInstances} of {mixedPlan.maxInstancesNeeded}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5A6059]">Reserved compute (720h, -40%)</dt>
                <dd className="font-medium text-[#292D29]">
                  {formatInr(mixedPlan.reservedComputeCostInr)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5A6059]">On-Demand peak burst</dt>
                <dd className="font-medium text-[#292D29]">
                  {formatInr(mixedPlan.onDemandBurstComputeCostInr)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5A6059]">Storage + Transfer</dt>
                <dd className="font-medium text-[#292D29]">
                  {formatInr(mixedPlan.storageCostInr + mixedPlan.dataTransferCostInr)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#292D29]/10 pt-2">
                <dt className="font-semibold text-[#292D29]">Mixed Plan Monthly Total</dt>
                <dd className="font-editorial text-base font-bold text-[#315C48]">
                  {formatInr(mixedPlan.totalMonthlyCostInr)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-4 space-y-1.5 rounded-xl bg-[#E6E9DF]/80 px-3.5 py-2.5 text-[12.5px] text-[#315C48] tabular-nums">
            <p>
              vs. All-On-Demand ({formatInr(mixedPlan.allOnDemandElasticCostInr)}):{" "}
              <strong>
                {mixedPlan.savingsVsAllOnDemandInr > 0
                  ? `Saves ${formatInr(mixedPlan.savingsVsAllOnDemandInr)}/mo`
                  : "₹0 (All-On-Demand already optimal)"}
              </strong>
            </p>
            <p>
              vs. All-Reserved ({formatInr(mixedPlan.allReservedCostInr)}):{" "}
              <strong>
                {mixedPlan.savingsVsAllReservedInr > 0
                  ? `Saves ${formatInr(mixedPlan.savingsVsAllReservedInr)}/mo`
                  : "₹0 (All-Reserved already optimal)"}
              </strong>
            </p>
          </div>
        </section>

        <div className="xl:col-span-7">
          <BreakEvenChart analysis={breakEven} />
        </div>
      </div>

      {/* Workload Inputs & Rate-Card Assumptions (included in PDF export) */}
      <section className="cw-card p-5 sm:p-6" aria-label="Workload inputs and calculation assumptions">
        <h3 className="font-editorial text-base font-bold text-[#292D29]">
          Scenario Inputs &amp; ABES Rate-Card Assumptions
        </h3>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[12.5px] text-[#5A6059] tabular-nums">
          <span>
            Scenario: <strong className="text-[#292D29]">{costComparison.workload.name}</strong>
          </span>
          <span>
            Users: <strong className="text-[#292D29]">{costComparison.workload.users}</strong>
          </span>
          <span>
            Storage: <strong className="text-[#292D29]">{costComparison.workload.storageGb} GB</strong>
          </span>
          <span>
            Data Transfer Out: <strong className="text-[#292D29]">{costComparison.workload.dataTransferGb} GB/mo</strong>
          </span>
          <span>
            Billing Month: <strong className="text-[#292D29]">30 days (720 hours)</strong>
          </span>
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[12px] text-[#5A6059]">
          <li>Target utilisation: 70% per instance; minimum 1 instance at every hour; 1-hour scale-up delay.</li>
          <li>{costComparison.models.saas.assumptions[1]}</li>
          <li>{costComparison.models.onPremise.assumptions[0]}</li>
          {costComparison.models.onPremise.assumptions[2] && (
            <li className="text-[#9C5727] font-medium">
              {costComparison.models.onPremise.assumptions[2]}
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
