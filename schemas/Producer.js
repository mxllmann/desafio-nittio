const mongoose = require('mongoose');
const { Schema } = mongoose;

const producerSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true },
    cnpj: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Unique: identificação da produtora na URL
producerSchema.index({ slug: 1 }, { unique: true });
// Unique: identificação fiscal da produtora
producerSchema.index({ cnpj: 1 }, { unique: true });

module.exports = mongoose.model('Producer', producerSchema);
