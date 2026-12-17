import express from 'express';
import { Complaint } from '../models/Complaint.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { buildRoleListFilter } from '../services/accessService.js';
import { evaluateSlaState } from '../services/slaService.js';

const router = express.Router();

router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const roleFilter = buildRoleListFilter(req.user);
    const complaints = await Complaint.find(roleFilter)
      .populate('categoryId', 'name')
      .populate('assignedTo', 'name role')
      .lean();

    const now = new Date();
    const counts = {
      total: complaints.length,
      open: 0,
      inProgress: 0,
      waitingCustomer: 0,
      resolved: 0,
      closed: 0,
      reopened: 0,
      unassigned: 0,
      escalated: 0,
      overdueSla: 0,
      atRiskSla: 0
    };

    for (const c of complaints) {
      if (c.status === 'open' || c.status === 'triaged') counts.open += 1;
      if (c.status === 'assigned' || c.status === 'in_progress') counts.inProgress += 1;
      if (c.status === 'waiting_customer') counts.waitingCustomer += 1;
      if (c.status === 'resolved') counts.resolved += 1;
      if (c.status === 'closed') counts.closed += 1;
      if (c.status === 'reopened') counts.reopened += 1;
      if (!c.assignedTo && !['resolved', 'closed'].includes(c.status)) counts.unassigned += 1;
      if (c.isEscalated && !['resolved', 'closed'].includes(c.status)) counts.escalated += 1;

      const slaEval = evaluateSlaState(c, now);
      if (slaEval.state === 'overdue') counts.overdueSla += 1;
      if (slaEval.state === 'at_risk') counts.atRiskSla += 1;
    }

    const recentComplaints = await Complaint.find(roleFilter)
      .sort({ updatedAt: -1 })
      .limit(5)
      .populate('categoryId', 'name')
      .populate('customerId', 'name email')
      .populate('assignedTo', 'name email')
      .lean();

    res.json({
      counts,
      recentComplaints: recentComplaints.map((c) => ({
        ...c,
        slaState: evaluateSlaState(c, now)
      }))
    });
  } catch (err) {
    next(err);
  }
});

router.get('/resolution-time', requireAuth, requireRole('agent', 'supervisor'), async (req, res, next) => {
  try {
    const roleFilter = buildRoleListFilter(req.user);
    const complaints = await Complaint.find(roleFilter)
      .populate('categoryId', 'name')
      .populate('assignedTo', 'name email')
      .lean();

    const now = new Date();
    const resolvedDurationsHours = [];
    let slaMetCount = 0;
    let slaEvaluatedCount = 0;

    const byStatus = {};
    const byPriority = {};
    const byCategoryMap = new Map();
    const byAgentMap = new Map();

    for (const c of complaints) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      byPriority[c.priority] = (byPriority[c.priority] || 0) + 1;

      const catName = c.categoryId?.name || 'Uncategorized';
      if (!byCategoryMap.has(catName)) {
        byCategoryMap.set(catName, { category: catName, total: 0, resolved: 0, totalResolutionHours: 0 });
      }
      const catEntry = byCategoryMap.get(catName);
      catEntry.total += 1;

      if (c.assignedTo) {
        const agentKey = String(c.assignedTo._id);
        if (!byAgentMap.has(agentKey)) {
          byAgentMap.set(agentKey, {
            agentId: agentKey,
            agentName: c.assignedTo.name,
            activeCount: 0,
            resolvedCount: 0,
            totalResolutionHours: 0
          });
        }
        const agentEntry = byAgentMap.get(agentKey);
        if (['resolved', 'closed'].includes(c.status)) {
          agentEntry.resolvedCount += 1;
        } else {
          agentEntry.activeCount += 1;
        }
      }

      if (c.sla?.resolvedAt) {
        const hours = Math.max(
          0.1,
          (new Date(c.sla.resolvedAt).getTime() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60)
        );
        resolvedDurationsHours.push(hours);
        catEntry.resolved += 1;
        catEntry.totalResolutionHours += hours;

        if (c.assignedTo) {
          const agentEntry = byAgentMap.get(String(c.assignedTo._id));
          if (agentEntry) agentEntry.totalResolutionHours += hours;
        }

        slaEvaluatedCount += 1;
        if (!c.sla.resolutionBreached && new Date(c.sla.resolvedAt) <= new Date(c.sla.resolutionDueAt)) {
          slaMetCount += 1;
        }
      } else {
        const slaState = evaluateSlaState(c, now);
        if (slaState.state === 'overdue') {
          slaEvaluatedCount += 1;
        }
      }
    }

    resolvedDurationsHours.sort((a, b) => a - b);
    const avgResolutionHours =
      resolvedDurationsHours.length > 0
        ? Number(
            (
              resolvedDurationsHours.reduce((sum, h) => sum + h, 0) /
              resolvedDurationsHours.length
            ).toFixed(2)
          )
        : 0;

    let medianResolutionHours = 0;
    if (resolvedDurationsHours.length > 0) {
      const mid = Math.floor(resolvedDurationsHours.length / 2);
      medianResolutionHours =
        resolvedDurationsHours.length % 2 === 0
          ? Number(((resolvedDurationsHours[mid - 1] + resolvedDurationsHours[mid]) / 2).toFixed(2))
          : Number(resolvedDurationsHours[mid].toFixed(2));
    }

    const slaComplianceRate =
      slaEvaluatedCount > 0 ? Number(((slaMetCount / slaEvaluatedCount) * 100).toFixed(1)) : 100;

    const byCategory = Array.from(byCategoryMap.values()).map((item) => ({
      category: item.category,
      total: item.total,
      resolved: item.resolved,
      avgResolutionHours:
        item.resolved > 0 ? Number((item.totalResolutionHours / item.resolved).toFixed(2)) : 0
    }));

    const byAgent = Array.from(byAgentMap.values()).map((item) => ({
      agentId: item.agentId,
      agentName: item.agentName,
      activeCount: item.activeCount,
      resolvedCount: item.resolvedCount,
      avgResolutionHours:
        item.resolvedCount > 0
          ? Number((item.totalResolutionHours / item.resolvedCount).toFixed(2))
          : 0
    }));

    res.json({
      summary: {
        totalComplaints: complaints.length,
        resolvedCount: resolvedDurationsHours.length,
        avgResolutionHours,
        medianResolutionHours,
        slaComplianceRate,
        escalatedCount: complaints.filter((c) => c.isEscalated).length
      },
      byStatus,
      byPriority,
      byCategory,
      byAgent
    });
  } catch (err) {
    next(err);
  }
});

export default router;
