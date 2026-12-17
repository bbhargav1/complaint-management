import mongoose from 'mongoose';

const assignmentSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    assignedAt: {
      type: Date,
      default: Date.now
    },
    unassignedAt: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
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

assignmentSchema.index({ complaintId: 1, isActive: 1 });
assignmentSchema.index({ assignedTo: 1, isActive: 1 });

export const Assignment = mongoose.model('Assignment', assignmentSchema);
