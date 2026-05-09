const mongoose = require('mongoose');
const { Schema } = mongoose;

// Referência (coleção própria): contadores de alta frequência, ciclo de vida independente do Ticket e do Customer
const participantSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    producerId: { type: Schema.Types.ObjectId, ref: 'Producer', required: true },
    ticketId: { type: Schema.Types.ObjectId, ref: 'Ticket', required: true },
    status: {
      type: String,
      enum: ['active', 'cancelled'],
      default: 'active',
    },
    interactionsSentToday: { type: Number, default: 0 },
    interactionsSentDate: { type: Date, default: null },
    profileViews: { type: Number, default: 0 },
    joinedAt: { type: Date, default: Date.now },
    checkedInAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    cancellationReason: { type: String, default: null },
  },
  { timestamps: true }
);

// Unique: impedir participante duplicado do mesmo cliente no evento
participantSchema.index({ customerId: 1, eventId: 1 }, { unique: true });
// Unique: garantir que a participação referencie um único Ticket ativo
participantSchema.index({ ticketId: 1 }, { unique: true });
// Performance: listar participantes de um evento filtrando por status
participantSchema.index({ eventId: 1, status: 1 });
// Performance: "meus próximos eventos" do usuário, partindo de Participant e filtrando por status
participantSchema.index({ userId: 1, status: 1 });
// Performance: isolamento multi-tenant, listando participantes da produtora sem lookup prévio em Event
participantSchema.index({ producerId: 1 });

module.exports = mongoose.model('Participant', participantSchema);
