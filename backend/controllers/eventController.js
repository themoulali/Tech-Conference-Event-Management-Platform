const Event = require('../models/Event');

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const isValidEventDateTime = (date, startTime) => {
  const eventDate = new Date(date);

  if (Number.isNaN(eventDate.getTime())) {
    return false;
  }

  const [hours, minutes] = startTime.split(':').map(Number);
  eventDate.setHours(hours, minutes, 0, 0);

  return eventDate > new Date();
};

const validateTicketTiers = (tiers) => {
  if (!Array.isArray(tiers) || tiers.length === 0) {
    return 'At least one ticket tier is required';
  }

  const names = new Set();
  let totalCapacity = 0;

  for (const tier of tiers) {
    if (
      typeof tier.name !== 'string' ||
      !tier.name.trim() ||
      !Number.isFinite(Number(tier.price)) ||
      Number(tier.price) < 0 ||
      !Number.isInteger(Number(tier.capacity)) ||
      Number(tier.capacity) < 1
    ) {
      return 'Each ticket tier needs a name, valid price, and positive whole-number capacity';
    }

    const normalizedName = tier.name.trim().toLowerCase();

    if (names.has(normalizedName)) {
      return 'Ticket tier names must be unique';
    }

    names.add(normalizedName);
    totalCapacity += Number(tier.capacity);
  }

  if (!Number.isSafeInteger(totalCapacity)) {
    return 'Combined ticket capacity is too large';
  }

  return null;
};

const createEvent = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      date,
      startTime,
      endTime,
      venue,
      location,
      ticketTiers,
    } = req.body;

    if (
      typeof title !== 'string' ||
      typeof description !== 'string' ||
      typeof category !== 'string' ||
      typeof date !== 'string' ||
      typeof startTime !== 'string' ||
      typeof endTime !== 'string' ||
      typeof venue !== 'string' ||
      typeof location !== 'string' ||
      !title.trim() ||
      !description.trim() ||
      !venue.trim() ||
      !location.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required event details',
      });
    }

    if (!timePattern.test(startTime) || !timePattern.test(endTime) || startTime >= endTime) {
      return res.status(400).json({
        success: false,
        message: 'Please provide valid start and end times',
      });
    }

    if (!isValidEventDateTime(date, startTime)) {
      return res.status(400).json({
        success: false,
        message: 'Event date and start time must be in the future',
      });
    }

    const tierError = validateTicketTiers(ticketTiers);

    if (tierError) {
      return res.status(400).json({
        success: false,
        message: tierError,
      });
    }

    const normalizedTiers = ticketTiers.map((tier) => ({
      name: tier.name.trim(),
      price: Number(tier.price),
      capacity: Number(tier.capacity),
      availableSeats: Number(tier.capacity),
    }));

    const totalCapacity = normalizedTiers.reduce(
      (total, tier) => total + tier.capacity,
      0
    );

    const lowestPrice = Math.min(...normalizedTiers.map((tier) => tier.price));

    const event = await Event.create({
      title: title.trim(),
      description: description.trim(),
      category,
      date: new Date(date),
      startTime,
      endTime,
      venue: venue.trim(),
      location: location.trim(),
      price: lowestPrice,
      capacity: totalCapacity,
      availableSeats: totalCapacity,
      ticketTiers: normalizedTiers,
      organizer: req.user.userId,
      status: 'draft',
    });

    return res.status(201).json({
      success: true,
      message: 'Event created successfully',
      event,
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error('Create event error:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error while creating event',
    });
  }
};

const getPublishedEvents = async (req, res) => {
  try {
    const { search, category } = req.query;

    const filter = {
      status: 'published',
      date: { $gte: new Date() },
    };

    if (category) {
      filter.category = category;
    }

    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      filter.$or = [
        { title: { $regex: escapedSearch, $options: 'i' } },
        { description: { $regex: escapedSearch, $options: 'i' } },
        { venue: { $regex: escapedSearch, $options: 'i' } },
        { location: { $regex: escapedSearch, $options: 'i' } },
      ];
    }

    const events = await Event.find(filter)
      .select('-__v')
      .populate('organizer', 'name')
      .sort({ date: 1 });

    return res.status(200).json({
      success: true,
      count: events.length,
      events,
    });
  } catch (error) {
    console.error('Get published events error:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error while fetching events',
    });
  }
};

const getEventById = async (req, res) => {
  try {
    const event = await Event.findOne({
      _id: req.params.id,
      status: 'published',
    })
      .select('-__v')
      .populate('organizer', 'name');

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found',
      });
    }

    return res.status(200).json({
      success: true,
      event,
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID',
      });
    }

    console.error('Get event details error:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error while fetching event details',
    });
  }
};

const getOrganizerEvents = async (req, res) => {
  try {
    const events = await Event.find({
      organizer: req.user.userId,
    })
      .select('-__v')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: events.length,
      events,
    });
  } catch (error) {
    console.error('Get organizer events error:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error while fetching events',
    });
  }
};

const updateEvent = async (req, res) => {
  try {
    const event = await Event.findOne({
      _id: req.params.id,
      organizer: req.user.userId,
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or you do not own this event',
      });
    }

    if (event.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Cancelled events cannot be updated',
      });
    }

    const allowedFields = [
      'title',
      'description',
      'category',
      'date',
      'startTime',
      'endTime',
      'venue',
      'location',
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        event[field] = req.body[field];
      }
    }

    if (
      req.body.ticketTiers !== undefined &&
      event.availableSeats === event.capacity
    ) {
      const tierError = validateTicketTiers(req.body.ticketTiers);

      if (tierError) {
        return res.status(400).json({
          success: false,
          message: tierError,
        });
      }

      const tiers = req.body.ticketTiers.map((tier) => ({
        name: tier.name.trim(),
        price: Number(tier.price),
        capacity: Number(tier.capacity),
        availableSeats: Number(tier.capacity),
      }));

      event.ticketTiers = tiers;
      event.capacity = tiers.reduce((sum, tier) => sum + tier.capacity, 0);
      event.availableSeats = event.capacity;
      event.price = Math.min(...tiers.map((tier) => tier.price));
    } else if (req.body.ticketTiers !== undefined) {
      return res.status(400).json({
        success: false,
        message: 'Ticket tiers cannot be changed after seats have been booked',
      });
    }

    if (
      !timePattern.test(event.startTime) ||
      !timePattern.test(event.endTime) ||
      event.startTime >= event.endTime
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please provide valid start and end times',
      });
    }

    if (!isValidEventDateTime(event.date.toISOString(), event.startTime)) {
      return res.status(400).json({
        success: false,
        message: 'Event date and start time must be in the future',
      });
    }

    await event.save();

    return res.status(200).json({
      success: true,
      message: 'Event updated successfully',
      event,
    });
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error('Update event error:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error while updating event',
    });
  }
};

const updateEventStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!['draft', 'published', 'cancelled'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be draft, published, or cancelled',
      });
    }

    const event = await Event.findOne({
      _id: req.params.id,
      organizer: req.user.userId,
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found or you do not own this event',
      });
    }

    if (event.status === 'cancelled' && status !== 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Cancelled events cannot be reopened',
      });
    }

    if (status === 'published' && event.availableSeats < 1) {
      return res.status(400).json({
        success: false,
        message: 'An event without available seats cannot be published',
      });
    }

    event.status = status;
    await event.save();

    return res.status(200).json({
      success: true,
      message: `Event status changed to ${status}`,
      event,
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID',
      });
    }

    console.error('Update event status error:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error while changing event status',
    });
  }
};

const deleteEvent = async (req, res) => {
  try {
    const event = await Event.findOneAndDelete({
      _id: req.params.id,
      organizer: req.user.userId,
      status: 'draft',
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Draft event not found, or event cannot be deleted',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Draft event deleted successfully',
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID',
      });
    }

    console.error('Delete event error:', error);

    return res.status(500).json({
      success: false,
      message: 'Server error while deleting event',
    });
  }
};

module.exports = {
  createEvent,
  getPublishedEvents,
  getEventById,
  getOrganizerEvents,
  updateEvent,
  updateEventStatus,
  deleteEvent,
};