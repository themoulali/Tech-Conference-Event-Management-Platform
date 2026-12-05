const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const { verifyTicketQr } = require('./ticketService');

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getCheckInStats = async (eventId) => {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw createError('Invalid event ID');
  }

  const [checkedInCount, validTicketCount] = await Promise.all([
    Ticket.countDocuments({ event: eventId, status: 'used' }),
    Ticket.countDocuments({
      event: eventId,
      status: { $in: ['valid', 'used'] },
    }),
  ]);

  return {
    checkedInCount,
    validTicketCount,
    remainingCheckIns: Math.max(0, validTicketCount - checkedInCount),
  };
};

const checkInTicket = async ({ eventId, qrToken }) => {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw createError('Invalid event ID');
  }

  if (!qrToken || typeof qrToken !== 'string') {
    throw createError('QR token is required');
  }

  let verifiedTicket;

  try {
    verifiedTicket = verifyTicketQr(qrToken);
  } catch {
    throw createError('Invalid or expired ticket QR code', 400);
  }

  if (!mongoose.Types.ObjectId.isValid(verifiedTicket.ticketId)) {
    throw createError('Invalid ticket QR code', 400);
  }

  const ticket = await Ticket.findOneAndUpdate(
    {
      _id: verifiedTicket.ticketId,
      ticketCode: verifiedTicket.ticketCode,
      event: eventId,
      status: 'valid',
    },
    {
      $set: {
        status: 'used',
        checkedInAt: new Date(),
      },
    },
    {
      returnDocument: 'after',
      runValidators: true,
    }
  )
    .select('ticketCode event status checkedInAt seat')
    .populate('seat', 'seatNumber');

  if (!ticket) {
    const existingTicket = await Ticket.findById(
      verifiedTicket.ticketId
    ).select('ticketCode event status');

    if (
      !existingTicket ||
      existingTicket.ticketCode !== verifiedTicket.ticketCode
    ) {
      throw createError('Ticket not found or QR code is invalid', 404);
    }

    if (existingTicket.event.toString() !== eventId.toString()) {
      throw createError('This ticket belongs to a different event', 400);
    }

    if (existingTicket.status === 'used') {
      throw createError('This ticket has already been checked in', 409);
    }

    if (existingTicket.status === 'cancelled') {
      throw createError('This ticket has been cancelled', 409);
    }

    throw createError('Ticket could not be checked in', 409);
  }

  const counts = await getCheckInStats(eventId);

  return {
    ticket: {
      ticketCode: ticket.ticketCode,
      status: ticket.status,
      seatNumber: ticket.seat?.seatNumber || null,
      checkedInAt: ticket.checkedInAt,
    },
    counts,
  };
};

module.exports = {
  checkInTicket,
  getCheckInStats,
};