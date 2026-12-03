const dns = require('node:dns');
dns.setServers(['8.8.8.8']);

const path = require('node:path');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env'),
});

const mongoose = require('mongoose');
const Seat = require('../models/Seat');

const EVENT_ID = '6b0da275299b0e9555214c88';

const verifySeats = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log('MongoDB Atlas connected successfully');

    const eventFilter = {
      event: new mongoose.Types.ObjectId(EVENT_ID),
    };

    const statusCounts = await Seat.aggregate([
      { $match: eventFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const tierCounts = await Seat.aggregate([
      { $match: eventFilter },
      { $group: { _id: '$ticketTier', count: { $sum: 1 } } },
    ]);

    console.log('\nSeat status counts:');
    console.log(statusCounts);

    console.log('\nTicket tier counts:');
    console.log(tierCounts);

    const total = await Seat.countDocuments(eventFilter);

    console.log(`\nTotal seats: ${total}`);
  } catch (error) {
    console.error('Verification failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

verifySeats();
