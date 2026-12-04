
const express = require('express');

const {
  createBookingController,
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

module.exports = router;
