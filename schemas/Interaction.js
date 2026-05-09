const mongoose = require('mongoose');
const { Schema } = mongoose;

// Referência (coleção própria): queries diretas por evento e participante, crescimento ilimitado por evento
const interactionSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    fromParticipantId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    toParticipantId: { type: Schema.Types.ObjectId, ref: 'Participant', required: true },
    matchId: { type: Schema.Types.ObjectId, ref: 'Match', default: null },
  },
  { timestamps: true }
);

// Unique: impedir flechada duplicada no mesmo evento
interactionSchema.index(
  { eventId: 1, fromParticipantId: 1, toParticipantId: 1 },
  { unique: true }
);
// Performance: "quem me flechou" dentro do evento
interactionSchema.index({ eventId: 1, toParticipantId: 1 });
// Performance: "para quem eu flechei" dentro do evento
interactionSchema.index({ eventId: 1, fromParticipantId: 1 });

module.exports = mongoose.model('Interaction', interactionSchema);
