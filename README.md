# Complaint Management System (`CM-PROJ-027` / `TEAM-19107`)

A full-stack, role-aware Complaint Management web application built with **Next.js**, **Node.js + Express.js**, and **MongoDB**.

## Architecture & Tech Stack
- **Frontend (`frontend/`)**: Next.js 15 (App Router, TypeScript, Tailwind CSS, WCAG 2.2 accessible UI)
- **Backend (`backend/`)**: Node.js + Express.js REST API (JWT auth, role-based access control, Zod validation, Multer upload validation, Helmet, CORS, rate limiting)
- **Database (`MongoDB`)**: Mongoose schemas (`User`, `Category`, `Complaint`, `Assignment`, `Message`, `Resolution`, `EscalationRule`)
- **Automated Tests (`backend/tests/`)**: Vitest + Supertest + `mongodb-memory-server`

---

## Core Functional Requirements Implemented
1. **Complaint intake & attachments (`/complaints/new`)**: Validated intake form with category, priority, privacy toggle, and multi-file attachment upload (PNG/JPG/PDF/TXT, max 5 MB each, authenticated download).
2. **Category & priority (`/admin/categories`)**: Supervisor CRUD for categories, default priorities, and base response/resolution SLA windows; agent triage reclassification.
3. **Assignment queue (`/queue`)**: Unassigned complaint queue sorted by escalation and priority; agents self-claim or supervisors assign to specific agents with persistent `Assignment` audit logs.
4. **Status & SLA tracking (`/complaints/[id]`)**: Full lifecycle (`open`, `triaged`, `assigned`, `in_progress`, `waiting_customer`, `resolved`, `closed`, `reopened`) with response/resolution SLA deadlines and live `On Track` / `At Risk` / `Overdue` indicators.
5. **Customer updates (`/complaints/[id]`)**: Threaded updates with attachment support and staff-only `isInternalNote` isolation (never exposed to customers).
6. **Resolution & reopening (`/complaints/[id]`)**: Closure/resolution enforces a mandatory `resolutionNote`; customers can confirm closure (`resolved` → `closed`) or reopen with a mandatory `reopenReason`.

### Advanced Enhancements Included
- **Escalation rules (`/admin/escalations`)**: Configurable automated rules for overdue response, overdue resolution, and repeated reopens, plus manual escalation.
- **Duplicate & related issue linking (`/complaints/[id]`)**: Link complaints as `duplicate_of`, `related_to`, or `blocks`.
- **Resolution time dashboard (`/analytics`)**: Average/median resolution time, SLA compliance rate, volume breakdowns, and agent performance table.

---

## Local Setup Instructions

### 1. Prerequisites
- Node.js `>= 20`
- MongoDB running locally (`mongodb://127.0.0.1:27017/complaint_management`) OR a MongoDB Atlas URI, **OR** set `USE_IN_MEMORY_DB=true` in `backend/.env` for instant zero-config local demo mode (automatically seeds fictional data on startup).

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
```
To run with a persistent MongoDB instance:
```bash
npm run seed
npm run dev
```
To run without installing MongoDB locally (in-memory demo mode):
Set `USE_IN_MEMORY_DB=true` in `backend/.env` and run `npm run dev`.

### 3. Frontend Setup
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```
Open `http://localhost:3000`.

---

## Fictional Seeded Test Accounts
All seeded test records are flagged `isTestRecord: true` and use password `Password123!`:

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| Customer | Alice Vance | `alice.customer@example.test` | `Password123!` |
| Customer | Bob Mercer | `bob.customer@example.test` | `Password123!` |
| Support Agent | Clara Chen | `clara.agent@example.test` | `Password123!` |
| Support Agent | David Patel | `david.agent@example.test` | `Password123!` |
| Supervisor | Elena Rostova | `elena.supervisor@example.test` | `Password123!` |

---

## Primary User Journey Walkthrough
1. **Submit**: Sign in as `alice.customer@example.test` → **Submit Complaint** (`/complaints/new`) → upload optional attachment and submit.
2. **Triage & Assign**: Sign in as `clara.agent@example.test` → open **Assignment Queue** (`/queue`) → claim the case, adjust category/priority via **Triage**, and post a customer update.
3. **Resolve**: On `/complaints/[id]`, fill out **Resolution Note** and click **Mark Resolved**.
4. **Confirm or Reopen**: Sign back in as Alice → open the resolved complaint → either **Reopen Complaint** with a reason or click **Confirm & Close**.
5. **Escalate & Analyze**: Sign in as `elena.supervisor@example.test` → run **Check Overdue Escalations** on `/dashboard` or `/admin/escalations`, and inspect metrics on `/analytics`.

---

## Automated Tests
```bash
cd backend
npm test
```

## Further Documentation
- [Database Schema](docs/SCHEMA.md)
- [REST API Reference](docs/API.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
