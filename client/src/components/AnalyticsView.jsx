import { useEffect, useState, useCallback } from 'react'
import { api } from '../api'
import {
  CheckCircleIcon,
  ClockIcon,
  AlertTriangleIcon,
  ActivityIcon,
  DownloadIcon,
  RefreshIcon
} from './Icons'
import {
  ResponseTimeChart,
  UptimeHistoryChart,
  IncidentFrequencyChart
} from './Charts'
import { formatDuration } from '../utils/format'
import { downloadCsv } from '../utils/exportCsv'

export function AnalyticsView({ onSelectService }) {
  const [range, setRange] = useState('daily')
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await api.getAnalytics(range)
      setAnalytics(res.data)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [range])

  useEffect(() => {
  const initialFetch = setTimeout(() => {
    fetchAnalytics()
  }, 0)

  const timer = setInterval(fetchAnalytics, 10000)

  return () => {
    clearTimeout(initialFetch)
    clearInterval(timer)
  }
}, [fetchAnalytics])

  const handleExportCsv = () => {
    if (!analytics?.serviceComparison) return
    downloadCsv(
      `cloudpulse-analytics-${range}-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Service Name',
        'Environment',
        'Status',
        'Uptime %',
        'Total Checks',
        'Operational Checks',
        'Avg Response (ms)',
        'Min Response (ms)',
        'Max Response (ms)',
        'Incidents'
      ],
      analytics.serviceComparison.map((s) => [
        s.name,
        s.environment,
        s.status,
        s.uptimePercent ?? '',
        s.totalChecks,
        s.operationalChecks,
        s.avgResponseTime ?? '',
        s.minResponseTime ?? '',
        s.maxResponseTime ?? '',
        s.incidentCount
      ])
    )
  }

  const summary = analytics?.summary || {}

  return (
    <div className="view-stack">
      <div className="view-toolbar">
        <div>
          <h2>Analytics &amp; Reliability</h2>
          <p className="panel-subtitle">
            Real metrics computed from MongoDB check logs and incident records
          </p>
        </div>

        <div className="view-toolbar-actions">
          <div className="segmented-tabs" role="tablist" aria-label="Analytics timeframe">
            {[
              { id: 'daily', label: 'Daily (24h)' },
              { id: 'weekly', label: 'Weekly (7d)' },
              { id: 'monthly', label: 'Monthly (30d)' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={range === item.id}
                className={`segmented-tab ${range === item.id ? 'active' : ''}`}
                onClick={() => setRange(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={fetchAnalytics}
          >
            <RefreshIcon />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!analytics?.serviceComparison?.length}
            onClick={handleExportCsv}
          >
            <DownloadIcon />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="inline-alert inline-alert-error" role="alert">
          {error}
        </div>
      )}

      {loading && !analytics ? (
        <div className="skeleton-grid">
          <div className="skeleton-card" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <section className="metrics">
            <div className="metric-card">
              <div className="metric-top">
                <h3>Overall Uptime</h3>
                <span className="metric-icon metric-icon-emerald">
                  <CheckCircleIcon />
                </span>
              </div>
              <div className="metric-value text-emerald tabular">
                {summary.overallUptimePercent !== null && summary.overallUptimePercent !== undefined
                  ? `${summary.overallUptimePercent}%`
                  : '—'}
              </div>
              <p className="metric-sub">
                {summary.totalChecks > 0
                  ? `${summary.successfulChecks} of ${summary.totalChecks} checks passed`
                  : 'No check logs recorded in timeframe'}
              </p>
            </div>

            <div className="metric-card">
              <div className="metric-top">
                <h3>Service Availability</h3>
                <span className="metric-icon metric-icon-blue">
                  <ActivityIcon />
                </span>
              </div>
              <div className="metric-value tabular">
                {summary.operationalCount ?? 0} / {summary.totalServices ?? 0}
              </div>
              <p className="metric-sub">
                {summary.downCount || 0} down · {summary.checkingCount || 0} checking
              </p>
            </div>

            <div className="metric-card">
              <div className="metric-top">
                <h3>Avg Response Time</h3>
                <span className="metric-icon metric-icon-indigo">
                  <ClockIcon />
                </span>
              </div>
              <div className="metric-value tabular">
                {typeof summary.avgResponseTime === 'number'
                  ? `${summary.avgResponseTime} ms`
                  : '—'}
              </div>
              <p className="metric-sub">Across successful checks ({range})</p>
            </div>

            <div className="metric-card">
              <div className="metric-top">
                <h3>Mean Time to Resolve</h3>
                <span className="metric-icon metric-icon-lavender">
                  <AlertTriangleIcon />
                </span>
              </div>
              <div className="metric-value tabular">
                {typeof summary.mttrMs === 'number'
                  ? formatDuration(0, summary.mttrMs)
                  : '—'}
              </div>
              <p className="metric-sub">
                {summary.totalIncidents || 0} incidents ({summary.resolvedIncidents || 0} resolved)
              </p>
            </div>
          </section>

          {/* Charts */}
          <div className="charts-grid">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Response-Time Trend</h2>
                  <p className="panel-subtitle">Average latency across monitored APIs</p>
                </div>
              </div>
              <div className="panel-body-padded">
                <ResponseTimeChart data={analytics?.responseTimeTrend || []} />
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Uptime History</h2>
                  <p className="panel-subtitle">Availability percentage per interval</p>
                </div>
              </div>
              <div className="panel-body-padded">
                <UptimeHistoryChart data={analytics?.responseTimeTrend || []} />
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Incident Frequency</h2>
                <p className="panel-subtitle">
                  Open (red) vs Resolved (lavender) incidents over time
                </p>
              </div>
            </div>
            <div className="panel-body-padded">
              <IncidentFrequencyChart data={analytics?.incidentFrequency || []} />
            </div>
          </section>

          {/* Service-wise Performance Comparison */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Service-Wise Performance Comparison</h2>
                <p className="panel-subtitle">
                  Availability, latency bounds, and incident count per registered service
                </p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Environment</th>
                    <th>Status</th>
                    <th>Uptime</th>
                    <th>Checks</th>
                    <th>Avg / Min / Max Latency</th>
                    <th>Incidents</th>
                  </tr>
                </thead>
                <tbody>
                  {!analytics?.serviceComparison?.length ? (
                    <tr>
                      <td colSpan="7" className="empty-cell">
                        No services registered yet. Add a service to start collecting analytics.
                      </td>
                    </tr>
                  ) : (
                    analytics.serviceComparison.map((item) => (
                      <tr
                        key={item._id}
                        className="clickable-row"
                        onClick={() => onSelectService(item._id)}
                      >
                        <td>
                          <div className="service-cell">
                            <span className="service-name">{item.name}</span>
                            <span className="service-url mono">{item.url}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`env-badge env-${item.environment?.toLowerCase()}`}>
                            {item.environment}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`pill ${
                              item.status === 'Operational'
                                ? 'pill-operational'
                                : item.status === 'Down'
                                  ? 'pill-down'
                                  : 'pill-checking'
                            }`}
                          >
                            <span className="status-dot" />
                            {item.status}
                          </span>
                        </td>
                        <td className="mono tabular">
                          {item.uptimePercent !== null ? `${item.uptimePercent}%` : '—'}
                        </td>
                        <td className="mono tabular">
                          {item.operationalChecks} / {item.totalChecks}
                        </td>
                        <td className="mono tabular">
                          {typeof item.avgResponseTime === 'number'
                            ? `${item.avgResponseTime} ms (${item.minResponseTime}–${item.maxResponseTime})`
                            : '—'}
                        </td>
                        <td className="mono tabular">{item.incidentCount}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
