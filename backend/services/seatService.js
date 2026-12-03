
const mongoose = require('mongoose');
const Seat = require('../models/Seat');

const HOLD_DURATION_MS = 2 * 60 * 1000;

/**
 * Temporarily holds an available seat for an attendee.
 * An expired hold can be claimed by another attendee.
 */
const holdSeat = async ({ eventId, seatId, userId }) => {
  if (
    !mongoose.Types.ObjectId.isValid(eventId) ||
    !mongoose.Types.ObjectId.isValid(seatId) ||
    !mongoose.Types.ObjectId.isValid(userId)
  ) {
    const error = new Error('Invalid event, seat, or user ID');
    error.statusCode = 400;
    throw error;
  }

  const now = new Date();
  const holdExpiresAt = new Date(now.getTime() + HOLD_DURATION_MS);

  const seat = await Seat.findOneAndUpdate(
    {
      _id: seatId,
      event: eventId,
      $or: [
        { status: 'available' },
        { status: 'held', holdExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        status: 'held',
        heldBy: userId,
        holdExpiresAt,
        booking: null,
      },
    },
    { new: true, runValidators: true }
  );

  if (!seat) {
    const error = new Error(
      'Seat is unavailable or already held by another attendee'
    );
    error.statusCode = 409;
    throw error;
  }

  return seat;
};

/**
 * Releases a seat only if the requesting attendee owns its active hold.
 */
const releaseSeat = async ({ eventId, seatId, userId }) => {
  if (
    !mongoose.Types.ObjectId.isValid(eventId) ||
    !mongoose.Types.ObjectId.isValid(seatId) ||
    !mongoose.Types.ObjectId.isValid(userId)
  ) {
    const error = new Error('Invalid event, seat, or user ID');
    error.statusCode = 400;
    throw error;
  }

  const seat = await Seat.findOneAndUpdate(
    {
      _id: seatId,
      event: eventId,
      status: 'held',
      heldBy: userId,
      holdExpiresAt: { $gt: new Date() },
    },
    {
      $set: {
        status: 'available',
        heldBy: null,
        holdExpiresAt: null,
      },
    },
    { new: true, runValidators: true }
  );

  if (!seat) {
    const error = new Error(
      'Active seat hold not found for this attendee'
    );
    error.statusCode = 409;
    throw error;
  }

  return seat;
};

module.exports = {
  holdSeat,
  releaseSeat,
  HOLD_DURATION_MS,
};
