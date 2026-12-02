const dns = require('node:dns');
dns.setServers(['8.8.8.8']);

require('dotenv').config({
  path: require('path').join(__dirname, '..', '.env'),
});

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const User = require('../models/User');

const rl = readline.createInterface({ input: stdin, output: stdout });

async function createOrganizer() {
  try {
    const name = (await rl.question('Organizer name: ')).trim();
    const email = (await rl.question('Organizer email: ')).trim().toLowerCase();
    const password = process.env.ORGANIZER_PASSWORD;

    if (!name || !email || !password || password.length < 8) {
      throw new Error('Name, email, and a password of at least 8 characters are required.');
    }

    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error('This email is already registered. No account was changed.');
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const organizer = await User.create({
      name,
      email,
      password: hashedPassword,
      role: 'organizer',
    });

    console.log('\nOrganizer account created successfully.');
    console.log('Organizer ID:', organizer._id.toString());
    console.log('Organizer email:', organizer.email);
  } catch (error) {
    console.error('\nOrganizer creation failed:', error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

createOrganizer();