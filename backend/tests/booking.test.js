const os = require('node:os');

process.env.NODE_ENV = 'test';
process.env.TICKET_QR_SECRET = 'test-only-ticket-qr-secret-do-not-use-in-production';
process.env.JWT_SECRET = 'test-only-jwt-secret-do-not-use-in-production';

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../app');

const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const User = require('../models/User');
const Event = require('../models/Event');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const Ticket = require('../models/Ticket');

const { createBooking } = require('../services/bookingService');
const { verifyTicketQr } = require('../services/ticketService');

let replicaSet;
let organizer;
let attendee;
let event;

const createTestEvent = async () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  return Event.create({
    title: 'Test Technology Conference',
    description: 'Integration test event',
    category: 'Technology',
    date: tomorrow,
    startTime: '23:59',
    endTime: '23:59',
    venue: 'Test Convention Center',
    location: 'Hyderabad',
    price: 100,
    capacity: 10,
    availableSeats: 10,
    ticketTiers: [
      {
        name: 'General',
        price: 100,
        capacity: 10,
        availableSeats: 10,
      },
    ],
    organizer: organizer._id,
    status: 'published',
  });
};

const createHeldSeat = async ({
  status = 'held',
  heldBy = attendee._id,
  holdExpiresAt = new Date(Date.now() + 120000),
} = {}) => {
  return Seat.create({
    event: event._id,
    ticketTier: event.ticketTiers[0]._id,
    seatNumber: 'A1',
    status,
    heldBy,
    holdExpiresAt,
  });
};


beforeAll(async () => {
  replicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });

  await mongoose.connect(replicaSet.getUri(), {
    runtimeAdapters: {
      os,
    },
  });
}, 120000);

beforeEach(async () => {
  organizer = await User.create({
    name: 'Test Organizer',
    email: 'organizer@example.com',
    password: 'test-password',
    role: 'organizer',
  });

  attendee = await User.create({
    name: 'Test Attendee',
    email: 'attendee@example.com',
    password: 'test-password',
    role: 'attendee',
  });

  event = await createTestEvent();
});

afterEach(async () => {
  if (mongoose.connection.readyState !== 1) {
    return;
  }

  await Ticket.deleteMany({});
  await Booking.deleteMany({});
  await Seat.deleteMany({});
  await Event.deleteMany({});
  await User.deleteMany({});
});

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.disconnect();
  }

  if (replicaSet) {
    await replicaSet.stop();
  }
});


test('allows an attendee to retrieve booking history and QR tickets', async () => {
  const seat = await createHeldSeat();

  const bookingResult = await createBooking({
    eventId: event._id.toString(),
    seatIds: [seat._id.toString()],
    userId: attendee._id.toString(),
  });

  const token = jwt.sign(
    { userId: attendee._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const response = await request(app)
    .get('/api/bookings/my-tickets')
    .set('Authorization', `Bearer ${token}`);

  expect(response.status).toBe(200);
  expect(response.body.success).toBe(true);
  expect(response.body.count).toBe(1);

  const returnedBooking = response.body.data[0];

  expect(returnedBooking._id).toBe(
    bookingResult.booking._id.toString()
  );
  expect(returnedBooking.status).toBe('confirmed');
  expect(returnedBooking.event.title).toBe(
    'Test Technology Conference'
  );
  expect(returnedBooking.tickets).toHaveLength(1);
  expect(returnedBooking.tickets[0].status).toBe('valid');
  expect(returnedBooking.tickets[0].qrCodeDataUrl).toMatch(
    /^data:image\/png;base64,/
  );
});

test('allows an attendee to cancel a booking and restores availability', async () => {
  const seat = await createHeldSeat();

  const bookingResult = await createBooking({
    eventId: event._id.toString(),
    seatIds: [seat._id.toString()],
    userId: attendee._id.toString(),
  });

  const token = jwt.sign(
    { userId: attendee._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const response = await request(app)
    .patch(
      `/api/bookings/${bookingResult.booking._id}/cancel`
    )
    .set('Authorization', `Bearer ${token}`);

  expect(response.status).toBe(200);
  expect(response.body.success).toBe(true);
  expect(response.body.data.status).toBe('cancelled');
  expect(response.body.data.cancelledTickets).toBe(1);
  expect(response.body.data.releasedSeats).toBe(1);

  const updatedBooking = await Booking.findById(
    bookingResult.booking._id
  );

  expect(updatedBooking.status).toBe('cancelled');

  const updatedTicket = await Ticket.findOne({
    booking: bookingResult.booking._id,
  });

  expect(updatedTicket.status).toBe('cancelled');

  const updatedSeat = await Seat.findById(seat._id);

  expect(updatedSeat.status).toBe('available');
  expect(updatedSeat.booking).toBeNull();
  expect(updatedSeat.heldBy).toBeNull();
  expect(updatedSeat.holdExpiresAt).toBeNull();

  const updatedEvent = await Event.findById(event._id);

  expect(updatedEvent.availableSeats).toBe(10);
  expect(updatedEvent.ticketTiers[0].availableSeats).toBe(10);
});

test('prevents an attendee from cancelling another attendee booking', async () => {
  const otherAttendee = await User.create({
    name: 'Another Attendee',
    email: 'another@example.com',
    password: 'test-password',
    role: 'attendee',
  });

  const seat = await createHeldSeat();

  const bookingResult = await createBooking({
    eventId: event._id.toString(),
    seatIds: [seat._id.toString()],
    userId: attendee._id.toString(),
  });

  const token = jwt.sign(
    { userId: otherAttendee._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const response = await request(app)
    .patch(
      `/api/bookings/${bookingResult.booking._id}/cancel`
    )
    .set('Authorization', `Bearer ${token}`);

  expect(response.status).toBe(404);
  expect(response.body.success).toBe(false);

  const unchangedBooking = await Booking.findById(
    bookingResult.booking._id
  );

  expect(unchangedBooking.status).toBe('confirmed');
});

test('prevents cancellation when a ticket has already been used', async () => {
  const seat = await createHeldSeat();

  const bookingResult = await createBooking({
    eventId: event._id.toString(),
    seatIds: [seat._id.toString()],
    userId: attendee._id.toString(),
  });

  await Ticket.findOneAndUpdate(
    { booking: bookingResult.booking._id },
    {
      $set: {
        status: 'used',
        checkedInAt: new Date(),
      },
    }
  );

  const token = jwt.sign(
    { userId: attendee._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const response = await request(app)
    .patch(
      `/api/bookings/${bookingResult.booking._id}/cancel`
    )
    .set('Authorization', `Bearer ${token}`);

  expect(response.status).toBe(409);
  expect(response.body.success).toBe(false);

  const unchangedBooking = await Booking.findById(
    bookingResult.booking._id
  );

  expect(unchangedBooking.status).toBe('confirmed');

  const unchangedSeat = await Seat.findById(seat._id);
  expect(unchangedSeat.status).toBe('booked');

  const unchangedEvent = await Event.findById(event._id);
  expect(unchangedEvent.availableSeats).toBe(9);
});

describe('Booking service integration tests', () => {
  test('confirms a booking and generates a QR ticket', async () => {
    const seat = await createHeldSeat();

    const result = await createBooking({
      eventId: event._id.toString(),
      seatIds: [seat._id.toString()],
      userId: attendee._id.toString(),
    });

    expect(result.booking.status).toBe('confirmed');
    expect(result.booking.paymentStatus).toBe('succeeded');
    expect(result.tickets).toHaveLength(1);
    expect(result.tickets[0].ticketCode).toMatch(/^TKT-/);
    expect(result.tickets[0].qrCodeDataUrl).toMatch(
      /^data:image\/png;base64,/
    );

    const updatedSeat = await Seat.findById(seat._id);
    expect(updatedSeat.status).toBe('booked');
    expect(updatedSeat.booking.toString()).toBe(
      result.booking._id.toString()
    );

    const updatedEvent = await Event.findById(event._id);
    expect(updatedEvent.availableSeats).toBe(9);
    expect(updatedEvent.ticketTiers[0].availableSeats).toBe(9);

    const ticket = await Ticket.findOne({
      booking: result.booking._id,
    }).select('+qrToken');

    expect(ticket).not.toBeNull();

    const verifiedQr = verifyTicketQr(ticket.qrToken);
    expect(verifiedQr.ticketId).toBe(ticket._id.toString());
    expect(verifiedQr.ticketCode).toBe(ticket.ticketCode);
  });

  test('releases held seats when mock payment fails', async () => {
    const seat = await createHeldSeat();

    const result = await createBooking({
      eventId: event._id.toString(),
      seatIds: [seat._id.toString()],
      userId: attendee._id.toString(),
      simulatePaymentFailure: true,
    });

    expect(result.booking.status).toBe('failed');
    expect(result.booking.paymentStatus).toBe('failed');
    expect(result.tickets).toHaveLength(0);

    const updatedSeat = await Seat.findById(seat._id);
    expect(updatedSeat.status).toBe('available');
    expect(updatedSeat.heldBy).toBeNull();
    expect(updatedSeat.holdExpiresAt).toBeNull();

    const updatedEvent = await Event.findById(event._id);
    expect(updatedEvent.availableSeats).toBe(10);
    expect(updatedEvent.ticketTiers[0].availableSeats).toBe(10);

    expect(await Ticket.countDocuments()).toBe(0);
  });

  test('rejects a booking when the seat hold has expired', async () => {
    const seat = await createHeldSeat({
      holdExpiresAt: new Date(Date.now() - 1000),
    });

    await expect(
      createBooking({
        eventId: event._id.toString(),
        seatIds: [seat._id.toString()],
        userId: attendee._id.toString(),
      })
    ).rejects.toThrow(
      'Some seats are unavailable or their holds have expired'
    );

    expect(await Booking.countDocuments()).toBe(0);
    expect(await Ticket.countDocuments()).toBe(0);
  });

  test('rejects duplicate seat IDs in one booking request', async () => {
    const seat = await createHeldSeat();

    await expect(
      createBooking({
        eventId: event._id.toString(),
        seatIds: [
          seat._id.toString(),
          seat._id.toString(),
        ],
        userId: attendee._id.toString(),
      })
    ).rejects.toThrow('Duplicate seats are not allowed');

    expect(await Booking.countDocuments()).toBe(0);
  });

  test('blocks mock payments in production', async () => {
    const seat = await createHeldSeat();
    const originalNodeEnv = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';

      await expect(
        createBooking({
          eventId: event._id.toString(),
          seatIds: [seat._id.toString()],
          userId: attendee._id.toString(),
        })
      ).rejects.toMatchObject({
        statusCode: 503,
      });

      expect(await Booking.countDocuments()).toBe(0);
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  test('rejects booking a seat held by another attendee', async () => {
    const otherAttendee = await User.create({
      name: 'Another Attendee',
      email: 'another@example.com',
      password: 'test-password',
      role: 'attendee',
    });

    const seat = await createHeldSeat({
      heldBy: otherAttendee._id,
    });

    await expect(
      createBooking({
        eventId: event._id.toString(),
        seatIds: [seat._id.toString()],
        userId: attendee._id.toString(),
      })
    ).rejects.toThrow(
      'Some seats are unavailable or their holds have expired'
    );

    expect(await Booking.countDocuments()).toBe(0);
  });

  test('rejects bookings for draft events', async () => {
    event.status = 'draft';
    await event.save();

    const seat = await createHeldSeat();

    await expect(
      createBooking({
        eventId: event._id.toString(),
        seatIds: [seat._id.toString()],
        userId: attendee._id.toString(),
      })
    ).rejects.toThrow(
      'This event is not available for booking'
    );

    expect(await Booking.countDocuments()).toBe(0);
  });

  test('allows an authenticated attendee to create a booking through the API', async () => {
    const seat = await createHeldSeat();

    const token = jwt.sign(
      { userId: attendee._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const response = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        eventId: event._id.toString(),
        seatIds: [seat._id.toString()],
        paymentMethod: 'mock',
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.booking.status).toBe('confirmed');
    expect(response.body.data.tickets).toHaveLength(1);
  });

  test('rejects booking API requests without authentication', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .send({
        eventId: event._id.toString(),
        seatIds: [],
      });

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  test('rejects booking API requests with an invalid JWT', async () => {
    const response = await request(app)
      .post('/api/bookings')
      .set('Authorization', 'Bearer invalid-test-token')
      .send({
        eventId: event._id.toString(),
        seatIds: [],
      });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Invalid or expired token');
  });

  test('prevents organizers from creating attendee bookings', async () => {
    const token = jwt.sign(
      { userId: organizer._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const response = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        eventId: event._id.toString(),
        seatIds: [],
      });

    expect(response.status).toBe(403);
    expect(response.body.success).toBe(false);
  });
});
