import mongoose from 'mongoose';

const escalationRuleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 120
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    triggerCondition: {
      type: String,
      enum: ['overdue_response', 'overdue_resolution', 'high_reopen_count'],
      required: true
    },
    priorityFilter: {
      type: String,
      enum: ['all', 'low', 'medium', 'high', 'critical'],
      default: 'all'
    },
    thresholdValue: {
      type: Number,
      default: 0,
      min: 0
    },
    actionBumpPriority: {
      type: Boolean,
      default: true
    },
    actionNotifySupervisor: {
      type: Boolean,
      default: true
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

export const EscalationRule = mongoose.model('EscalationRule', escalationRuleSchema);
