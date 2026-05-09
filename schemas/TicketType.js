const mongoose = require('mongoose');
const { Schema } = mongoose;

// Referência (coleção própria): soldQuantity atualizado com $inc a cada venda, embed no Event seria update posicional menos performático
const ticketTypeSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    name: { type: String, required: true },
    price: { type: Schema.Types.Decimal128, required: true },
    totalQuantity: { type: Number, required: true },
    soldQuantity: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Performance: listar tipos de ingresso de um evento
ticketTypeSchema.index({ eventId: 1 });

module.exports = mongoose.model('TicketType', ticketTypeSchema);
