import { useEffect, useState, useCallback, useMemo } from 'react'
import { api } from '../api'
import {
  ArrowLeftIcon,
  PlayIcon,
  EditIcon,
  TrashIcon,
  ExternalLinkIcon,
  EyeIcon
} from './Icons'
import { ResponseTimeChart, UptimeHistoryChart } from './Charts'
import { formatDuration, formatRelativeTime, formatTimestamp } from '../utils/format'

export function ServiceDetailView({
  serviceId,
  onBack,
  onCheckNow,
  onEdit,
  onDelete,
  onViewIncident,
  checking
}) {
  const [range, setRange] = useState('daily')
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDetail = useCallback(async () => {
    try {
      const res = await api.getServiceById(serviceId, range)
      setDetail(res.data)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [serviceId, range])

  useEffect(() => {
  const initialFetch = setTimeout(() => {
    loadDetail()
  }, 0)

  const timer = setInterval(loadDetail, 5000)

  return () => {
    clearTimeout(initialFetch)
    clearInterval(timer)
  }
}, [loadDetail])
  const chartSeries = useMemo(() => {
    const logs = detail?.history || []
    return logs.slice(-40).map((log, idx) => ({
      bucket: `${log._id || idx}`,
      label: new Date(log.checkedAt).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit'
      }),
      checks: 1,
      successfulChecks: log.status === 'Operational' ? 1 : 0,
      uptimePercent: log.status === 'Operational' ? 100 : 0,
      avgResponseTime: typeof log.responseTime === 'number' ? log.responseTime : null
    }))
  }, [detail])

  if (loading && !detail) {
    return (
      <div className="panel">
        <div className="panel-body-padded">
          <div className="skeleton-line skeleton-lg" />
          <div className="skeleton-grid">
            <div className="skeleton-card" />
            <div className="skeleton-card" />
            <div className="skeleton-card" />
            <div className="skeleton-card" />
          </div>
        </div>
      </div>
    )
  }

  if (error && !detail) {
    return (
      <div className="panel">
        <div className="panel-body-padded">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeftIcon /> Back to Services
          </button>
          <div className="inline-alert inline-alert-error" style={{ marginTop: 16 }}>
            {error}
          </div>
        </div>
      </div>
    )
  }

  const service = detail?.service
  const stats = detail?.stats || {}
  const recentLogs = detail?.recentLogs || []
  const incidents = detail?.incidents || []

  if (!service) return null

  return (
    <div className="view-stack">
      <div className="detail-topbar">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
          <ArrowLeftIcon />
          <span>Back to Services</span>
        </button>

        <div className="detail-topbar-actions">
          <div className="segmented-tabs" role="tablist" aria-label="Service history timeframe">
            {[
              { id: 'daily', label: '24h' },
              { id: 'weekly', label: '7d' },
              { id: 'monthly', label: '30d' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={range === opt.id}
                className={`segmented-tab ${range === opt.id ? 'active' : ''}`}
                onClick={() => setRange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={checking}
            onClick={async () => {
              await onCheckNow(service)
              loadDetail()
            }}
          >
            <PlayIcon />
            <span>{checking ? 'Checking...' : 'Check Now'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onEdit(service)}
          >
            <EditIcon />
            <span>Edit</span>
          </button>

          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => onDelete(service)}
          >
            <TrashIcon />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Service Header Card */}
      <section className="panel">
        <div className="panel-body-padded service-hero">
          <div>
            <div className="service-hero-title">
              <h2>{service.name}</h2>
              <span className={`env-badge env-${service.environment?.toLowerCase()}`}>
                {service.environment}
              </span>
              <span
                className={`pill ${
                  service.status === 'Operational'
                    ? 'pill-operational'
                    : service.status === 'Down'
                      ? 'pill-down'
                      : 'pill-checking'
                }`}
              >
                <span className="status-dot" />
                {service.status}
              </span>
            </div>
            <a href={service.url} target="_blank" rel="noreferrer" className="endpoint-link">
              <span className="mono">{service.url}</span>
              <ExternalLinkIcon />
            </a>
            {service.lastError && service.status === 'Down' && (
              <div className="inline-alert inline-alert-error" style={{ marginTop: 12, marginBottom: 0 }}>
                Latest failure: <span className="mono">{service.lastError}</span>
              </div>
            )}
          </div>

          <div className="service-hero-meta">
            <div>
              <span className="detail-label">Last Checked</span>
              <span className="detail-value" title={formatTimestamp(service.lastChecked)}>
                {formatRelativeTime(service.lastChecked)}
              </span>
            </div>
            <div>
              <span className="detail-label">HTTP Status</span>
              <span className="detail-value mono">
                {service.lastStatusCode || '—'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Service KPIs */}
      <section className="metrics">
        <div className="metric-card">
          <h3>Uptime ({range})</h3>
          <div className="metric-value text-emerald tabular">
            {stats.uptimePercent !== null && stats.uptimePercent !== undefined
              ? `${stats.uptimePercent}%`
              : '—'}
          </div>
          <p className="metric-sub">
            {stats.totalChecks > 0
              ? `${stats.operationalChecks}/${stats.totalChecks} checks passed`
              : 'No check logs yet'}
          </p>
        </div>

        <div className="metric-card">
          <h3>Avg Latency</h3>
          <div className="metric-value tabular">
            {typeof stats.avgResponseTime === 'number' ? `${stats.avgResponseTime} ms` : '—'}
          </div>
          <p className="metric-sub">
            {typeof stats.minResponseTime === 'number'
              ? `Min ${stats.minResponseTime} ms · Max ${stats.maxResponseTime} ms`
              : 'Awaiting successful checks'}
          </p>
        </div>

        <div className="metric-card">
          <h3>Failed Checks</h3>
          <div className={`metric-value tabular ${stats.downChecks > 0 ? 'text-rose' : ''}`}>
            {stats.downChecks ?? 0}
          </div>
          <p className="metric-sub">In selected {range} window</p>
        </div>

        <div className="metric-card">
          <h3>Recorded Incidents</h3>
          <div className="metric-value tabular">{incidents.length}</div>
          <p className="metric-sub">
            {incidents.filter((i) => i.status === 'Open').length} open right now
          </p>
        </div>
      </section>

      {/* Charts */}
      <div className="charts-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Response Time History</h2>
              <p className="panel-subtitle">Measured latency per check (ms)</p>
            </div>
          </div>
          <div className="panel-body-padded">
            <ResponseTimeChart data={chartSeries} />
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Check Availability History</h2>
              <p className="panel-subtitle">Per-check pass/fail history</p>
            </div>
          </div>
          <div className="panel-body-padded">
            <UptimeHistoryChart data={chartSeries} />
          </div>
        </section>
      </div>

      {/* Recent Check Logs */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Recent Check Logs</h2>
            <p className="panel-subtitle">Latest 50 probe results persisted in MongoDB</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Checked At</th>
                <th>Status</th>
                <th>HTTP Code</th>
                <th>Response Time</th>
                <th>Diagnostic</th>
              </tr>
            </thead>
            <tbody>
              {recentLogs.length === 0 ? (
                <tr>
                  <td colSpan="5" className="empty-cell">
                    No checks logged yet. Click &quot;Check Now&quot; to record the first probe.
                  </td>
                </tr>
              ) : (
                recentLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="mono">{formatTimestamp(log.checkedAt)}</td>
                    <td>
                      <span className={`pill ${log.status === 'Operational' ? 'pill-operational' : 'pill-down'}`}>
                        <span className="status-dot" />
                        {log.status}
                      </span>
                    </td>
                    <td className="mono">{log.statusCode || '—'}</td>
                    <td className="mono tabular">
                      {typeof log.responseTime === 'number' ? `${log.responseTime} ms` : '—'}
                    </td>
                    <td className="mono muted">{log.error || 'OK'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Service Incidents */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Service Incident History</h2>
            <p className="panel-subtitle">Outages and recoveries recorded for {service.name}</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Incident</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Started</th>
                <th>Duration</th>
                <th className="th-right">Details</th>
              </tr>
            </thead>
            <tbody>
              {incidents.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty-cell">
                    No incidents recorded for this service.
                  </td>
                </tr>
              ) : (
                incidents.map((inc) => (
                  <tr key={inc._id}>
                    <td>
                      <div className="incident-cell">
                        <span className="incident-title">{inc.title}</span>
                        {inc.description && (
                          <span className="incident-desc mono">{inc.description}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className={`pill pill-severity-${inc.severity?.toLowerCase()}`}>
                        {inc.severity}
                      </span>
                    </td>
                    <td>
                      <span className={`pill ${inc.status === 'Resolved' ? 'pill-operational' : 'pill-down'}`}>
                        <span className="status-dot" />
                        {inc.status}
                      </span>
                    </td>
                    <td className="mono">{formatTimestamp(inc.startedAt || inc.createdAt)}</td>
                    <td className="mono">
                      {formatDuration(inc.startedAt || inc.createdAt, inc.resolvedAt)}
                    </td>
                    <td className="td-right">
                      <button
                        type="button"
                        className="icon-action-btn"
                        onClick={() => onViewIncident(inc._id)}
                        title="View incident timeline"
                        aria-label={`View ${inc.title}`}
                      >
                        <EyeIcon />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
