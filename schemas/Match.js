const mongoose = require('mongoose');
const { Schema } = mongoose;

// Referência (coleção própria): estado derivado de duas Interactions, queries diretas por evento e participante
const matchSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    initiatorParticipantId: {
      type: Schema.Types.ObjectId,
      ref: 'Participant',
      required: true,
    },
    reciprocalParticipantId: {
      type: Schema.Types.ObjectId,
      ref: 'Participant',
      required: true,
    },
    participantsPairKey: { type: String, required: true },
  },
  { timestamps: true }
);

// Unique: impedir match duplicado no mesmo evento, independentemente da ordem do par
matchSchema.index({ eventId: 1, participantsPairKey: 1 }, { unique: true });
// Performance: listar matches iniciados por um participante dentro do evento
matchSchema.index({ eventId: 1, initiatorParticipantId: 1 });
// Performance: listar matches em que o participante completou a reciprocidade dentro do evento
matchSchema.index({ eventId: 1, reciprocalParticipantId: 1 });

module.exports = mongoose.model('Match', matchSchema);
