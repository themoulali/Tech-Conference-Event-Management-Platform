const dns = require('node:dns');
dns.setServers(['8.8.8.8']);

require('dotenv').config({
  path: require('node:path').join(__dirname, '.env'),
});

const connectDB = require('./config/db');
const app = require('./app');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`EventHub server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start EventHub server:', error.message);
    process.exit(1);
  }
};

startServer();
