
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
  generateQrCodeDataUrl,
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

const getMyBookings = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw createError('Invalid user ID');
  }

  const bookings = await Booking.find({
    attendee: userId,
  })
    .populate({
      path: 'event',
      select: 'title category date startTime endTime venue location status',
    })
    .sort({ createdAt: -1 })
    .lean();

  if (bookings.length === 0) {
    return [];
  }

  const bookingIds = bookings.map((booking) => booking._id);

  const tickets = await Ticket.find({
    booking: { $in: bookingIds },
    attendee: userId,
  })
    .select('+qrToken')
    .sort({ createdAt: 1 })
    .lean();

  const ticketsByBooking = new Map();

  for (const ticket of tickets) {
    const bookingId = ticket.booking.toString();

    if (!ticketsByBooking.has(bookingId)) {
      ticketsByBooking.set(bookingId, []);
    }

    let qrCodeDataUrl = null;

    // Only valid tickets should display a usable QR code.
    if (ticket.status === 'valid' && ticket.qrToken) {
      qrCodeDataUrl = await generateQrCodeDataUrl(ticket.qrToken);
    }

    ticketsByBooking.get(bookingId).push({
      id: ticket._id,
      ticketCode: ticket.ticketCode,
      seat: ticket.seat,
      ticketTier: ticket.ticketTier,
      status: ticket.status,
      issuedAt: ticket.issuedAt,
      checkedInAt: ticket.checkedInAt,
      qrCodeDataUrl,
    });
  }

  return bookings.map((booking) => ({
    ...booking,
    tickets: ticketsByBooking.get(booking._id.toString()) || [],
  }));
};

const cancelBooking = async ({ bookingId, userId }) => {
  if (
    !mongoose.Types.ObjectId.isValid(bookingId) ||
    !mongoose.Types.ObjectId.isValid(userId)
  ) {
    throw createError('Invalid booking or user ID');
  }

  const session = await mongoose.startSession();

  let result;

  try {
    await session.withTransaction(async () => {
      const now = new Date();

      const booking = await Booking.findOne({
        _id: bookingId,
        attendee: userId,
      }).session(session);

      if (!booking) {
        throw createError('Booking not found', 404);
      }

      if (
        booking.status !== 'confirmed' ||
        booking.paymentStatus !== 'succeeded'
      ) {
        throw createError(
          'Only confirmed, successfully paid bookings can be cancelled',
          400
        );
      }

      const event = await Event.findById(booking.event).session(session);

      if (!event) {
        throw createError('Event not found', 404);
      }

      const eventStart = new Date(event.date);
      const [hours, minutes] = event.startTime.split(':').map(Number);

      eventStart.setHours(hours, minutes, 0, 0);

      if (eventStart <= now) {
        throw createError(
          'Bookings cannot be cancelled after the event has started',
          400
        );
      }

      const tickets = await Ticket.find({
        booking: booking._id,
        attendee: userId,
        event: event._id,
      }).session(session);

      if (tickets.length !== booking.seats.length) {
        throw createError(
          'Booking ticket records are inconsistent. Cancellation cannot proceed.',
          409
        );
      }

      if (
        tickets.some(
          (ticket) =>
            ticket.status !== 'valid' || ticket.checkedInAt !== null
        )
      ) {
        throw createError(
          'A booking with used, checked-in, or cancelled tickets cannot be cancelled',
          409
        );
      }

      const bookedSeats = await Seat.find({
        _id: { $in: booking.seats.map((item) => item.seat) },
        event: event._id,
        booking: booking._id,
        status: 'booked',
      }).session(session);

      if (bookedSeats.length !== booking.seats.length) {
        throw createError(
          'Booking seat records are inconsistent. Cancellation cannot proceed.',
          409
        );
      }

      // Count the seats belonging to each ticket tier.
      const tierCounts = new Map();

      for (const bookingSeat of booking.seats) {
        const tierId = bookingSeat.ticketTier.toString();

        tierCounts.set(
          tierId,
          (tierCounts.get(tierId) || 0) + 1
        );
      }

      // Check capacity limits before restoring availability.
      if (
        event.availableSeats + booking.seats.length >
        event.capacity
      ) {
        throw createError(
          'Event capacity validation failed during cancellation',
          409
        );
      }

      for (const [tierId, count] of tierCounts) {
        const tier = event.ticketTiers.id(tierId);

        if (
          !tier ||
          tier.availableSeats + count > tier.capacity
        ) {
          throw createError(
            'Ticket tier capacity validation failed during cancellation',
            409
          );
        }
      }

      // Cancel tickets first. The check-in service only accepts valid tickets.
      const ticketResult = await Ticket.updateMany(
        {
          booking: booking._id,
          attendee: userId,
          event: event._id,
          status: 'valid',
          checkedInAt: null,
        },
        {
          $set: {
            status: 'cancelled',
          },
        },
        { session }
      );

      if (ticketResult.modifiedCount !== tickets.length) {
        throw createError(
          'Could not cancel all tickets',
          409
        );
      }

      // Release all seats belonging to this booking.
      const seatResult = await Seat.updateMany(
        {
          _id: { $in: booking.seats.map((item) => item.seat) },
          event: event._id,
          booking: booking._id,
          status: 'booked',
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

      if (seatResult.modifiedCount !== booking.seats.length) {
        throw createError(
          'Could not release all booked seats',
          409
        );
      }

      // Restore event and ticket-tier availability.
      event.availableSeats += booking.seats.length;

      for (const [tierId, count] of tierCounts) {
        const tier = event.ticketTiers.id(tierId);
        tier.availableSeats += count;
      }

      await event.save({ session });

      booking.status = 'cancelled';
      await booking.save({ session });

      result = {
        bookingId: booking._id,
        bookingReference: booking.bookingReference,
        status: booking.status,
        cancelledTickets: ticketResult.modifiedCount,
        releasedSeats: seatResult.modifiedCount,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  cancelBooking,
};