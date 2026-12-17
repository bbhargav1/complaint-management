import express from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { Complaint } from '../models/Complaint.js';
import { Category } from '../models/Category.js';
import { Assignment } from '../models/Assignment.js';
import { Message } from '../models/Message.js';
import { Resolution } from '../models/Resolution.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadAttachments } from '../middleware/upload.js';
import { assertCanViewComplaint, buildRoleListFilter } from '../services/accessService.js';
import { computeSlaWindow, evaluateSlaState } from '../services/slaService.js';
import { generateTicketNumber } from '../services/ticketNumberService.js';
import { AppError } from '../utils/AppError.js';

const router = express.Router();

const createComplaintSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(160),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(5000),
  categoryId: z.string().trim().min(1, 'Category is required'),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  isPrivate: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((val) => (val === undefined ? false : val === true || val === 'true'))
});

const triageSchema = z.object({
  categoryId: z.string().trim().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  isPrivate: z.boolean().optional(),
  note: z.string().trim().max(500).optional().default('')
});

const assignSchema = z.object({
  assignedTo: z.string().trim().optional(),
  note: z.string().trim().max(500).optional().default('')
});

const statusUpdateSchema = z.object({
  status: z.enum([
    'open',
    'triaged',
    'assigned',
    'in_progress',
    'waiting_customer',
    'resolved',
    'closed',
    'reopened'
  ]),
  note: z.string().trim().max(1000).optional().default(''),
  resolutionNote: z.string().trim().max(3000).optional()
});

const messageSchema = z.object({
  body: z.string().trim().min(1, 'Message body cannot be empty').max(4000),
  isInternalNote: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((val) => val === true || val === 'true')
});

const resolveSchema = z.object({
  resolutionNote: z
    .string()
    .trim()
    .min(5, 'Resolution note is required (minimum 5 characters)')
    .max(3000),
  rootCause: z.string().trim().max(1000).optional().default(''),
  correctiveAction: z.string().trim().max(1000).optional().default('')
});

const reopenSchema = z.object({
  reopenReason: z
    .string()
    .trim()
    .min(5, 'Reopen reason is required (minimum 5 characters)')
    .max(1000)
});

const linkSchema = z.object({
  targetComplaintId: z.string().trim().min(1, 'Target complaint ID is required'),
  linkType: z.enum(['duplicate_of', 'related_to', 'blocks'])
});

function mapUploadedFiles(files, userId) {
  if (!Array.isArray(files) || files.length === 0) return [];
  return files.map((file) => ({
    filename: file.filename,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    uploadedBy: userId,
    uploadedAt: new Date()
  }));
}

async function applyResolution({ complaint, user, resolutionNote, rootCause = '', correctiveAction = '', targetStatus = 'resolved' }) {
  const trimmed = (resolutionNote || '').trim();
  if (trimmed.length < 5) {
    throw new AppError(
      'Closure or resolution requires a resolution note (minimum 5 characters).',
      400,
      'RESOLUTION_NOTE_REQUIRED'
    );
  }

  const now = new Date();
  const prevStatus = complaint.status;

  const resolution = await Resolution.create({
    complaintId: complaint._id,
    resolvedBy: user._id,
    resolutionNote: trimmed,
    rootCause,
    correctiveAction,
    resolvedAt: now,
    customerConfirmed: targetStatus === 'closed' && user.role === 'customer'
  });

  complaint.status = targetStatus;
  complaint.sla.resolvedAt = now;
  if (now > new Date(complaint.sla.resolutionDueAt)) {
    complaint.sla.resolutionBreached = true;
  }
  complaint.statusHistory.push({
    fromStatus: prevStatus,
    toStatus: targetStatus,
    changedBy: user._id,
    changedByRole: user.role,
    note: trimmed,
    timestamp: now
  });

  await complaint.save();
  return resolution;
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const {
      search,
      status,
      priority,
      categoryId,
      queue,
      slaState,
      isEscalated,
      page = '1',
      limit = '20'
    } = req.query;

    const baseFilter = buildRoleListFilter(req.user);
    const andConditions = [baseFilter];

    if (status && status !== 'all') {
      andConditions.push({ status });
    }
    if (priority && priority !== 'all') {
      andConditions.push({ priority });
    }
    if (categoryId && categoryId !== 'all') {
      andConditions.push({ categoryId });
    }
    if (isEscalated === 'true') {
      andConditions.push({ isEscalated: true });
    }
    if (queue === 'unassigned') {
      andConditions.push({
        assignedTo: null,
        status: { $nin: ['resolved', 'closed'] }
      });
    } else if (queue === 'mine') {
      andConditions.push({ assignedTo: req.user._id });
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      andConditions.push({
        $or: [{ title: regex }, { description: regex }, { ticketNumber: regex }]
      });
    }

    const queryFilter = andConditions.length > 1 ? { $and: andConditions } : andConditions[0];

    const pageNum = Math.max(1, Number.parseInt(String(page), 10) || 1);
    const limitNum = Math.min(100, Math.max(1, Number.parseInt(String(limit), 10) || 20));

    let complaints = await Complaint.find(queryFilter)
      .sort({ isEscalated: -1, createdAt: -1 })
      .populate('categoryId', 'name slug defaultPriority')
      .populate('customerId', 'name email')
      .populate('assignedTo', 'name email role')
      .lean();

    const now = new Date();
    complaints = complaints.map((c) => ({
      ...c,
      slaState: evaluateSlaState(c, now)
    }));

    if (slaState && slaState !== 'all') {
      complaints = complaints.filter((c) => c.slaState.state === slaState);
    }

    const total = complaints.length;
    const totalPages = Math.max(1, Math.ceil(total / limitNum));
    const offset = (pageNum - 1) * limitNum;
    const paged = complaints.slice(offset, offset + limitNum);

    res.json({
      complaints: paged,
      total,
      page: pageNum,
      totalPages
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAuth,
  uploadAttachments.array('attachments', 5),
  validateBody(createComplaintSchema),
  async (req, res, next) => {
    try {
      const { title, description, categoryId, priority, isPrivate } = req.validatedBody;

      const category = await Category.findById(categoryId).lean();
      if (!category || !category.isActive) {
        return next(new AppError('Selected category does not exist or is inactive.', 400, 'INVALID_CATEGORY'));
      }

      const effectivePriority = priority || category.defaultPriority || 'medium';
      const now = new Date();
      const sla = computeSlaWindow(category, effectivePriority, now);
      const ticketNumber = await generateTicketNumber();
      const attachments = mapUploadedFiles(req.files, req.user._id);

      const complaint = await Complaint.create({
        ticketNumber,
        title,
        description,
        customerId: req.user._id,
        categoryId: category._id,
        priority: effectivePriority,
        status: 'open',
        isPrivate,
        attachments,
        sla,
        statusHistory: [
          {
            fromStatus: null,
            toStatus: 'open',
            changedBy: req.user._id,
            changedByRole: req.user.role,
            note: 'Complaint submitted',
            timestamp: now
          }
        ]
      });

      const populated = await Complaint.findById(complaint._id)
        .populate('categoryId', 'name slug')
        .populate('customerId', 'name email')
        .lean();

      res.status(201).json({
        complaint: {
          ...populated,
          slaState: evaluateSlaState(populated, now)
        }
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const complaint = await Complaint.findById(req.params.id)
      .populate('customerId', 'name email role')
      .populate('categoryId', 'name slug slaResponseHours slaResolutionHours')
      .populate('assignedTo', 'name email role department')
      .populate('duplicateOf', 'ticketNumber title status')
      .populate('linkedComplaints.complaintId', 'ticketNumber title status priority')
      .populate('statusHistory.changedBy', 'name role')
      .lean();

    if (!complaint) {
      return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
    }

    assertCanViewComplaint(req.user, complaint);

    const messageFilter = { complaintId: complaint._id };
    if (req.user.role === 'customer') {
      messageFilter.isInternalNote = false;
    }

    const [messages, assignments, resolutions] = await Promise.all([
      Message.find(messageFilter)
        .sort({ createdAt: 1 })
        .populate('authorId', 'name email role')
        .lean(),
      Assignment.find({ complaintId: complaint._id })
        .sort({ assignedAt: -1 })
        .populate('assignedTo', 'name email role')
        .populate('assignedBy', 'name role')
        .lean(),
      Resolution.find({ complaintId: complaint._id })
        .sort({ createdAt: -1 })
        .populate('resolvedBy', 'name role')
        .populate('confirmedBy', 'name role')
        .populate('reopenedBy', 'name role')
        .lean()
    ]);

    res.json({
      complaint: {
        ...complaint,
        slaState: evaluateSlaState(complaint)
      },
      messages,
      assignments: req.user.role === 'customer' ? [] : assignments,
      resolutions
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/triage',
  requireAuth,
  requireRole('agent', 'supervisor'),
  validateBody(triageSchema),
  async (req, res, next) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) {
        return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
      }
      assertCanViewComplaint(req.user, complaint);

      const { categoryId, priority, isPrivate, note } = req.validatedBody;
      let category = await Category.findById(categoryId || complaint.categoryId).lean();
      if (!category) {
        return next(new AppError('Category not found.', 400, 'INVALID_CATEGORY'));
      }

      const prevStatus = complaint.status;
      const prevPriority = complaint.priority;
      const prevCategoryId = String(complaint.categoryId);

      if (categoryId) complaint.categoryId = category._id;
      if (priority) complaint.priority = priority;
      if (typeof isPrivate === 'boolean') complaint.isPrivate = isPrivate;

      if (
        (priority && priority !== prevPriority) ||
        (categoryId && categoryId !== prevCategoryId)
      ) {
        const updatedSla = computeSlaWindow(category, complaint.priority, complaint.createdAt);
        updatedSla.firstRespondedAt = complaint.sla.firstRespondedAt;
        updatedSla.resolvedAt = complaint.sla.resolvedAt;
        complaint.sla = updatedSla;
      }

      if (complaint.status === 'open' || complaint.status === 'reopened') {
        complaint.status = 'triaged';
      }

      complaint.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: complaint.status,
        changedBy: req.user._id,
        changedByRole: req.user.role,
        note: note || `Triaged (Category: ${category.name}, Priority: ${complaint.priority})`,
        timestamp: new Date()
      });

      await complaint.save();
      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/assign',
  requireAuth,
  requireRole('agent', 'supervisor'),
  validateBody(assignSchema),
  async (req, res, next) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) {
        return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
      }
      assertCanViewComplaint(req.user, complaint);

      const targetAssigneeId = req.validatedBody.assignedTo || String(req.user._id);
      if (req.user.role === 'agent' && targetAssigneeId !== String(req.user._id)) {
        return next(
          new AppError('Support agents can only self-claim complaints. Supervisors assign to others.', 403, 'FORBIDDEN')
        );
      }

      const assignee = await User.findById(targetAssigneeId).lean();
      if (!assignee || !assignee.isActive || !['agent', 'supervisor'].includes(assignee.role)) {
        return next(new AppError('Selected assignee must be an active support agent or supervisor.', 400, 'INVALID_ASSIGNEE'));
      }

      const now = new Date();
      await Assignment.updateMany(
        { complaintId: complaint._id, isActive: true },
        { $set: { isActive: false, unassignedAt: now } }
      );

      const assignment = await Assignment.create({
        complaintId: complaint._id,
        assignedTo: assignee._id,
        assignedBy: req.user._id,
        note: req.validatedBody.note || '',
        assignedAt: now,
        isActive: true
      });

      const prevStatus = complaint.status;
      complaint.assignedTo = assignee._id;
      if (['open', 'triaged', 'reopened'].includes(complaint.status)) {
        complaint.status = 'assigned';
      }

      complaint.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: complaint.status,
        changedBy: req.user._id,
        changedByRole: req.user.role,
        note: req.validatedBody.note || `Assigned to ${assignee.name}`,
        timestamp: now
      });

      await complaint.save();
      res.json({ complaint, assignment });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/status',
  requireAuth,
  requireRole('agent', 'supervisor'),
  validateBody(statusUpdateSchema),
  async (req, res, next) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) {
        return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
      }
      assertCanViewComplaint(req.user, complaint);

      const { status, note, resolutionNote } = req.validatedBody;

      if (status === 'resolved' || status === 'closed') {
        const existingResolution = await Resolution.findOne({ complaintId: complaint._id }).sort({ createdAt: -1 });
        const hasValidExisting =
          existingResolution &&
          !existingResolution.reopened &&
          existingResolution.resolutionNote?.trim().length >= 5;

        if (!resolutionNote && !(status === 'closed' && hasValidExisting)) {
          return next(
            new AppError(
              'Closure or resolution requires a resolution note (minimum 5 characters).',
              400,
              'RESOLUTION_NOTE_REQUIRED'
            )
          );
        }

        if (resolutionNote) {
          await applyResolution({
            complaint,
            user: req.user,
            resolutionNote,
            targetStatus: status
          });
          return res.json({ complaint });
        }
      }

      const prevStatus = complaint.status;
      complaint.status = status;
      complaint.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: status,
        changedBy: req.user._id,
        changedByRole: req.user.role,
        note: note || `Status changed from ${prevStatus} to ${status}`,
        timestamp: new Date()
      });

      await complaint.save();
      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/messages',
  requireAuth,
  uploadAttachments.array('attachments', 5),
  validateBody(messageSchema),
  async (req, res, next) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) {
        return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
      }
      assertCanViewComplaint(req.user, complaint);

      const { body, isInternalNote } = req.validatedBody;
      if (req.user.role === 'customer' && isInternalNote) {
        return next(new AppError('Customers cannot create internal notes.', 403, 'FORBIDDEN'));
      }

      const attachments = mapUploadedFiles(req.files, req.user._id).map(
        ({ filename, originalName, mimeType, size }) => ({
          filename,
          originalName,
          mimeType,
          size
        })
      );

      const now = new Date();
      const message = await Message.create({
        complaintId: complaint._id,
        authorId: req.user._id,
        authorRole: req.user.role,
        body,
        isInternalNote: Boolean(isInternalNote),
        attachments
      });

      let complaintChanged = false;

      if (['agent', 'supervisor'].includes(req.user.role) && !isInternalNote) {
        if (!complaint.sla.firstRespondedAt) {
          complaint.sla.firstRespondedAt = now;
          if (now > new Date(complaint.sla.firstResponseDueAt)) {
            complaint.sla.responseBreached = true;
          }
          complaintChanged = true;
        }
        if (['assigned', 'triaged'].includes(complaint.status)) {
          const prevStatus = complaint.status;
          complaint.status = 'in_progress';
          complaint.statusHistory.push({
            fromStatus: prevStatus,
            toStatus: 'in_progress',
            changedBy: req.user._id,
            changedByRole: req.user.role,
            note: 'Agent replied to customer',
            timestamp: now
          });
          complaintChanged = true;
        }
      } else if (req.user.role === 'customer' && complaint.status === 'waiting_customer') {
        complaint.status = 'in_progress';
        complaint.statusHistory.push({
          fromStatus: 'waiting_customer',
          toStatus: 'in_progress',
          changedBy: req.user._id,
          changedByRole: 'customer',
          note: 'Customer posted an update',
          timestamp: now
        });
        complaintChanged = true;
      }

      if (complaintChanged) {
        await complaint.save();
      }

      const populatedMessage = await Message.findById(message._id)
        .populate('authorId', 'name email role')
        .lean();

      res.status(201).json({ message: populatedMessage });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/resolve',
  requireAuth,
  requireRole('agent', 'supervisor'),
  validateBody(resolveSchema),
  async (req, res, next) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) {
        return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
      }
      assertCanViewComplaint(req.user, complaint);

      if (complaint.status === 'closed') {
        return next(new AppError('Complaint is already closed.', 400, 'ALREADY_CLOSED'));
      }

      const resolution = await applyResolution({
        complaint,
        user: req.user,
        resolutionNote: req.validatedBody.resolutionNote,
        rootCause: req.validatedBody.rootCause,
        correctiveAction: req.validatedBody.correctiveAction,
        targetStatus: 'resolved'
      });

      res.json({ complaint, resolution });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/:id/confirm', requireAuth, async (req, res, next) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
    }
    assertCanViewComplaint(req.user, complaint);

    if (req.user.role === 'agent') {
      return next(new AppError('Only the customer or a supervisor can confirm closure.', 403, 'FORBIDDEN'));
    }
    if (complaint.status !== 'resolved') {
      return next(new AppError('Only resolved complaints can be confirmed and closed.', 400, 'INVALID_STATUS'));
    }

    const latestResolution = await Resolution.findOne({ complaintId: complaint._id }).sort({ createdAt: -1 });
    if (!latestResolution || !latestResolution.resolutionNote?.trim()) {
      return next(
        new AppError('Closure requires a resolution note.', 400, 'RESOLUTION_NOTE_REQUIRED')
      );
    }

    const now = new Date();
    latestResolution.customerConfirmed = true;
    latestResolution.confirmedBy = req.user._id;
    latestResolution.confirmedAt = now;
    await latestResolution.save();

    complaint.status = 'closed';
    complaint.statusHistory.push({
      fromStatus: 'resolved',
      toStatus: 'closed',
      changedBy: req.user._id,
      changedByRole: req.user.role,
      note: 'Resolution confirmed and complaint closed',
      timestamp: now
    });

    await complaint.save();
    res.json({ complaint, resolution: latestResolution });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/reopen',
  requireAuth,
  validateBody(reopenSchema),
  async (req, res, next) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) {
        return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
      }
      assertCanViewComplaint(req.user, complaint);

      if (!['resolved', 'closed'].includes(complaint.status)) {
        return next(new AppError('Only resolved or closed complaints can be reopened.', 400, 'INVALID_STATUS'));
      }

      const now = new Date();
      const prevStatus = complaint.status;
      const latestResolution = await Resolution.findOne({ complaintId: complaint._id }).sort({ createdAt: -1 });
      if (latestResolution) {
        latestResolution.reopened = true;
        latestResolution.reopenedBy = req.user._id;
        latestResolution.reopenedAt = now;
        latestResolution.reopenReason = req.validatedBody.reopenReason;
        await latestResolution.save();
      }

      complaint.status = 'reopened';
      complaint.reopenCount = (complaint.reopenCount || 0) + 1;
      complaint.sla.resolvedAt = null;
      complaint.statusHistory.push({
        fromStatus: prevStatus,
        toStatus: 'reopened',
        changedBy: req.user._id,
        changedByRole: req.user.role,
        note: `Reopened: ${req.validatedBody.reopenReason}`,
        timestamp: now
      });

      await complaint.save();
      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/links',
  requireAuth,
  requireRole('agent', 'supervisor'),
  validateBody(linkSchema),
  async (req, res, next) => {
    try {
      const { targetComplaintId, linkType } = req.validatedBody;
      if (targetComplaintId === req.params.id) {
        return next(new AppError('A complaint cannot be linked to itself.', 400, 'INVALID_LINK'));
      }

      const [complaint, target] = await Promise.all([
        Complaint.findById(req.params.id),
        Complaint.findById(targetComplaintId)
      ]);

      if (!complaint || !target) {
        return next(new AppError('Complaint or target complaint not found.', 404, 'NOT_FOUND'));
      }
      assertCanViewComplaint(req.user, complaint);
      assertCanViewComplaint(req.user, target);

      const alreadyLinked = complaint.linkedComplaints.some(
        (l) => String(l.complaintId) === targetComplaintId && l.linkType === linkType
      );
      if (alreadyLinked) {
        return next(new AppError('This complaint link already exists.', 409, 'DUPLICATE_LINK'));
      }

      complaint.linkedComplaints.push({
        complaintId: target._id,
        linkType,
        linkedBy: req.user._id,
        linkedAt: new Date()
      });

      if (linkType === 'duplicate_of') {
        complaint.duplicateOf = target._id;
      }

      complaint.statusHistory.push({
        fromStatus: complaint.status,
        toStatus: complaint.status,
        changedBy: req.user._id,
        changedByRole: req.user.role,
        note: `Linked ${linkType.replace('_', ' ')} ${target.ticketNumber}`,
        timestamp: new Date()
      });

      await complaint.save();
      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id/attachments/:filename', requireAuth, async (req, res, next) => {
  try {
    const complaint = await Complaint.findById(req.params.id).lean();
    if (!complaint) {
      return next(new AppError('Complaint not found.', 404, 'NOT_FOUND'));
    }
    assertCanViewComplaint(req.user, complaint);

    const requestedName = path.basename(req.params.filename);
    let attachment = complaint.attachments?.find((a) => a.filename === requestedName);

    if (!attachment) {
      const messages = await Message.find({
        complaintId: complaint._id,
        ...(req.user.role === 'customer' ? { isInternalNote: false } : {})
      }).lean();
      for (const m of messages) {
        const found = m.attachments?.find((a) => a.filename === requestedName);
        if (found) {
          attachment = found;
          break;
        }
      }
    }

    if (!attachment) {
      return next(new AppError('Attachment not found.', 404, 'NOT_FOUND'));
    }

    const filePath = path.resolve(env.uploadDir, requestedName);
    if (!filePath.startsWith(path.resolve(env.uploadDir)) || !fs.existsSync(filePath)) {
      return next(new AppError('Attachment file missing on server.', 404, 'FILE_MISSING'));
    }

    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${attachment.originalName.replace(/"/g, '')}"`);
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

export default router;
