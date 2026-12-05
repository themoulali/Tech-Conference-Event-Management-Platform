const mongoose = require('mongoose');
const Event = require('../models/Event');
const {
  checkInTicket,
  getCheckInStats,
} = require('../services/checkInService');

const getOwnedEvent = async (eventId, organizerId) => {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    const error = new Error('Invalid event ID');
    error.statusCode = 400;
    throw error;
  }

  const event = await Event.findOne({
    _id: eventId,
    organizer: organizerId,
  }).select('_id title');

  if (!event) {
    const error = new Error('Event not found');
    error.statusCode = 404;
    throw error;
  }

  return event;
};

const getCheckInStatsForEvent = async (req, res) => {
  try {
    const event = await getOwnedEvent(
      req.params.eventId,
      req.user.userId
    );

    const counts = await getCheckInStats(event._id);

    return res.status(200).json({
      success: true,
      data: {
        event: {
          id: event._id,
          title: event.title,
        },
        counts,
      },
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Unable to load check-in statistics',
    });
  }
};

const checkIn = async (req, res) => {
  try {
    const event = await getOwnedEvent(
      req.params.eventId,
      req.user.userId
    );

    const result = await checkInTicket({
      eventId: event._id,
      qrToken: req.body.qrToken,
    });

    const io = req.app.get('io');

    if (io) {
      io.to(`event:${event._id}`).emit('check-in-updated', {
        eventId: event._id.toString(),
        ...result.counts,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Ticket checked in successfully',
      data: {
        event: {
          id: event._id,
          title: event.title,
        },
        ...result,
      },
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Unable to check in this ticket',
    });
  }
};

module.exports = {
  checkIn,
  getCheckInStatsForEvent,
};
