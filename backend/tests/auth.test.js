
const os = require('node:os');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  'test-only-jwt-secret-do-not-use-in-production';

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const app = require('../app');
const User = require('../models/User');

let replicaSet;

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

describe('Authentication integration tests', () => {
  describe('POST /api/auth/register', () => {
    test('registers a new attendee successfully', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Test Attendee',
          email: 'attendee@example.com',
          password: 'password123',
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.user.name).toBe('Test Attendee');
      expect(response.body.user.email).toBe('attendee@example.com');
      expect(response.body.user.role).toBe('attendee');
      expect(response.body.user.password).toBeUndefined();

      const savedUser = await User.findOne({
        email: 'attendee@example.com',
      }).select('+password');

      expect(savedUser).not.toBeNull();
      expect(savedUser.password).not.toBe('password123');

      const passwordMatches = await bcrypt.compare(
        'password123',
        savedUser.password
      );

      expect(passwordMatches).toBe(true);
    });

    test('trims the name and normalizes the email', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: '  Test User  ',
          email: '  TEST@EXAMPLE.COM  ',
          password: 'password123',
        });

      expect(response.status).toBe(201);
      expect(response.body.user.name).toBe('Test User');
      expect(response.body.user.email).toBe('test@example.com');
    });

    test('rejects missing registration fields', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'attendee@example.com',
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    test('rejects passwords shorter than 8 characters', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Test User',
          email: 'attendee@example.com',
          password: 'short',
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/8 characters/);
    });

    test('rejects duplicate email registration', async () => {
      await User.create({
        name: 'Existing User',
        email: 'attendee@example.com',
        password: 'hashed-password',
        role: 'attendee',
      });

      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Another User',
          email: 'attendee@example.com',
          password: 'password123',
        });

      expect(response.status).toBe(409);
      expect(response.body.message).toMatch(/already registered/i);
    });

    test('does not allow registration to assign the organizer role', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'New User',
          email: 'newuser@example.com',
          password: 'password123',
          role: 'organizer',
        });

      expect(response.status).toBe(201);
      expect(response.body.user.role).toBe('attendee');

      const savedUser = await User.findOne({
        email: 'newuser@example.com',
      });

      expect(savedUser.role).toBe('attendee');
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      const hashedPassword = await bcrypt.hash('password123', 12);

      await User.create({
        name: 'Login User',
        email: 'login@example.com',
        password: hashedPassword,
        role: 'attendee',
      });
    });

    test('logs in with valid credentials and returns a JWT', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'LOGIN@EXAMPLE.COM',
          password: 'password123',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.token).toBeDefined();
      expect(response.body.user.email).toBe('login@example.com');

      const decoded = jwt.verify(
        response.body.token,
        process.env.JWT_SECRET
      );

      expect(decoded.userId).toBeDefined();
      expect(decoded.role).toBe('attendee');
    });

    test('rejects an incorrect password', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'login@example.com',
          password: 'wrong-password',
        });

      expect(response.status).toBe(401);
      expect(response.body.message).toBe(
        'Invalid email or password'
      );
    });

    test('rejects an unknown email', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'unknown@example.com',
          password: 'password123',
        });

      expect(response.status).toBe(401);
      expect(response.body.message).toBe(
        'Invalid email or password'
      );
    });

    test('rejects missing login fields', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'login@example.com',
        });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/auth/me', () => {
    let user;

    beforeEach(async () => {
      user = await User.create({
        name: 'Profile User',
        email: 'profile@example.com',
        password: 'password123',
        role: 'attendee',
      });
    });

    test('returns the current user with a valid JWT', async () => {
      const token = jwt.sign(
        { userId: user._id.toString() },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.user.email).toBe('profile@example.com');
      expect(response.body.user.role).toBe('attendee');
      expect(response.body.user.password).toBeUndefined();
    });

    test('rejects a request without an authentication token', async () => {
      const response = await request(app)
        .get('/api/auth/me');

      expect(response.status).toBe(401);
    });

    test('rejects an invalid JWT', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid-token');

      expect(response.status).toBe(401);
    });

    test('rejects an expired JWT', async () => {
      const token = jwt.sign(
        { userId: user._id.toString() },
        process.env.JWT_SECRET,
        { expiresIn: -1 }
      );

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(401);
    });

    test('rejects a token belonging to a deleted user', async () => {
      const token = jwt.sign(
        { userId: user._id.toString() },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );

      await User.deleteOne({ _id: user._id });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(401);
      expect(response.body.message).toMatch(/no longer exists/i);
    });
  });
});