import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Complaint } from '../models/Complaint.js';
import { Assignment } from '../models/Assignment.js';
import { Message } from '../models/Message.js';
import { Resolution } from '../models/Resolution.js';
import { EscalationRule } from '../models/EscalationRule.js';
import { computeSlaWindow } from '../services/slaService.js';

export const SEED_ACCOUNTS = [
  {
    name: 'Alice Vance',
    email: 'alice.customer@example.test',
    password: 'Password123!',
    role: 'customer',
    department: 'Customer'
  },
  {
    name: 'Bob Mercer',
    email: 'bob.customer@example.test',
    password: 'Password123!',
    role: 'customer',
    department: 'Customer'
  },
  {
    name: 'Clara Chen',
    email: 'clara.agent@example.test',
    password: 'Password123!',
    role: 'agent',
    department: 'Tier 1 Support'
  },
  {
    name: 'David Patel',
    email: 'david.agent@example.test',
    password: 'Password123!',
    role: 'agent',
    department: 'Technical Escalations'
  },
  {
    name: 'Elena Rostova',
    email: 'elena.supervisor@example.test',
    password: 'Password123!',
    role: 'supervisor',
    department: 'Support Operations'
  }
];

export async function seedDatabaseIfEmpty() {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    return { skipped: true };
  }

  const usersByEmail = {};
  for (const acc of SEED_ACCOUNTS) {
    const passwordHash = await bcrypt.hash(acc.password, 10);
    const created = await User.create({
      name: acc.name,
      email: acc.email,
      passwordHash,
      role: acc.role,
      department: acc.department,
      isTestRecord: true
    });
    usersByEmail[acc.email] = created;
  }

  const categoriesData = [
    {
      name: 'Billing & Refunds',
      slug: 'billing-refunds',
      description: 'Duplicate charges, invoice corrections, and refund processing delays.',
      defaultPriority: 'high',
      slaResponseHours: 8,
      slaResolutionHours: 24,
      isTestRecord: true
    },
    {
      name: 'Technical Issue',
      slug: 'technical-issue',
      description: 'Application bugs, timeouts, integration errors, and system outages.',
      defaultPriority: 'high',
      slaResponseHours: 4,
      slaResolutionHours: 24,
      isTestRecord: true
    },
    {
      name: 'Account & Access',
      slug: 'account-access',
      description: 'Login lockouts, MFA issues, and permission or privacy concerns.',
      defaultPriority: 'critical',
      slaResponseHours: 2,
      slaResolutionHours: 12,
      isTestRecord: true
    },
    {
      name: 'Service Quality',
      slug: 'service-quality',
      description: 'Feedback on support interactions, policy clarity, and service standards.',
      defaultPriority: 'medium',
      slaResponseHours: 24,
      slaResolutionHours: 72,
      isTestRecord: true
    },
    {
      name: 'Delivery & Logistics',
      slug: 'delivery-logistics',
      description: 'Delayed shipments, damaged goods, and fulfillment tracking discrepancies.',
      defaultPriority: 'medium',
      slaResponseHours: 12,
      slaResolutionHours: 48,
      isTestRecord: true
    }
  ];

  const categories = await Category.insertMany(categoriesData);
  const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));

  await EscalationRule.insertMany([
    {
      name: 'Overdue First Response Escalation',
      description: 'Automatically escalates open complaints that miss their initial response SLA.',
      triggerCondition: 'overdue_response',
      priorityFilter: 'all',
      thresholdValue: 0,
      actionBumpPriority: true,
      actionNotifySupervisor: true,
      isActive: true,
      isTestRecord: true
    },
    {
      name: 'Overdue Resolution SLA Escalation',
      description: 'Escalates unresolved complaints past their target resolution deadline.',
      triggerCondition: 'overdue_resolution',
      priorityFilter: 'all',
      thresholdValue: 0,
      actionBumpPriority: true,
      actionNotifySupervisor: true,
      isActive: true,
      isTestRecord: true
    },
    {
      name: 'Repeated Reopen Escalation',
      description: 'Escalates complaints reopened 2 or more times for supervisor review.',
      triggerCondition: 'high_reopen_count',
      priorityFilter: 'all',
      thresholdValue: 2,
      actionBumpPriority: true,
      actionNotifySupervisor: true,
      isActive: true,
      isTestRecord: true
    }
  ]);

  const alice = usersByEmail['alice.customer@example.test'];
  const bob = usersByEmail['bob.customer@example.test'];
  const clara = usersByEmail['clara.agent@example.test'];
  const david = usersByEmail['david.agent@example.test'];
  const elena = usersByEmail['elena.supervisor@example.test'];

  const now = new Date();
  const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000);
  const year = now.getFullYear();

  // 1. Open unassigned complaint in queue
  const c1Created = hoursAgo(3);
  const c1 = await Complaint.create({
    ticketNumber: `CMP-${year}-0001`,
    title: 'Duplicate charge appeared on March subscription invoice',
    description:
      'I was billed twice for invoice #INV-88412 on March 14. Both transactions show as settled on my statement.',
    customerId: alice._id,
    categoryId: catBySlug['billing-refunds']._id,
    priority: 'high',
    status: 'open',
    isPrivate: false,
    sla: computeSlaWindow(catBySlug['billing-refunds'], 'high', c1Created),
    statusHistory: [
      {
        fromStatus: null,
        toStatus: 'open',
        changedBy: alice._id,
        changedByRole: 'customer',
        note: 'Complaint submitted',
        timestamp: c1Created
      }
    ],
    createdAt: c1Created,
    updatedAt: c1Created,
    isTestRecord: true
  });

  // 2. Private complaint isolated to Bob + assigned agent Clara + Supervisor
  const c2Created = hoursAgo(5);
  const c2 = await Complaint.create({
    ticketNumber: `CMP-${year}-0002`,
    title: 'Unauthorized password reset notification received',
    description:
      'I received a confidential account recovery alert at 02:15 AM that I did not initiate. Please audit session logs.',
    customerId: bob._id,
    categoryId: catBySlug['account-access']._id,
    priority: 'critical',
    status: 'in_progress',
    isPrivate: true,
    assignedTo: clara._id,
    sla: {
      ...computeSlaWindow(catBySlug['account-access'], 'critical', c2Created),
      firstRespondedAt: hoursAgo(4)
    },
    statusHistory: [
      {
        fromStatus: null,
        toStatus: 'open',
        changedBy: bob._id,
        changedByRole: 'customer',
        note: 'Complaint submitted',
        timestamp: c2Created
      },
      {
        fromStatus: 'open',
        toStatus: 'assigned',
        changedBy: elena._id,
        changedByRole: 'supervisor',
        note: 'Assigned to Clara Chen for security audit',
        timestamp: hoursAgo(4.5)
      },
      {
        fromStatus: 'assigned',
        toStatus: 'in_progress',
        changedBy: clara._id,
        changedByRole: 'agent',
        note: 'Investigating session IP logs',
        timestamp: hoursAgo(4)
      }
    ],
    createdAt: c2Created,
    updatedAt: hoursAgo(4),
    isTestRecord: true
  });

  await Assignment.create({
    complaintId: c2._id,
    assignedTo: clara._id,
    assignedBy: elena._id,
    note: 'Private security review',
    assignedAt: hoursAgo(4.5),
    isActive: true,
    isTestRecord: true
  });

  await Message.create([
    {
      complaintId: c2._id,
      authorId: clara._id,
      authorRole: 'agent',
      body: 'We have temporarily locked external token sessions and are verifying the origin IP.',
      isInternalNote: false,
      createdAt: hoursAgo(4),
      isTestRecord: true
    },
    {
      complaintId: c2._id,
      authorId: clara._id,
      authorRole: 'agent',
      body: 'Internal audit: Login attempt came from unrecognized ASN; MFA held.',
      isInternalNote: true,
      createdAt: hoursAgo(3.8),
      isTestRecord: true
    }
  ]);

  // 3. Overdue complaint ready for escalation check
  const c3Created = hoursAgo(36);
  const c3Sla = computeSlaWindow(catBySlug['technical-issue'], 'high', c3Created);
  const c3 = await Complaint.create({
    ticketNumber: `CMP-${year}-0003`,
    title: 'CSV export endpoint returns 504 gateway timeout on large reports',
    description:
      'Whenever exporting more than 5,000 rows from the billing ledger, the export spinner hangs and fails with 504.',
    customerId: alice._id,
    categoryId: catBySlug['technical-issue']._id,
    priority: 'high',
    status: 'assigned',
    isPrivate: false,
    assignedTo: david._id,
    sla: c3Sla,
    statusHistory: [
      {
        fromStatus: null,
        toStatus: 'open',
        changedBy: alice._id,
        changedByRole: 'customer',
        note: 'Complaint submitted',
        timestamp: c3Created
      },
      {
        fromStatus: 'open',
        toStatus: 'assigned',
        changedBy: david._id,
        changedByRole: 'agent',
        note: 'Self-claimed from queue',
        timestamp: hoursAgo(30)
      }
    ],
    createdAt: c3Created,
    updatedAt: hoursAgo(30),
    isTestRecord: true
  });

  await Assignment.create({
    complaintId: c3._id,
    assignedTo: david._id,
    assignedBy: david._id,
    note: 'Self-claimed from queue',
    assignedAt: hoursAgo(30),
    isActive: true,
    isTestRecord: true
  });

  // 4. Resolved complaint awaiting customer confirmation
  const c4Created = hoursAgo(18);
  const c4Resolved = hoursAgo(2);
  const c4Sla = {
    ...computeSlaWindow(catBySlug['delivery-logistics'], 'medium', c4Created),
    firstRespondedAt: hoursAgo(14),
    resolvedAt: c4Resolved
  };
  const c4 = await Complaint.create({
    ticketNumber: `CMP-${year}-0004`,
    title: 'Replacement hardware kit arrived with missing power adapter',
    description:
      'Package #TRK-4092 contained the router unit and Ethernet cable, but the 12V power adapter was missing from the box.',
    customerId: alice._id,
    categoryId: catBySlug['delivery-logistics']._id,
    priority: 'medium',
    status: 'resolved',
    isPrivate: false,
    assignedTo: clara._id,
    sla: c4Sla,
    statusHistory: [
      {
        fromStatus: null,
        toStatus: 'open',
        changedBy: alice._id,
        changedByRole: 'customer',
        note: 'Complaint submitted',
        timestamp: c4Created
      },
      {
        fromStatus: 'open',
        toStatus: 'assigned',
        changedBy: clara._id,
        changedByRole: 'agent',
        note: 'Assigned to Clara Chen',
        timestamp: hoursAgo(15)
      },
      {
        fromStatus: 'assigned',
        toStatus: 'resolved',
        changedBy: clara._id,
        changedByRole: 'agent',
        note: 'Dispatched replacement 12V power adapter via priority courier (#EXP-9921).',
        timestamp: c4Resolved
      }
    ],
    createdAt: c4Created,
    updatedAt: c4Resolved,
    isTestRecord: true
  });

  await Resolution.create({
    complaintId: c4._id,
    resolvedBy: clara._id,
    resolutionNote: 'Dispatched replacement 12V power adapter via priority courier (#EXP-9921).',
    rootCause: 'Warehouse kitting checklist missed accessory compartment.',
    correctiveAction: 'Added weight verification scan prior to sealing shipment.',
    resolvedAt: c4Resolved,
    customerConfirmed: false,
    isTestRecord: true
  });

  // 5. Closed complaint for analytics metrics
  const c5Created = hoursAgo(50);
  const c5Resolved = hoursAgo(38);
  const c5 = await Complaint.create({
    ticketNumber: `CMP-${year}-0005`,
    title: 'SSO SAML metadata certificate update failed on tenant portal',
    description:
      'Uploading the renewed IdP XML metadata returned an invalid signature error across our sandbox workspace.',
    customerId: bob._id,
    categoryId: catBySlug['technical-issue']._id,
    priority: 'medium',
    status: 'closed',
    isPrivate: false,
    assignedTo: david._id,
    sla: {
      ...computeSlaWindow(catBySlug['technical-issue'], 'medium', c5Created),
      firstRespondedAt: hoursAgo(47),
      resolvedAt: c5Resolved
    },
    statusHistory: [
      {
        fromStatus: null,
        toStatus: 'open',
        changedBy: bob._id,
        changedByRole: 'customer',
        note: 'Complaint submitted',
        timestamp: c5Created
      },
      {
        fromStatus: 'open',
        toStatus: 'resolved',
        changedBy: david._id,
        changedByRole: 'agent',
        note: 'Regenerated tenant metadata slot and verified SAML assertion handshake.',
        timestamp: c5Resolved
      },
      {
        fromStatus: 'resolved',
        toStatus: 'closed',
        changedBy: bob._id,
        changedByRole: 'customer',
        note: 'Resolution confirmed and complaint closed',
        timestamp: hoursAgo(36)
      }
    ],
    createdAt: c5Created,
    updatedAt: hoursAgo(36),
    isTestRecord: true
  });

  await Resolution.create({
    complaintId: c5._id,
    resolvedBy: david._id,
    resolutionNote: 'Regenerated tenant metadata slot and verified SAML assertion handshake.',
    rootCause: 'Stale SHA-1 fingerprint cached in tenant config.',
    correctiveAction: 'Cleared IdP cache and enabled SHA-256 certificate rollover.',
    resolvedAt: c5Resolved,
    customerConfirmed: true,
    confirmedBy: bob._id,
    confirmedAt: hoursAgo(36),
    isTestRecord: true
  });

  // 6. Related / duplicate complaint linked to c1
  const c6Created = hoursAgo(2);
  await Complaint.create({
    ticketNumber: `CMP-${year}-0006`,
    title: 'Second card authorization hold seen for March billing cycle',
    description:
      'Seeing a second pending/settled billing line item for the March renewal alongside invoice #INV-88412.',
    customerId: alice._id,
    categoryId: catBySlug['billing-refunds']._id,
    priority: 'medium',
    status: 'triaged',
    isPrivate: false,
    duplicateOf: c1._id,
    linkedComplaints: [
      {
        complaintId: c1._id,
        linkType: 'duplicate_of',
        linkedBy: clara._id,
        linkedAt: hoursAgo(1)
      }
    ],
    sla: computeSlaWindow(catBySlug['billing-refunds'], 'medium', c6Created),
    statusHistory: [
      {
        fromStatus: null,
        toStatus: 'open',
        changedBy: alice._id,
        changedByRole: 'customer',
        note: 'Complaint submitted',
        timestamp: c6Created
      },
      {
        fromStatus: 'open',
        toStatus: 'triaged',
        changedBy: clara._id,
        changedByRole: 'agent',
        note: `Linked as duplicate of ${c1.ticketNumber}`,
        timestamp: hoursAgo(1)
      }
    ],
    createdAt: c6Created,
    updatedAt: hoursAgo(1),
    isTestRecord: true
  });

  return { skipped: false };
}
