
const express = require('express');

const {
  createBookingController,
  getMyBookingsController,
  cancelBookingController,
} = require('../controllers/bookingController');

const {
  protect,
  authorize,
} = require('../middleware/authMiddleware');

const router = express.Router();

// Only authenticated attendees can create bookings.
router.post(
  '/',
  protect,
  authorize('attendee'),
  createBookingController
);

// Retrieve the authenticated attendee's booking history.
router.get(
  '/my-tickets',
  protect,
  authorize('attendee'),
  getMyBookingsController
);

// Cancel a booking owned by the authenticated attendee.
router.patch(
  '/:bookingId/cancel',
  protect,
  authorize('attendee'),
  cancelBookingController
);

module.exports = router;