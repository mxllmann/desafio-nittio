const mongoose = require('mongoose');
const crypto = require('crypto');
const { Schema } = mongoose;

// Referência (coleção própria): registro financeiro com retenção fiscal obrigatória, ciclo de vida independente do Participant
const ticketSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    producerId: { type: Schema.Types.ObjectId, ref: 'Producer', required: true },
    // Preenchido apenas quando o pagamento confirma e o Customer é materializado
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
    ticketTypeId: { type: Schema.Types.ObjectId, ref: 'TicketType', required: true },
    token: { type: String, required: true, default: () => crypto.randomUUID() },
    pricePaid: { type: Schema.Types.Decimal128, required: true },
    paymentMethod: {
      type: String,
      enum: ['credit_card', 'debit_card', 'pix', 'boleto'],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'expired', 'refunded', 'cancelled'],
      default: 'pending',
    },
    refundedAt: { type: Date, default: null },
    refundReason: { type: String, default: null },
  },
  { timestamps: true }
);

// Unique parcial: impedir mais de um ingresso em aberto ou válido por usuário no evento, sem perder histórico cancelado/reembolsado
ticketSchema.index(
  { userId: 1, eventId: 1 },
  {
    unique: true,
    partialFilterExpression: { paymentStatus: { $in: ['pending', 'paid'] } } 
  }
);
// Unique: token do QR Code do ingresso
ticketSchema.index({ token: 1 }, { unique: true });
// Performance: relatório financeiro da produtora filtrando por status de pagamento
ticketSchema.index({ producerId: 1, paymentStatus: 1 });
// Performance: listar compras de um cliente para cálculo de totalSpent
ticketSchema.index({ customerId: 1 });
// Performance: listar compradores e ingressos de um evento
ticketSchema.index({ eventId: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);
