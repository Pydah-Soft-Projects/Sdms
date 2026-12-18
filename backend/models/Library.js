const mongoose = require('mongoose');
const { getLibraryConnection } = require('../config/mongoConfig');

const mappedCollegeSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true },
    code: { type: String, required: true, trim: true }
  },
  { _id: false }
);

const librarySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    mapped_colleges: { type: [mappedCollegeSchema], default: [] },
    description: { type: String, default: '', trim: true },
    is_active: { type: Boolean, default: true }
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
  }
);

const getLibraryModel = () => {
  const conn = getLibraryConnection();
  if (conn) {
    if (conn.models && conn.models['Library']) {
      return conn.models['Library'];
    }
    return conn.model('Library', librarySchema, 'libraries');
  }

  if (mongoose.models && mongoose.models['Library']) {
    return mongoose.models['Library'];
  }
  return mongoose.model('Library', librarySchema, 'libraries');
};

const LibraryProxy = new Proxy(function () {}, {
  get(target, prop) {
    if (prop === 'getLibraryModel' || prop === 'getModel') {
      return getLibraryModel;
    }
    const model = getLibraryModel();
    const value = model[prop];
    return typeof value === 'function' ? value.bind(model) : value;
  }
});

module.exports = LibraryProxy;
