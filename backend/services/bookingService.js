
const mongoose = require('mongoose');
const crypto = require('node:crypto');

const Event = require('../models/Event');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const Ticket = require('../models/Ticket');

const { processMockPayment } = require('./paymentService');
const {
  generateTicketCode,
  createTicketQr,
} = require('./ticketService');

const MAX_SEATS_PER_BOOKING = 6;

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createBooking = async ({
  eventId,
  seatIds,
  userId,
  paymentMethod = 'mock',
  simulatePaymentFailure = false,
}) => {
  // 1. Validate input
  if (
    !mongoose.Types.ObjectId.isValid(eventId) ||
    !mongoose.Types.ObjectId.isValid(userId)
  ) {
    throw createError('Invalid event or user ID');
  }

  if (!Array.isArray(seatIds) || seatIds.length === 0) {
    throw createError('Select at least one seat');
  }

  if (
    seatIds.some((id) => !mongoose.Types.ObjectId.isValid(id))
  ) {
    throw createError('One or more seat IDs are invalid');
  }

  const normalizedSeatIds = seatIds.map((id) => id.toString());

  if (new Set(normalizedSeatIds).size !== normalizedSeatIds.length) {
    throw createError('Duplicate seats are not allowed');
  }

  // 2. Enforce maximum booking limit
  if (normalizedSeatIds.length > MAX_SEATS_PER_BOOKING) {
    throw createError(
      `You can book a maximum of ${MAX_SEATS_PER_BOOKING} seats at once`
    );
  }

  // Mock payment must never be used in production.
  if (process.env.NODE_ENV === 'production') {
    throw createError(
      'Mock payments are disabled in production. Configure a real payment provider.',
      503
    );
  }

  if (paymentMethod !== 'mock') {
    throw createError('Unsupported payment method', 400);
  }

  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {
      const now = new Date();

      // 3. Find and validate the event
      const event = await Event.findById(eventId).session(session);

      if (!event) {
        throw createError('Event not found', 404);
      }

      if (event.status !== 'published') {
        throw createError('This event is not available for booking', 400);
      }

      const eventStart = new Date(event.date);
      const [hours, minutes] = event.startTime.split(':').map(Number);

      eventStart.setHours(hours, minutes, 0, 0);

      if (eventStart <= now) {
        throw createError('Event has already started or passed', 400);
      }

      // 4. Find seats held by this attendee with active holds
      const seats = await Seat.find({
        _id: { $in: normalizedSeatIds },
        event: eventId,
        status: 'held',
        heldBy: userId,
        holdExpiresAt: { $gt: now },
      }).session(session);

      if (seats.length !== normalizedSeatIds.length) {
        throw createError(
          'Some seats are unavailable or their holds have expired',
          409
        );
      }

      // 5. Calculate prices from database ticket tiers
      const tierCounts = new Map();
      let totalAmount = 0;

      const bookingSeats = seats.map((seat) => {
        const tier = event.ticketTiers.id(seat.ticketTier);

        if (!tier) {
          throw createError(
            `Ticket tier not found for seat ${seat.seatNumber}`,
            400
          );
        }

        tierCounts.set(
          tier._id.toString(),
          (tierCounts.get(tier._id.toString()) || 0) + 1
        );

        totalAmount += tier.price;

        return {
          seat: seat._id,
          ticketTier: tier._id,
          seatNumber: seat.seatNumber,
          price: tier.price,
        };
      });

      // 6. Check available event and tier capacity
      if (event.availableSeats < seats.length) {
        throw createError('Not enough event seats available', 409);
      }

      for (const [tierId, count] of tierCounts) {
        const tier = event.ticketTiers.id(tierId);

        if (!tier || tier.availableSeats < count) {
          throw createError('Not enough seats available in a ticket tier', 409);
        }
      }

      // 7. Create a pending booking
      const bookingReference =
        `EVT-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;

      const booking = new Booking({
        bookingReference,
        attendee: userId,
        event: eventId,
        seats: bookingSeats,
        totalAmount,
        currency: 'INR',
        status: 'pending',
        paymentStatus: 'pending',
        paymentMethod,
      });

      await booking.save({ session });

      // 8. Process development mock payment
      const payment = await processMockPayment({
        bookingReference,
        amount: totalAmount,
        paymentMethod,
        simulateFailure:
          process.env.NODE_ENV !== 'production' && simulatePaymentFailure,
      });

      booking.paymentReference = payment.paymentReference;
      booking.paymentStatus = payment.paymentStatus;

      if (!payment.success) {
        // 8a. Failed payment: release all selected seats
        const releaseResult = await Seat.updateMany(
          {
            _id: { $in: normalizedSeatIds },
            event: eventId,
            status: 'held',
            heldBy: userId,
            holdExpiresAt: { $gt: now },
          },
          {
            $set: {
              status: 'available',
              heldBy: null,
              holdExpiresAt: null,
              booking: null,
            },
          },
          { session }
        );

        if (releaseResult.modifiedCount !== seats.length) {
          throw createError(
            'Could not release all seats after payment failure',
            409
          );
        }

        booking.status = 'failed';
        await booking.save({ session });

        result = {
          booking: booking.toObject(),
          tickets: [],
          paymentMessage: payment.message,
        };

        return;
      }

      // 8b. Successful payment: confirm booking
      booking.status = 'confirmed';
      booking.confirmedAt = new Date();

      await booking.save({ session });

      // Decrease event and ticket-tier availability
      event.availableSeats -= seats.length;

      for (const [tierId, count] of tierCounts) {
        const tier = event.ticketTiers.id(tierId);
        tier.availableSeats -= count;
      }

      await event.save({ session });

      // 9. Mark all selected seats as booked
      const bookResult = await Seat.updateMany(
        {
          _id: { $in: normalizedSeatIds },
          event: eventId,
          status: 'held',
          heldBy: userId,
          holdExpiresAt: { $gt: now },
        },
        {
          $set: {
            status: 'booked',
            booking: booking._id,
            heldBy: null,
            holdExpiresAt: null,
          },
        },
        { session }
      );

      if (bookResult.modifiedCount !== seats.length) {
        throw createError('Could not confirm all selected seats', 409);
      }

      // 10. Create one ticket and QR code for every booked seat
      const issuedTickets = [];

      for (const seat of seats) {
        const ticket = new Ticket({
          ticketCode: generateTicketCode(),
          booking: booking._id,
          attendee: userId,
          event: eventId,
          seat: seat._id,
          ticketTier: seat.ticketTier,
          status: 'valid',
        });

        const qr = await createTicketQr(ticket);

        ticket.qrToken = qr.qrToken;

        await ticket.save({ session });

        issuedTickets.push({
          id: ticket._id.toString(),
          ticketCode: ticket.ticketCode,
          seatNumber: seat.seatNumber,
          qrCodeDataUrl: qr.qrCodeDataUrl,
        });
      }

      result = {
        booking: booking.toObject(),
        tickets: issuedTickets,
        paymentMessage: payment.message,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  createBooking,
};
