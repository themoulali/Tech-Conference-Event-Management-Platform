const express = require('express');

const {
  createEvent,
  getPublishedEvents,
  getEventById,
  getOrganizerEvents,
  updateEvent,
  updateEventStatus,
  deleteEvent,
} = require('../controllers/eventController');

const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

// Public event discovery
router.get('/', getPublishedEvents);
router.get('/:id', getEventById);

// Organizer event management
router.get(
  '/organizer/my-events',
  protect,
  authorize('organizer'),
  getOrganizerEvents
);

router.post(
  '/',
  protect,
  authorize('organizer'),
  createEvent
);

router.patch(
  '/:id',
  protect,
  authorize('organizer'),
  updateEvent
);

router.patch(
  '/:id/status',
  protect,
  authorize('organizer'),
  updateEventStatus
);

router.delete(
  '/:id',
  protect,
  authorize('organizer'),
  deleteEvent
);

module.exports = router;