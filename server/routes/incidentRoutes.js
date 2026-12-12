
const express = require('express')
const mongoose = require('mongoose')
const router = express.Router()

const Incident = require('../models/Incident')

// GET: Fetch all incidents
router.get('/', async (req, res) => {
  try {
    const filter = {}
    if (req.query.status && ['Open', 'Resolved'].includes(req.query.status)) {
      filter.status = req.query.status
    }

    const incidents = await Incident.find(filter)
      .populate('service', 'name url environment')
      .sort({ createdAt: -1 })

    res.status(200).json({
      success: true,
      count: incidents.length,
      data: incidents
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// GET: Fetch a single incident
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid incident ID'
      })
    }

    const incident = await Incident.findById(req.params.id)
      .populate('service', 'name url environment status')

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: 'Incident not found'
      })
    }

    res.status(200).json({
      success: true,
      data: incident
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
})

// PATCH: Manually resolve an open incident
router.patch('/:id/resolve', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid incident ID'
      })
    }

    const incident = await Incident.findById(req.params.id)
    if (!incident) {
      return res.status(404).json({
        success: false,
        message: 'Incident not found'
      })
    }

    if (incident.status !== 'Resolved') {
      const now = new Date()
      incident.status = 'Resolved'
      incident.resolvedAt = now
      incident.timeline.push({
        event: 'Resolved',
        message: req.body?.note
          ? String(req.body.note).trim()
          : 'Incident marked as resolved manually',
        actor: 'Operator',
        timestamp: now
      })
      await incident.save()
    }

    const populated = await Incident.findById(incident._id)
      .populate('service', 'name url environment status')

    res.status(200).json({
      success: true,
      data: populated
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
})

// PATCH: Reopen a resolved incident
router.patch('/:id/reopen', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid incident ID'
      })
    }

    const incident = await Incident.findById(req.params.id)
    if (!incident) {
      return res.status(404).json({
        success: false,
        message: 'Incident not found'
      })
    }

    if (incident.status !== 'Open') {
      const now = new Date()
      incident.status = 'Open'
      incident.resolvedAt = null
      incident.timeline.push({
        event: 'Reopened',
        message: req.body?.note
          ? String(req.body.note).trim()
          : 'Incident reopened manually for further investigation',
        actor: 'Operator',
        timestamp: now
      })
      await incident.save()
    }

    const populated = await Incident.findById(incident._id)
      .populate('service', 'name url environment status')

    res.status(200).json({
      success: true,
      data: populated
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
})

// POST: Add an activity note to an incident timeline
router.post('/:id/notes', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid incident ID'
      })
    }

    const message = req.body?.message ? String(req.body.message).trim() : ''
    if (!message) {
      return res.status(400).json({
        success: false,
        message: 'Note message is required'
      })
    }

    const incident = await Incident.findById(req.params.id)
    if (!incident) {
      return res.status(404).json({
        success: false,
        message: 'Incident not found'
      })
    }

    incident.timeline.push({
      event: 'Note',
      message,
      actor: 'Operator',
      timestamp: new Date()
    })
    await incident.save()

    const populated = await Incident.findById(incident._id)
      .populate('service', 'name url environment status')

    res.status(201).json({
      success: true,
      data: populated
    })
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    })
  }
})

module.exports = router
