import { useEffect, useState } from 'react'
import { api } from '../api'

export function SettingsView({ health, onSettingsApplied, onToast }) {
  const [form, setForm] = useState({
    monitoringIntervalSeconds: 30,
    requestTimeoutMs: 10000,
    dashboardRefreshSeconds: 5,
    autoIncidentCreation: true,
    autoIncidentResolution: true
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api
      .getSettings()
      .then((res) => {
        if (!active || !res?.data) return
        setForm({
          monitoringIntervalSeconds: res.data.monitoringIntervalSeconds ?? 30,
          requestTimeoutMs: res.data.requestTimeoutMs ?? 10000,
          dashboardRefreshSeconds: res.data.dashboardRefreshSeconds ?? 5,
          autoIncidentCreation: res.data.autoIncidentCreation !== false,
          autoIncidentResolution: res.data.autoIncidentResolution !== false
        })
        setError('')
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')

    try {
      const res = await api.updateSettings(form)
      if (res?.data) {
        onSettingsApplied(res.data)
      }
      onToast('Monitoring settings saved and applied')
    } catch (err) {
      setError(err.message)
      onToast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="view-stack">
      <div className="view-toolbar">
        <div>
          <h2>Monitoring &amp; System Settings</h2>
          <p className="panel-subtitle">
            Configure background health probe cadence, timeouts, and automated incident rules
          </p>
        </div>
      </div>

      <div className="settings-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Probe &amp; Incident Configuration</h2>
              <p className="panel-subtitle">Persisted in MongoDB and applied live</p>
            </div>
          </div>

          <div className="panel-body-padded">
            {error && (
              <div className="inline-alert inline-alert-error" role="alert">
                {error}
              </div>
            )}

            {loading ? (
              <div className="skeleton-line skeleton-lg" />
            ) : (
              <form onSubmit={handleSubmit} className="settings-form">
                <div className="form-field">
                  <label htmlFor="setting-interval">
                    Background Monitoring Interval (seconds)
                  </label>
                  <input
                    id="setting-interval"
                    type="number"
                    min={10}
                    max={3600}
                    required
                    value={form.monitoringIntervalSeconds}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        monitoringIntervalSeconds: Number(e.target.value)
                      })
                    }
                  />
                  <span className="field-hint">
                    Default is 30 seconds (allowed range: 10–3600s).
                  </span>
                </div>

                <div className="form-field">
                  <label htmlFor="setting-timeout">
                    HTTP Probe Request Timeout (ms)
                  </label>
                  <input
                    id="setting-timeout"
                    type="number"
                    min={2000}
                    max={30000}
                    step={500}
                    required
                    value={form.requestTimeoutMs}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        requestTimeoutMs: Number(e.target.value)
                      })
                    }
                  />
                  <span className="field-hint">
                    Default is 10000 ms (allowed range: 2000–30000 ms).
                  </span>
                </div>

                <div className="form-field">
                  <label htmlFor="setting-refresh">
                    Dashboard Auto-Refresh Interval (seconds)
                  </label>
                  <input
                    id="setting-refresh"
                    type="number"
                    min={3}
                    max={60}
                    required
                    value={form.dashboardRefreshSeconds}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        dashboardRefreshSeconds: Number(e.target.value)
                      })
                    }
                  />
                  <span className="field-hint">
                    Default is 5 seconds (allowed range: 3–60s).
                  </span>
                </div>

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={form.autoIncidentCreation}
                    onChange={(e) =>
                      setForm({ ...form, autoIncidentCreation: e.target.checked })
                    }
                  />
                  <div>
                    <strong>Automatic Incident Creation</strong>
                    <p>Open an incident automatically when a monitored endpoint goes Down.</p>
                  </div>
                </label>

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={form.autoIncidentResolution}
                    onChange={(e) =>
                      setForm({ ...form, autoIncidentResolution: e.target.checked })
                    }
                  />
                  <div>
                    <strong>Automatic Incident Resolution</strong>
                    <p>Resolve open incidents automatically when a service recovers.</p>
                  </div>
                </label>

                <div className="form-buttons">
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Settings'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>System &amp; Database Diagnostics</h2>
              <p className="panel-subtitle">Live runtime health status</p>
            </div>
          </div>

          <div className="panel-body-padded">
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">API Status</span>
                <span className="detail-value">{health?.status || 'Unknown'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Database State</span>
                <span className="detail-value mono">
                  {health?.database?.state || 'disconnected'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">MongoDB Host</span>
                <span className="detail-value mono">
                  {health?.database?.host || '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Database Name</span>
                <span className="detail-value mono">
                  {health?.database?.name || '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Active Monitor Cadence</span>
                <span className="detail-value mono">
                  {health?.monitoringIntervalSeconds || 30}s
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">API Endpoint</span>
                <span className="detail-value mono">
                  {import.meta.env.VITE_API_URL || 'http://localhost:5000'}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
