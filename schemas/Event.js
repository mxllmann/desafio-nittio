const mongoose = require('mongoose');
const { Schema } = mongoose;

// Referência (coleção própria): ciclo de vida independente da produtora, queries por status e data
const eventSchema = new Schema(
  {
    producerId: { type: Schema.Types.ObjectId, ref: 'Producer', required: true },
    name: { type: String, required: true },
    description: { type: String },
    location: { type: String },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    refundDeadlineAt: { type: Date, required: true },
    capacity: { type: Number, required: true },
    status: {
      type: String,
      enum: ['draft', 'published', 'ongoing', 'finished', 'cancelled'],
      default: 'draft',
    },
  },
  { timestamps: true }
);

// Performance: listar eventos da produtora ordenados por data
eventSchema.index({ producerId: 1, startDate: 1 });
// Performance: listar próximos eventos públicos ordenados por data
eventSchema.index({ status: 1, startDate: 1 });

module.exports = mongoose.model('Event', eventSchema);
