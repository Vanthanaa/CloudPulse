
const express = require('express')
const router = express.Router()
const Settings = require('../models/Settings')

const getOrCreateSettings = async () => {
  let settings = await Settings.findOne({ key: 'default' })

  if (!settings) {
    settings = await Settings.create({ key: 'default' })
  }

  return settings
}

module.exports = (onSettingsUpdated) => {
  // GET: Fetch current monitoring and dashboard settings
  router.get('/', async (req, res) => {
    try {
      const settings = await getOrCreateSettings()

      res.status(200).json({
        success: true,
        data: settings
      })
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error.message
      })
    }
  })

  // PATCH: Update monitoring and dashboard settings
  router.patch('/', async (req, res) => {
    try {
      const settings = await getOrCreateSettings()
      const updates = {}

      if (req.body.monitoringIntervalSeconds !== undefined) {
        const val = Number(req.body.monitoringIntervalSeconds)

        if (!Number.isFinite(val) || val < 10 || val > 3600) {
          return res.status(400).json({
            success: false,
            message: 'Monitoring interval must be between 10 and 3600 seconds'
          })
        }

        updates.monitoringIntervalSeconds = Math.round(val)
      }

      if (req.body.requestTimeoutMs !== undefined) {
        const val = Number(req.body.requestTimeoutMs)

        if (!Number.isFinite(val) || val < 2000 || val > 30000) {
          return res.status(400).json({
            success: false,
            message: 'Request timeout must be between 2000 and 30000 ms'
          })
        }

        updates.requestTimeoutMs = Math.round(val)
      }

      if (req.body.dashboardRefreshSeconds !== undefined) {
        const val = Number(req.body.dashboardRefreshSeconds)

        if (!Number.isFinite(val) || val < 3 || val > 60) {
          return res.status(400).json({
            success: false,
            message: 'Dashboard refresh interval must be between 3 and 60 seconds'
          })
        }

        updates.dashboardRefreshSeconds = Math.round(val)
      }

      // Validate Boolean settings strictly
      if (req.body.autoIncidentCreation !== undefined) {
        if (typeof req.body.autoIncidentCreation !== 'boolean') {
          return res.status(400).json({
            success: false,
            message: 'autoIncidentCreation must be a boolean'
          })
        }

        updates.autoIncidentCreation = req.body.autoIncidentCreation
      }

      if (req.body.autoIncidentResolution !== undefined) {
        if (typeof req.body.autoIncidentResolution !== 'boolean') {
          return res.status(400).json({
            success: false,
            message: 'autoIncidentResolution must be a boolean'
          })
        }

        updates.autoIncidentResolution = req.body.autoIncidentResolution
      }

      const updated = await Settings.findByIdAndUpdate(
        settings._id,
        updates,
        {
          returnDocument: 'after',
          runValidators: true
        }
      )

      if (typeof onSettingsUpdated === 'function') {
        onSettingsUpdated(updated)
      }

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

  return router
}
