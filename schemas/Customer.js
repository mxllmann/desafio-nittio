const mongoose = require('mongoose');
const { Schema } = mongoose;

// Referência (coleção própria): queries diretas por produtora (CRM), embutir no User quebraria isolamento multi-tenant
const customerSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    producerId: { type: Schema.Types.ObjectId, ref: 'Producer', required: true },
    tags: { type: [String], default: [] },
    notes: { type: String, default: '' },
    crmSegment: { type: String },
    status: {
      type: String,
      enum: ['active', 'inactive', 'banned'],
      default: 'active',
    },
    totalEvents: { type: Number, default: 0 },
    firstEventDate: { type: Date },
    lastEventDate: { type: Date },
    lastPurchaseAt: { type: Date },
    totalSpent: { type: Schema.Types.Decimal128, default: 0 },
    deactivatedAt: { type: Date, default: null },
    anonymizedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Unique: um cliente por produtora para cada usuário
customerSchema.index({ userId: 1, producerId: 1 }, { unique: true });
// Performance CRM: clientes da produtora ordenados por último evento
customerSchema.index({ producerId: 1, lastEventDate: 1 });
// Performance CRM: listagem principal paginada da produtora, filtrando por status e ordenando por último evento
customerSchema.index({ producerId: 1, status: 1, lastEventDate: -1 });
// Performance CRM: filtro por segmento da produtora
customerSchema.index({ producerId: 1, crmSegment: 1 });
// Performance CRM: clientes da produtora sem compra recente / recência de compra
customerSchema.index({ producerId: 1, lastPurchaseAt: 1 });
// Performance CRM: clientes da produtora com 3+ eventos
customerSchema.index({ producerId: 1, totalEvents: 1 });
// Performance CRM: filtro por tag da produtora (multikey index)
customerSchema.index({ producerId: 1, tags: 1 });
// Performance CRM: filtro por intervalo de gasto da produtora
customerSchema.index({ producerId: 1, totalSpent: 1 });
// Performance CRM: listagem paginada com filtro por status, tag e intervalo de gasto, ordenada por último evento
customerSchema.index({ producerId: 1, status: 1, tags: 1, totalSpent: 1, lastEventDate: -1 });

module.exports = mongoose.model('Customer', customerSchema);
