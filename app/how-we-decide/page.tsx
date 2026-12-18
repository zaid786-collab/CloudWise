import React from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard-shell";
import { ABES_RATE_CARD } from "@/lib/config";
import { RECOMMENDATION_RULES } from "@/lib/recommender";

export default function HowWeDecidePage() {
  const serviceRules = RECOMMENDATION_RULES.filter(
    (r) => r.dimension === "Service Model"
  );
  const deploymentRules = RECOMMENDATION_RULES.filter(
    (r) => r.dimension === "Deployment Model"
  );

  return (
    <DashboardShell
      title="How CloudWise Decides"
      subtitle="Exact service-model, deployment-model, and ABES elasticity rules."
      headerActions={
        <Link
          href="/"
          className="rounded-xl bg-[#315C48] px-4 py-2 text-[13px] font-semibold text-[#F5F2E9] hover:bg-[#244536]"
        >
          Back to Advisor
        </Link>
      }
    >
      <div className="space-y-7">
        {/* System Parameters */}
        <section className="cw-card p-5 sm:p-7" aria-labelledby="sys-params-heading">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
            Shared System Parameters (lib/config.ts)
          </p>
          <h2 id="sys-params-heading" className="font-editorial mt-1 text-xl font-bold text-[#292D29]">
            Elasticity &amp; Billing Constants
          </h2>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-[#F5F2E9] p-4 border border-[#292D29]/8">
              <span className="text-[12px] text-[#5A6059]">Target Utilisation</span>
              <p className="font-editorial tabular-nums mt-1 text-2xl font-bold text-[#315C48]">
                {Math.round(ABES_RATE_CARD.targetUtilization * 100)}%
              </p>
              <span className="text-[11.5px] text-[#787E76]">per instance</span>
            </div>
            <div className="rounded-xl bg-[#F5F2E9] p-4 border border-[#292D29]/8">
              <span className="text-[12px] text-[#5A6059]">Minimum Instances</span>
              <p className="font-editorial tabular-nums mt-1 text-2xl font-bold text-[#292D29]">
                {ABES_RATE_CARD.minimumInstances}
              </p>
              <span className="text-[11.5px] text-[#787E76]">at every hour</span>
            </div>
            <div className="rounded-xl bg-[#F5F2E9] p-4 border border-[#292D29]/8">
              <span className="text-[12px] text-[#5A6059]">Scale-Up Delay</span>
              <p className="font-editorial tabular-nums mt-1 text-2xl font-bold text-[#9C5727]">
                {ABES_RATE_CARD.scaleUpDelayHours} hour
              </p>
              <span className="text-[11.5px] text-[#787E76]">serves from next hour</span>
            </div>
            <div className="rounded-xl bg-[#F5F2E9] p-4 border border-[#292D29]/8">
              <span className="text-[12px] text-[#5A6059]">Billing Month</span>
              <p className="font-editorial tabular-nums mt-1 text-2xl font-bold text-[#292D29]">
                {ABES_RATE_CARD.hoursPerMonth} hrs
              </p>
              <span className="text-[11.5px] text-[#787E76]">{ABES_RATE_CARD.daysPerMonth}-day month</span>
            </div>
          </div>

          <p className="mt-4 rounded-xl bg-[#E6E9DF]/80 px-4 py-3 text-[13px] text-[#292D29]">
            <strong>Hourly sizing formula:</strong>{" "}
            <code className="font-mono text-[12.5px]">
              instances = Math.max(1, Math.ceil(rps / (instanceCapacity * 0.70)))
            </code>
          </p>
        </section>

        {/* ABES Cloud Rate Card */}
        <section className="cw-card overflow-hidden" aria-labelledby="rate-card-heading">
          <div className="border-b border-[#292D29]/10 px-5 py-4 sm:px-7">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
              Fictional Provider Pricing
            </p>
            <h2 id="rate-card-heading" className="font-editorial mt-1 text-xl font-bold text-[#292D29]">
              ABES Cloud Rate Card
            </h2>
          </div>
          <div tabIndex={0} role="region" aria-labelledby="rate-card-heading" className="cw-table-region">
            <table className="cw-comparison-table text-[13.5px]">
              <thead>
                <tr className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5A6059]">
                  <th scope="col" className="px-5 py-3">Option</th>
                  <th scope="col" className="px-4 py-3">Price</th>
                  <th scope="col" className="px-5 py-3">Capacity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292D29]/8">
                <tr>
                  <th scope="row" className="px-5 py-3 font-medium">IaaS VM Small (2 vCPU, 4 GB)</th>
                  <td data-label="Price" className="px-4 py-3 tabular-nums">₹{ABES_RATE_CARD.iaas.vms.small.hourlyRateInr}/hour</td>
                  <td data-label="Capacity" className="px-5 py-3 tabular-nums">{ABES_RATE_CARD.iaas.vms.small.capacityRps} req/s</td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-medium">IaaS VM Medium (4 vCPU, 8 GB)</th>
                  <td data-label="Price" className="px-4 py-3 tabular-nums">₹{ABES_RATE_CARD.iaas.vms.medium.hourlyRateInr}/hour</td>
                  <td data-label="Capacity" className="px-5 py-3 tabular-nums">{ABES_RATE_CARD.iaas.vms.medium.capacityRps} req/s</td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-medium">IaaS VM Large (8 vCPU, 16 GB)</th>
                  <td data-label="Price" className="px-4 py-3 tabular-nums">₹{ABES_RATE_CARD.iaas.vms.large.hourlyRateInr}/hour</td>
                  <td data-label="Capacity" className="px-5 py-3 tabular-nums">{ABES_RATE_CARD.iaas.vms.large.capacityRps} req/s</td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-medium">Reserved IaaS (any size)</th>
                  <td data-label="Price" className="px-4 py-3">{Math.round(ABES_RATE_CARD.iaas.reservedDiscountRate * 100)}% off, billed {ABES_RATE_CARD.iaas.reservedBillingHours} hrs/mo</td>
                  <td data-label="Capacity" className="px-5 py-3">Same as on-demand</td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-medium">PaaS app instance</th>
                  <td data-label="Price" className="px-4 py-3 tabular-nums">₹{ABES_RATE_CARD.paas.hourlyRateInr}/hour</td>
                  <td data-label="Capacity" className="px-5 py-3 tabular-nums">{ABES_RATE_CARD.paas.capacityRps} req/s</td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-medium">SaaS subscription</th>
                  <td data-label="Price" className="px-4 py-3 tabular-nums">₹{ABES_RATE_CARD.saas.monthlyRatePerUserInr}/user/month</td>
                  <td data-label="Capacity" className="px-5 py-3">Unlimited</td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-medium">On-premise server (= VM Large)</th>
                  <td data-label="Price" className="px-4 py-3 tabular-nums">₹2,40,000 / 36 mos + ₹3,000/mo</td>
                  <td data-label="Capacity" className="px-5 py-3 tabular-nums">{ABES_RATE_CARD.onPremise.capacityRps} req/s</td>
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-medium">Storage &amp; Data transfer out</th>
                  <td data-label="Price" className="px-4 py-3 tabular-nums">₹{ABES_RATE_CARD.storage.monthlyRatePerGbInr}/GB-mo · ₹{ABES_RATE_CARD.dataTransfer.ratePerGbInr}/GB</td>
                  <td data-label="Capacity" className="px-5 py-3">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Service Model Rules */}
        <section className="cw-card p-5 sm:p-7" aria-labelledby="service-rules-heading">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
            Dimension 1 · Service Model
          </p>
          <h2 id="service-rules-heading" className="font-editorial mt-1 text-xl font-bold text-[#292D29]">
            IaaS vs. PaaS vs. SaaS Rules
          </h2>

          <div className="mt-4 space-y-3">
            {serviceRules.map((rule) => (
              <article
                key={rule.id}
                className="rounded-2xl border border-[#292D29]/10 bg-[#F5F2E9]/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold text-[#5A6059]">
                    Rule {rule.id}
                  </span>
                  <span className="rounded-full bg-[#315C48] px-3 py-0.5 text-[12px] font-semibold text-[#F5F2E9]">
                    Recommends {rule.outcome}
                  </span>
                </div>
                <p className="mt-2 text-[14px] font-semibold text-[#292D29]">
                  If {rule.condition}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[#5A6059]">
                  {rule.rationale}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Deployment Model Rules */}
        <section className="cw-card p-5 sm:p-7" aria-labelledby="deployment-rules-heading">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
            Dimension 2 · Deployment Model
          </p>
          <h2 id="deployment-rules-heading" className="font-editorial mt-1 text-xl font-bold text-[#292D29]">
            Public vs. Private vs. Hybrid vs. Community Rules
          </h2>

          <div className="mt-4 space-y-3">
            {deploymentRules.map((rule) => (
              <article
                key={rule.id}
                className="rounded-2xl border border-[#292D29]/10 bg-[#F5F2E9]/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold text-[#5A6059]">
                    Rule {rule.id}
                  </span>
                  <span className="rounded-full bg-[#F3E5D8] px-3 py-0.5 text-[12px] font-semibold text-[#9C5727]">
                    Recommends {rule.outcome}
                  </span>
                </div>
                <p className="mt-2 text-[14px] font-semibold text-[#292D29]">
                  If {rule.condition}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[#5A6059]">
                  {rule.rationale}
                </p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
