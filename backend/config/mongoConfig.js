const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// Disable buffering so queries fail-fast immediately instead of hanging for 10 seconds when offline/disconnected
mongoose.set('bufferCommands', false);

const MONGO_CLIENT_OPTIONS = {
  serverSelectionTimeoutMS: 3000, // Fail fast in 3s instead of 30s default
  connectTimeoutMS: 3000,
  socketTimeoutMS: 5000,
  maxPoolSize: 5,
  minPoolSize: 1,
  bufferCommands: false,
};

const connectDB = async () => {
  const uri = process.env.FEE_MONGO_URI || process.env.MONGO_URI;
  if (!uri) {
    console.warn('⚠️ FEE_MONGO_URI (or MONGO_URI) is not defined. Skipping default Fee MongoDB connection.');
    return null;
  }

  try {
    const conn = await mongoose.connect(uri, MONGO_CLIENT_OPTIONS);
    console.log(`✅ Fee MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`❌ Error connecting to Fee MongoDB: ${error.message}`);
    // We don't exit the process here to allow the MySQL server to keep running
    return null;
  }
};

let hrmsConnection = null;
let hostelConnection = null;
let libraryConnection = null;

const getHRMSConnection = () => {
  if (hrmsConnection) return hrmsConnection;

  if (!process.env.HRMS_MONGO_URL) {
    console.warn('⚠️ HRMS_MONGO_URL is not defined. HRMS connection will not be established.');
    return null;
  }

  try {
    hrmsConnection = mongoose.createConnection(process.env.HRMS_MONGO_URL, MONGO_CLIENT_OPTIONS);

    hrmsConnection.on('connected', () => {
      console.log(`✅ HRMS MongoDB Connected`);
    });

    hrmsConnection.on('error', (err) => {
      console.error(`❌ HRMS MongoDB Connection Error: ${err.message}`);
    });

    return hrmsConnection;
  } catch (error) {
    console.error(`❌ Error creating HRMS MongoDB connection: ${error.message}`);
    return null;
  }
};

const getHostelConnection = () => {
  if (hostelConnection) return hostelConnection;

  if (!process.env.HOSTEL_MONGO_URI) {
    console.warn('⚠️ HOSTEL_MONGO_URI is not defined. Hostel connection will not be established.');
    return null;
  }

  try {
    hostelConnection = mongoose.createConnection(process.env.HOSTEL_MONGO_URI, MONGO_CLIENT_OPTIONS);

    hostelConnection.on('connected', () => {
      console.log(`✅ Hostel MongoDB Connected`);
    });

    hostelConnection.on('error', (err) => {
      console.error(`❌ Hostel MongoDB Connection Error: ${err.message}`);
    });

    return hostelConnection;
  } catch (error) {
    console.error(`❌ Error creating Hostel MongoDB connection: ${error.message}`);
    return null;
  }
};

const getLibraryConnection = () => {
  if (libraryConnection && (libraryConnection.readyState === 1 || libraryConnection.readyState === 2)) {
    return libraryConnection;
  }

  let uri = process.env.LIBRARY_MONGO_URI ||
            process.env.LIBRARY_MONGODB_URI ||
            process.env.MONGO_LIBRARY_URI ||
            process.env.LIBRARY_DB_URI ||
            process.env.LIBRARY_URL;

  if (!uri) {
    require('dotenv').config({ path: path.resolve(__dirname, '../.env'), override: false });
    uri = process.env.LIBRARY_MONGO_URI ||
          process.env.LIBRARY_MONGODB_URI ||
          process.env.MONGO_LIBRARY_URI ||
          process.env.LIBRARY_DB_URI ||
          process.env.LIBRARY_URL;
  }

  if (!uri) {
    return null;
  }

  try {
    libraryConnection = mongoose.createConnection(uri, {
      ...MONGO_CLIENT_OPTIONS,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000
    });

    libraryConnection.on('connected', () => {
      console.log(`✅ Library MongoDB Connected`);
    });

    libraryConnection.on('error', (err) => {
      console.error(`❌ Library MongoDB Connection Error: ${err.message}`);
    });

    return libraryConnection;
  } catch (error) {
    console.error(`❌ Error creating Library MongoDB connection: ${error.message}`);
    return null;
  }
};

module.exports = { connectDB, getHRMSConnection, getHostelConnection, getLibraryConnection };
