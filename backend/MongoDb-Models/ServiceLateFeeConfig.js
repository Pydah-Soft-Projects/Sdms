const mongoose = require('mongoose');

const serviceLateFeeConfigSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['HOSTEL', 'TRANSPORT'],
    required: true
  },
  academicYear: {
    type: String,
    required: true,
    trim: true
  },
  applicableFeeHead: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'FeeHead',
    required: true
  },
  defaultTermsCount: {
    type: Number,
    required: true,
    min: 1
  },
  defaultTerms: [{
    termNumber: { type: Number, required: true },
    percentage: { type: Number, required: true, min: 0, max: 100 }
  }],
  lateFeeRules: [{
    termsCount: { type: Number, required: true, min: 1 },
    lateFeeHead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FeeHead',
      required: true
    },
    terms: [{
      termNumber: { type: Number, required: true },
      lateFeeAmount: { type: Number, default: 0 },
      dueDateMode: { type: String, enum: ['offset', 'fixed'], default: 'offset' },
      referenceSemester: { type: Number },
      dueOffsetDays: { type: Number, default: 0 },
      fixedDueDate: { type: Date },
      dueDescription: { type: String, default: '' }
    }]
  }],
  isActive: { type: Boolean, default: true }
}, {
  timestamps: true
});

serviceLateFeeConfigSchema.index({ type: 1, academicYear: 1 }, { unique: true });

module.exports = mongoose.model('ServiceLateFeeConfig', serviceLateFeeConfigSchema);
