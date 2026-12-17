# REST API Documentation

Base URL (local): `http://localhost:5000/api`  
Authentication: `Authorization: Bearer <JWT>`

All protected routes enforce server-side authentication (`requireAuth`), role checks (`requireRole`), and complaint-level access isolation (`assertCanViewComplaint`).

---

## Health
- `GET /api/health` — Returns API health status.

## Authentication (`/api/auth`)
- `POST /api/auth/register` — Register a customer account (`{ name, email, password }`). Role is forced to `customer` server-side.
- `POST /api/auth/login` — Authenticate (`{ email, password }`), returns `{ token, user }`.
- `GET /api/auth/me` — Returns current authenticated user profile.
- `GET /api/auth/agents` *(Agent, Supervisor)* — Lists active agents and supervisors for assignment.

## Categories (`/api/categories`)
- `GET /api/categories` — Lists active categories (pass `?includeInactive=true` for all).
- `POST /api/categories` *(Supervisor)* — Create category and base SLA hours.
- `PATCH /api/categories/:id` *(Supervisor)* — Update category or SLA targets.
- `DELETE /api/categories/:id` *(Supervisor)* — Deletes unused category or deactivates if referenced.

## Complaints (`/api/complaints`)
- `GET /api/complaints` — Role-filtered list with query params: `search`, `status`, `priority`, `categoryId`, `slaState`, `queue` (`unassigned` | `mine`), `isEscalated`, `page`, `limit`.
- `POST /api/complaints` — Create complaint (`multipart/form-data` or JSON). Supports up to 5 attachments (`PNG`, `JPG`, `PDF`, `TXT`, max 5 MB each). Computes initial SLA window and `CMP-YYYY-XXXX` ticket number.
- `GET /api/complaints/:id` — Returns `{ complaint, messages, assignments, resolutions }`. Internal notes and assignment history are stripped for customers. Returns `403` if private/unowned.
- `PATCH /api/complaints/:id/triage` *(Agent, Supervisor)* — Update `categoryId`, `priority`, `isPrivate`, recalculates SLA window, moves status to `triaged`.
- `POST /api/complaints/:id/assign` *(Agent, Supervisor)* — Agents self-claim; supervisors assign to any active agent/supervisor. Records `Assignment` history.
- `PATCH /api/complaints/:id/status` *(Agent, Supervisor)* — Transition status. **Rejects `resolved` or `closed` with `400 RESOLUTION_NOTE_REQUIRED` if no resolution note is provided.**
- `POST /api/complaints/:id/messages` — Post update (`multipart/form-data` or JSON). Customers receive `403` if attempting `isInternalNote: true`. Staff public reply records `sla.firstRespondedAt`.
- `POST /api/complaints/:id/resolve` *(Agent, Supervisor)* — Marks complaint `resolved` with mandatory `resolutionNote` (min 5 chars), optional `rootCause` and `correctiveAction`.
- `POST /api/complaints/:id/confirm` *(Customer owner, Supervisor)* — Confirms resolution and transitions `resolved` → `closed`.
- `POST /api/complaints/:id/reopen` *(Permitted owner, Agent, Supervisor)* — Reopens `resolved` or `closed` complaint with mandatory `reopenReason` (min 5 chars).
- `POST /api/complaints/:id/links` *(Agent, Supervisor)* — Links `targetComplaintId` as `duplicate_of`, `related_to`, or `blocks`.
- `GET /api/complaints/:id/attachments/:filename` — Authenticated, access-controlled attachment download.

## Escalations (`/api/escalations`)
- `GET /api/escalations/rules` *(Agent, Supervisor)* — List escalation rules.
- `POST /api/escalations/rules` *(Supervisor)* — Create escalation rule.
- `PATCH /api/escalations/rules/:id` *(Supervisor)* — Update or toggle escalation rule.
- `POST /api/escalations/evaluate` *(Agent, Supervisor)* — Evaluates active rules against open complaints and escalates overdue cases.
- `POST /api/escalations/complaints/:id` *(Agent, Supervisor)* — Manually escalate a complaint with reason.

## Analytics (`/api/analytics`)
- `GET /api/analytics/dashboard` — Role-aware KPI counts and 5 most recently updated complaints.
- `GET /api/analytics/resolution-time` *(Agent, Supervisor)* — Average & median resolution hours, SLA compliance percentage, status/priority/category breakdowns, and agent workload metrics.
