import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const statusHistorySchema = new mongoose.Schema(
  {
    fromStatus: { type: String, default: null },
    toStatus: { type: String, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    changedByRole: { type: String, enum: ['customer', 'agent', 'supervisor', 'system'], required: true },
    note: { type: String, trim: true, default: '' },
    timestamp: { type: Date, default: Date.now }
  },
  { _id: true }
);

const linkedComplaintSchema = new mongoose.Schema(
  {
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
    linkType: {
      type: String,
      enum: ['duplicate_of', 'related_to', 'blocks'],
      required: true
    },
    linkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    linkedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const slaSchema = new mongoose.Schema(
  {
    policyName: { type: String, required: true },
    firstResponseDueAt: { type: Date, required: true },
    resolutionDueAt: { type: Date, required: true },
    firstRespondedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    responseBreached: { type: Boolean, default: false },
    resolutionBreached: { type: Boolean, default: false }
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 160
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 5000
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      required: true
    },
    status: {
      type: String,
      enum: ['open', 'triaged', 'assigned', 'in_progress', 'waiting_customer', 'resolved', 'closed', 'reopened'],
      default: 'open',
      required: true
    },
    isPrivate: {
      type: Boolean,
      default: true
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    attachments: [attachmentSchema],
    sla: {
      type: slaSchema,
      required: true
    },
    isEscalated: {
      type: Boolean,
      default: false
    },
    escalationLevel: {
      type: Number,
      default: 0,
      min: 0
    },
    escalatedAt: {
      type: Date,
      default: null
    },
    escalationReason: {
      type: String,
      trim: true,
      default: ''
    },
    duplicateOf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      default: null
    },
    linkedComplaints: [linkedComplaintSchema],
    reopenCount: {
      type: Number,
      default: 0,
      min: 0
    },
    statusHistory: [statusHistorySchema],
    isTestRecord: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

complaintSchema.index({ customerId: 1, createdAt: -1 });
complaintSchema.index({ assignedTo: 1, status: 1 });
complaintSchema.index({ status: 1, priority: 1, 'sla.resolutionDueAt': 1 });
complaintSchema.index({ categoryId: 1 });
complaintSchema.index({ title: 'text', description: 'text', ticketNumber: 'text' });

export const Complaint = mongoose.model('Complaint', complaintSchema);
