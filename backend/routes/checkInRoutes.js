const express = require('express');
const {
  checkIn,
  getCheckInStatsForEvent,
} = require('../controllers/checkInController');
const {
  protect,
  authorize,
} = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorize('organizer'));

router.get('/events/:eventId/check-in/stats', getCheckInStatsForEvent);
router.post('/events/:eventId/check-in', checkIn);

module.exports = router;