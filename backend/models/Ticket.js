
const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema(
  {
    ticketCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },

    attendee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },

    seat: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Seat',
      required: true,
    },

    ticketTier: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    qrToken: {
      type: String,
      required: true,
      select: false,
    },

    status: {
      type: String,
      enum: ['valid', 'used', 'cancelled'],
      default: 'valid',
      required: true,
    },

    issuedAt: {
      type: Date,
      default: Date.now,
    },

    checkedInAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// One ticket per seat for each event.
ticketSchema.index(
  { event: 1, seat: 1 },
  { unique: true }
);

ticketSchema.index({ attendee: 1, createdAt: -1 });

module.exports = mongoose.model('Ticket', ticketSchema);
