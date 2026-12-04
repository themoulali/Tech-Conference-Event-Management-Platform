const mongoose = require('mongoose');
const Event = require('../models/Event');
const Booking = require('../models/Booking');
const Announcement = require('../models/Announcement');

const getOwnedEvent = async (eventId, organizerId) => {
  if (!mongoose.isValidObjectId(eventId)) {
    return { error: 'Invalid event ID', status: 400 };
  }

  const event = await Event.findOne({
    _id: eventId,
    organizer: organizerId,
  });

  if (!event) {
    return { error: 'Event not found or you do not own this event', status: 404 };
  }

  return { event };
};

const confirmedBookingFilter = (eventId) => ({
  event: eventId,
  status: 'confirmed',
  paymentStatus: 'succeeded',
});

const getDashboardAnalytics = async (req, res, next) => {
  try {
    const result = await getOwnedEvent(
      req.params.eventId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error,
      });
    }

    const { event } = result;

    const [analytics] = await Booking.aggregate([
      {
        $match: confirmedBookingFilter(event._id),
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$totalAmount' },
          confirmedBookings: { $sum: 1 },
          ticketsSold: {
            $sum: { $size: '$seats' },
          },
        },
      },
    ]);

    const revenue = analytics?.revenue || 0;
    const confirmedBookings = analytics?.confirmedBookings || 0;
    const ticketsSold = analytics?.ticketsSold || 0;
    const capacity = event.capacity || 0;

    const soldPercentage = capacity > 0
      ? Number(((ticketsSold / capacity) * 100).toFixed(2))
      : 0;

    return res.status(200).json({
      success: true,
      data: {
        event: {
          id: event._id,
          title: event.title,
          status: event.status,
          capacity,
          availableSeats: event.availableSeats,
        },
        analytics: {
          revenue,
          currency: 'INR',
          confirmedBookings,
          ticketsSold,
          remainingSeats: event.availableSeats,
          soldPercentage,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

const getAttendeeRoster = async (req, res, next) => {
  try {
    const result = await getOwnedEvent(
      req.params.eventId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error,
      });
    }

    const bookings = await Booking.find(
      confirmedBookingFilter(result.event._id)
    )
      .populate('attendee', 'name email')
      .sort({ confirmedAt: -1, createdAt: -1 })
      .select('bookingReference attendee seats totalAmount currency confirmedAt');

    const attendees = bookings
      .filter((booking) => booking.attendee)
      .map((booking) => ({
        bookingReference: booking.bookingReference,
        name: booking.attendee.name,
        email: booking.attendee.email,
        seatNumbers: booking.seats.map((seat) => seat.seatNumber),
        ticketCount: booking.seats.length,
        totalAmount: booking.totalAmount,
        currency: booking.currency,
        confirmedAt: booking.confirmedAt,
      }));

    return res.status(200).json({
      success: true,
      count: attendees.length,
      attendees,
    });
  } catch (error) {
    next(error);
  }
};

const escapeCsv = (value) => {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
};

const exportAttendeeRoster = async (req, res, next) => {
  try {
    const result = await getOwnedEvent(
      req.params.eventId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error,
      });
    }

    const bookings = await Booking.find(
      confirmedBookingFilter(result.event._id)
    )
      .populate('attendee', 'name email')
      .sort({ confirmedAt: -1, createdAt: -1 })
      .select('bookingReference attendee seats totalAmount currency confirmedAt');

    const headers = [
      'Booking Reference',
      'Attendee Name',
      'Email',
      'Seats',
      'Ticket Count',
      'Total Amount',
      'Currency',
      'Confirmed At',
    ];

    const rows = bookings
      .filter((booking) => booking.attendee)
      .map((booking) => [
        booking.bookingReference,
        booking.attendee.name,
        booking.attendee.email,
        booking.seats.map((seat) => seat.seatNumber).join(', '),
        booking.seats.length,
        booking.totalAmount,
        booking.currency,
        booking.confirmedAt
          ? booking.confirmedAt.toISOString()
          : '',
      ]);

    const csv = [
      headers.map(escapeCsv).join(','),
      ...rows.map((row) => row.map(escapeCsv).join(',')),
    ].join('\r\n');

    const filename = `eventhub-attendees-${result.event._id}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`
    );

    return res.status(200).send(`\uFEFF${csv}`);
  } catch (error) {
    next(error);
  }
};

const createAnnouncement = async (req, res, next) => {
  try {
    const result = await getOwnedEvent(
      req.params.eventId,
      req.user.userId
    );

    if (result.error) {
      return res.status(result.status).json({
        success: false,
        message: result.error,
      });
    }

    const { title, message } = req.body;

    if (
      typeof title !== 'string' ||
      typeof message !== 'string' ||
      !title.trim() ||
      !message.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Announcement title and message are required',
      });
    }

    if (title.trim().length > 120 || message.trim().length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Title or message exceeds the allowed length',
      });
    }

    const bookings = await Booking.find(
      confirmedBookingFilter(result.event._id)
    ).select('attendee');

    const recipientIds = [
      ...new Set(bookings.map((booking) => booking.attendee.toString())),
    ];

    const announcement = await Announcement.create({
      event: result.event._id,
      organizer: req.user.userId,
      title: title.trim(),
      message: message.trim(),
      recipients: recipientIds,
    });

    return res.status(201).json({
      success: true,
      message: 'Announcement saved for confirmed event attendees',
      data: {
        announcement,
        recipientCount: recipientIds.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardAnalytics,
  getAttendeeRoster,
  exportAttendeeRoster,
  createAnnouncement,
};