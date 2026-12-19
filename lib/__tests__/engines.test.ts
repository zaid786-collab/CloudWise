import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { recommendArchitecture } from "../recommender";
import { simulateElasticity } from "../elasticity-simulator";
import { calculateBreakEven, optimizeMixedPlan } from "../bonus-analytics";
import { WorkloadValidationError } from "../cost-calculator";
import { buildFullEstimate } from "../estimate-service";
import { parseWorkloadDescriptionDeterministic } from "../nl-workload-parser";
import { WORKLOAD_TEMPLATES } from "../workload-templates";

describe("Recommendation Engine", () => {
  it("recommends IaaS + Hybrid for OS-controlled bursty campus ERP workload", () => {
    const erp = WORKLOAD_TEMPLATES.find((t) => t.id === "college-erp")!;
    const rec = recommendArchitecture(erp.workload);

    assert.equal(rec.serviceModel, "IaaS");
    assert.equal(rec.deploymentModel, "Hybrid");
    assert.ok(rec.matchedRuleIds.includes("S1"));
    assert.ok(rec.matchedRuleIds.includes("D2"));
    assert.ok(rec.reasons.length >= 2);
  });

  it("recommends PaaS + Public for Food Delivery without OS control or campus residency", () => {
    const food = WORKLOAD_TEMPLATES.find((t) => t.id === "food-delivery")!;
    const rec = recommendArchitecture(food.workload);

    assert.equal(rec.serviceModel, "PaaS");
    assert.equal(rec.deploymentModel, "Public");
  });

  it("recommends SaaS + Public for turnkey off-the-shelf workspace", () => {
    const saas = WORKLOAD_TEMPLATES.find((t) => t.id === "turnkey-saas")!;
    const rec = recommendArchitecture(saas.workload);

    assert.equal(rec.serviceModel, "SaaS");
    assert.equal(rec.deploymentModel, "Public");
  });

  it("recommends Community when shared across institutions", () => {
    const grid = WORKLOAD_TEMPLATES.find((t) => t.id === "inter-college-grid")!;
    const rec = recommendArchitecture(grid.workload);

    assert.equal(rec.serviceModel, "PaaS");
    assert.equal(rec.deploymentModel, "Community");
  });

  it("recommends Private when data must stay on campus with steady traffic", () => {
    const steadyCurve = new Array(24).fill(120);
    const rec = recommendArchitecture({
      users: 300,
      trafficCurve24h: steadyCurve,
      storageGb: 400,
      dataTransferGb: 50,
      osControlNeeded: true,
      dataMustStayOnCampus: true,
    });

    assert.equal(rec.serviceModel, "IaaS");
    assert.equal(rec.deploymentModel, "Private");
  });
});

describe("24-Hour Elasticity Simulator", () => {
  it("models 1-hour scale-up delay, SLA breach hours, and over-provisioning waste", () => {
    // 2 hours at 40 req/s (1 Small VM), then sudden spike to 200 req/s (needs 3 Small VMs)
    const curve = [
      40, 40, 200, 200, 200, 40, 40, 40, 40, 40, 40, 40,
      40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40,
    ];
    const sim = simulateElasticity({
      trafficCurve24h: curve,
      model: "iaas",
      vmTier: "small",
    });

    assert.equal(sim.fixedPeakInstances, 3);
    assert.equal(sim.minimumInstances, 1);
    assert.equal(sim.scaleUpDelayHours, 1);

    // Hour 2 spikes to 200 req/s, but only 1 VM (70 req/s effective) is active due to 1h lag -> SLA breach!
    assert.equal(sim.hourlyTimeline[2].activeInstances, 1);
    assert.equal(sim.hourlyTimeline[2].requiredInstances, 3);
    assert.equal(sim.hourlyTimeline[2].slaBreach, true);
    assert.equal(sim.hourlyTimeline[2].shortfallRps, 130);

    // Hour 3 catches up to 3 active instances -> no breach
    assert.equal(sim.hourlyTimeline[3].activeInstances, 3);
    assert.equal(sim.hourlyTimeline[3].slaBreach, false);

    // Hour 5 drops back to 40 req/s -> immediate scale-down to 1 instance
    assert.equal(sim.hourlyTimeline[5].activeInstances, 1);

    assert.equal(sim.slaBreachCount, 1);
    assert.ok(sim.overProvisioningWastePct > 50);
    assert.ok(sim.monthlyMoneySavedInr > 0);
  });

  it("maintains at least 1 instance at every hour when traffic is 0", () => {
    const zeroCurve = new Array(24).fill(0);
    const sim = simulateElasticity({
      trafficCurve24h: zeroCurve,
      model: "paas",
    });

    assert.equal(sim.fixedPeakInstances, 1);
    assert.equal(sim.slaBreachCount, 0);
    assert.equal(sim.totalElasticActiveInstanceHours, 24);
    assert.equal(sim.overProvisioningWastePct, 0);
  });
});

describe("Bonus Features: Break-Even & Mixed Plan", () => {
  it("computes the break-even month where On-Premise becomes cheaper than Cloud", () => {
    // Cloud @ ₹15,000/mo vs On-Prem ₹2,40,000 + ₹3,000/mo -> 240,000 / 12,000 = month 20
    const analysis = calculateBreakEven(15_000, 36);
    assert.equal(analysis.breakEvenMonth, 20);
    assert.equal(analysis.points.length, 36);
  });

  it("returns null break-even within 36 months when Cloud costs <= ₹3,000/mo", () => {
    const analysis = calculateBreakEven(2_500, 36);
    assert.equal(analysis.breakEvenMonth, null);
  });

  it("optimizes Mixed Plan (Reserved base + On-Demand peak) below or equal to pure alternatives", () => {
    const erp = WORKLOAD_TEMPLATES.find((t) => t.id === "college-erp")!;
    const mixed = optimizeMixedPlan({
      trafficCurve24h: erp.workload.trafficCurve24h,
      storageGb: erp.workload.storageGb,
      dataTransferGb: erp.workload.dataTransferGb,
      vmTier: "small",
    });

    assert.ok(mixed.reservedInstances >= 0);
    assert.ok(mixed.totalMonthlyCostInr <= mixed.allReservedCostInr);
    assert.ok(mixed.totalMonthlyCostInr <= mixed.allOnDemandElasticCostInr);
    assert.ok(mixed.savingsVsAllOnDemandInr >= 0);
    assert.ok(mixed.savingsVsAllReservedInr >= 0);
  });
});

describe("Optional AI Natural-Language Parser (Deterministic Fallback)", () => {
  it("extracts users, peak RPS, storage, transfer, and policy flags from plain English", () => {
    const parsed = parseWorkloadDescriptionDeterministic(
      "Food delivery app for 1500 users at 350 req/s with 400 GB storage and 250 GB transfer, no OS control, stay on campus"
    );

    assert.equal(parsed.source, "deterministic");
    assert.equal(parsed.workload.users, 1500);
    assert.equal(Math.max(...parsed.workload.trafficCurve24h), 350);
    assert.equal(parsed.workload.storageGb, 400);
    assert.equal(parsed.workload.dataTransferGb, 250);
    assert.equal(parsed.workload.osControlNeeded, false);
    assert.equal(parsed.workload.dataMustStayOnCampus, true);
  });
});

describe("End-to-End Estimate Service Integration", () => {
  it("builds full 5-model breakdown, recommendation, elasticity, mixed plan, and break-even", () => {
    const erp = WORKLOAD_TEMPLATES[0].workload;
    const est = buildFullEstimate(erp);

    assert.equal(est.recommendation.serviceModel, "IaaS");
    assert.equal(est.recommendation.deploymentModel, "Hybrid");
    assert.equal(est.elasticity.hourlyTimeline.length, 24);
    assert.equal(est.breakEven.points.length, 36);
    assert.ok(est.mixedPlan.totalMonthlyCostInr > 0);
  });

  it("rejects malformed 24h traffic curves with WorkloadValidationError", () => {
    assert.throws(
      () =>
        buildFullEstimate({
          users: 100,
          storageGb: 50,
          dataTransferGb: 20,
          trafficCurve24h: [10, 20, 30],
        }),
      (err: unknown) => err instanceof WorkloadValidationError
    );
  });
});
