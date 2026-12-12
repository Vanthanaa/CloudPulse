
const { describe, it, before, after, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')

const { app, getSafeMongoSummary, formatDbError } = require('../server')
const Service = require('../models/Service')
const Incident = require('../models/Incident')
const CheckLog = require('../models/CheckLog')
const Settings = require('../models/Settings')
const { checkAllServices } = require('../utils/monitor')

describe('CloudPulse API & Monitoring Integration Tests', () => {
  let mongoServer
  let apiServer
  let apiBaseUrl
  let mockTargetServer
  let mockTargetUrl
  let mockTargetHealthy = true

  before(async () => {
    // Start Express app on an ephemeral port (without auto-connecting to Atlas)
    apiServer = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s))
    })
    const { port: apiPort } = apiServer.address()
    apiBaseUrl = `http://127.0.0.1:${apiPort}`

    // Start controllable mock upstream API to test monitoring & incidents deterministically
    mockTargetServer = http.createServer((req, res) => {
      if (mockTargetHealthy) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
      } else {
        res.writeHead(503, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: false }))
      }
    })

    await new Promise((resolve) => {
      mockTargetServer.listen(0, '127.0.0.1', resolve)
    })

    const { port: targetPort } = mockTargetServer.address()
    mockTargetUrl = `http://127.0.0.1:${targetPort}/health`
  })

  after(async () => {
    await mongoose.disconnect().catch(() => {})
    if (mongoServer) await mongoServer.stop()
    if (apiServer) await new Promise((resolve) => apiServer.close(resolve))
    if (mockTargetServer) await new Promise((resolve) => mockTargetServer.close(resolve))
  })

  it('validates MongoDB URI format safely without exposing credentials', () => {
    const valid = getSafeMongoSummary(
      'mongodb+srv://secret_user:secret_pass@cluster0.example.mongodb.net/cloudpulse?retryWrites=true&w=majority'
    )

    assert.equal(valid.valid, true)
    assert.equal(valid.hostname, 'cluster0.example.mongodb.net')
    assert.equal(valid.dbName, 'cloudpulse')
    assert.equal(valid.safeLabel, 'mongodb+srv://cluster0.example.mongodb.net/cloudpulse')
    assert.equal(valid.safeLabel.includes('secret_user'), false)
    assert.equal(valid.safeLabel.includes('secret_pass'), false)

    const invalid = getSafeMongoSummary('http://not-mongo')
    assert.equal(invalid.valid, false)

    const tlsMsg = formatDbError({
      message: 'MongooseServerSelectionError',
      reason: {
        servers: new Map([
          ['shard-00:27017', { error: { message: 'SSL alert number 80: tlsv1 alert internal error' } }]
        ])
      }
    })

    assert.match(tlsMsg, /SSL alert 80/)
  })

  it('returns 503 fast on /api/services and Degraded on /api/health when DB is disconnected', async () => {
    assert.notEqual(mongoose.connection.readyState, 1)

    const healthRes = await fetch(`${apiBaseUrl}/api/health`)
    assert.equal(healthRes.status, 200)

    const healthJson = await healthRes.json()
    assert.equal(healthJson.success, false)
    assert.equal(healthJson.status, 'Degraded')
    assert.equal(healthJson.database.connected, false)
    assert.equal(healthJson.database.state, 'disconnected')

    const servicesRes = await fetch(`${apiBaseUrl}/api/services`)
    assert.equal(servicesRes.status, 503)

    const servicesJson = await servicesRes.json()
    assert.equal(servicesJson.success, false)
  })

  describe('with connected MongoDB instance', () => {
    before(async () => {
      mongoServer = await MongoMemoryServer.create()
      await mongoose.connect(mongoServer.getUri())
    })

    beforeEach(async () => {
      mockTargetHealthy = true
      await Incident.deleteMany({})
      await Service.deleteMany({})
    })

    it('reports healthy status on /api/health', async () => {
      const res = await fetch(`${apiBaseUrl}/api/health`)
      assert.equal(res.status, 200)

      const json = await res.json()
      assert.equal(json.success, true)
      assert.equal(json.status, 'Running')
      assert.equal(json.database.connected, true)
      assert.equal(json.database.state, 'connected')
      assert.ok(json.database.host)
    })

    it('validates service creation payloads and prevents status injection', async () => {
      // Missing fields
      const missingRes = await fetch(`${apiBaseUrl}/api/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Missing URL' })
      })

      assert.equal(missingRes.status, 400)

      // Invalid URL scheme
      const badUrlRes = await fetch(`${apiBaseUrl}/api/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Bad URL',
          url: 'ftp://example.com',
          environment: 'Production'
        })
      })

      assert.equal(badUrlRes.status, 400)

      // Valid creation ignores injected status
      const createRes = await fetch(`${apiBaseUrl}/api/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Payments API',
          url: mockTargetUrl,
          environment: 'Production',
          status: 'Operational'
        })
      })

      assert.equal(createRes.status, 201)

      const created = await createRes.json()
      assert.equal(created.success, true)
      assert.equal(created.data.name, 'Payments API')
      assert.equal(created.data.status, 'Checking')
    })

    it('supports updating a service and rejects invalid IDs', async () => {
      const createRes = await fetch(`${apiBaseUrl}/api/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Users API',
          url: mockTargetUrl,
          environment: 'Staging'
        })
      })

      const { data: created } = await createRes.json()

      const invalidIdRes = await fetch(`${apiBaseUrl}/api/services/not-an-id`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Nope' })
      })

      assert.equal(invalidIdRes.status, 400)

      const patchRes = await fetch(`${apiBaseUrl}/api/services/${created._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Users Gateway', environment: 'Production' })
      })

      assert.equal(patchRes.status, 200)

      const patched = await patchRes.json()
      assert.equal(patched.data.name, 'Users Gateway')
      assert.equal(patched.data.environment, 'Production')
    })

    it('runs full monitoring lifecycle: Operational -> Down (creates 1 incident) -> Recovered (resolves incident)', async () => {
      const createRes = await fetch(`${apiBaseUrl}/api/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Core Auth API',
          url: mockTargetUrl,
          environment: 'Production'
        })
      })

      const { data: service } = await createRes.json()

      // 1. Healthy manual check
      const checkOkRes = await fetch(`${apiBaseUrl}/api/services/${service._id}/check`, {
        method: 'POST'
      })

      assert.equal(checkOkRes.status, 200)

      const checkOkJson = await checkOkRes.json()
      assert.equal(checkOkJson.data.status, 'Operational')
      assert.equal(typeof checkOkJson.data.responseTime, 'number')
      assert.equal(checkOkJson.data.lastStatusCode, 200)

      // 2. Service goes down -> checkAllServices creates one Open Critical incident
      mockTargetHealthy = false
      await checkAllServices()

      const listDownRes = await fetch(`${apiBaseUrl}/api/services`)
      const listDownJson = await listDownRes.json()

      assert.equal(listDownJson.data[0].status, 'Down')
      assert.equal(listDownJson.data[0].responseTime, null)
      assert.equal(listDownJson.data[0].lastStatusCode, 503)

      // 3. Second check while still down must NOT duplicate open incident
      await checkAllServices()

      const incidentsRes = await fetch(`${apiBaseUrl}/api/incidents?status=Open`)
      assert.equal(incidentsRes.status, 200)

      const incidentsJson = await incidentsRes.json()
      assert.equal(incidentsJson.count, 1)

      const incident = incidentsJson.data[0]
      assert.equal(incident.title, 'Core Auth API is Down')
      assert.equal(incident.severity, 'Critical')
      assert.equal(incident.status, 'Open')
      assert.equal(incident.service.name, 'Core Auth API')

      // 4. Fetch single incident via GET /api/incidents/:id
      const singleRes = await fetch(`${apiBaseUrl}/api/incidents/${incident._id}`)
      assert.equal(singleRes.status, 200)

      const singleJson = await singleRes.json()
      assert.equal(singleJson.data._id, incident._id)

      // 5. Service recovers -> incident automatically resolved
      mockTargetHealthy = true
      await checkAllServices()

      const recoveredServiceRes = await fetch(`${apiBaseUrl}/api/services`)
      const recoveredServiceJson = await recoveredServiceRes.json()

      assert.equal(recoveredServiceJson.data[0].status, 'Operational')

      const resolvedIncidentRes = await fetch(`${apiBaseUrl}/api/incidents/${incident._id}`)
      const resolvedIncidentJson = await resolvedIncidentRes.json()

      assert.equal(resolvedIncidentJson.data.status, 'Resolved')
      assert.ok(resolvedIncidentJson.data.resolvedAt)
    })

    it('supports manual incident resolution and cascade cleanup on service deletion', async () => {
      const createRes = await fetch(`${apiBaseUrl}/api/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Billing API',
          url: mockTargetUrl,
          environment: 'Staging'
        })
      })

      const { data: service } = await createRes.json()

      mockTargetHealthy = false
      await checkAllServices()

      const incidentsRes = await fetch(`${apiBaseUrl}/api/incidents`)
      const { data: incidents } = await incidentsRes.json()

      assert.equal(incidents.length, 1)
      assert.equal(incidents[0].severity, 'High')

      // Manual resolve
      const resolveRes = await fetch(`${apiBaseUrl}/api/incidents/${incidents[0]._id}/resolve`, {
        method: 'PATCH'
      })

      assert.equal(resolveRes.status, 200)

      const resolvedJson = await resolveRes.json()
      assert.equal(resolvedJson.data.status, 'Resolved')
      assert.ok(resolvedJson.data.timeline.some((t) => t.event === 'Resolved'))

      // Add timeline note & reopen
      const noteRes = await fetch(`${apiBaseUrl}/api/incidents/${incidents[0]._id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Investigating upstream TLS gateway' })
      })

      assert.equal(noteRes.status, 201)

      const noteJson = await noteRes.json()
      assert.ok(noteJson.data.timeline.some((t) => t.event === 'Note'))

      const reopenRes = await fetch(`${apiBaseUrl}/api/incidents/${incidents[0]._id}/reopen`, {
        method: 'PATCH'
      })

      assert.equal(reopenRes.status, 200)

      const reopenedJson = await reopenRes.json()
      assert.equal(reopenedJson.data.status, 'Open')
      assert.equal(reopenedJson.data.resolvedAt, null)
      assert.ok(reopenedJson.data.timeline.some((t) => t.event === 'Reopened'))

      // Delete service cleans up associated incidents and check logs
      const delRes = await fetch(`${apiBaseUrl}/api/services/${service._id}`, {
        method: 'DELETE'
      })

      assert.equal(delRes.status, 200)

      const remainingServices = await (await fetch(`${apiBaseUrl}/api/services`)).json()
      assert.equal(remainingServices.count, 0)

      const remainingIncidents = await (await fetch(`${apiBaseUrl}/api/incidents`)).json()
      assert.equal(remainingIncidents.count, 0)

      const remainingLogs = await CheckLog.countDocuments({ service: service._id })
      assert.equal(remainingLogs, 0)

      // Deleting nonexistent service returns 404
      const delAgainRes = await fetch(`${apiBaseUrl}/api/services/${service._id}`, {
        method: 'DELETE'
      })

      assert.equal(delAgainRes.status, 404)
    })

    it('computes real analytics from check logs and supports service history and settings API', async () => {
      await CheckLog.deleteMany({})
      await Settings.deleteMany({})

      // Empty analytics must report null metrics rather than fabricated numbers
      const emptyAnalyticsRes = await fetch(`${apiBaseUrl}/api/analytics?range=daily`)
      assert.equal(emptyAnalyticsRes.status, 200)

      const emptyAnalytics = await emptyAnalyticsRes.json()
      assert.equal(emptyAnalytics.data.summary.totalChecks, 0)
      assert.equal(emptyAnalytics.data.summary.overallUptimePercent, null)
      assert.equal(emptyAnalytics.data.summary.avgResponseTime, null)

      // Create service and run 2 healthy + 1 failed check -> 66.67% uptime
      const createRes = await fetch(`${apiBaseUrl}/api/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Search API',
          url: mockTargetUrl,
          environment: 'Production'
        })
      })

      const { data: service } = await createRes.json()

      mockTargetHealthy = true
      await checkAllServices()
      await checkAllServices()

      mockTargetHealthy = false
      await checkAllServices()

      // Service details + history endpoints
      const detailRes = await fetch(`${apiBaseUrl}/api/services/${service._id}?range=weekly`)
      assert.equal(detailRes.status, 200)

      const detailJson = await detailRes.json()
      assert.equal(detailJson.data.stats.totalChecks, 3)
      assert.equal(detailJson.data.stats.operationalChecks, 2)
      assert.equal(detailJson.data.stats.uptimePercent, 66.67)
      assert.equal(detailJson.data.recentLogs.length, 3)
      assert.equal(detailJson.data.incidents.length, 1)

      const historyRes = await fetch(`${apiBaseUrl}/api/services/${service._id}/history?range=monthly`)
      assert.equal(historyRes.status, 200)

      const historyJson = await historyRes.json()
      assert.equal(historyJson.data.length, 3)

      // Analytics across daily/weekly/monthly
      for (const range of ['daily', 'weekly', 'monthly']) {
        const res = await fetch(`${apiBaseUrl}/api/analytics?range=${range}`)
        assert.equal(res.status, 200)

        const json = await res.json()
        assert.equal(json.data.range, range)
        assert.equal(json.data.summary.totalChecks, 3)
        assert.equal(json.data.summary.successfulChecks, 2)
        assert.equal(json.data.summary.failedChecks, 1)
        assert.equal(json.data.summary.overallUptimePercent, 66.67)
        assert.equal(json.data.serviceComparison.length, 1)
        assert.equal(json.data.serviceComparison[0].uptimePercent, 66.67)
        assert.ok(json.data.responseTimeTrend.length > 0)
        assert.ok(json.data.incidentFrequency.length > 0)
      }

      // Settings GET + validation + PATCH
      const getSettingsRes = await fetch(`${apiBaseUrl}/api/settings`)
      assert.equal(getSettingsRes.status, 200)

      const getSettingsJson = await getSettingsRes.json()
      assert.equal(getSettingsJson.data.monitoringIntervalSeconds, 30)

      const badSettingsRes = await fetch(`${apiBaseUrl}/api/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monitoringIntervalSeconds: 2 })
      })

      assert.equal(badSettingsRes.status, 400)

      const patchSettingsRes = await fetch(`${apiBaseUrl}/api/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monitoringIntervalSeconds: 45,
          dashboardRefreshSeconds: 10,
          autoIncidentCreation: true
        })
      })

      assert.equal(patchSettingsRes.status, 200)

      const patchSettingsJson = await patchSettingsRes.json()
      assert.equal(patchSettingsJson.data.monitoringIntervalSeconds, 45)
      assert.equal(patchSettingsJson.data.dashboardRefreshSeconds, 10)

      // Boolean validation: actual false must be accepted
      const falseSettingsRes = await fetch(`${apiBaseUrl}/api/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoIncidentCreation: false,
          autoIncidentResolution: false
        })
      })

      assert.equal(falseSettingsRes.status, 200)

      const falseSettingsJson = await falseSettingsRes.json()
      assert.equal(falseSettingsJson.data.autoIncidentCreation, false)
      assert.equal(falseSettingsJson.data.autoIncidentResolution, false)

      // Boolean validation: actual true must be accepted
      const trueSettingsRes = await fetch(`${apiBaseUrl}/api/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoIncidentCreation: true,
          autoIncidentResolution: true
        })
      })

      assert.equal(trueSettingsRes.status, 200)

      const trueSettingsJson = await trueSettingsRes.json()
      assert.equal(trueSettingsJson.data.autoIncidentCreation, true)
      assert.equal(trueSettingsJson.data.autoIncidentResolution, true)

      // String "false" must be rejected
      const invalidBooleanRes = await fetch(`${apiBaseUrl}/api/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          autoIncidentCreation: 'false'
        })
      })

      assert.equal(invalidBooleanRes.status, 400)

      const invalidBooleanJson = await invalidBooleanRes.json()
      assert.equal(invalidBooleanJson.success, false)
      assert.match(invalidBooleanJson.message, /must be a boolean/)
    })
  })
})
