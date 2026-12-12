
const express = require('express')
const mongoose = require('mongoose')
const router = express.Router()
const Service = require('../models/Service')
const Incident = require('../models/Incident')
const CheckLog = require('../models/CheckLog')
const { checkService } = require('../utils/monitor')

const ALLOWED_ENVIRONMENTS = ['Production', 'Staging', 'Development']

const getRangeStart = (range) => {
  const now = Date.now()
  if (range === 'monthly') return new Date(now - 30 * 24 * 60 * 60 * 1000)
  if (range === 'weekly') return new Date(now - 7 * 24 * 60 * 60 * 1000)
  return new Date(now - 24 * 60 * 60 * 1000)
}

const computeLogStats = (logs) => {
  const totalChecks = logs.length
  const operationalLogs = logs.filter((l) => l.status === 'Operational')
  const operationalChecks = operationalLogs.length
  const responseTimes = operationalLogs
    .map((l) => l.responseTime)
    .filter((ms) => typeof ms === 'number')

  return {
    totalChecks,
    operationalChecks,
    downChecks: totalChecks - operationalChecks,
    uptimePercent:
      totalChecks > 0
        ? Number(((operationalChecks / totalChecks) * 100).toFixed(2))
        : null,
    avgResponseTime:
      responseTimes.length > 0
        ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
        : null,
    minResponseTime: responseTimes.length > 0 ? Math.min(...responseTimes) : null,
    maxResponseTime: responseTimes.length > 0 ? Math.max(...responseTimes) : null
  }
}

// GET: Fetch all services
router.get('/', async (req, res) => {
  try {
    const services = await Service.find().sort({ createdAt: -1 })

    res.status(200).json({
      success: true,
      count: services.length,
      data: services
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// GET: Fetch single service details with real check history and incidents
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID'
      })
    }

    const service = await Service.findById(req.params.id)
    if (!service) {
      return res.status(404).json({
        success: false,
        message: 'Service not found'
      })
    }

    const range = ['daily', 'weekly', 'monthly'].includes(req.query.range)
      ? req.query.range
      : 'daily'
    const since = getRangeStart(range)

    const [rangeLogs, recentLogs, incidents] = await Promise.all([
      CheckLog.find({ service: service._id, checkedAt: { $gte: since } })
        .sort({ checkedAt: 1 })
        .lean(),
      CheckLog.find({ service: service._id })
        .sort({ checkedAt: -1 })
        .limit(50)
        .lean(),
      Incident.find({ service: service._id })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean()
    ])

    res.status(200).json({
      success: true,
      data: {
        service,
        range,
        stats: computeLogStats(rangeLogs),
        history: rangeLogs,
        recentLogs,
        incidents
      }
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// GET: Fetch service-specific uptime and response-time history
router.get('/:id/history', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID'
      })
    }

    const service = await Service.findById(req.params.id).lean()
    if (!service) {
      return res.status(404).json({
        success: false,
        message: 'Service not found'
      })
    }

    const range = ['daily', 'weekly', 'monthly'].includes(req.query.range)
      ? req.query.range
      : 'daily'
    const since = getRangeStart(range)

    const logs = await CheckLog.find({
      service: service._id,
      checkedAt: { $gte: since }
    })
      .sort({ checkedAt: 1 })
      .lean()

    res.status(200).json({
      success: true,
      range,
      stats: computeLogStats(logs),
      data: logs
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// POST: Add a new service
router.post('/', async (req, res) => {
  try {
    const { name, url, environment } = req.body

    if (!name || !url) {
      return res.status(400).json({
        success: false,
        message: 'Service name and URL are required'
      })
    }

    const payload = {
      name: String(name).trim(),
      url: String(url).trim(),
      environment: ALLOWED_ENVIRONMENTS.includes(environment)
        ? environment
        : 'Development'
    }

    const newService = await Service.create(payload)

    res.status(201).json({
      success: true,
      data: newService
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
})

// PATCH: Update a service
router.patch('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID'
      })
    }

    const existing = await Service.findById(req.params.id)
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Service not found'
      })
    }

    const updates = {}
    if (req.body.name !== undefined) updates.name = String(req.body.name).trim()
    if (req.body.url !== undefined) {
      const nextUrl = String(req.body.url).trim()
      if (nextUrl !== existing.url) {
        updates.status = 'Checking'
        updates.responseTime = null
        updates.lastStatusCode = null
        updates.lastError = null
      }
      updates.url = nextUrl
    }
    if (req.body.environment !== undefined) {
      if (!ALLOWED_ENVIRONMENTS.includes(req.body.environment)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid environment value'
        })
      }
      updates.environment = req.body.environment
    }

    const updated = await Service.findByIdAndUpdate(
      req.params.id,
      updates,
      { returnDocument: 'after', runValidators: true }
    )

    res.status(200).json({
      success: true,
      data: updated
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
})

// POST: Manually trigger an immediate health check for a service
router.post('/:id/check', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID'
      })
    }

    const service = await Service.findById(req.params.id)
    if (!service) {
      return res.status(404).json({
        success: false,
        message: 'Service not found'
      })
    }

    const updatedService = await checkService(service)

    res.status(200).json({
      success: true,
      data: updatedService
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// DELETE: Delete a service and clean up its incidents and check logs
router.delete('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID'
      })
    }

    const deletedService = await Service.findByIdAndDelete(req.params.id)

    if (!deletedService) {
      return res.status(404).json({
        success: false,
        message: 'Service not found'
      })
    }

    await Promise.all([
      Incident.deleteMany({ service: req.params.id }),
      CheckLog.deleteMany({ service: req.params.id })
    ])

    res.status(200).json({
      success: true,
      message: 'Service deleted successfully'
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
})

module.exports = router
