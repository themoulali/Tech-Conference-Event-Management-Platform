
const mongoose = require('mongoose');
const os = require('node:os');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-do-not-use-in-production';

const app = require('../app');
const User = require('../models/User');
const Event = require('../models/Event');
const Booking = require('../models/Booking');
const Announcement = require('../models/Announcement');

let replicaSet;
let organizer;
let attendee;
let event;

const createToken = (user) => jwt.sign(
  { userId: user._id.toString() },
  process.env.JWT_SECRET,
  { expiresIn: '1h' }
);

const createTestEvent = async (owner = organizer) => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  return Event.create({
    title: 'Test Technology Conference',
    description: 'Organizer dashboard integration test',
    category: 'Technology',
    date: tomorrow,
    startTime: '09:00',
    endTime: '17:00',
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
    organizer: owner._id,
    status: 'published',
  });
};

const createConfirmedBooking = async ({
  eventToBook = event,
  attendeeToBook = attendee,
  seatNumbers = ['A1'],
  totalAmount = 100,
  status = 'confirmed',
  paymentStatus = 'succeeded',
} = {}) => {
  const seats = seatNumbers.map((seatNumber) => ({
    seat: new mongoose.Types.ObjectId(),
    ticketTier: eventToBook.ticketTiers[0]._id,
    seatNumber,
    price: totalAmount / seatNumbers.length,
  }));

  return Booking.create({
    bookingReference: `TEST-${new mongoose.Types.ObjectId()}`,
    attendee: attendeeToBook._id,
    event: eventToBook._id,
    seats,
    totalAmount,
    currency: 'INR',
    status,
    paymentStatus,
    paymentMethod: 'mock',
    confirmedAt: new Date(),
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

  await Announcement.deleteMany({});
  await Booking.deleteMany({});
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

describe('Organizer dashboard integration tests', () => {
  test('returns revenue, bookings, ticket sales and remaining capacity', async () => {
    await createConfirmedBooking({
      seatNumbers: ['A1', 'A2'],
      totalAmount: 250,
    });

    // This booking must not be included in confirmed analytics.
    await createConfirmedBooking({
      seatNumbers: ['A3'],
      totalAmount: 100,
      status: 'failed',
      paymentStatus: 'failed',
    });

    const response = await request(app)
      .get(`/api/organizer/events/${event._id}/dashboard`)
      .set('Authorization', `Bearer ${createToken(organizer)}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.event.title).toBe(
      'Test Technology Conference'
    );

    expect(response.body.data.analytics).toMatchObject({
      revenue: 250,
      currency: 'INR',
      confirmedBookings: 1,
      ticketsSold: 2,
      remainingSeats: 10,
      soldPercentage: 20,
    });
  });

  test('returns an empty analytics summary when there are no confirmed bookings', async () => {
    const response = await request(app)
      .get(`/api/organizer/events/${event._id}/dashboard`)
      .set('Authorization', `Bearer ${createToken(organizer)}`);

    expect(response.status).toBe(200);
    expect(response.body.data.analytics).toMatchObject({
      revenue: 0,
      confirmedBookings: 0,
      ticketsSold: 0,
      soldPercentage: 0,
    });
  });

  test('returns the attendee roster for confirmed bookings', async () => {
    await createConfirmedBooking({
      seatNumbers: ['A1', 'A2'],
      totalAmount: 200,
    });

    const response = await request(app)
      .get(`/api/organizer/events/${event._id}/attendees`)
      .set('Authorization', `Bearer ${createToken(organizer)}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.count).toBe(1);

    expect(response.body.attendees[0]).toMatchObject({
      name: 'Test Attendee',
      email: 'attendee@example.com',
      seatNumbers: ['A1', 'A2'],
      ticketCount: 2,
      totalAmount: 200,
      currency: 'INR',
    });
  });

  test('exports the attendee roster as CSV', async () => {
    await createConfirmedBooking({
      seatNumbers: ['B1'],
      totalAmount: 100,
    });

    const response = await request(app)
      .get(`/api/organizer/events/${event._id}/attendees/export`)
      .set('Authorization', `Bearer ${createToken(organizer)}`);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toContain(
      'attachment; filename="eventhub-attendees-'
    );

    expect(response.text).toContain('Booking Reference');
    expect(response.text).toContain('Attendee Name');
    expect(response.text).toContain('attendee@example.com');
    expect(response.text).toContain('Test Attendee');
    expect(response.text).toContain('B1');
  });

  test('creates an announcement for unique confirmed attendees', async () => {
    await createConfirmedBooking({
      seatNumbers: ['A1'],
      totalAmount: 100,
    });

    // A second booking by the same attendee must not duplicate the recipient.
    await createConfirmedBooking({
      seatNumbers: ['A2'],
      totalAmount: 100,
    });

    const response = await request(app)
      .post(`/api/organizer/events/${event._id}/announcements`)
      .set('Authorization', `Bearer ${createToken(organizer)}`)
      .send({
        title: 'Event Update',
        message: 'The event schedule has been updated.',
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.recipientCount).toBe(1);

    const savedAnnouncement = await Announcement.findById(
      response.body.data.announcement._id
    );

    expect(savedAnnouncement).not.toBeNull();
    expect(savedAnnouncement.title).toBe('Event Update');
    expect(savedAnnouncement.message).toBe(
      'The event schedule has been updated.'
    );
    expect(savedAnnouncement.organizer.toString()).toBe(
      organizer._id.toString()
    );
    expect(savedAnnouncement.recipients).toHaveLength(1);
    expect(savedAnnouncement.recipients[0].toString()).toBe(
      attendee._id.toString()
    );
  });

  test('rejects an announcement with missing title or message', async () => {
    const response = await request(app)
      .post(`/api/organizer/events/${event._id}/announcements`)
      .set('Authorization', `Bearer ${createToken(organizer)}`)
      .send({
        title: 'Event Update',
        message: '   ',
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(await Announcement.countDocuments()).toBe(0);
  });

  test('rejects requests without authentication', async () => {
    const response = await request(app)
      .get(`/api/organizer/events/${event._id}/dashboard`);

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  test('prevents attendees from accessing organizer endpoints', async () => {
    const response = await request(app)
      .get(`/api/organizer/events/${event._id}/dashboard`)
      .set('Authorization', `Bearer ${createToken(attendee)}`);

    expect(response.status).toBe(403);
    expect(response.body.success).toBe(false);
  });

  test('prevents an organizer from accessing another organizer event', async () => {
    const anotherOrganizer = await User.create({
      name: 'Another Organizer',
      email: 'another-organizer@example.com',
      password: 'test-password',
      role: 'organizer',
    });

    const anotherEvent = await createTestEvent(anotherOrganizer);

    const response = await request(app)
      .get(`/api/organizer/events/${anotherEvent._id}/dashboard`)
      .set('Authorization', `Bearer ${createToken(organizer)}`);

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  test('rejects an invalid event ID', async () => {
    const response = await request(app)
      .get('/api/organizer/events/not-a-valid-id/dashboard')
      .set('Authorization', `Bearer ${createToken(organizer)}`);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });
});
