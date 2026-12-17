import express from 'express';
import { z } from 'zod';
import { EscalationRule } from '../models/EscalationRule.js';
import { Complaint } from '../models/Complaint.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { evaluateEscalations } from '../services/escalationService.js';
import { assertCanViewComplaint } from '../services/accessService.js';
import { AppError } from '../utils/AppError.js';

const router = express.Router();

const ruleSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(500).optional().default(''),
  triggerCondition: z.enum(['overdue_response', 'overdue_resolution', 'high_reopen_count']),
  priorityFilter: z.enum(['all', 'low', 'medium', 'high', 'critical']).default('all'),
  thresholdValue: z.coerce.number().int().min(0).default(0),
  actionBumpPriority: z.boolean().default(true),
  actionNotifySupervisor: z.boolean().default(true),
  isActive: z.boolean().default(true)
});

const manualEscalateSchema = z.object({
  reason: z.string().trim().min(5, 'Escalation reason must be at least 5 characters').max(500),
  bumpPriority: z.boolean().optional().default(true)
});

const PRIORITY_ORDER = ['low', 'medium', 'high', 'critical'];

router.get('/rules', requireAuth, requireRole('agent', 'supervisor'), async (_req, res, next) => {
  try {
    const rules = await EscalationRule.find().sort({ createdAt: -1 }).lean();
    res.json({ rules });
  } catch (err) {
    next(err);
  }
});

router.post('/rules', requireAuth, requireRole('supervisor'), validateBody(ruleSchema), async (req, res, next) => {
  try {
    const rule = await EscalationRule.create(req.validatedBody);
    res.status(201).json({ rule });
  } catch (err) {
    next(err);
  }
});

router.patch('/rules/:id', requireAuth, requireRole('supervisor'), validateBody(ruleSchema.partial()), async (req, res, next) => {
  try {
    const rule = await EscalationRule.findByIdAndUpdate(req.params.id, req.validatedBody, {
      new: true,
      runValidators: true
    });
    if (!rule) {
      return next(new AppError('Escalation rule not found.', 404, 'NOT_FOUND'));
    }
    res.json({ rule });
  } catch (err) {
    next(err);
  }
});

router.post('/evaluate', requireAuth, requireRole('agent', 'supervisor'), async (req, res, next) => {
  try {
    const result = await evaluateEscalations(req.user._id, new Date());
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/complaints/:id',
  requireAuth,
  requireRole('agent', 'supervisor'),
  validateBody(manualEscalateSchema),
  async (req, res, next) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) {
        return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
      }
      assertCanViewComplaint(req.user, complaint);

      if (complaint.status === 'closed') {
        return next(new AppError('Closed complaints cannot be escalated.', 400, 'INVALID_STATUS'));
      }

      complaint.isEscalated = true;
      complaint.escalationLevel = (complaint.escalationLevel || 0) + 1;
      complaint.escalatedAt = new Date();
      complaint.escalationReason = req.validatedBody.reason;

      if (req.validatedBody.bumpPriority) {
        const idx = PRIORITY_ORDER.indexOf(complaint.priority);
        if (idx !== -1 && idx < PRIORITY_ORDER.length - 1) {
          complaint.priority = PRIORITY_ORDER[idx + 1];
        }
      }

      complaint.statusHistory.push({
        fromStatus: complaint.status,
        toStatus: complaint.status,
        changedBy: req.user._id,
        changedByRole: req.user.role,
        note: `Manually escalated: ${req.validatedBody.reason}`,
        timestamp: new Date()
      });

      await complaint.save();
      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
