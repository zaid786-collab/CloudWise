"use client";

import React from "react";
import type { BreakEvenAnalysis } from "@/lib/bonus-analytics";

function formatLakhsOrInr(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

export function BreakEvenChart({
  analysis,
}: {
  analysis: BreakEvenAnalysis;
}) {
  const width = 640;
  const height = 220;
  const padL = 62;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(
    100_000,
    ...analysis.points.map((p) =>
      Math.max(p.onPremiseCumulativeInr, p.cloudCumulativeInr)
    )
  );

  const xFor = (month: number) =>
    padL + ((month - 1) / Math.max(1, analysis.horizonMonths - 1)) * plotW;
  const yFor = (val: number) => padT + plotH - (val / maxVal) * plotH;

  const onPremPath = analysis.points
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"} ${xFor(p.month).toFixed(1)} ${yFor(p.onPremiseCumulativeInr).toFixed(1)}`
    )
    .join(" ");

  const cloudPath = analysis.points
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"} ${xFor(p.month).toFixed(1)} ${yFor(p.cloudCumulativeInr).toFixed(1)}`
    )
    .join(" ");

  const breakEvenPt = analysis.breakEvenMonth
    ? analysis.points.find((p) => p.month === analysis.breakEvenMonth)
    : null;

  return (
    <section className="cw-card p-5 sm:p-6" aria-labelledby="breakeven-heading">
      <div className="flex flex-col gap-2 border-b border-[#292D29]/10 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
            36-Month CapEx vs. OpEx
          </p>
          <h3 id="breakeven-heading" className="font-editorial mt-1 text-lg font-bold text-[#292D29]">
            Cloud vs. On-Premise Break-Even
          </h3>
        </div>

        <span
          className={`inline-flex self-start rounded-full px-3 py-1 text-[12px] font-semibold ${
            analysis.breakEvenMonth
              ? "bg-[#F3E5D8] text-[#9C5727]"
              : "bg-[#E6E9DF] text-[#315C48]"
          }`}
        >
          {analysis.breakEvenMonth
            ? `Break-even at Month ${analysis.breakEvenMonth}`
            : "Cloud stays cheaper all 36 months"}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-[12px] text-[#5A6059]">
        <span className="inline-flex items-center gap-2">
          <span className="h-0.5 w-4 bg-[#D98B55]" />
          On-Premise (₹2,40,000 + ₹3,000/mo)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-0.5 w-4 bg-[#315C48]" />
          Best Cloud ({formatLakhsOrInr(analysis.monthlyCloudCostInr)}/mo)
        </span>
      </div>

      <div className="mt-4">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto w-full overflow-visible"
          role="img"
          aria-label="36-month cumulative break-even chart"
        >
          {[0, 0.33, 0.66, 1].map((r, idx) => {
            const val = maxVal * r;
            const y = yFor(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#292D29"
                  strokeOpacity={idx === 0 ? 0.16 : 0.08}
                  strokeDasharray={idx === 0 ? undefined : "3 4"}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#787E76] text-[10px] tabular-nums"
                >
                  ₹{Math.round(val / 1000)}k
                </text>
              </g>
            );
          })}

          <path d={onPremPath} fill="none" stroke="#D98B55" strokeWidth="2.2" />
          <path d={cloudPath} fill="none" stroke="#315C48" strokeWidth="2.2" />

          {breakEvenPt && (
            <g>
              <line
                x1={xFor(breakEvenPt.month)}
                y1={padT}
                x2={xFor(breakEvenPt.month)}
                y2={padT + plotH}
                stroke="#9C5727"
                strokeDasharray="3 3"
              />
              <circle
                cx={xFor(breakEvenPt.month)}
                cy={yFor(breakEvenPt.onPremiseCumulativeInr)}
                r="5"
                fill="#FBF9F4"
                stroke="#9C5727"
                strokeWidth="2.5"
              />
            </g>
          )}

          {[1, 6, 12, 18, 24, 30, 36].map((m) => (
            <text
              key={m}
              x={xFor(m)}
              y={height - 8}
              textAnchor="middle"
              className="fill-[#787E76] text-[10.5px] tabular-nums"
            >
              M{m}
            </text>
          ))}
        </svg>
      </div>
    </section>
  );
}
