
const mongoose = require('mongoose')

// Define the Service Schema
const serviceSchema = new mongoose.Schema({

  name: {
    type: String,
    required: true,
    trim: true
  },

  url: {
    type: String,
    required: true,
    trim: true,
    validate: {
      validator: (value) => {
        try {
          const parsed = new URL(value)
          return parsed.protocol === 'http:' || parsed.protocol === 'https:'
        } catch {
          return false
        }
      },
      message: 'Please provide a valid HTTP or HTTPS URL'
    }
  },

  environment: {
    type: String,
    enum: ['Production', 'Staging', 'Development'],
    default: 'Development'
  },

  status: {
    type: String,
    enum: ['Operational', 'Down', 'Checking'],
    default: 'Checking'
  },

  responseTime: {
    type: Number,
    default: null
  },

  lastChecked: {
    type: Date,
    default: null
  },

  lastStatusCode: {
    type: Number,
    default: null
  },

  lastError: {
    type: String,
    default: null
  }

}, {
  timestamps: true
})

// Create Service Model
const Service = mongoose.model('Service', serviceSchema)

module.exports = Service
