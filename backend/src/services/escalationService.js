import { Complaint } from '../models/Complaint.js';
import { EscalationRule } from '../models/EscalationRule.js';
import { User } from '../models/User.js';

const PRIORITY_ORDER = ['low', 'medium', 'high', 'critical'];

function bumpPriority(priority) {
  const idx = PRIORITY_ORDER.indexOf(priority);
  if (idx === -1 || idx === PRIORITY_ORDER.length - 1) return priority;
  return PRIORITY_ORDER[idx + 1];
}

export async function evaluateEscalations(actorUserId = null, now = new Date()) {
  const rules = await EscalationRule.find({ isActive: true }).lean();
  if (rules.length === 0) {
    return { evaluatedCount: 0, escalatedComplaints: [] };
  }

  const activeComplaints = await Complaint.find({
    status: { $nin: ['resolved', 'closed'] }
  });

  let systemActorId = actorUserId;
  if (!systemActorId) {
    const supervisor = await User.findOne({ role: 'supervisor', isActive: true }).select('_id').lean();
    systemActorId = supervisor?._id;
  }

  const escalatedComplaints = [];

  for (const complaint of activeComplaints) {
    let matchedRule = null;

    for (const rule of rules) {
      if (rule.priorityFilter !== 'all' && rule.priorityFilter !== complaint.priority) {
        continue;
      }

      const thresholdMs = (rule.thresholdValue || 0) * 60 * 1000;

      if (rule.triggerCondition === 'overdue_response') {
        if (
          !complaint.sla.firstRespondedAt &&
          now.getTime() > new Date(complaint.sla.firstResponseDueAt).getTime() + thresholdMs
        ) {
          matchedRule = rule;
          complaint.sla.responseBreached = true;
          break;
        }
      } else if (rule.triggerCondition === 'overdue_resolution') {
        if (now.getTime() > new Date(complaint.sla.resolutionDueAt).getTime() + thresholdMs) {
          matchedRule = rule;
          complaint.sla.resolutionBreached = true;
          break;
        }
      } else if (rule.triggerCondition === 'high_reopen_count') {
        if (complaint.reopenCount >= Math.max(1, rule.thresholdValue || 1)) {
          matchedRule = rule;
          break;
        }
      }
    }

    if (matchedRule && !complaint.isEscalated) {
      complaint.isEscalated = true;
      complaint.escalationLevel = (complaint.escalationLevel || 0) + 1;
      complaint.escalatedAt = now;
      complaint.escalationReason = `Auto-escalated by rule: ${matchedRule.name}`;

      if (matchedRule.actionBumpPriority) {
        complaint.priority = bumpPriority(complaint.priority);
      }

      if (systemActorId || complaint.customerId) {
        complaint.statusHistory.push({
          fromStatus: complaint.status,
          toStatus: complaint.status,
          changedBy: systemActorId || complaint.customerId,
          changedByRole: 'system',
          note: `Escalation triggered (${matchedRule.name})`,
          timestamp: now
        });
      }

      await complaint.save();
      escalatedComplaints.push({
        _id: complaint._id,
        ticketNumber: complaint.ticketNumber,
        title: complaint.title,
        priority: complaint.priority,
        escalationLevel: complaint.escalationLevel,
        escalationReason: complaint.escalationReason
      });
    } else if (complaint.isModified('sla')) {
      await complaint.save();
    }
  }

  return {
    evaluatedCount: activeComplaints.length,
    escalatedComplaints
  };
}
