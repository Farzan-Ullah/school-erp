import mongoose from 'mongoose';

const permissionSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    module: { type: String, required: true, trim: true },
    action: {
      type: String,
      enum: ['view', 'create', 'update', 'delete', 'export', 'approve', 'manage'],
      required: true
    },
    description: { type: String, default: '' }
  },
  { timestamps: true }
);

export const Permission = mongoose.model('Permission', permissionSchema);
