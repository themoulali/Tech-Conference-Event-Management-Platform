
const {
  createBooking,
  getMyBookings,
  cancelBooking,
} = require('../services/bookingService');

const createBookingController = async (req, res, next) => {
  try {
    const {
      eventId,
      seatIds,
      paymentMethod,
      simulatePaymentFailure,
    } = req.body;

    const result = await createBooking({
      eventId,
      seatIds,
      userId: req.user.userId,
      paymentMethod,
      simulatePaymentFailure:
        process.env.NODE_ENV !== 'production' &&
        simulatePaymentFailure === true,
    });

    const paymentFailed = result.booking.status === 'failed';

    return res.status(paymentFailed ? 402 : 201).json({
      success: !paymentFailed,
      message: paymentFailed
        ? 'Payment failed. Your seat holds have been released.'
        : 'Booking confirmed successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getMyBookingsController = async (req, res, next) => {
  try {
    const bookings = await getMyBookings(req.user.userId);

    return res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings,
    });
  } catch (error) {
    next(error);
  }
};

const cancelBookingController = async (req, res, next) => {
  try {
    const result = await cancelBooking({
      bookingId: req.params.bookingId,
      userId: req.user.userId,
    });

    return res.status(200).json({
      success: true,
      message: 'Booking cancelled successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBookingController,
  getMyBookingsController,
  cancelBookingController,
};