const mongoose = require('mongoose');
const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String },
    cpf: { type: String, required: true },
    deactivatedAt: { type: Date, default: null },
    anonymizedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Unique: login e busca por email do usuário
userSchema.index({ email: 1 }, { unique: true });
// Unique: identificação fiscal do usuário
userSchema.index({ cpf: 1 }, { unique: true });

module.exports = mongoose.model('User', userSchema);
