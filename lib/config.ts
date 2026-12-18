import type { AbesRateCardConfig } from "./types";

/**
 * ABES Cloud fictional rate card (30-day / 720-hour billing month).
 * All figures are strictly sourced from the CloudWise hackathon specification.
 */
export const ABES_RATE_CARD: AbesRateCardConfig = {
  currency: "INR",
  currencySymbol: "₹",
  daysPerMonth: 30,
  hoursPerMonth: 720,
  targetUtilization: 0.70,
  minimumInstances: 1,
  scaleUpDelayHours: 1,
  iaas: {
    vms: {
      small: {
        key: "small",
        label: "Small VM (2 vCPU, 4 GB)",
        vcpu: 2,
        ramGb: 4,
        hourlyRateInr: 4,
        capacityRps: 100,
      },
      medium: {
        key: "medium",
        label: "Medium VM (4 vCPU, 8 GB)",
        vcpu: 4,
        ramGb: 8,
        hourlyRateInr: 8,
        capacityRps: 200,
      },
      large: {
        key: "large",
        label: "Large VM (8 vCPU, 16 GB)",
        vcpu: 8,
        ramGb: 16,
        hourlyRateInr: 16,
        capacityRps: 400,
      },
    },
    reservedDiscountRate: 0.4,
    reservedBillingHours: 720,
  },
  paas: {
    hourlyRateInr: 6,
    capacityRps: 150,
  },
  saas: {
    monthlyRatePerUserInr: 150,
  },
  storage: {
    monthlyRatePerGbInr: 2,
  },
  dataTransfer: {
    ratePerGbInr: 5,
  },
  onPremise: {
    hardwareCapexInr: 240_000,
    amortizationMonths: 36,
    monthlyMaintenanceInr: 3_000,
    capacityRps: 400,
  },
} as const;
