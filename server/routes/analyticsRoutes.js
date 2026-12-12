const express = require('express')
const router = express.Router()
const Service = require('../models/Service')
const Incident = require('../models/Incident')
const CheckLog = require('../models/CheckLog')

const RANGE_CONFIG = {
  daily: {
    ms: 24 * 60 * 60 * 1000,
    bucketType: 'hour',
    bucketCount: 24
  },
  weekly: {
    ms: 7 * 24 * 60 * 60 * 1000,
    bucketType: 'day',
    bucketCount: 7
  },
  monthly: {
    ms: 30 * 24 * 60 * 60 * 1000,
    bucketType: 'day',
    bucketCount: 30
  }
}

const getBucketKey = (dateInput, bucketType) => {
  const d = new Date(dateInput)
  const yyyy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  if (bucketType === 'hour') {
    const hh = String(d.getUTCHours()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}T${hh}:00`
  }
  return `${yyyy}-${mm}-${dd}`
}

const formatBucketLabel = (key, bucketType) => {
  if (bucketType === 'hour') {
    const d = new Date(`${key}:00.000Z`)
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  }
  const d = new Date(`${key}T00:00:00.000Z`)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

const buildTimeBuckets = (nowMs, config) => {
  const buckets = []
  const stepMs = config.bucketType === 'hour' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000

  for (let i = config.bucketCount - 1; i >= 0; i--) {
    const ts = new Date(nowMs - i * stepMs)
    const key = getBucketKey(ts, config.bucketType)
    if (!buckets.some((b) => b.key === key)) {
      buckets.push({
        key,
        label: formatBucketLabel(key, config.bucketType)
      })
    }
  }
  return buckets
}

// GET: Compute real analytics from Service, CheckLog, and Incident collections
router.get('/', async (req, res) => {
  try {
    const range = RANGE_CONFIG[req.query.range] ? req.query.range : 'daily'
    const config = RANGE_CONFIG[range]
    const nowMs = Date.now()
    const since = new Date(nowMs - config.ms)

    const [services, logs, incidents] = await Promise.all([
      Service.find().sort({ name: 1 }).lean(),
      CheckLog.find({ checkedAt: { $gte: since } }).sort({ checkedAt: 1 }).lean(),
      Incident.find({ startedAt: { $gte: since } }).sort({ startedAt: 1 }).lean()
    ])

    // Summary KPIs strictly from real DB records
    const totalChecks = logs.length
    const successfulLogs = logs.filter((l) => l.status === 'Operational')
    const successfulChecks = successfulLogs.length
    const failedChecks = totalChecks - successfulChecks

    const overallUptimePercent =
      totalChecks > 0
        ? Number(((successfulChecks / totalChecks) * 100).toFixed(2))
        : null

    const validResponseTimes = successfulLogs
      .map((l) => l.responseTime)
      .filter((t) => typeof t === 'number')

    const avgResponseTime =
      validResponseTimes.length > 0
        ? Math.round(
            validResponseTimes.reduce((sum, t) => sum + t, 0) / validResponseTimes.length
          )
        : null

    const resolvedIncidents = incidents.filter((i) => i.status === 'Resolved' && i.resolvedAt)
    const durations = resolvedIncidents
      .map((i) => new Date(i.resolvedAt).getTime() - new Date(i.startedAt || i.createdAt).getTime())
      .filter((d) => d >= 0)

    const mttrMs =
      durations.length > 0
        ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length)
        : null

    // Time-bucketed response time & uptime trend + incident frequency
    const buckets = buildTimeBuckets(nowMs, config)
    const logMap = new Map()
    const incidentMap = new Map()

    for (const b of buckets) {
      logMap.set(b.key, [])
      incidentMap.set(b.key, [])
    }

    for (const log of logs) {
      const key = getBucketKey(log.checkedAt, config.bucketType)
      if (logMap.has(key)) {
        logMap.get(key).push(log)
      }
    }

    for (const inc of incidents) {
      const key = getBucketKey(inc.startedAt || inc.createdAt, config.bucketType)
      if (incidentMap.has(key)) {
        incidentMap.get(key).push(inc)
      }
    }

    const responseTimeTrend = buckets.map((b) => {
      const items = logMap.get(b.key) || []
      const okItems = items.filter((i) => i.status === 'Operational')
      const rts = okItems
        .map((i) => i.responseTime)
        .filter((t) => typeof t === 'number')

      return {
        bucket: b.key,
        label: b.label,
        checks: items.length,
        successfulChecks: okItems.length,
        failedChecks: items.length - okItems.length,
        uptimePercent:
          items.length > 0
            ? Number(((okItems.length / items.length) * 100).toFixed(2))
            : null,
        avgResponseTime:
          rts.length > 0
            ? Math.round(rts.reduce((sum, t) => sum + t, 0) / rts.length)
            : null
      }
    })

    const incidentFrequency = buckets.map((b) => {
      const items = incidentMap.get(b.key) || []
      const open = items.filter((i) => i.status === 'Open').length
      const resolved = items.filter((i) => i.status === 'Resolved').length
      return {
        bucket: b.key,
        label: b.label,
        total: items.length,
        open,
        resolved
      }
    })

    // Service-wise performance comparison
    const serviceComparison = services.map((service) => {
      const sid = String(service._id)
      const serviceLogs = logs.filter((l) => String(l.service) === sid)
      const serviceOkLogs = serviceLogs.filter((l) => l.status === 'Operational')
      const serviceRts = serviceOkLogs
        .map((l) => l.responseTime)
        .filter((t) => typeof t === 'number')
      const serviceIncidents = incidents.filter((i) => String(i.service) === sid)

      return {
        _id: service._id,
        name: service.name,
        url: service.url,
        environment: service.environment,
        status: service.status,
        lastChecked: service.lastChecked,
        totalChecks: serviceLogs.length,
        operationalChecks: serviceOkLogs.length,
        uptimePercent:
          serviceLogs.length > 0
            ? Number(((serviceOkLogs.length / serviceLogs.length) * 100).toFixed(2))
            : null,
        avgResponseTime:
          serviceRts.length > 0
            ? Math.round(serviceRts.reduce((sum, t) => sum + t, 0) / serviceRts.length)
            : null,
        minResponseTime: serviceRts.length > 0 ? Math.min(...serviceRts) : null,
        maxResponseTime: serviceRts.length > 0 ? Math.max(...serviceRts) : null,
        incidentCount: serviceIncidents.length
      }
    })

    res.status(200).json({
      success: true,
      data: {
        range,
        since: since.toISOString(),
        generatedAt: new Date(nowMs).toISOString(),
        summary: {
          overallUptimePercent,
          totalChecks,
          successfulChecks,
          failedChecks,
          avgResponseTime,
          totalServices: services.length,
          operationalCount: services.filter((s) => s.status === 'Operational').length,
          downCount: services.filter((s) => s.status === 'Down').length,
          checkingCount: services.filter((s) => s.status === 'Checking').length,
          totalIncidents: incidents.length,
          openIncidents: incidents.filter((i) => i.status === 'Open').length,
          resolvedIncidents: resolvedIncidents.length,
          mttrMs
        },
        responseTimeTrend,
        incidentFrequency,
        serviceComparison
      }
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

module.exports = router
