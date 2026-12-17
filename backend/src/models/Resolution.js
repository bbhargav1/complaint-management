import mongoose from 'mongoose';

const resolutionSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    resolutionNote: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 3000
    },
    rootCause: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    correctiveAction: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    resolvedAt: {
      type: Date,
      default: Date.now
    },
    customerConfirmed: {
      type: Boolean,
      default: false
    },
    confirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    confirmedAt: {
      type: Date,
      default: null
    },
    reopened: {
      type: Boolean,
      default: false
    },
    reopenedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reopenedAt: {
      type: Date,
      default: null
    },
    reopenReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    isTestRecord: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

resolutionSchema.index({ complaintId: 1, createdAt: -1 });

export const Resolution = mongoose.model('Resolution', resolutionSchema);
