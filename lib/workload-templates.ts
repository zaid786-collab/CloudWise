import type { VmSelectionMode } from "./types";

export interface WorkloadScenarioFormInput {
  name: string;
  users: number;
  trafficCurve24h: number[];
  storageGb: number;
  dataTransferGb: number;
  osControlNeeded: boolean;
  dataMustStayOnCampus: boolean;
  isOffTheShelfApp?: boolean;
  isSharedAcrossInstitutions?: boolean;
  vmTier?: VmSelectionMode;
  elasticityModel?: "iaas" | "paas";
}

export interface WorkloadTemplate {
  id: string;
  label: string;
  description: string;
  workload: WorkloadScenarioFormInput;
}

export const WORKLOAD_TEMPLATES: WorkloadTemplate[] = [
  {
    id: "college-erp",
    label: "College ERP",
    description:
      "Daytime academic & attendance surge (09:00–17:00) with sensitive campus student records.",
    workload: {
      name: "ABES College ERP",
      users: 800,
      trafficCurve24h: [
        15, 12, 10, 10, 14, 25, 45, 95, 180, 260, 290, 275,
        210, 240, 265, 250, 210, 135, 85, 60, 45, 35, 25, 18,
      ],
      storageGb: 600,
      dataTransferGb: 180,
      osControlNeeded: true,
      dataMustStayOnCampus: true,
      isOffTheShelfApp: false,
      isSharedAcrossInstitutions: false,
      vmTier: "auto",
      elasticityModel: "iaas",
    },
  },
  {
    id: "food-delivery",
    label: "Food Delivery",
    description:
      "Sharp lunch (12:00–14:00) and dinner (19:00–22:00) traffic spikes without OS lock-in.",
    workload: {
      name: "Campus Food Delivery App",
      users: 1200,
      trafficCurve24h: [
        20, 14, 10, 8, 10, 18, 35, 65, 95, 110, 145, 280,
        340, 260, 140, 105, 120, 165, 245, 360, 390, 310, 160, 55,
      ],
      storageGb: 350,
      dataTransferGb: 320,
      osControlNeeded: false,
      dataMustStayOnCampus: false,
      isOffTheShelfApp: false,
      isSharedAcrossInstitutions: false,
      vmTier: "auto",
      elasticityModel: "paas",
    },
  },
  {
    id: "turnkey-saas",
    label: "Startup CRM / SaaS",
    description:
      "Standard office-hours collaboration for 120 seats with light API usage and turnkey software fit.",
    workload: {
      name: "Incubator CRM Workspace",
      users: 120,
      trafficCurve24h: [
        8, 8, 6, 6, 8, 12, 18, 30, 48, 55, 60, 58,
        52, 56, 60, 55, 45, 32, 22, 18, 14, 12, 10, 8,
      ],
      storageGb: 80,
      dataTransferGb: 40,
      osControlNeeded: false,
      dataMustStayOnCampus: false,
      isOffTheShelfApp: true,
      isSharedAcrossInstitutions: false,
      vmTier: "auto",
      elasticityModel: "paas",
    },
  },
  {
    id: "inter-college-grid",
    label: "University Consortium Portal",
    description:
      "Shared exam & placement platform across partner colleges with strict campus governance.",
    workload: {
      name: "AKTU Consortium Placement Portal",
      users: 2400,
      trafficCurve24h: [
        25, 20, 18, 18, 22, 35, 60, 110, 195, 280, 320, 310,
        245, 270, 305, 290, 230, 165, 115, 90, 70, 55, 40, 30,
      ],
      storageGb: 900,
      dataTransferGb: 260,
      osControlNeeded: false,
      dataMustStayOnCampus: true,
      isOffTheShelfApp: false,
      isSharedAcrossInstitutions: true,
      vmTier: "auto",
      elasticityModel: "paas",
    },
  },
];
