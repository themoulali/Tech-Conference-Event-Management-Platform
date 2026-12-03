
const mongoose = require('mongoose');
const Event = require('../models/Event');
const Seat = require('../models/Seat');

const { holdSeat, releaseSeat } = require('../services/seatService');

const getEventSeats = async (req, res) => {
  try {
    const { eventId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(eventId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID',
      });
    }

    const event = await Event.findOne({
      _id: eventId,
      status: 'published',
    }).select('title ticketTiers');

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Published event not found',
      });
    }

    const now = new Date();

    // Release expired holds before returning the seat map.
    const expiredSeats = await Seat.updateMany(
      {
        event: eventId,
        status: 'held',
        holdExpiresAt: { $lte: now },
      },
      {
        $set: {
          status: 'available',
          heldBy: null,
          holdExpiresAt: null,
        },
      }
    );

    // Notify event-room clients when expired holds are released.
    if (expiredSeats.modifiedCount > 0) {
      const io = req.app.get('io');

      if (io) {
        io.to(`event:${eventId}`).emit('seats-refreshed', {
          eventId,
          message: 'Expired seat holds have been released',
        });
      }
    }

    const seats = await Seat.find({ event: eventId })
      .select('_id ticketTier seatNumber status heldBy holdExpiresAt')
      .sort({ seatNumber: 1 })
      .lean();

    const ticketTiers = event.ticketTiers.map((tier) => {
      const tierSeats = seats
        .filter((seat) => seat.ticketTier.toString() === tier._id.toString())
        .map((seat) => ({
          _id: seat._id,
          seatNumber: seat.seatNumber,
          status: seat.status,
          heldBy: seat.heldBy ? seat.heldBy.toString() : null,
          holdExpiresAt: seat.holdExpiresAt,
        }));

      return {
        _id: tier._id,
        name: tier.name,
        price: tier.price,
        capacity: tier.capacity,
        availableSeats: tier.availableSeats,
        seats: tierSeats,
      };
    });

    return res.status(200).json({
      success: true,
      event: {
        _id: event._id,
        title: event.title,
      },
      ticketTiers,
    });
  } catch (error) {
    console.error('Get event seats error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve event seats',
    });
  }
};

const holdSeatController = async (req, res) => {
  try {
    const { eventId, seatId } = req.params;

    const seat = await holdSeat({
      eventId,
      seatId,
      userId: req.user.userId,
    });

    const io = req.app.get('io');

    if (io) {
      io.to(`event:${eventId}`).emit('seat-updated', {
        eventId,
        seatId: seat._id.toString(),
        status: seat.status,
        heldBy: seat.heldBy.toString(),
        holdExpiresAt: seat.holdExpiresAt,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Seat held successfully for two minutes',
      seat,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Unable to hold seat',
    });
  }
};

const releaseSeatController = async (req, res) => {
  try {
    const { eventId, seatId } = req.params;

    const seat = await releaseSeat({
      eventId,
      seatId,
      userId: req.user.userId,
    });

    const io = req.app.get('io');

    if (io) {
      io.to(`event:${eventId}`).emit('seat-updated', {
        eventId,
        seatId: seat._id.toString(),
        status: seat.status,
        heldBy: null,
        holdExpiresAt: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Seat released successfully',
      seat,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Unable to release seat',
    });
  }
};

module.exports = {
  getEventSeats,
  holdSeatController,
  releaseSeatController,
};
