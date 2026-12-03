
const dns = require('node:dns');
dns.setServers(['8.8.8.8']);

const http = require('node:http');
const { Server } = require('socket.io');
const path = require('node:path');
const mongoose = require('mongoose');
const Event = require('./models/Event');

require('dotenv').config({
  path: path.join(__dirname, '.env'),
});

const connectDB = require('./config/db');
const app = require('./app');

const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// Create one HTTP server for Express and Socket.IO.
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: CLIENT_URL,
    methods: ['GET', 'POST'],
  },
});

// Make Socket.IO available to Express routes and controllers.
app.set('io', io);

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  // Join a room for a published event.
  socket.on('join-event', async (eventId) => {
    try {
      if (
        typeof eventId !== 'string' ||
        !mongoose.Types.ObjectId.isValid(eventId)
      ) {
        socket.emit('socket-error', {
          message: 'Invalid event ID',
        });
        return;
      }

      const event = await Event.findOne({
        _id: eventId,
        status: 'published',
      }).select('_id');

      if (!event) {
        socket.emit('socket-error', {
          message: 'Published event not found',
        });
        return;
      }

      const room = `event:${eventId}`;
      await socket.join(room);

      socket.emit('event-room-joined', {
        eventId,
        message: 'Joined event room successfully',
      });

      console.log(`${socket.id} joined ${room}`);
    } catch (error) {
      console.error('Failed to join event room:', error.message);

      socket.emit('socket-error', {
        message: 'Unable to join event room',
      });
    }
  });

  // Leave the event room.
  socket.on('leave-event', (eventId) => {
    if (
      typeof eventId !== 'string' ||
      !mongoose.Types.ObjectId.isValid(eventId)
    ) {
      return;
    }

    const room = `event:${eventId}`;
    socket.leave(room);

    console.log(`${socket.id} left ${room}`);
  });

  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

const startServer = async () => {
  try {
    await connectDB();

    server.listen(PORT, () => {
      console.log(`EventHub server running on port ${PORT}`);
      console.log('Socket.IO is ready for connections');
    });
  } catch (error) {
    console.error('Failed to start EventHub server:', error.message);
    process.exit(1);
  }
};

startServer();
