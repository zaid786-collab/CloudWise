# CloudWise — Service-Model, Cost & Elasticity Advisor

## 1. Project Overview
- **Project Name:** CloudWise
- **Student Name:** `Mohammad Zaid Khan`
- **University Roll Number:** `2500320100718`
- **Problem Chosen:** Problem 2 · CloudWise
- **Summary:** Cloud service-model advisor, ABES cost comparator, and 24-hour elasticity simulator for startups.

## 2. System Parameters
All system parameters and ABES Cloud rate-card constants are centralized in [`lib/config.ts`](lib/config.ts) (`ABES_RATE_CARD`):

| Parameter | Value | Config Key |
|---|---|---|
| Target utilisation | `70%` per instance (`0.70`) | `ABES_RATE_CARD.targetUtilization` |
| Minimum instances | `1` at every hour | `ABES_RATE_CARD.minimumInstances` |
| Scale-up delay | `1` hour (new instances serve next hour) | `ABES_RATE_CARD.scaleUpDelayHours` |
| Billing month | `30` days / `720` hours | `ABES_RATE_CARD.daysPerMonth`, `hoursPerMonth` |
| IaaS VMs | Small ₹4 (100 req/s), Medium ₹8 (200 req/s), Large ₹16 (400 req/s) | `ABES_RATE_CARD.iaas.vms` |
| Reserved IaaS | `40%` discount, billed for `720` hours | `ABES_RATE_CARD.iaas` |
| PaaS | `₹6/hour`, `150 req/s` | `ABES_RATE_CARD.paas` |
| SaaS | `₹150/user/month` | `ABES_RATE_CARD.saas` |
| On-Premise | `₹2,40,000` over `36` months + `₹3,000/month` (`400 req/s`) | `ABES_RATE_CARD.onPremise` |
| Storage & Transfer | `₹2/GB-month` & `₹5/GB` | `ABES_RATE_CARD.storage`, `dataTransfer` |

## 3. Technical Architecture
![CloudWise Architecture Diagram](public/architecture-diagram.svg)

| Layer | Platform / Service | Service Model | Why Chosen |
|---|---|---|---|
| **Frontend (UI)** | Next.js 16 App Router on Vercel Edge Network | **PaaS** | Automatic Git deploys, static asset CDN caching, and zero server administration. |
| **Backend (API)** | Next.js Route Handlers on Vercel Serverless Functions | **PaaS / FaaS** | Stateless request execution (`/health`, `/api/estimate`, `/api/scenarios`) that scales to zero when idle. |
| **Database** | Neon Serverless Postgres (`@neondatabase/serverless`) | **PaaS (DBaaS)** | Persistent JSONB scenario storage over HTTP without managing VM disks or connection pools. |
| **Object Storage** | Not needed | — | Scenario payloads and computed results fit cleanly in Neon Postgres `JSONB` columns. |
| **Source & CI** | Public GitHub Repository | **SaaS** | Version control, commit history, and automated preview/production triggers on Vercel. |

## 4. Proof of Zero Cost
- **Frontend & Serverless Backend:** Vercel Hobby Plan (Free tier — 100 GB bandwidth, 100 GB-hours functions).
- **Cloud Database:** Neon Free Plan (1 GB Postgres storage, 100 compute-hours, scales to zero after 5 min idle).
- **Source Control:** GitHub Free Public Repository.
- **Confirmation:** No credit or debit card was entered on any platform, and no paid or pay-as-you-go plan was started.

## 5. Scaling to 800 Users
- **What happens if all 800 students open CloudWise simultaneously:**
  Static UI bundles and charts are served directly from Vercel's global Edge CDN with minimal origin load. Dynamic requests hit `POST /api/estimate` and `/api/scenarios`.
- **What fails first:**
  1. Traditional TCP Postgres connections would exhaust first on a standard server if 800 concurrent requests opened persistent connections.
  2. Cold-start latency on Neon Free after idle (first query takes ~1–2s to wake compute) and serverless function concurrency spikes.
- **How elasticity handles it:**
  - **Stateless Serverless Compute:** Vercel automatically spins up parallel function instances for `POST /api/estimate` (pure CPU math, zero shared memory).
  - **HTTP Serverless Database Driver:** `@neondatabase/serverless` runs queries over HTTP/WebSockets without exhausting TCP connection limits on Neon.

## 6. Setup and API
### Local Setup
```bash
cd cloudwise
npm install
cp .env.example .env.local
# Fill DATABASE_URL (from Neon) and NEXT_PUBLIC_ROLL_NO in .env.local
npm test
npm run lint
npm run dev
```

### Environment Variables (`.env.example`)
- `DATABASE_URL`: Neon Postgres connection string for saved scenarios.
- `NEXT_PUBLIC_ROLL_NO`: Student university roll number returned by `GET /health`.
- `HF_TOKEN` *(optional)*: Free Hugging Face Inference API token for plain-English workload auto-fill (falls back cleanly to deterministic parsing if omitted).

### Database Schema (Neon Postgres)
```sql
CREATE TABLE IF NOT EXISTS scenarios (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  workload_json JSONB NOT NULL,
  estimate_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
The table is created automatically on first request in [`lib/db.ts`](lib/db.ts), keeping the application completely stateless across serverless cold starts.

### API Endpoints
- `GET /health` — Returns `{ "roll_no": "...", "problem": 2, "commit": "..." }`.
- `POST /api/estimate` — Validates workload JSON and returns full 5-model monthly cost breakdown, recommendation, 24-hour elasticity simulation, mixed plan, and 36-month break-even analysis (`400` on invalid input).
  ```json
  // Request body example
  {
    "name": "College ERP",
    "users": 800,
    "requestsPerSecond": 290,
    "trafficCurve24h": [15,12,10,10,14,25,45,95,180,260,290,275,210,240,265,250,210,135,85,60,45,35,25,18],
    "storageGb": 600,
    "dataTransferGb": 180,
    "osControlNeeded": true,
    "dataMustStayOnCampus": true
  }
  ```
- `POST /api/parse-workload` — Optional AI bonus endpoint that parses a plain-English description into a structured workload form payload.
- `GET /api/scenarios` — Lists saved scenarios from Postgres.
- `POST /api/scenarios` — Computes, validates, and saves a scenario, returning `{ scenario, shareUrl: "/scenario/{id}" }`.
- `GET /api/scenarios/[id]` — Fetches a single saved scenario by ID.

## 7. Important Links
- **Live Demo (Frontend):** https://cloudwise-abes-six.vercel.app/
- **Health Endpoint:** https://cloudwise-abes-six.vercel.app/health
- **Public GitHub Repository:** https://github.com/zaid786-collab/CloudWise
- **Demo Video (2–3 min unlisted):** https://drive.google.com/file/d/15EZRqjjTDTcEdN_vWJZWbUx_7PcnHulM/view?usp=drive_link

## 8. Declaration
This submission is my own individual work completed within the 48-hour hackathon window, and I can explain every file and perform live parameter changes during evaluation.
- **AI Tools Used:**
  1. **ChatGPT** – Used for technical guidance, debugging assistance, architecture planning, and README documentation.
  2. **Antigravity** – Used for code generation assistance, implementation support, and testing/debugging during development.
