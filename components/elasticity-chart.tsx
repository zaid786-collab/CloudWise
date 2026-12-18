"use client";

import React, { useState } from "react";
import type { ElasticitySimulationResult } from "@/lib/elasticity-simulator";

function formatInr(val: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(val);
}

export function ElasticityChart({
  simulation,
}: {
  simulation: ElasticitySimulationResult;
}) {
  const [hoverHour, setHoverHour] = useState<number>(
    simulation.slaBreachHours[0]?.hour ?? 12
  );

  const timeline = simulation.hourlyTimeline;
  const activePoint = timeline[Math.min(hoverHour, 23)];

  const width = 720;
  const height = 240;
  const padL = 40;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxInstances = Math.max(
    2,
    simulation.fixedPeakInstances,
    ...timeline.map((p) => Math.max(p.requiredInstances, p.activeInstances))
  );

  const xFor = (h: number) => padL + (h / 23) * plotW;
  const yFor = (count: number) => padT + plotH - (count / maxInstances) * plotH;

  const barWidth = Math.max(10, plotW / 24 - 4);

  return (
    <section className="cw-card p-5 sm:p-7" aria-labelledby="elasticity-heading">
      <div className="flex flex-col gap-3 border-b border-[#292D29]/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#315C48]">
            24-Hour Elasticity Simulator
          </p>
          <h3
            id="elasticity-heading"
            className="font-editorial mt-1 text-xl font-bold text-[#292D29]"
          >
            Hourly instances vs. fixed peak provisioning
          </h3>
          <p className="mt-1 text-[13px] text-[#5A6059]">
            70% target utilization, min {simulation.minimumInstances} instance,{" "}
            {simulation.scaleUpDelayHours}-hour scale-up delay ({simulation.model.toUpperCase()}
            {simulation.vmTier ? ` · ${simulation.vmTier}` : ""}).
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-[12px]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6E9DF] px-3 py-1 font-medium text-[#315C48]">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#315C48]" />
            Active serving
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F2E9] px-3 py-1 font-medium text-[#5A6059] border border-[#292D29]/12">
            <span className="h-0.5 w-3 bg-[#787E76]" />
            Fixed peak ({simulation.fixedPeakInstances})
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3E5D8] px-3 py-1 font-medium text-[#9C5727]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D98B55]" />
            SLA breach ({simulation.slaBreachCount}h)
          </span>
        </div>
      </div>

      {/* Metrics Summary Strip */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-[#F5F2E9] px-4 py-3 border border-[#292D29]/8">
          <span className="text-[11.5px] font-medium text-[#5A6059]">
            Over-Provisioning Waste (Fixed Peak)
          </span>
          <p className="font-editorial tabular-nums mt-1 text-xl font-bold text-[#292D29]">
            {simulation.overProvisioningWastePct.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl bg-[#E6E9DF]/80 px-4 py-3 border border-[#315C48]/15">
          <span className="text-[11.5px] font-medium text-[#315C48]">
            Monthly Compute Saved by Scaling
          </span>
          <p className="font-editorial tabular-nums mt-1 text-xl font-bold text-[#315C48]">
            {formatInr(simulation.monthlyMoneySavedInr)}
          </p>
        </div>
        <div className="rounded-xl bg-[#F3E5D8]/80 px-4 py-3 border border-[#D98B55]/25">
          <span className="text-[11.5px] font-medium text-[#9C5727]">
            SLA Breach Hours (1h Lag)
          </span>
          <p className="font-editorial tabular-nums mt-1 text-xl font-bold text-[#9C5727]">
            {simulation.slaBreachCount} {simulation.slaBreachCount === 1 ? "hour" : "hours"}
          </p>
        </div>
      </div>

      {/* Interactive Readout */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#E6E9DF]/65 px-4 py-2.5 text-[12.5px] tabular-nums">
        <span className="font-semibold text-[#292D29]">
          Hour {activePoint.hourLabel}
        </span>
        <span className="text-[#5A6059]">
          Traffic: <strong className="text-[#292D29]">{activePoint.trafficRps} req/s</strong>
        </span>
        <span className="text-[#5A6059]">
          Required: <strong className="text-[#292D29]">{activePoint.requiredInstances}</strong>
        </span>
        <span className="text-[#315C48]">
          Active Serving: <strong>{activePoint.activeInstances}</strong> ({activePoint.effectiveCapacityRps} req/s SLA cap)
        </span>
        {activePoint.slaBreach ? (
          <span className="font-semibold text-[#9C5727]">
            Breach (-{activePoint.shortfallRps} req/s)
          </span>
        ) : (
          <span className="font-semibold text-[#315C48]">SLA Met</span>
        )}
      </div>

      {/* SVG Chart */}
      <div className="mt-4">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto w-full overflow-visible"
          role="img"
          aria-label="24-hour elasticity instance count chart"
        >
          {/* Y-axis gridlines */}
          {Array.from({ length: maxInstances + 1 }, (_, i) => i)
            .filter((i) => maxInstances <= 6 || i % Math.ceil(maxInstances / 5) === 0 || i === maxInstances)
            .map((tick) => {
              const y = yFor(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={width - padR}
                    y2={y}
                    stroke="#292D29"
                    strokeOpacity={tick === 0 ? 0.18 : 0.08}
                    strokeDasharray={tick === 0 ? undefined : "3 4"}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#787E76] text-[10.5px] tabular-nums"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

          {/* Fixed Peak Provisioning Reference Line */}
          <line
            x1={padL}
            y1={yFor(simulation.fixedPeakInstances)}
            x2={width - padR}
            y2={yFor(simulation.fixedPeakInstances)}
            stroke="#787E76"
            strokeWidth="1.8"
            strokeDasharray="6 4"
          />

          {/* Bars for Active Serving Instances + Required Outline */}
          {timeline.map((pt) => {
            const cx = xFor(pt.hour);
            const activeY = yFor(pt.activeInstances);
            const activeH = yFor(0) - activeY;
            const reqY = yFor(pt.requiredInstances);
            const reqH = yFor(0) - reqY;
            const isHovered = pt.hour === hoverHour;

            return (
              <g
                key={pt.hour}
                className="cursor-pointer"
                onMouseEnter={() => setHoverHour(pt.hour)}
                onClick={() => setHoverHour(pt.hour)}
              >
                {/* Required demand ghost outline */}
                {pt.requiredInstances > pt.activeInstances && (
                  <rect
                    x={cx - barWidth / 2}
                    y={reqY}
                    width={barWidth}
                    height={reqH}
                    rx="3"
                    fill="#D98B55"
                    fillOpacity="0.18"
                    stroke="#D98B55"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                )}

                {/* Active instances bar */}
                <rect
                  x={cx - barWidth / 2}
                  y={activeY}
                  width={barWidth}
                  height={Math.max(2, activeH)}
                  rx="3"
                  fill={pt.slaBreach ? "#D98B55" : "#315C48"}
                  fillOpacity={isHovered ? 1 : 0.84}
                />

                {/* Hour X labels every 3 hours */}
                {pt.hour % 3 === 0 && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-[#787E76] text-[10.5px] tabular-nums"
                  >
                    {pt.hourLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* SLA Breach Log */}
      {simulation.slaBreachHours.length > 0 && (
        <div className="mt-4 rounded-xl border border-[#D98B55]/30 bg-[#F3E5D8]/55 p-4">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-[#9C5727]">
            SLA Breach Hours Caused by 1-Hour Scale-Up Delay
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {simulation.slaBreachHours.map((b) => (
              <span
                key={b.hour}
                className="rounded-lg bg-[#FBF9F4] px-2.5 py-1 text-[12px] text-[#292D29] border border-[#D98B55]/30 tabular-nums"
              >
                <strong>{b.hourLabel}</strong>: {b.trafficRps} req/s &gt;{" "}
                {b.effectiveCapacityRps} cap ({b.activeInstances}/
                {b.requiredInstances} instances)
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
