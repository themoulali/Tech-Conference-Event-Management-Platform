const mongoose = require('mongoose');
const os = require('node:os');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-do-not-use-in-production';
process.env.TICKET_QR_SECRET = 'test-only-ticket-qr-secret-do-not-use-in-production';

const app = require('../app');
const User = require('../models/User');
const Event = require('../models/Event');
const Ticket = require('../models/Ticket');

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
    title: 'Check-in Test Conference',
    description: 'QR check-in integration test',
    category: 'Technology',
    date: tomorrow,
    startTime: '09:00',
    endTime: '17:00',
    venue: 'Test Convention Center',
    location: 'Hyderabad',
    price: 100,
    capacity: 10,
    availableSeats: 10,
    ticketTiers: [{
      name: 'General',
      price: 100,
      capacity: 10,
      availableSeats: 10,
    }],
    organizer: owner._id,
    status: 'published',
  });
};

const createTicket = async ({
  eventToUse = event,
  status = 'valid',
  attendeeToUse = attendee,
} = {}) => {
  const ticketCode = `TKT-${new mongoose.Types.ObjectId()}`;

  const ticket = await Ticket.create({
    ticketCode,
    booking: new mongoose.Types.ObjectId(),
    attendee: attendeeToUse._id,
    event: eventToUse._id,
    seat: new mongoose.Types.ObjectId(),
    ticketTier: eventToUse.ticketTiers[0]._id,
    qrToken: 'temporary-test-value',
    status,
  });

  const qrToken = jwt.sign(
    {
      ticketId: ticket._id.toString(),
      ticketCode: ticket.ticketCode,
      purpose: 'event-ticket',
    },
    process.env.TICKET_QR_SECRET,
    { expiresIn: '365d' }
  );

  ticket.qrToken = qrToken;
  await ticket.save();

  return { ticket, qrToken };
};

beforeAll(async () => {
  replicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });

  await mongoose.connect(replicaSet.getUri(), {
    runtimeAdapters: { os },
  });
}, 120000);

beforeEach(async () => {
  organizer = await User.create({
    name: 'Check-in Organizer',
    email: 'checkin-organizer@example.com',
    password: 'test-password',
    role: 'organizer',
  });

  attendee = await User.create({
    name: 'Check-in Attendee',
    email: 'checkin-attendee@example.com',
    password: 'test-password',
    role: 'attendee',
  });

  event = await createTestEvent();
});

afterEach(async () => {
  if (mongoose.connection.readyState !== 1) return;

  await Ticket.deleteMany({});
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

describe('Organizer QR check-in integration tests', () => {
  const checkInRequest = (eventId, token, user = organizer) => {
    return request(app)
      .post(`/api/organizer/events/${eventId}/check-in`)
      .set('Authorization', `Bearer ${createToken(user)}`)
      .send({ qrToken: token });
  };

  test('checks in a valid ticket and returns updated counts', async () => {
    const { ticket, qrToken } = await createTicket();

    const response = await checkInRequest(event._id, qrToken);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.ticket).toMatchObject({
      ticketCode: ticket.ticketCode,
      status: 'used',
      seatNumber: null,
    });
    expect(response.body.data.ticket.checkedInAt).toBeTruthy();
    expect(response.body.data.counts).toMatchObject({
      checkedInCount: 1,
      validTicketCount: 1,
      remainingCheckIns: 0,
    });

    const savedTicket = await Ticket.findById(ticket._id);
    expect(savedTicket.status).toBe('used');
    expect(savedTicket.checkedInAt).toBeTruthy();
  });

  test('rejects a second scan of an already checked-in ticket', async () => {
    const { qrToken } = await createTicket();

    const firstResponse = await checkInRequest(event._id, qrToken);
    const secondResponse = await checkInRequest(event._id, qrToken);

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(409);
    expect(secondResponse.body.message).toContain('already been checked in');
  });

  test('rejects an invalid QR token', async () => {
    const response = await checkInRequest(event._id, 'not-a-valid-token');

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain('Invalid or expired');
  });

  test('rejects a cancelled ticket', async () => {
    const { qrToken } = await createTicket({ status: 'cancelled' });

    const response = await checkInRequest(event._id, qrToken);

    expect(response.status).toBe(409);
    expect(response.body.message).toContain('cancelled');
  });

  test('rejects a ticket belonging to a different event', async () => {
    const anotherEvent = await createTestEvent();
    const { qrToken } = await createTicket({ eventToUse: anotherEvent });

    const response = await checkInRequest(event._id, qrToken);

    expect(response.status).toBe(400);
    expect(response.body.message).toContain('different event');
  });

  test('rejects a request without a QR token', async () => {
    const response = await request(app)
      .post(`/api/organizer/events/${event._id}/check-in`)
      .set('Authorization', `Bearer ${createToken(organizer)}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.message).toContain('QR token is required');
  });

  test('rejects an unauthenticated request', async () => {
    const response = await request(app)
      .post(`/api/organizer/events/${event._id}/check-in`)
      .send({ qrToken: 'some-token' });

    expect(response.status).toBe(401);
  });

  test('prevents attendees from checking in tickets', async () => {
    const { qrToken } = await createTicket();

    const response = await checkInRequest(event._id, qrToken, attendee);

    expect(response.status).toBe(403);
  });

  test('prevents an organizer from checking in tickets for another organizer event', async () => {
    const anotherOrganizer = await User.create({
      name: 'Another Organizer',
      email: 'another-checkin-organizer@example.com',
      password: 'test-password',
      role: 'organizer',
    });

    const anotherEvent = await createTestEvent(anotherOrganizer);
    const { ticket, qrToken } = await createTicket({
      eventToUse: anotherEvent,
    });

    const response = await checkInRequest(event._id, qrToken);

    expect(response.status).toBe(400);

    const savedTicket = await Ticket.findById(ticket._id);
    expect(savedTicket.status).toBe('valid');
  });

  test('rejects an invalid event ID', async () => {
    const response = await request(app)
      .post('/api/organizer/events/not-a-valid-id/check-in')
      .set('Authorization', `Bearer ${createToken(organizer)}`)
      .send({ qrToken: 'some-token' });

    expect(response.status).toBe(400);
  });
  test('returns initial check-in statistics for the organizer event', async () => {
    await createTicket();
    await createTicket();

    const response = await request(app)
      .get(`/api/organizer/events/${event._id}/check-in/stats`)
      .set('Authorization', `Bearer ${createToken(organizer)}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.event.title).toBe(
      'Check-in Test Conference'
    );
    expect(response.body.data.counts).toMatchObject({
      checkedInCount: 0,
      validTicketCount: 2,
      remainingCheckIns: 2,
    });
  });
});