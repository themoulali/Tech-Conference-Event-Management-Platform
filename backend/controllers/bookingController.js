
const { createBooking } = require('../services/bookingService');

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

module.exports = {
  createBookingController,
};
