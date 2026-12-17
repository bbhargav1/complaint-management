export type UserRole = 'customer' | 'agent' | 'supervisor';
export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type ComplaintStatus =
  | 'open'
  | 'triaged'
  | 'assigned'
  | 'in_progress'
  | 'waiting_customer'
  | 'resolved'
  | 'closed'
  | 'reopened';

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  department?: string;
  isTestRecord?: boolean;
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description: string;
  defaultPriority: Priority;
  slaResponseHours: number;
  slaResolutionHours: number;
  isActive: boolean;
}

export interface Attachment {
  _id?: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedAt?: string;
}

export interface SlaInfo {
  policyName: string;
  firstResponseDueAt: string;
  resolutionDueAt: string;
  firstRespondedAt?: string | null;
  resolvedAt?: string | null;
  responseBreached: boolean;
  resolutionBreached: boolean;
}

export interface SlaEval {
  state: 'on_track' | 'at_risk' | 'overdue' | 'met' | 'breached' | 'unknown';
  responseOverdue: boolean;
  resolutionOverdue: boolean;
}

export interface StatusHistoryEntry {
  _id?: string;
  fromStatus: string | null;
  toStatus: string;
  changedBy?: { _id: string; name: string; role: string } | string;
  changedByRole: string;
  note: string;
  timestamp: string;
}

export interface LinkedComplaint {
  _id?: string;
  complaintId: {
    _id: string;
    ticketNumber: string;
    title: string;
    status: ComplaintStatus;
    priority: Priority;
  };
  linkType: 'duplicate_of' | 'related_to' | 'blocks';
  linkedAt: string;
}

export interface Complaint {
  _id: string;
  ticketNumber: string;
  title: string;
  description: string;
  customerId: { _id: string; name: string; email: string } | string;
  categoryId: { _id: string; name: string; slug: string; slaResponseHours?: number; slaResolutionHours?: number } | string;
  priority: Priority;
  status: ComplaintStatus;
  isPrivate: boolean;
  assignedTo?: { _id: string; name: string; email: string; role?: string; department?: string } | null;
  attachments: Attachment[];
  sla: SlaInfo;
  slaState?: SlaEval;
  isEscalated: boolean;
  escalationLevel: number;
  escalatedAt?: string | null;
  escalationReason?: string;
  duplicateOf?: { _id: string; ticketNumber: string; title: string; status: ComplaintStatus } | null;
  linkedComplaints?: LinkedComplaint[];
  reopenCount: number;
  statusHistory: StatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintMessage {
  _id: string;
  complaintId: string;
  authorId: { _id: string; name: string; email: string; role: UserRole };
  authorRole: UserRole;
  body: string;
  isInternalNote: boolean;
  attachments: Attachment[];
  createdAt: string;
}

export interface AssignmentRecord {
  _id: string;
  assignedTo: { _id: string; name: string; email: string; role: UserRole };
  assignedBy: { _id: string; name: string; role: UserRole };
  note: string;
  assignedAt: string;
  unassignedAt?: string | null;
  isActive: boolean;
}

export interface ResolutionRecord {
  _id: string;
  resolvedBy: { _id: string; name: string; role: UserRole };
  resolutionNote: string;
  rootCause: string;
  correctiveAction: string;
  resolvedAt: string;
  customerConfirmed: boolean;
  confirmedBy?: { _id: string; name: string } | null;
  confirmedAt?: string | null;
  reopened: boolean;
  reopenedBy?: { _id: string; name: string } | null;
  reopenedAt?: string | null;
  reopenReason?: string;
}

export interface EscalationRule {
  _id: string;
  name: string;
  description: string;
  triggerCondition: 'overdue_response' | 'overdue_resolution' | 'high_reopen_count';
  priorityFilter: 'all' | Priority;
  thresholdValue: number;
  actionBumpPriority: boolean;
  actionNotifySupervisor: boolean;
  isActive: boolean;
}
