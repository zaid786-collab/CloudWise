import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ABES_RATE_CARD,
  WorkloadValidationError,
  calculateMonthlyCosts,
  calculateOnDemandIaasCost,
  calculateOnPremiseCost,
  calculatePaasCost,
  calculateRequiredInstances,
  calculateReservedIaasCost,
  calculateSaasCost,
  resolveIaasSizing,
  resolvePaasSizing,
  validateWorkload,
} from "../cost-calculator";
import type { WorkloadInput } from "../types";

describe("ABES Cloud Rate Card Config", () => {
  it("matches exact hackathon rate-card specifications including scaling policy", () => {
    assert.equal(ABES_RATE_CARD.hoursPerMonth, 720);
    assert.equal(ABES_RATE_CARD.daysPerMonth, 30);
    assert.equal(ABES_RATE_CARD.targetUtilization, 0.70);
    assert.equal(ABES_RATE_CARD.minimumInstances, 1);
    assert.equal(ABES_RATE_CARD.scaleUpDelayHours, 1);

    assert.equal(ABES_RATE_CARD.iaas.vms.small.hourlyRateInr, 4);
    assert.equal(ABES_RATE_CARD.iaas.vms.small.capacityRps, 100);
    assert.equal(ABES_RATE_CARD.iaas.vms.medium.hourlyRateInr, 8);
    assert.equal(ABES_RATE_CARD.iaas.vms.medium.capacityRps, 200);
    assert.equal(ABES_RATE_CARD.iaas.vms.large.hourlyRateInr, 16);
    assert.equal(ABES_RATE_CARD.iaas.vms.large.capacityRps, 400);
    assert.equal(ABES_RATE_CARD.iaas.reservedDiscountRate, 0.4);
    assert.equal(ABES_RATE_CARD.iaas.reservedBillingHours, 720);

    assert.equal(ABES_RATE_CARD.paas.hourlyRateInr, 6);
    assert.equal(ABES_RATE_CARD.paas.capacityRps, 150);
    assert.equal(ABES_RATE_CARD.saas.monthlyRatePerUserInr, 150);
    assert.equal(ABES_RATE_CARD.storage.monthlyRatePerGbInr, 2);
    assert.equal(ABES_RATE_CARD.dataTransfer.ratePerGbInr, 5);

    assert.equal(ABES_RATE_CARD.onPremise.hardwareCapexInr, 240_000);
    assert.equal(ABES_RATE_CARD.onPremise.amortizationMonths, 36);
    assert.equal(ABES_RATE_CARD.onPremise.monthlyMaintenanceInr, 3_000);
    assert.equal(ABES_RATE_CARD.onPremise.capacityRps, 400);
  });
});

describe("70% Target Utilization & Minimum 1 Instance Sizing", () => {
  it("enforces Small VM 70% utilization boundaries (70 req/s effective)", () => {
    assert.equal(calculateRequiredInstances(0, 100), 1);
    assert.equal(calculateRequiredInstances(70, 100), 1);
    assert.equal(calculateRequiredInstances(71, 100), 2);
    assert.equal(calculateRequiredInstances(140, 100), 2);
    assert.equal(calculateRequiredInstances(141, 100), 3);

    assert.deepEqual(resolveIaasSizing(70, "small"), {
      tier: "small",
      instanceCount: 1,
      hourlyRateInr: 4,
      effectiveCapacityPerInstanceRps: 70,
    });
    assert.deepEqual(resolveIaasSizing(71, "small"), {
      tier: "small",
      instanceCount: 2,
      hourlyRateInr: 8,
      effectiveCapacityPerInstanceRps: 70,
    });
  });

  it("enforces Medium VM 70% utilization boundaries (140 req/s effective)", () => {
    assert.equal(calculateRequiredInstances(0, 200), 1);
    assert.equal(calculateRequiredInstances(140, 200), 1);
    assert.equal(calculateRequiredInstances(141, 200), 2);
    assert.equal(calculateRequiredInstances(280, 200), 2);
    assert.equal(calculateRequiredInstances(281, 200), 3);

    assert.deepEqual(resolveIaasSizing(140, "medium"), {
      tier: "medium",
      instanceCount: 1,
      hourlyRateInr: 8,
      effectiveCapacityPerInstanceRps: 140,
    });
    assert.deepEqual(resolveIaasSizing(141, "medium"), {
      tier: "medium",
      instanceCount: 2,
      hourlyRateInr: 16,
      effectiveCapacityPerInstanceRps: 140,
    });
  });

  it("enforces Large VM 70% utilization boundaries (280 req/s effective)", () => {
    assert.equal(calculateRequiredInstances(0, 400), 1);
    assert.equal(calculateRequiredInstances(280, 400), 1);
    assert.equal(calculateRequiredInstances(281, 400), 2);

    assert.deepEqual(resolveIaasSizing(280, "large"), {
      tier: "large",
      instanceCount: 1,
      hourlyRateInr: 16,
      effectiveCapacityPerInstanceRps: 280,
    });
    assert.deepEqual(resolveIaasSizing(281, "large"), {
      tier: "large",
      instanceCount: 2,
      hourlyRateInr: 32,
      effectiveCapacityPerInstanceRps: 280,
    });
  });

  it("enforces PaaS 70% utilization boundaries (105 req/s effective)", () => {
    assert.deepEqual(resolvePaasSizing(0), {
      instanceCount: 1,
      hourlyRateInr: 6,
      effectiveCapacityPerInstanceRps: 105,
    });
    assert.deepEqual(resolvePaasSizing(105), {
      instanceCount: 1,
      hourlyRateInr: 6,
      effectiveCapacityPerInstanceRps: 105,
    });
    assert.deepEqual(resolvePaasSizing(106), {
      instanceCount: 2,
      hourlyRateInr: 12,
      effectiveCapacityPerInstanceRps: 105,
    });
    assert.deepEqual(resolvePaasSizing(210), {
      instanceCount: 2,
      hourlyRateInr: 12,
      effectiveCapacityPerInstanceRps: 105,
    });
    assert.deepEqual(resolvePaasSizing(211), {
      instanceCount: 3,
      hourlyRateInr: 18,
      effectiveCapacityPerInstanceRps: 105,
    });
  });

  it("applies 70% utilization during automatic VM selection", () => {
    // 0 req/s -> minimum 1 Small VM @ ₹4/hr
    assert.deepEqual(resolveIaasSizing(0, "auto"), {
      tier: "small",
      instanceCount: 1,
      hourlyRateInr: 4,
      effectiveCapacityPerInstanceRps: 70,
    });
    // 70 req/s -> 1 Small VM @ ₹4/hr
    assert.deepEqual(resolveIaasSizing(70, "auto"), {
      tier: "small",
      instanceCount: 1,
      hourlyRateInr: 4,
      effectiveCapacityPerInstanceRps: 70,
    });
    // 100 req/s -> 2 Small (₹8) vs 1 Medium (₹8) -> tie-breaker picks 1 Medium
    assert.deepEqual(resolveIaasSizing(100, "auto"), {
      tier: "medium",
      instanceCount: 1,
      hourlyRateInr: 8,
      effectiveCapacityPerInstanceRps: 140,
    });
    // 200 req/s -> 3 Small (₹12) vs 2 Medium (₹16) vs 1 Large (₹16) -> 3 Small
    assert.deepEqual(resolveIaasSizing(200, "auto"), {
      tier: "small",
      instanceCount: 3,
      hourlyRateInr: 12,
      effectiveCapacityPerInstanceRps: 70,
    });
    // 280 req/s -> 4 Small (₹16) vs 2 Medium (₹16) vs 1 Large (₹16) -> 1 Large
    assert.deepEqual(resolveIaasSizing(280, "auto"), {
      tier: "large",
      instanceCount: 1,
      hourlyRateInr: 16,
      effectiveCapacityPerInstanceRps: 280,
    });
  });
});

describe("Cost Calculation Accuracy (30-day / 720-hour month)", () => {
  const sampleWorkload: WorkloadInput = {
    name: "Campus Portal API",
    requestsPerSecond: 200,
    storageGb: 500,
    dataTransferGb: 100,
    users: 80,
  };

  it("calculates On-Demand IaaS with 70% utilization and separate components", () => {
    const res = calculateOnDemandIaasCost(sampleWorkload);
    // 200 req/s in auto -> 3 Small VMs @ ₹4/hr = ₹12/hr * 720 hrs = ₹8,640
    // Storage: 500 * ₹2 = ₹1,000; Data transfer: 100 * ₹5 = ₹500
    assert.equal(res.instanceCount, 3);
    assert.equal(res.vmTierUsed, "small");
    assert.equal(res.billedHours, 720);
    assert.equal(res.computeCostInr, 8640);
    assert.equal(res.storageCostInr, 1000);
    assert.equal(res.dataTransferCostInr, 500);
    assert.equal(res.totalMonthlyCostInr, 10140);
    assert.deepEqual(res.applicableComponents, {
      compute: true,
      storage: true,
      dataTransfer: true,
    });
  });

  it("calculates Reserved IaaS with 40% discount and mandatory 720-hour billing", () => {
    const partialHoursWorkload: WorkloadInput = {
      ...sampleWorkload,
      vmTier: "medium",
      hoursPerMonth: 250,
    };

    const onDemand = calculateOnDemandIaasCost(partialHoursWorkload);
    const reserved = calculateReservedIaasCost(partialHoursWorkload);

    // 200 req/s on Medium (140 req/s effective) -> 2 Medium VMs @ ₹8/hr = ₹16/hr
    // On-demand 250h: 250 * ₹16 = ₹4,000 compute + ₹1,500 = ₹5,500
    assert.equal(onDemand.instanceCount, 2);
    assert.equal(onDemand.computeCostInr, 4000);
    assert.equal(onDemand.totalMonthlyCostInr, 5500);

    // Reserved always bills 720h with 40% discount: 720 * ₹16 * 0.6 = ₹6,912 compute
    assert.equal(reserved.instanceCount, 2);
    assert.equal(reserved.billedHours, 720);
    assert.equal(reserved.computeCostInr, 6912);
    assert.equal(reserved.storageCostInr, 1000);
    assert.equal(reserved.dataTransferCostInr, 500);
    assert.equal(reserved.totalMonthlyCostInr, 8412);
    assert.equal(reserved.details.reservedDiscountApplied, 0.4);
  });

  it("calculates PaaS with 70% utilization (105 req/s effective) @ ₹6/hour", () => {
    const res = calculatePaasCost(sampleWorkload);
    // 200 req/s -> ceil(200 / 105) = 2 units * ₹6/hr * 720h = ₹8,640
    // Storage ₹1,000 + Transfer ₹500 -> Total ₹10,140
    assert.equal(res.instanceCount, 2);
    assert.equal(res.computeCostInr, 8640);
    assert.equal(res.storageCostInr, 1000);
    assert.equal(res.dataTransferCostInr, 500);
    assert.equal(res.totalMonthlyCostInr, 10140);
  });

  it("calculates SaaS @ ₹150/user/month and documents rate-card assumptions transparently", () => {
    const res = calculateSaasCost(sampleWorkload);
    // 80 users * ₹150 = ₹12,000
    assert.equal(res.computeCostInr, 0);
    assert.equal(res.storageCostInr, 0);
    assert.equal(res.dataTransferCostInr, 0);
    assert.equal(res.otherMonthlyCostInr, 12000);
    assert.equal(res.totalMonthlyCostInr, 12000);
    assert.equal(res.details.saasSeatCostInr, 12000);
    assert.deepEqual(res.applicableComponents, {
      compute: false,
      storage: false,
      dataTransfer: false,
    });
    assert.ok(res.assumptions.length >= 2);
  });

  it("calculates On-Premise as ₹2,40,000 / 36 months + ₹3,000/month with transparent assumptions", () => {
    const res = calculateOnPremiseCost(sampleWorkload);
    assert.equal(res.computeCostInr, 0);
    assert.equal(res.storageCostInr, 0);
    assert.equal(res.dataTransferCostInr, 0);
    assert.equal(res.details.onPremiseAmortizedCapexInr, 6666.67);
    assert.equal(res.details.onPremiseMaintenanceInr, 3000);
    assert.equal(res.totalMonthlyCostInr, 9666.67);
    assert.deepEqual(res.applicableComponents, {
      compute: false,
      storage: false,
      dataTransfer: false,
    });
    assert.ok(res.assumptions.length >= 2);
  });

  it("compares all 5 models and recommends the lowest monthly cost", () => {
    const summary = calculateMonthlyCosts(sampleWorkload);
    // Reserved IaaS: 12 * 0.6 * 720 + 1000 + 500 = 5184 + 1500 = 6684 (cheapest)
    // SaaS: 12000 (highest)
    assert.equal(summary.recommendedModel, "reserved-iaas");
    assert.equal(summary.lowestMonthlyCostInr, 6684);
    assert.equal(summary.highestMonthlyCostInr, 12000);
    assert.equal(summary.maxMonthlySavingsInr, 5316);
  });

  it("bills On-Demand IaaS & PaaS elastically over a 24h curve while Reserved bills peak for 720h", () => {
    // 20 hours at 20 req/s (1 Small VM / 1 PaaS), 4 peak hours at 200 req/s (3 Small VMs / 2 PaaS)
    const curve = [
      20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20,
      20, 20, 20, 20, 20, 20, 20, 20, 200, 200, 200, 200,
    ];
    const summary = calculateMonthlyCosts({
      requestsPerSecond: 200,
      trafficCurve24h: curve,
      storageGb: 100,
      dataTransferGb: 50,
      users: 10,
      vmTier: "small",
    });

    // On-Demand IaaS: (20*1 + 4*3) = 32 inst-hrs/day * 30 * ₹4 = ₹3,840 + ₹200 + ₹250 = ₹4,290
    assert.equal(summary.models.onDemandIaas.computeCostInr, 3840);
    assert.equal(summary.models.onDemandIaas.totalMonthlyCostInr, 4290);

    // Reserved IaaS (peak 3 Small VMs): 3 * ₹4 * 0.6 * 720 = ₹5,184 + ₹450 = ₹5,634
    assert.equal(summary.models.reservedIaas.computeCostInr, 5184);
    assert.equal(summary.models.reservedIaas.totalMonthlyCostInr, 5634);

    // PaaS: (20*1 + 4*2) = 28 inst-hrs/day * 30 * ₹6 = ₹5,040 + ₹450 = ₹5,490
    assert.equal(summary.models.paas.computeCostInr, 5040);
    assert.equal(summary.models.paas.totalMonthlyCostInr, 5490);
  });

  it("records On-Premise single-server capacity note when peak exceeds 400 req/s", () => {
    const res = calculateOnPremiseCost({
      requestsPerSecond: 500,
      storageGb: 100,
      dataTransferGb: 50,
      users: 50,
    });
    assert.equal(res.totalMonthlyCostInr, 9666.67);
    assert.equal(res.details.onPremiseServersNeededAtPeak, 2);
    assert.ok(res.assumptions.some((a) => a.includes("400 req/s")));
  });
});

describe("Zero-Traffic & Edge Cases", () => {
  it("enforces minimum 1 instance at 0 req/s over a 720-hour month", () => {
    const summary = calculateMonthlyCosts({
      requestsPerSecond: 0,
      storageGb: 0,
      dataTransferGb: 0,
      users: 0,
    });

    // Minimum 1 Small VM @ ₹4/hr * 720h = ₹2,880
    assert.equal(summary.models.onDemandIaas.instanceCount, 1);
    assert.equal(summary.models.onDemandIaas.computeCostInr, 2880);
    assert.equal(summary.models.onDemandIaas.totalMonthlyCostInr, 2880);

    // Minimum 1 Small VM Reserved @ ₹4/hr * 0.6 * 720h = ₹1,728
    assert.equal(summary.models.reservedIaas.instanceCount, 1);
    assert.equal(summary.models.reservedIaas.computeCostInr, 1728);
    assert.equal(summary.models.reservedIaas.totalMonthlyCostInr, 1728);

    // Minimum 1 PaaS unit @ ₹6/hr * 720h = ₹4,320
    assert.equal(summary.models.paas.instanceCount, 1);
    assert.equal(summary.models.paas.computeCostInr, 4320);
    assert.equal(summary.models.paas.totalMonthlyCostInr, 4320);

    assert.equal(summary.models.saas.totalMonthlyCostInr, 0);
    assert.equal(summary.models.onPremise.totalMonthlyCostInr, 9666.67);
  });

  it("retains minimum 1 instance when hoursPerMonth is 0 while Reserved still bills 720h", () => {
    const summary = calculateMonthlyCosts({
      requestsPerSecond: 0,
      storageGb: 0,
      dataTransferGb: 0,
      users: 0,
      hoursPerMonth: 0,
    });

    assert.equal(summary.models.onDemandIaas.instanceCount, 1);
    assert.equal(summary.models.onDemandIaas.totalMonthlyCostInr, 0);
    assert.equal(summary.models.reservedIaas.instanceCount, 1);
    assert.equal(summary.models.reservedIaas.totalMonthlyCostInr, 1728);
    assert.equal(summary.models.paas.instanceCount, 1);
    assert.equal(summary.models.paas.totalMonthlyCostInr, 0);
  });

  it("supports fractional storage, transfer, and hours with currency rounding", () => {
    const res = calculateOnDemandIaasCost({
      requestsPerSecond: 50,
      storageGb: 12.345,
      dataTransferGb: 3.333,
      users: 5,
      hoursPerMonth: 10.5,
    });
    // 1 Small VM (50 <= 70) @ ₹4 * 10.5h = ₹42
    // Storage: 12.345 * 2 = 24.69
    // Transfer: 3.333 * 5 = 16.665 -> 16.67
    assert.equal(res.instanceCount, 1);
    assert.equal(res.computeCostInr, 42);
    assert.equal(res.storageCostInr, 24.69);
    assert.equal(res.dataTransferCostInr, 16.67);
    assert.equal(res.totalMonthlyCostInr, 83.36);
  });
});

describe("Input Validation", () => {
  it("rejects non-object and null payloads", () => {
    const resNull = validateWorkload(null);
    assert.equal(resNull.valid, false);
    if (!resNull.valid) {
      assert.equal(resNull.errors[0].code, "INVALID_OBJECT");
    }

    const resArray = validateWorkload([]);
    assert.equal(resArray.valid, false);
  });

  it("rejects negative values, NaN, Infinity, >720 hours, fractional users, and bad vmTier", () => {
    const invalidInput = {
      requestsPerSecond: -10,
      storageGb: Number.NaN,
      dataTransferGb: Number.POSITIVE_INFINITY,
      users: 4.5,
      hoursPerMonth: 721,
      vmTier: "xlarge",
    };

    const validation = validateWorkload(invalidInput);
    assert.equal(validation.valid, false);
    if (!validation.valid) {
      const codes = new Map(validation.errors.map((e) => [e.field, e.code]));
      assert.equal(codes.get("requestsPerSecond"), "NEGATIVE_VALUE");
      assert.equal(codes.get("storageGb"), "NOT_A_NUMBER");
      assert.equal(codes.get("dataTransferGb"), "NOT_A_NUMBER");
      assert.equal(codes.get("users"), "NOT_AN_INTEGER");
      assert.equal(codes.get("hoursPerMonth"), "EXCEEDS_MONTH_HOURS");
      assert.equal(codes.get("vmTier"), "INVALID_VM_TIER");
    }

    assert.throws(
      () => calculateMonthlyCosts(invalidInput as unknown as WorkloadInput),
      (err: unknown) =>
        err instanceof WorkloadValidationError && err.issues.length === 6
    );
  });

  it("rejects missing required fields", () => {
    const validation = validateWorkload({ requestsPerSecond: 100 });
    assert.equal(validation.valid, false);
    if (!validation.valid) {
      const missingFields = validation.errors.map((e) => e.field);
      assert.deepEqual(missingFields, ["storageGb", "dataTransferGb", "users"]);
    }
  });
});
