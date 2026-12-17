import express from 'express';
import { z } from 'zod';
import { Category } from '../models/Category.js';
import { Complaint } from '../models/Complaint.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { AppError } from '../utils/AppError.js';

const router = express.Router();

const categoryCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional().default(''),
  defaultPriority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  slaResponseHours: z.coerce.number().int().min(1).max(720).default(24),
  slaResolutionHours: z.coerce.number().int().min(1).max(2160).default(72),
  isActive: z.boolean().optional().default(true)
});

const categoryUpdateSchema = categoryCreateSchema.partial();

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const filter = req.query.includeInactive === 'true' ? {} : { isActive: true };
    const categories = await Category.find(filter).sort({ name: 1 }).lean();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('supervisor'), validateBody(categoryCreateSchema), async (req, res, next) => {
  try {
    const data = req.validatedBody;
    if (data.slaResolutionHours < data.slaResponseHours) {
      return next(
        new AppError('Resolution SLA hours must be greater than or equal to response SLA hours.', 400, 'INVALID_SLA')
      );
    }
    const category = await Category.create({
      ...data,
      slug: slugify(data.name)
    });
    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('supervisor'), validateBody(categoryUpdateSchema), async (req, res, next) => {
  try {
    const updates = { ...req.validatedBody };
    if (updates.name) {
      updates.slug = slugify(updates.name);
    }

    const existing = await Category.findById(req.params.id);
    if (!existing) {
      return next(new AppError('Category not found.', 404, 'NOT_FOUND'));
    }

    const nextResp = updates.slaResponseHours ?? existing.slaResponseHours;
    const nextRes = updates.slaResolutionHours ?? existing.slaResolutionHours;
    if (nextRes < nextResp) {
      return next(
        new AppError('Resolution SLA hours must be greater than or equal to response SLA hours.', 400, 'INVALID_SLA')
      );
    }

    Object.assign(existing, updates);
    await existing.save();
    res.json({ category: existing });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('supervisor'), async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return next(new AppError('Category not found.', 404, 'NOT_FOUND'));
    }

    const inUse = await Complaint.exists({ categoryId: category._id });
    if (inUse) {
      category.isActive = false;
      await category.save();
      return res.json({
        message: 'Category is referenced by existing complaints and was deactivated instead of deleted.',
        category
      });
    }

    await category.deleteOne();
    res.json({ message: 'Category deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
