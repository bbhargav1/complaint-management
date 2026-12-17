import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 2,
      maxlength: 80
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    description: {
      type: String,
      trim: true,
      maxlength: 400,
      default: ''
    },
    defaultPriority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    },
    slaResponseHours: {
      type: Number,
      required: true,
      min: 1,
      max: 720,
      default: 24
    },
    slaResolutionHours: {
      type: Number,
      required: true,
      min: 1,
      max: 2160,
      default: 72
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

export const Category = mongoose.model('Category', categorySchema);
