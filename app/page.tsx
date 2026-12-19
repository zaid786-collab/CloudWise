"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard-shell";
import { ScenarioReportView } from "@/components/scenario-report-view";
import { buildFullEstimate, type FullEstimateResponse } from "@/lib/estimate-service";
import {
  WORKLOAD_TEMPLATES,
  type WorkloadScenarioFormInput,
} from "@/lib/workload-templates";
import type { VmSelectionMode } from "@/lib/types";

export default function CloudWiseAdvisorPage() {
  const [form, setForm] = useState<WorkloadScenarioFormInput>(
    WORKLOAD_TEMPLATES[0].workload
  );
  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    WORKLOAD_TEMPLATES[0].id
  );
  const [curveText, setCurveText] = useState<string>(
    WORKLOAD_TEMPLATES[0].workload.trafficCurve24h.join(", ")
  );
  const [showHourlyGrid, setShowHourlyGrid] = useState(false);
  const [nlText, setNlText] = useState("");
  const [parsingNl, setParsingNl] = useState(false);
  const [nlNote, setNlNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{
    ok: boolean;
    text: string;
    shareUrl?: string;
  } | null>(null);

  const applyTemplate = (templateId: string) => {
    const tpl = WORKLOAD_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setActiveTemplateId(tpl.id);
    setForm({ ...tpl.workload });
    setCurveText(tpl.workload.trafficCurve24h.join(", "));
    setNlNote(null);
    setErrorMsg(null);
    setSaveNotice(null);
  };

  const handleHourChange = (hourIdx: number, raw: string) => {
    const parsed = Number(raw);
    const nextCurve = [...form.trafficCurve24h];
    nextCurve[hourIdx] = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    setForm((prev) => ({ ...prev, trafficCurve24h: nextCurve }));
    setCurveText(nextCurve.join(", "));
  };

  const parseCurveInput = (raw: string): number[] | null => {
    const parts = raw
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);

    if (parts.length === 24 && parts.every((n) => Number.isFinite(n) && n >= 0)) {
      return parts;
    }
    return null;
  };

  const handleCurveTextBlur = () => {
    const parsed = parseCurveInput(curveText);
    if (parsed) {
      setForm((prev) => ({ ...prev, trafficCurve24h: parsed }));
      setErrorMsg(null);
    } else {
      setErrorMsg(
        "24-hour traffic curve must contain exactly 24 numbers (>= 0)."
      );
    }
  };

  const estimate: FullEstimateResponse | null = useMemo(() => {
    try {
      return buildFullEstimate({
        ...form,
        requestsPerSecond: Math.max(...form.trafficCurve24h),
      });
    } catch {
      return null;
    }
  }, [form]);

  const handleAutoFill = async () => {
    if (nlText.trim().length < 5) {
      setErrorMsg("Enter a short workload description (at least 5 characters).");
      return;
    }
    setParsingNl(true);
    setNlNote(null);
    setErrorMsg(null);
    setSaveNotice(null);
    try {
      const res = await fetch("/api/parse-workload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: nlText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not parse workload description.");
        return;
      }
      setActiveTemplateId("");
      setForm(data.workload);
      setCurveText(data.workload.trafficCurve24h.join(", "));
      setNlNote(
        `Auto-filled (${data.source === "huggingface" ? "Hugging Face AI" : "offline parser"}): ${(data.notes as string[]).join(" ")}`
      );
    } catch {
      setErrorMsg("Network error while parsing description.");
    } finally {
      setParsingNl(false);
    }
  };

  const handleSave = async () => {
    const validCurve = parseCurveInput(curveText);
    if (!validCurve) {
      setErrorMsg("24-hour traffic curve must contain exactly 24 numbers (>= 0) before saving.");
      return;
    }

    setSaving(true);
    setSaveNotice(null);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          trafficCurve24h: validCurve,
          requestsPerSecond: Math.max(...validCurve),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setSaveNotice({
          ok: false,
          text: data.error || "Could not save scenario.",
        });
        return;
      }

      setSaveNotice({
        ok: true,
        text: `Saved "${data.scenario.name}".`,
        shareUrl: data.shareUrl,
      });
    } catch {
      setErrorMsg("Network error while saving scenario.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      title="Service-Model & Cost Advisor"
      subtitle="Enter your workload to get a cloud recommendation, 5-model ABES cost comparison, and 24-hour elasticity simulation."
      headerActions={
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !estimate}
          className="rounded-xl bg-[#315C48] px-4 py-2 text-[13px] font-semibold text-[#F5F2E9] hover:bg-[#244536] disabled:opacity-50 print:hidden"
        >
          {saving ? "Saving..." : "Save Scenario"}
        </button>
      }
    >
      <div className="space-y-6">
        {saveNotice && (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[13px] ${
              saveNotice.ok
                ? "border-[#315C48]/30 bg-[#E6E9DF] text-[#292D29]"
                : "border-[#D98B55]/40 bg-[#F3E5D8] text-[#9C5727]"
            }`}
          >
            <span>{saveNotice.text}</span>
            {saveNotice.shareUrl && (
              <Link
                href={saveNotice.shareUrl}
                className="font-semibold text-[#315C48] underline underline-offset-4"
              >
                Open {saveNotice.shareUrl}
              </Link>
            )}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#D98B55]/45 bg-[#F3E5D8] px-4 py-3 text-[13px] font-medium text-[#9C5727]"
          >
            {errorMsg}
          </div>
        )}

        {/* Simple Workload Form */}
        <section className="cw-card p-5 sm:p-6 print:hidden" aria-label="Workload form">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#292D29]/10 pb-4">
            <h2 className="font-editorial text-lg font-bold text-[#292D29]">
              Workload Inputs
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {WORKLOAD_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                    activeTemplateId === tpl.id
                      ? "bg-[#315C48] text-[#F5F2E9]"
                      : "bg-[#E6E9DF] text-[#292D29] hover:bg-[#DCE1D4]"
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              aria-label="Describe workload in plain English"
              value={nlText}
              onChange={(e) => setNlText(e.target.value)}
              placeholder="Optional AI auto-fill: e.g. Food delivery for 1200 users peaking at 350 req/s, 300 GB storage..."
              className="flex-1 rounded-lg border border-[#292D29]/12 bg-[#F5F2E9] px-3 py-1.5 text-[12.5px] text-[#292D29]"
            />
            <button
              type="button"
              onClick={handleAutoFill}
              disabled={parsingNl}
              className="rounded-lg bg-[#E6E9DF] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#315C48] hover:bg-[#DCE1D4] disabled:opacity-50"
            >
              {parsingNl ? "Filling..." : "Auto-Fill"}
            </button>
          </div>
          {nlNote && (
            <p className="mt-2 text-[12px] text-[#315C48]">{nlNote}</p>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block sm:col-span-2 lg:col-span-1">
              <span className="text-[12px] font-medium text-[#5A6059]">Scenario Name</span>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#292D29]/15 bg-[#F5F2E9] px-3 py-2 text-[13px]"
              />
            </label>

            <label className="block">
              <span className="text-[12px] font-medium text-[#5A6059]">Users</span>
              <input
                type="number"
                min={0}
                value={form.users}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    users: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#292D29]/15 bg-[#F5F2E9] px-3 py-2 text-[13px] tabular-nums"
              />
            </label>

            <label className="block">
              <span className="text-[12px] font-medium text-[#5A6059]">Storage (GB)</span>
              <input
                type="number"
                min={0}
                value={form.storageGb}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    storageGb: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#292D29]/15 bg-[#F5F2E9] px-3 py-2 text-[13px] tabular-nums"
              />
            </label>

            <label className="block">
              <span className="text-[12px] font-medium text-[#5A6059]">Data Out (GB/mo)</span>
              <input
                type="number"
                min={0}
                value={form.dataTransferGb}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    dataTransferGb: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#292D29]/15 bg-[#F5F2E9] px-3 py-2 text-[13px] tabular-nums"
              />
            </label>

            <label className="block">
              <span className="text-[12px] font-medium text-[#5A6059]">IaaS VM Size</span>
              <select
                value={form.vmTier ?? "auto"}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    vmTier: e.target.value as VmSelectionMode,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[#292D29]/15 bg-[#F5F2E9] px-3 py-2 text-[13px]"
              >
                <option value="auto">Auto (Cheapest)</option>
                <option value="small">Small (₹4/hr · 100 rps)</option>
                <option value="medium">Medium (₹8/hr · 200 rps)</option>
                <option value="large">Large (₹16/hr · 400 rps)</option>
              </select>
            </label>
          </div>

          {/* Flags */}
          <div className="mt-4 flex flex-wrap gap-4 text-[13px]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.osControlNeeded}
                onChange={(e) =>
                  setForm((p) => ({ ...p, osControlNeeded: e.target.checked }))
                }
                className="h-4 w-4 accent-[#315C48]"
              />
              OS-level control needed
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.dataMustStayOnCampus}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    dataMustStayOnCampus: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#315C48]"
              />
              Data must stay on campus
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.isOffTheShelfApp)}
                onChange={(e) =>
                  setForm((p) => ({ ...p, isOffTheShelfApp: e.target.checked }))
                }
                className="h-4 w-4 accent-[#315C48]"
              />
              Turnkey SaaS fit
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.isSharedAcrossInstitutions)}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    isSharedAcrossInstitutions: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#315C48]"
              />
              Shared across colleges
            </label>
          </div>

          {/* 24-Hour Curve */}
          <div className="mt-4 border-t border-[#292D29]/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-[#5A6059]">
                24-Hour Traffic Curve (req/s, 24 values) · Peak{" "}
                <strong className="text-[#292D29]">{Math.max(...form.trafficCurve24h)}</strong>{" "}
                req/s
              </span>
              <button
                type="button"
                onClick={() => setShowHourlyGrid((v) => !v)}
                className="text-[12px] font-semibold text-[#315C48] hover:underline"
              >
                {showHourlyGrid ? "Hide hourly boxes" : "Edit individual hours"}
              </button>
            </div>

            <input
              type="text"
              aria-label="24-hour traffic curve values"
              value={curveText}
              onChange={(e) => setCurveText(e.target.value)}
              onBlur={handleCurveTextBlur}
              className="mt-1.5 w-full rounded-lg border border-[#292D29]/15 bg-[#F5F2E9] px-3 py-2 font-mono text-[12px]"
            />

            {showHourlyGrid && (
              <div className="mt-3 grid grid-cols-6 gap-2 sm:grid-cols-12">
                {form.trafficCurve24h.map((val, idx) => (
                  <label key={idx} className="block">
                    <span className="block text-[10px] text-[#787E76] tabular-nums">
                      {String(idx).padStart(2, "0")}h
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={val}
                      onChange={(e) => handleHourChange(idx, e.target.value)}
                      className="mt-0.5 w-full rounded border border-[#292D29]/15 bg-[#F5F2E9] px-1.5 py-1 text-[11.5px] tabular-nums"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </section>

        {estimate && <ScenarioReportView estimate={estimate} />}
      </div>
    </DashboardShell>
  );
}
