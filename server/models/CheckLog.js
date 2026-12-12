const mongoose = require('mongoose')

const checkLogSchema = new mongoose.Schema({
  service: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: true,
    index: true
  },
  status: {
    type: String,
    enum: ['Operational', 'Down'],
    required: true
  },
  responseTime: {
    type: Number,
    default: null
  },
  statusCode: {
    type: Number,
    default: null
  },
  error: {
    type: String,
    default: null
  },
  checkedAt: {
    type: Date,
    default: Date.now
  }
})

checkLogSchema.index({ service: 1, checkedAt: -1 })
// Keep 90 days of check history automatically to bound storage
checkLogSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 })

module.exports = mongoose.model('CheckLog', checkLogSchema)
