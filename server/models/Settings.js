const mongoose = require('mongoose')

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      unique: true
    },
    monitoringIntervalSeconds: {
      type: Number,
      default: 30,
      min: 10,
      max: 3600
    },
    requestTimeoutMs: {
      type: Number,
      default: 10000,
      min: 2000,
      max: 30000
    },
    dashboardRefreshSeconds: {
      type: Number,
      default: 5,
      min: 3,
      max: 60
    },
    autoIncidentCreation: {
      type: Boolean,
      default: true
    },
    autoIncidentResolution: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
)

module.exports = mongoose.model('Settings', settingsSchema)
