const express = require('express');

const {
  getEventSeats,
  holdSeatController,
  releaseSeatController,
} = require('../controllers/seatController');

const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

// All seat operations require an authenticated attendee.
router.use(protect, authorize('attendee'));

// Hold a seat for two minutes.
router.post('/:eventId/:seatId/hold', holdSeatController);

// Release the attendee's active seat hold.
router.delete('/:eventId/:seatId/hold', releaseSeatController);

// Retrieve the event seat map.
router.get('/:eventId', getEventSeats);

module.exports = router;
