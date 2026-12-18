# PAYMIND AI

**MSME Delayed-Payment & Buyer-Memory Collections Agent**

PAYMIND AI is a full-stack B2B accounts-receivable and intelligent collections platform built for Micro, Small, and Medium Enterprises (MSMEs). Instead of treating overdue invoices as isolated records, PAYMIND AI retains buyer commitments, recalls prior interaction context, analyzes payment reliability, and drafts personalized collection reminders behind a mandatory human-in-the-loop approval gate.

---

## Screenshots

### Overview Dashboard (`INR` Default)
![PAYMIND AI Overview Dashboard](docs/screenshots/overview.jpg)

### AI Collections Agent (6-Step Pipeline & Human Approval)
![PAYMIND AI Collections Agent](docs/screenshots/ai_collections_agent.jpg)

### Buyer Memory (Hindsight `RETAIN` / `RECALL` / `REFLECT`)
![PAYMIND AI Buyer Memory](docs/screenshots/buyer_memory.jpg)

---

## Key Features

- **Receivables Overview Dashboard**: Clickable KPI cards (`Total Outstanding`, `Overdue Amount`, `Total Collected`, `Collection Success Rate`), `Monthly Collection Trends`, `Outstanding vs. Collected`, `Overdue Aging` distribution, AI Agent & Hindsight Memory summaries, and priority overdue queue—all computed live from SQLite.
- **Buyer Directory & Profile Drawer**: Searchable and filterable hybrid Table/Card directory displaying outstanding balances, total paid, pending vs. overdue counts, payment reliability scores, full invoice & payment history, and buyer-scoped Hindsight `RECALL` / `REFLECT`.
- **Invoice & Payment Ledger**: Full CRUD with validation, due-date range filters, payment progress bars, 1-click `Mark Paid` confirmation, partial & full payment recording (`UPI`, `NEFT/RTGS`, `ACH`, `Wire`, `Check`, `Card`), and referential delete safeguards.
- **6-Step AI Collections Agent**: Interactive pipeline (`Retrieve Buyer Memories` → `Understand Payment Behaviour` → `Analyze Outstanding Invoices` → `Generate Collection Strategy` → `Draft Contextual Reminder` → `Request Human Approval`) surfacing missed promises, urgency level, reasoning, and editable drafts that are queued only after explicit operator approval.
- **Hindsight Persistent Memory**: Dedicated workbench for `RETAIN` (store buyer promises), `RECALL` (retrieve buyer history), and `REFLECT` (synthesize behavioral patterns) with visually separated factual memory vs. AI reflection panels.
- **Audit Activity & System Health**: Searchable event timeline (`Human Approvals`, `Memory & AI Events`, `Invoices, Buyers & Payments`), `INR` / `USD` currency switcher, and live `/api/health` diagnostics without exposing secrets to the browser.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, Recharts
- **Backend**: Node.js (v22+), Express, `tsx`
- **Database**: SQLite (`node:sqlite` `DatabaseSync` with WAL mode and foreign keys)
- **AI Inference**: Groq API (`llama-3.3-70b-versatile` or configured `GROQ_MODEL`) with Gemini (`@google/genai` Interactions API) fallback
- **Persistent Memory**: Hindsight Server HTTP API (`RETAIN`, `RECALL`, `REFLECT`)

---

## Installation & Local Setup

### Prerequisites
- **Node.js v22+** (required for built-in `node:sqlite`)
- **npm**

### 1. Clone and install dependencies

```bash
git clone <your-github-repo-url>
cd paymind-ai
npm install
```

### 2. Configure environment variables

Copy the safe template to `.env` (`.env` is git-ignored and should never be committed):

```bash
cp .env.example .env
```

Edit `.env` on the server as needed:

| Variable | Required | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | Optional (AI) | Groq API key for primary LLM collections inference |
| `GROQ_MODEL` | Optional | Groq model ID (defaults to `llama-3.3-70b-versatile`) |
| `GEMINI_API_KEY` | Optional (AI fallback) | Gemini API key used when `GROQ_API_KEY` is unset |
| `HINDSIGHT_API_URL` | Optional (Memory) | Base URL of your running Hindsight memory server |
| `HINDSIGHT_API_KEY` | Optional | Bearer token for authenticated Hindsight servers |
| `HINDSIGHT_BANK_ID` | Optional | Hindsight bank prefix (defaults to `paymind-collections`) |
| `SQLITE_DB_PATH` | Optional | SQLite database file path (defaults to `./paymind.db`) |

> Note: When AI or Hindsight keys are omitted, the ledger, dashboard, buyers, invoices, payments, and audit log continue to work fully with SQLite, while AI/Memory endpoints return honest HTTP `503` configuration messages rather than simulated responses.

### 3. Run in development mode

```bash
npm run dev
```

Open `http://localhost:3000`.

### 4. Production build & run

```bash
npm run build
NODE_ENV=production npm start
```

---

## Verification & Tests

```bash
npm run lint
npm run build
npm test
```

## Security Notice

- Never commit `.env` files, `GROQ_API_KEY`, `GEMINI_API_KEY`, `HINDSIGHT_API_KEY`, or local `*.db` files to version control.
- All external API calls execute server-side in `server.ts`; secrets are never exposed to the browser bundle.
