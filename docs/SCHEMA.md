# Database Schema Documentation (MongoDB / Mongoose)

Project: **Complaint Management System (`CM-PROJ-027` / `TEAM-19107`)**  
Database Engine: **MongoDB** via **Mongoose ODM**

All collections include `createdAt` / `updatedAt` timestamps and an `isTestRecord` boolean flag so fictional seeded test records remain isolated from real production records.

---

## 1. `users` (`User`)
Stores customer, support agent, and supervisor accounts.

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary identifier |
| `name` | String | Required, 2–100 chars |
| `email` | String | Required, unique, lowercase |
| `passwordHash` | String | Required, bcrypt hash, `select: false` |
| `role` | Enum | `customer` \| `agent` \| `supervisor` (default `customer`) |
| `department` | String | Default `'General'` |
| `isActive` | Boolean | Default `true` |
| `isTestRecord` | Boolean | Default `false` |

Indexes: `{ role: 1, isActive: 1 }`, unique `email`.

---

## 2. `categories` (`Category`)
Defines complaint categories and base SLA response/resolution targets.

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary identifier |
| `name` | String | Required, unique, 2–80 chars |
| `slug` | String | Required, unique, lowercase |
| `description` | String | Max 400 chars |
| `defaultPriority` | Enum | `low` \| `medium` \| `high` \| `critical` |
| `slaResponseHours` | Number | Required, 1–720 |
| `slaResolutionHours` | Number | Required, 1–2160 (`>= slaResponseHours`) |
| `isActive` | Boolean | Default `true` |
| `isTestRecord` | Boolean | Default `false` |

---

## 3. `complaints` (`Complaint`)
Core complaint record with embedded SLA tracking, attachments, linked issues, and full status audit trail.

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary identifier |
| `ticketNumber` | String | Required, unique (`CMP-YYYY-XXXX`) |
| `title` | String | Required, 5–160 chars |
| `description` | String | Required, 10–5000 chars |
| `customerId` | ObjectId → `User` | Required owner |
| `categoryId` | ObjectId → `Category` | Required category |
| `priority` | Enum | `low` \| `medium` \| `high` \| `critical` |
| `status` | Enum | `open`, `triaged`, `assigned`, `in_progress`, `waiting_customer`, `resolved`, `closed`, `reopened` |
| `isPrivate` | Boolean | Default `true`; restricts access to owner, assigned agent, and supervisors |
| `assignedTo` | ObjectId → `User` | Nullable current assignee |
| `attachments` | Array | `{ filename, originalName, mimeType, size, uploadedBy, uploadedAt }` |
| `sla` | Subdocument | `{ policyName, firstResponseDueAt, resolutionDueAt, firstRespondedAt, resolvedAt, responseBreached, resolutionBreached }` |
| `isEscalated` | Boolean | Default `false` |
| `escalationLevel` | Number | Default `0` |
| `escalatedAt` | Date | Nullable |
| `escalationReason` | String | Reason for escalation |
| `duplicateOf` | ObjectId → `Complaint` | Nullable master ticket reference |
| `linkedComplaints` | Array | `{ complaintId, linkType ('duplicate_of' \| 'related_to' \| 'blocks'), linkedBy, linkedAt }` |
| `reopenCount` | Number | Default `0` |
| `statusHistory` | Array | `{ fromStatus, toStatus, changedBy, changedByRole, note, timestamp }` |
| `isTestRecord` | Boolean | Default `false` |

Indexes: `{ customerId: 1, createdAt: -1 }`, `{ assignedTo: 1, status: 1 }`, `{ status: 1, priority: 1, 'sla.resolutionDueAt': 1 }`, text index on `title`, `description`, `ticketNumber`.

---

## 4. `assignments` (`Assignment`)
Tracks ownership assignments and reassignments over time.

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary identifier |
| `complaintId` | ObjectId → `Complaint` | Required |
| `assignedTo` | ObjectId → `User` | Required agent/supervisor |
| `assignedBy` | ObjectId → `User` | Required actor |
| `note` | String | Max 500 chars |
| `assignedAt` | Date | Assignment timestamp |
| `unassignedAt` | Date | Nullable |
| `isActive` | Boolean | Active ownership indicator |

---

## 5. `messages` (`Message`)
Stores customer-facing updates and staff-only internal notes.

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary identifier |
| `complaintId` | ObjectId → `Complaint` | Required |
| `authorId` | ObjectId → `User` | Required |
| `authorRole` | Enum | `customer` \| `agent` \| `supervisor` |
| `body` | String | Required, 1–4000 chars |
| `isInternalNote` | Boolean | Default `false`; filtered out for customers server-side |
| `attachments` | Array | `{ filename, originalName, mimeType, size }` |

---

## 6. `resolutions` (`Resolution`)
Tracks resolution notes, root cause, corrective action, customer confirmation, and reopening history.

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary identifier |
| `complaintId` | ObjectId → `Complaint` | Required |
| `resolvedBy` | ObjectId → `User` | Required |
| `resolutionNote` | String | Required, min 5 chars (enforced before resolution/closure) |
| `rootCause` | String | Optional |
| `correctiveAction` | String | Optional |
| `resolvedAt` | Date | Default now |
| `customerConfirmed` | Boolean | Default `false` |
| `confirmedBy` | ObjectId → `User` | Nullable |
| `confirmedAt` | Date | Nullable |
| `reopened` | Boolean | Default `false` |
| `reopenedBy` | ObjectId → `User` | Nullable |
| `reopenedAt` | Date | Nullable |
| `reopenReason` | String | Required when reopening |

---

## 7. `escalationrules` (`EscalationRule`)
Configures automated overdue SLA and repeated reopen escalation triggers.

| Field | Type | Constraints / Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary identifier |
| `name` | String | Required, unique |
| `description` | String | Optional |
| `triggerCondition` | Enum | `overdue_response` \| `overdue_resolution` \| `high_reopen_count` |
| `priorityFilter` | Enum | `all` \| `low` \| `medium` \| `high` \| `critical` |
| `thresholdValue` | Number | Minutes past due (or reopen count) |
| `actionBumpPriority` | Boolean | Default `true` |
| `actionNotifySupervisor` | Boolean | Default `true` |
| `isActive` | Boolean | Default `true` |
