
const express = require('express')
const cors = require('cors')
const mongoose = require('mongoose')
require('dotenv').config()

const serviceRoutes = require('./routes/serviceRoutes')
const incidentRoutes = require('./routes/incidentRoutes')
const analyticsRoutes = require('./routes/analyticsRoutes')
const createSettingsRoutes = require('./routes/settingsRoutes')
const Settings = require('./models/Settings')
const { checkAllServices } = require('./utils/monitor')

const app = express()

let lastDbError = null
let monitorInterval = null
let activeIntervalSeconds = 30
let reconnectTimer = null
let isConnecting = false
let wasConnected = false

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
}

const getSafeMongoSummary = (uri) => {
  if (!uri || typeof uri !== 'string') {
    return { valid: false, reason: 'MONGO_URI is missing', safeLabel: null }
  }

  const trimmed = uri.trim()
  const isSrv = trimmed.startsWith('mongodb+srv://')
  const isStandard = trimmed.startsWith('mongodb://')
  if (!isSrv && !isStandard) {
    return {
      valid: false,
      reason: 'MONGO_URI must start with mongodb+srv:// or mongodb://',
      safeLabel: null
    }
  }

  try {
    const normalized = trimmed.replace(/^mongodb(\+srv)?:\/\//, 'https://')
    const parsed = new URL(normalized)
    if (!parsed.hostname) {
      return { valid: false, reason: 'MONGO_URI is missing a cluster hostname', safeLabel: null }
    }
    const dbName = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.slice(1) : '(default)'
    const protocol = isSrv ? 'mongodb+srv://' : 'mongodb://'
    return {
      valid: true,
      protocol,
      hostname: parsed.hostname,
      dbName,
      safeLabel: `${protocol}${parsed.hostname}/${dbName}`
    }
  } catch {
    return {
      valid: false,
      reason: 'MONGO_URI is not a valid connection string URL (check special characters in credentials are URL-encoded)',
      safeLabel: null
    }
  }
}

const extractServerDiagnostics = (error) => {
  const details = []
  const servers = error?.reason?.servers
  if (servers && typeof servers.entries === 'function') {
    for (const [host, desc] of servers.entries()) {
      const serverErr = desc?.error
      if (serverErr) {
        const causeCode = serverErr?.cause?.code || serverErr?.code || serverErr?.name || 'Error'
        const reason = serverErr?.cause?.reason || serverErr?.message?.split('\n')[0] || 'Unknown error'
        details.push(`${host} [${causeCode}: ${reason}]`)
      }
    }
  }
  return details
}

const formatDbError = (error) => {
  const msg = error?.message || String(error)
  const serverDetails = extractServerDiagnostics(error)
  const combined = `${msg} ${serverDetails.join(' ')}`

  if (
    combined.includes('tlsv1 alert internal error') ||
    combined.includes('ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR') ||
    combined.includes('SSL alert number 80')
  ) {
    return 'MongoDB Atlas rejected the TLS handshake (SSL alert 80). Verify your current public IPv4/IPv6 is whitelisted in Atlas Network Access and that the cluster is active.'
  }
  return msg
}

const logDbDiagnostics = (error, safeTarget) => {
  const summary = formatDbError(error)
  console.error(`MongoDB connection failed${safeTarget ? ` (${safeTarget})` : ''}: ${summary}`)

  const serverDetails = extractServerDiagnostics(error)
  if (serverDetails.length > 0) {
    console.error('MongoDB topology diagnostics:', serverDetails.join(' | '))
  } else if (error?.cause?.code || error?.code) {
    console.error(
      'MongoDB error code:',
      error?.cause?.code || error?.code,
      error?.cause?.reason || ''
    )
  }
}

// Configure CORS (supports comma-separated CORS_ORIGIN in production)
const corsOriginEnv = process.env.CORS_ORIGIN?.trim()
const corsOptions =
  corsOriginEnv && corsOriginEnv !== '*'
    ? {
        origin: corsOriginEnv.split(',').map((origin) => origin.trim()).filter(Boolean),
        methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS']
      }
    : undefined

// Middleware
app.use(cors(corsOptions))
app.use(express.json())

// Fail fast with 503 if database is not connected instead of hanging on Mongoose buffering
const requireDatabase = (req, res, next) => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return res.status(503).json({
      success: false,
      message: lastDbError
        ? `Database unavailable: ${lastDbError}`
        : 'Database connection is not ready. Please try again shortly.'
    })
  }
  next()
}

const stopMonitoring = () => {
  if (monitorInterval) {
    clearInterval(monitorInterval)
    monitorInterval = null
  }
}

const startMonitoring = async (overrideSeconds = null) => {
  let intervalSeconds = overrideSeconds || activeIntervalSeconds || 30

  if (!overrideSeconds) {
    try {
      const settings = await Settings.findOne({ key: 'default' }).lean()
      if (settings?.monitoringIntervalSeconds) {
        intervalSeconds = settings.monitoringIntervalSeconds
      }
    } catch {
      intervalSeconds = 30
    }
  }

  activeIntervalSeconds = intervalSeconds

  if (monitorInterval) {
    if (!overrideSeconds) return
    stopMonitoring()
  }

  // Run monitoring immediately on start
  checkAllServices()

  // Repeat monitoring on configured interval (default 30 seconds)
  monitorInterval = setInterval(() => {
    console.log(`Running scheduled API monitoring (${activeIntervalSeconds}s interval)...`)
    checkAllServices()
  }, activeIntervalSeconds * 1000)
}

const handleSettingsUpdated = (updatedSettings) => {
  if (
    updatedSettings?.monitoringIntervalSeconds &&
    updatedSettings.monitoringIntervalSeconds !== activeIntervalSeconds
  ) {
    activeIntervalSeconds = updatedSettings.monitoringIntervalSeconds
    if (monitorInterval && mongoose.connection.readyState === 1) {
      console.log(
        `Updating monitoring interval to ${updatedSettings.monitoringIntervalSeconds}s`
      )
      startMonitoring(updatedSettings.monitoringIntervalSeconds)
    }
  }
}

// API Routes
app.use('/api/services', requireDatabase, serviceRoutes)
app.use('/api/incidents', requireDatabase, incidentRoutes)
app.use('/api/analytics', requireDatabase, analyticsRoutes)
app.use('/api/settings', requireDatabase, createSettingsRoutes(handleSettingsUpdated))

// Test API route
app.get('/', (req, res) => {
  res.send('Welcome to CloudPulse Backend!')
})

// Health Check API
app.get('/api/health', (req, res) => {
  const readyState = mongoose.connection.readyState
  const isConnected = readyState === 1 && Boolean(mongoose.connection.db)

  res.status(200).json({
    success: isConnected,
    message: isConnected
      ? 'CloudPulse API is healthy!'
      : 'CloudPulse API is running, but database is disconnected.',
    status: isConnected ? 'Running' : 'Degraded',
    monitoringIntervalSeconds: activeIntervalSeconds,
    database: {
      connected: isConnected,
      state: READY_STATES[readyState] || 'unknown',
      host: isConnected ? mongoose.connection.host : null,
      name: isConnected ? mongoose.connection.name : null,
      error: isConnected ? null : lastDbError
    }
  })
})

const scheduleReconnect = () => {
  if (reconnectTimer) return
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    connectWithRetry()
  }, 15000)
}

const connectWithRetry = async () => {
  if (isConnecting || mongoose.connection.readyState === 1) {
    return
  }

  const uriCheck = getSafeMongoSummary(process.env.MONGO_URI)
  if (!uriCheck.valid) {
    lastDbError = uriCheck.reason
    console.error('MongoDB configuration error:', lastDbError)
    return
  }

  isConnecting = true
  console.log(`Connecting to MongoDB (${uriCheck.safeLabel})...`)

  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      family: 4
    })

    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      throw new Error(`Unexpected Mongoose readyState after connect: ${mongoose.connection.readyState}`)
    }

    await mongoose.connection.db.admin().ping()
    lastDbError = null
    wasConnected = true
    console.log(
      `MongoDB connected successfully! (host: ${mongoose.connection.host}, db: ${mongoose.connection.name})`
    )
    startMonitoring()
  } catch (error) {
    lastDbError = formatDbError(error)
    logDbDiagnostics(error, uriCheck.safeLabel)
    scheduleReconnect()
  } finally {
    isConnecting = false
  }
}

mongoose.connection.on('connected', () => {
  lastDbError = null
  wasConnected = true
})

mongoose.connection.on('disconnected', () => {
  if (wasConnected) {
    if (!lastDbError) {
      lastDbError = 'MongoDB connection lost'
    }
    console.warn('MongoDB disconnected.')
  }
  wasConnected = false
  stopMonitoring()
})

mongoose.connection.on('reconnected', () => {
  lastDbError = null
  wasConnected = true
  console.log('MongoDB reconnected!')
  startMonitoring()
})

mongoose.connection.on('error', (error) => {
  lastDbError = formatDbError(error)
})

const startServer = () => {
  const PORT = process.env.PORT || 5000

  const server = app.listen(PORT, () => {
    console.log(`CloudPulse server running on port ${PORT}`)
    connectWithRetry()
  })

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Stop the existing process or set a different PORT in server/.env.`)
      process.exit(1)
    }
    console.error('Server error:', error.message)
  })

  const shutdown = async () => {
    stopMonitoring()
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    server.close(async () => {
      await mongoose.disconnect().catch(() => {})
      process.exit(0)
    })
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)

  return server
}

if (require.main === module) {
  startServer()
}

module.exports = { app, startServer, getSafeMongoSummary, formatDbError }
