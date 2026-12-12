
const mongoose = require('mongoose')

const incidentSchema = new mongoose.Schema({

  service: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: true
  },

  title: {
    type: String,
    required: true,
    trim: true
  },

  description: {
    type: String,
    default: ''
  },

  severity: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Critical'],
    default: 'High'
  },

  status: {
    type: String,
    enum: ['Open', 'Resolved'],
    default: 'Open'
  },

  startedAt: {
    type: Date,
    default: Date.now
  },

  resolvedAt: {
    type: Date,
    default: null
  },

  timeline: {
    type: [
      {
        event: {
          type: String,
          required: true,
          trim: true
        },
        message: {
          type: String,
          default: ''
        },
        actor: {
          type: String,
          default: 'System'
        },
        timestamp: {
          type: Date,
          default: Date.now
        }
      }
    ],
    default: []
  }

}, {
  timestamps: true
})

module.exports = mongoose.model('Incident', incidentSchema)
