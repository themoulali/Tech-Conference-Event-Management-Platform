const dns = require('node:dns');
dns.setServers(['8.8.8.8']);

const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Event = require('../models/Event');
const Seat = require('../models/Seat');

const EVENT_ID = '6b0da275299b0e9555214c88';

const generateSeats = async () => {
  try {
    await connectDB();

    const event = await Event.findById(EVENT_ID);

    if (!event) {
      throw new Error('Event not found');
    }

    if (event.status !== 'published') {
      throw new Error('Only published events can have generated seat inventory');
    }

    const operations = [];

    for (const tier of event.ticketTiers) {
      for (let number = 1; number <= tier.capacity; number++) {
        const seatNumber = `${tier.name.toUpperCase().replace(/\s+/g, '-')}-${String(number).padStart(3, '0')}`;

        operations.push({
          updateOne: {
            filter: {
              event: event._id,
              seatNumber,
            },
            update: {
              $setOnInsert: {
                event: event._id,
                ticketTier: tier._id,
                seatNumber,
                status: 'available',
                heldBy: null,
                holdExpiresAt: null,
                booking: null,
              },
            },
            upsert: true,
          },
        });
      }
    }

    if (operations.length > 0) {
      await Seat.bulkWrite(operations, { ordered: false });
    }

    const totalSeats = await Seat.countDocuments({ event: event._id });

    console.log(`Seat inventory generated successfully.`);
    console.log(`Event: ${event.title}`);
    console.log(`Total seats in database: ${totalSeats}`);
    console.log(`Expected seats: ${event.capacity}`);

    if (totalSeats !== event.capacity) {
      throw new Error('Generated seat count does not match event capacity');
    }
  } catch (error) {
    console.error('Seat inventory generation failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

generateSeats();
