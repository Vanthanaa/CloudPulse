
const axios = require('axios')
const Service = require('../models/Service')
const Incident = require('../models/Incident')
const CheckLog = require('../models/CheckLog')
const Settings = require('../models/Settings')

const DEFAULT_TIMEOUT_MS = 10000
let isCheckingAll = false

const getSeverityForEnvironment = (environment) => {
  switch (environment) {
    case 'Production':
      return 'Critical'
    case 'Staging':
      return 'High'
    default:
      return 'Medium'
  }
}

const formatMonitorError = (error, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  if (error.response) {
    const statusText = error.response.statusText ? ` ${error.response.statusText}` : ''
    return `HTTP ${error.response.status}${statusText}`
  }
  if (error.code === 'ECONNABORTED') {
    return `Request timed out after ${timeoutMs} ms`
  }
  return error.message || 'Unknown connection error'
}

const getRuntimeConfig = async () => {
  try {
    const settings = await Settings.findOne({ key: 'default' }).lean()
    if (!settings) {
      return {
        requestTimeoutMs: DEFAULT_TIMEOUT_MS,
        autoIncidentCreation: true,
        autoIncidentResolution: true
      }
    }
    return {
      requestTimeoutMs: settings.requestTimeoutMs || DEFAULT_TIMEOUT_MS,
      autoIncidentCreation: settings.autoIncidentCreation !== false,
      autoIncidentResolution: settings.autoIncidentResolution !== false
    }
  } catch {
    return {
      requestTimeoutMs: DEFAULT_TIMEOUT_MS,
      autoIncidentCreation: true,
      autoIncidentResolution: true
    }
  }
}

// Check whether an API is working
const checkService = async (service, configOverride = null) => {
  const config = configOverride || (await getRuntimeConfig())
  const startTime = Date.now()

  try {
    const response = await axios.get(service.url, {
      timeout: config.requestTimeoutMs,
      headers: {
        'User-Agent': 'CloudPulse-Monitor/1.0'
      }
    })

    const responseTime = Date.now() - startTime
    const checkedAt = new Date()

    const updatedService = await Service.findByIdAndUpdate(
      service._id,
      {
        status: 'Operational',
        responseTime,
        lastChecked: checkedAt,
        lastStatusCode: response.status,
        lastError: null
      },
      { returnDocument: 'after' }
    )

    if (!updatedService) {
      return null
    }

    await CheckLog.create({
      service: service._id,
      status: 'Operational',
      responseTime,
      statusCode: response.status,
      error: null,
      checkedAt
    })

    if (config.autoIncidentResolution) {
      await Incident.updateMany(
        {
          service: service._id,
          status: 'Open'
        },
        {
          $set: {
            status: 'Resolved',
            resolvedAt: checkedAt
          },
          $push: {
            timeline: {
              event: 'Resolved',
              message: `Service recovered automatically (HTTP ${response.status}, ${responseTime} ms)`,
              actor: 'Monitor',
              timestamp: checkedAt
            }
          }
        }
      )
    }

    console.log(
      `${service.name} is Operational (${responseTime} ms)`
    )

    return updatedService
  } catch (error) {
    const errorDescription = formatMonitorError(error, config.requestTimeoutMs)
    const statusCode = error.response ? error.response.status : null
    const checkedAt = new Date()

    const updatedService = await Service.findByIdAndUpdate(
      service._id,
      {
        status: 'Down',
        responseTime: null,
        lastChecked: checkedAt,
        lastStatusCode: statusCode,
        lastError: errorDescription
      },
      { returnDocument: 'after' }
    )

    // Guard against creating an incident if the service was deleted mid-check
    if (!updatedService) {
      return null
    }

    await CheckLog.create({
      service: service._id,
      status: 'Down',
      responseTime: null,
      statusCode,
      error: errorDescription,
      checkedAt
    })

    if (config.autoIncidentCreation) {
      // Check whether an open incident already exists
      const existingIncident = await Incident.findOne({
        service: service._id,
        status: 'Open'
      })

      // Create an incident only if one doesn't already exist
      if (!existingIncident) {
        await Incident.create({
          service: service._id,
          title: `${service.name} is Down`,
          description: errorDescription,
          severity: getSeverityForEnvironment(service.environment),
          status: 'Open',
          startedAt: checkedAt,
          timeline: [
            {
              event: 'Created',
              message: `Outage detected automatically: ${errorDescription}`,
              actor: 'Monitor',
              timestamp: checkedAt
            }
          ]
        })

        console.log(
          `Incident created for ${service.name} (${errorDescription})`
        )
      }
    }

    console.log(`${service.name} is Down (${errorDescription})`)

    return updatedService
  }
}

// Check all registered services concurrently without overlapping runs
const checkAllServices = async () => {
  if (isCheckingAll) {
    console.log('Previous monitoring cycle still running, skipping...')
    return
  }

  isCheckingAll = true
  try {
    const [services, config] = await Promise.all([
      Service.find(),
      getRuntimeConfig()
    ])
    await Promise.allSettled(
      services.map((service) => checkService(service, config))
    )
  } catch (error) {
    console.error('Monitoring Error:', error.message)
  } finally {
    isCheckingAll = false
  }
}

module.exports = {
  checkService,
  checkAllServices
}
