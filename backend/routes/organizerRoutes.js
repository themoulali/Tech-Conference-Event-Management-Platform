const express = require('express');

const {
  getDashboardAnalytics,
  getAttendeeRoster,
  exportAttendeeRoster,
  createAnnouncement,
} = require('../controllers/organizerController');

const {
  protect,
  authorize,
} = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorize('organizer'));

router.get(
  '/events/:eventId/dashboard',
  getDashboardAnalytics
);

router.get(
  '/events/:eventId/attendees/export',
  exportAttendeeRoster
);

router.get(
  '/events/:eventId/attendees',
  getAttendeeRoster
);

router.post(
  '/events/:eventId/announcements',
  createAnnouncement
);

module.exports = router;