import { useState, useEffect, useCallback, useMemo } from 'react'
import { api } from './api'
import {
  PulseIcon,
  LayoutDashboardIcon,
  ServerIcon,
  AlertTriangleIcon,
  BarChartIcon,
  SettingsIcon,
  PlusIcon,
  RefreshIcon,
  CheckCircleIcon,
  ClockIcon,
  SearchIcon,
  PlayIcon,
  EditIcon,
  TrashIcon,
  EyeIcon,
  ExternalLinkIcon,
  DownloadIcon,
  MenuIcon,
  RotateCcwIcon
} from './components/Icons'
import { ServiceModal } from './components/ServiceModal'
import { IncidentModal } from './components/IncidentModal'
import { ConfirmModal } from './components/ConfirmModal'
import { ServiceDetailView } from './components/ServiceDetailView'
import { AnalyticsView } from './components/AnalyticsView'
import { SettingsView } from './components/SettingsView'
import {
  formatRelativeTime,
  formatTimestamp,
  formatDuration,
  getLatencyTier
} from './utils/format'
import { downloadCsv } from './utils/exportCsv'
import './App.css'

const INITIAL_FORM = {
  name: '',
  url: '',
  environment: 'Production'
}

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboardIcon },
  { id: 'services', label: 'Services', icon: ServerIcon },
  { id: 'incidents', label: 'Incidents', icon: AlertTriangleIcon },
  { id: 'analytics', label: 'Analytics', icon: BarChartIcon },
  { id: 'settings', label: 'Settings', icon: SettingsIcon }
]

function App() {
  const [activeTab, setActiveTab] = useState('overview')
  const [selectedServiceId, setSelectedServiceId] = useState(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const [services, setServices] = useState([])
  const [incidents, setIncidents] = useState([])
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [refreshIntervalSec, setRefreshIntervalSec] = useState(5)

  // Filters, search, and sorting
  const [searchQuery, setSearchQuery] = useState('')
  const [envFilter, setEnvFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [sortBy, setSortBy] = useState('newest')

  const [incidentFilter, setIncidentFilter] = useState('All')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [incidentSearch, setIncidentSearch] = useState('')

  // Service modal (Add / Edit)
  const [serviceModal, setServiceModal] = useState({
    isOpen: false,
    mode: 'add',
    editingId: null
  })
  const [formData, setFormData] = useState(INITIAL_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // Row action states
  const [checkingIds, setCheckingIds] = useState({})
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Incident detail modal
  const [incidentDetail, setIncidentDetail] = useState({
    incident: null,
    loading: false,
    error: ''
  })
  const [incidentActionId, setIncidentActionId] = useState(null)

  // Toast notifications
  const [toasts, setToasts] = useState([])

  const pushToast = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4000)
  }, [])

  const fetchDashboardData = useCallback(async () => {
    try {
      const [healthRes, servicesRes, incidentsRes] = await Promise.allSettled([
        api.getHealth(),
        api.getServices(),
        api.getIncidents()
      ])

      if (healthRes.status === 'fulfilled') {
        setHealth(healthRes.value)
      } else {
        setHealth({
          success: false,
          status: 'Offline',
          database: { connected: false, error: healthRes.reason.message }
        })
      }

      if (servicesRes.status === 'fulfilled') {
        setServices(servicesRes.value.data || [])
      }

      if (incidentsRes.status === 'fulfilled') {
        setIncidents(incidentsRes.value.data || [])
      }

      if (servicesRes.status === 'rejected') {
        setError(servicesRes.reason.message)
      } else if (incidentsRes.status === 'rejected') {
        setError(incidentsRes.reason.message)
      } else {
        setError('')
      }

      setLastUpdated(new Date())
    } catch (err) {
      setError(err.message || 'Unable to reach CloudPulse API')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  const handleManualRefresh = useCallback(() => {
    setRefreshing(true)
    fetchDashboardData()
  }, [fetchDashboardData])

  // Load saved dashboard refresh interval once if DB is available
  useEffect(() => {
    api
      .getSettings()
      .then((res) => {
        if (res?.data?.dashboardRefreshSeconds) {
          setRefreshIntervalSec(res.data.dashboardRefreshSeconds)
        }
      })
      .catch(() => {})
  }, [])

  // Fetch immediately and refresh every 5 seconds (or user-configured cadence)
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      fetchDashboardData()
    }, 0)

    const interval = setInterval(() => {
      fetchDashboardData()
    }, refreshIntervalSec * 1000)

    return () => {
      clearTimeout(initialTimer)
      clearInterval(interval)
    }
  }, [fetchDashboardData, refreshIntervalSec])

  // Dashboard statistics
  const totalServices = services.length

  const operationalServices = services.filter(
    (service) => service.status === 'Operational'
  ).length

  const downServices = services.filter(
    (service) => service.status === 'Down'
  ).length

  const checkingServices = services.filter(
    (service) => service.status === 'Checking'
  ).length

  const servicesNeedingAttention = downServices

  const responseTimes = services
    .map((service) => service.responseTime)
    .filter((time) => typeof time === 'number')

  const avgResponseTime = responseTimes.length
    ? Math.round(
        responseTimes.reduce((total, time) => total + time, 0) /
          responseTimes.length
      )
    : null

  const healthPercentage =
    totalServices > 0 ? Math.round((operationalServices / totalServices) * 100) : null

  const envSummary = useMemo(() => {
    const prod = services.filter((s) => s.environment === 'Production').length
    const staging = services.filter((s) => s.environment === 'Staging').length
    const dev = services.filter((s) => s.environment === 'Development').length
    const parts = []
    if (prod) parts.push(`${prod} Prod`)
    if (staging) parts.push(`${staging} Staging`)
    if (dev) parts.push(`${dev} Dev`)
    return parts.length ? parts.join(' · ') : 'No services registered'
  }, [services])

  const openIncidentsCount = useMemo(
    () => incidents.filter((i) => i.status === 'Open').length,
    [incidents]
  )

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = services.filter((service) => {
      if (envFilter !== 'All' && service.environment !== envFilter) return false
      if (statusFilter !== 'All' && service.status !== statusFilter) return false
      if (q) {
        const matchesName = service.name?.toLowerCase().includes(q)
        const matchesUrl = service.url?.toLowerCase().includes(q)
        if (!matchesName && !matchesUrl) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '')
      if (sortBy === 'status') {
        const order = { Down: 0, Checking: 1, Operational: 2 }
        return (order[a.status] ?? 3) - (order[b.status] ?? 3)
      }
      if (sortBy === 'latencyAsc') {
        const ra = typeof a.responseTime === 'number' ? a.responseTime : Number.MAX_SAFE_INTEGER
        const rb = typeof b.responseTime === 'number' ? b.responseTime : Number.MAX_SAFE_INTEGER
        return ra - rb
      }
      if (sortBy === 'latencyDesc') {
        const ra = typeof a.responseTime === 'number' ? a.responseTime : -1
        const rb = typeof b.responseTime === 'number' ? b.responseTime : -1
        return rb - ra
      }
      if (sortBy === 'lastChecked') {
        return new Date(b.lastChecked || 0).getTime() - new Date(a.lastChecked || 0).getTime()
      }
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    })
  }, [services, searchQuery, envFilter, statusFilter, sortBy])

  const filteredIncidents = useMemo(() => {
    const q = incidentSearch.trim().toLowerCase()
    return incidents.filter((incident) => {
      if (incidentFilter !== 'All' && incident.status !== incidentFilter) return false
      if (severityFilter !== 'All' && incident.severity !== severityFilter) return false
      if (q) {
        const titleHit = incident.title?.toLowerCase().includes(q)
        const serviceHit = incident.service?.name?.toLowerCase().includes(q)
        const descHit = incident.description?.toLowerCase().includes(q)
        if (!titleHit && !serviceHit && !descHit) return false
      }
      return true
    })
  }, [incidents, incidentFilter, severityFilter, incidentSearch])

  const navigateTo = (tabId) => {
    setActiveTab(tabId)
    setSelectedServiceId(null)
    setMobileMenuOpen(false)
  }

  const openServiceDetails = (serviceId) => {
    setActiveTab('services')
    setSelectedServiceId(serviceId)
    setMobileMenuOpen(false)
  }

  // Modal helpers
  const openAddModal = () => {
    setFormData(INITIAL_FORM)
    setFormError('')
    setServiceModal({ isOpen: true, mode: 'add', editingId: null })
  }

  const openEditModal = (service) => {
    setFormData({
      name: service.name,
      url: service.url,
      environment: service.environment
    })
    setFormError('')
    setServiceModal({ isOpen: true, mode: 'edit', editingId: service._id })
  }

  const closeServiceModal = () => {
    if (submitting) return
    setServiceModal({ isOpen: false, mode: 'add', editingId: null })
    setFormError('')
  }

  const handleSaveService = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    setFormError('')

    try {
      if (serviceModal.mode === 'edit' && serviceModal.editingId) {
        const result = await api.updateService(serviceModal.editingId, formData)
        const updated = result.data
        setServices((prev) =>
          prev.map((s) => (s._id === updated._id ? updated : s))
        )
        setServiceModal({ isOpen: false, mode: 'add', editingId: null })
        pushToast(`Updated "${updated.name}"`)

        api.checkServiceNow(updated._id)
          .then((checkRes) => {
            if (checkRes?.data) {
              setServices((prev) =>
                prev.map((s) => (s._id === checkRes.data._id ? checkRes.data : s))
              )
            }
            fetchDashboardData()
          })
          .catch(() => {})
      } else {
        const result = await api.createService(formData)
        const created = result.data
        setServices((prev) => [created, ...prev])
        setFormData(INITIAL_FORM)
        setServiceModal({ isOpen: false, mode: 'add', editingId: null })
        setError('')
        pushToast(`Added "${created.name}" — running initial check...`)

        setCheckingIds((prev) => ({ ...prev, [created._id]: true }))
        api.checkServiceNow(created._id)
          .then((checkRes) => {
            if (checkRes?.data) {
              setServices((prev) =>
                prev.map((s) => (s._id === checkRes.data._id ? checkRes.data : s))
              )
            }
            fetchDashboardData()
          })
          .catch(() => {})
          .finally(() => {
            setCheckingIds((prev) => ({ ...prev, [created._id]: false }))
          })
      }
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCheckNow = async (service) => {
    setCheckingIds((prev) => ({ ...prev, [service._id]: true }))
    try {
      const result = await api.checkServiceNow(service._id)
      const updated = result.data
      if (updated) {
        setServices((prev) =>
          prev.map((s) => (s._id === updated._id ? updated : s))
        )
        pushToast(
          updated.status === 'Operational'
            ? `${updated.name} is Operational (${updated.responseTime} ms)`
            : `${updated.name} is Down (${updated.lastError || 'Check failed'})`,
          updated.status === 'Operational' ? 'success' : 'error'
        )
      }
      await fetchDashboardData()
    } catch (err) {
      pushToast(err.message, 'error')
    } finally {
      setCheckingIds((prev) => ({ ...prev, [service._id]: false }))
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.deleteService(deleteTarget._id)
      setServices((prev) => prev.filter((s) => s._id !== deleteTarget._id))
      setIncidents((prev) =>
        prev.filter((i) => i.service?._id !== deleteTarget._id)
      )
      if (selectedServiceId === deleteTarget._id) {
        setSelectedServiceId(null)
      }
      pushToast(`Removed "${deleteTarget.name}"`)
      setDeleteTarget(null)
    } catch (err) {
      pushToast(err.message, 'error')
    } finally {
      setDeleting(false)
    }
  }

  const handleViewIncident = async (incidentId) => {
    setIncidentDetail({ incident: null, loading: true, error: '' })
    try {
      const result = await api.getIncidentById(incidentId)
      setIncidentDetail({ incident: result.data, loading: false, error: '' })
    } catch (err) {
      setIncidentDetail({ incident: null, loading: false, error: err.message })
    }
  }

  const handleResolveIncident = async (incidentId) => {
    setIncidentActionId(incidentId)
    try {
      const result = await api.resolveIncident(incidentId)
      const resolved = result.data
      setIncidents((prev) =>
        prev.map((inc) => (inc._id === resolved._id ? resolved : inc))
      )
      if (incidentDetail.incident?._id === resolved._id) {
        setIncidentDetail({ incident: resolved, loading: false, error: '' })
      }
      pushToast(`Incident "${resolved.title}" marked as resolved`)
    } catch (err) {
      pushToast(err.message, 'error')
    } finally {
      setIncidentActionId(null)
    }
  }

  const handleReopenIncident = async (incidentId) => {
    setIncidentActionId(incidentId)
    try {
      const result = await api.reopenIncident(incidentId)
      const reopened = result.data
      setIncidents((prev) =>
        prev.map((inc) => (inc._id === reopened._id ? reopened : inc))
      )
      if (incidentDetail.incident?._id === reopened._id) {
        setIncidentDetail({ incident: reopened, loading: false, error: '' })
      }
      pushToast(`Incident "${reopened.title}" reopened`)
    } catch (err) {
      pushToast(err.message, 'error')
    } finally {
      setIncidentActionId(null)
    }
  }

  const handleAddIncidentNote = async (incidentId, message) => {
    setIncidentActionId(incidentId)
    try {
      const result = await api.addIncidentNote(incidentId, message)
      const updated = result.data
      setIncidents((prev) =>
        prev.map((inc) => (inc._id === updated._id ? updated : inc))
      )
      if (incidentDetail.incident?._id === updated._id) {
        setIncidentDetail({ incident: updated, loading: false, error: '' })
      }
      pushToast('Added note to incident timeline')
      return true
    } catch (err) {
      pushToast(err.message, 'error')
      return false
    } finally {
      setIncidentActionId(null)
    }
  }

  const handleExportServicesCsv = () => {
    downloadCsv(
      `cloudpulse-services-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Service Name', 'URL', 'Environment', 'Status', 'Response Time (ms)', 'HTTP Status', 'Last Checked', 'Last Error'],
      filteredServices.map((s) => [
        s.name,
        s.url,
        s.environment,
        s.status,
        s.responseTime ?? '',
        s.lastStatusCode ?? '',
        s.lastChecked ? new Date(s.lastChecked).toISOString() : '',
        s.lastError || ''
      ])
    )
    pushToast('Exported monitored services to CSV')
  }

  const handleExportIncidentsCsv = () => {
    downloadCsv(
      `cloudpulse-incidents-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Title', 'Service', 'Environment', 'Severity', 'Status', 'Started At', 'Resolved At', 'Duration', 'Description'],
      filteredIncidents.map((inc) => [
        inc.title,
        inc.service?.name || 'Unknown Service',
        inc.service?.environment || '',
        inc.severity,
        inc.status,
        inc.startedAt || inc.createdAt || '',
        inc.resolvedAt || '',
        formatDuration(inc.startedAt || inc.createdAt, inc.resolvedAt),
        inc.description || ''
      ])
    )
    pushToast('Exported incidents report to CSV')
  }

  const dbConnected = health?.database?.connected ?? !error

  const renderServicesTable = (limitRows = null) => {
    const visibleServices = limitRows ? filteredServices.slice(0, limitRows) : filteredServices

    return (
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Monitored Services</h2>
            <p className="panel-subtitle">
              Automatic health checks every {health?.monitoringIntervalSeconds || 30}s · Dashboard syncs every {refreshIntervalSec}s
            </p>
          </div>

          <div className="panel-controls">
            <div className="search-box">
              <SearchIcon />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search services or URLs..."
                aria-label="Search monitored services"
              />
            </div>

            <select
              className="filter-select"
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
              aria-label="Filter by environment"
            >
              <option value="All">All Environments</option>
              <option value="Production">Production</option>
              <option value="Staging">Staging</option>
              <option value="Development">Development</option>
            </select>

            <select
              className="filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="All">All Statuses</option>
              <option value="Operational">Operational</option>
              <option value="Down">Down</option>
              <option value="Checking">Checking</option>
            </select>

            <select
              className="filter-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort services"
            >
              <option value="newest">Sort: Newest</option>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="status">Sort: Attention First</option>
              <option value="latencyAsc">Sort: Fastest Latency</option>
              <option value="latencyDesc">Sort: Slowest Latency</option>
              <option value="lastChecked">Sort: Recently Checked</option>
            </select>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={filteredServices.length === 0}
              onClick={handleExportServicesCsv}
              title="Export visible services to CSV"
            >
              <DownloadIcon />
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Environment</th>
                <th>Status</th>
                <th>Response Time</th>
                <th>Last Checked</th>
                <th className="th-right">Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan="6">
                      <div className="skeleton-row" />
                    </td>
                  </tr>
                ))
              ) : visibleServices.length === 0 ? (
                <tr>
                  <td colSpan="6" className="empty-cell">
                    {services.length === 0 ? (
                      <div className="empty-state">
                        <p>No services registered yet.</p>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={openAddModal}
                        >
                          <PlusIcon size={14} /> Add your first service
                        </button>
                      </div>
                    ) : (
                      'No services match the current filters.'
                    )}
                  </td>
                </tr>
              ) : (
                visibleServices.map((service) => {
                  const isCheckingNow = Boolean(checkingIds[service._id])
                  const latencyTier = getLatencyTier(service.responseTime)
                  const latencyWidth =
                    typeof service.responseTime === 'number'
                      ? Math.min(100, Math.max(8, Math.round((service.responseTime / 1000) * 100)))
                      : 0

                  return (
                    <tr key={service._id}>
                      <td>
                        <div className="service-cell">
                          <button
                            type="button"
                            className="service-name-link"
                            onClick={() => openServiceDetails(service._id)}
                          >
                            {service.name}
                          </button>
                          <a
                            href={service.url}
                            target="_blank"
                            rel="noreferrer"
                            className="service-url mono"
                            title={service.url}
                          >
                            <span>{service.url}</span>
                            <ExternalLinkIcon />
                          </a>
                        </div>
                      </td>

                      <td>
                        <span className={`env-badge env-${service.environment?.toLowerCase()}`}>
                          {service.environment}
                        </span>
                      </td>

                      <td>
                        <div className="status-cell">
                          <span
                            className={`pill ${
                              service.status === 'Operational'
                                ? 'pill-operational'
                                : service.status === 'Down'
                                  ? 'pill-down'
                                  : 'pill-checking'
                            }`}
                            title={service.lastError || undefined}
                          >
                            <span className="status-dot" />
                            {isCheckingNow ? 'Checking...' : service.status}
                          </span>
                          {service.status === 'Down' && service.lastError && (
                            <span className="status-reason" title={service.lastError}>
                              {service.lastError}
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        {typeof service.responseTime === 'number' ? (
                          <div className="latency-cell">
                            <span className={`mono tabular latency-${latencyTier}`}>
                              {service.responseTime} ms
                            </span>
                            <div className="latency-bar-track" aria-hidden="true">
                              <div
                                className={`latency-bar-fill latency-bar-${latencyTier}`}
                                style={{ width: `${latencyWidth}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>

                      <td>
                        <span
                          className="muted"
                          title={formatTimestamp(service.lastChecked)}
                        >
                          {formatRelativeTime(service.lastChecked)}
                        </span>
                      </td>

                      <td className="td-right">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-action-btn"
                            onClick={() => openServiceDetails(service._id)}
                            title="View service details & history"
                            aria-label={`View ${service.name} details`}
                          >
                            <EyeIcon />
                          </button>
                          <button
                            type="button"
                            className="icon-action-btn"
                            onClick={() => handleCheckNow(service)}
                            disabled={isCheckingNow}
                            title="Run health check now"
                            aria-label={`Check ${service.name} now`}
                          >
                            <PlayIcon />
                          </button>
                          <button
                            type="button"
                            className="icon-action-btn"
                            onClick={() => openEditModal(service)}
                            title="Edit service"
                            aria-label={`Edit ${service.name}`}
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            className="icon-action-btn icon-action-danger"
                            onClick={() => setDeleteTarget(service)}
                            title="Delete service"
                            aria-label={`Delete ${service.name}`}
                          >
                            <TrashIcon />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    )
  }

  const renderIncidentsTable = (showExtraFilters = false) => (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>Recent Incidents</h2>
          <p className="panel-subtitle">
            Automatically opened on outage and resolved upon service recovery
          </p>
        </div>

        <div className="panel-controls">
          {showExtraFilters && (
            <>
              <div className="search-box">
                <SearchIcon />
                <input
                  type="search"
                  value={incidentSearch}
                  onChange={(e) => setIncidentSearch(e.target.value)}
                  placeholder="Search incidents..."
                  aria-label="Search incidents"
                />
              </div>

              <select
                className="filter-select"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                aria-label="Filter incidents by severity"
              >
                <option value="All">All Severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </>
          )}

          <div className="segmented-tabs" role="tablist" aria-label="Filter incidents">
            {['All', 'Open', 'Resolved'].map((tab) => {
              const count =
                tab === 'All'
                  ? incidents.length
                  : incidents.filter((i) => i.status === tab).length
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={incidentFilter === tab}
                  className={`segmented-tab ${incidentFilter === tab ? 'active' : ''}`}
                  onClick={() => setIncidentFilter(tab)}
                >
                  <span>{tab}</span>
                  <span className="tab-count">{count}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={filteredIncidents.length === 0}
            onClick={handleExportIncidentsCsv}
            title="Export incidents to CSV"
          >
            <DownloadIcon />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Incident</th>
              <th>Service</th>
              <th>Severity</th>
              <th>Status</th>
              <th>Started / Duration</th>
              <th className="th-right">Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              Array.from({ length: 2 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan="6">
                    <div className="skeleton-row" />
                  </td>
                </tr>
              ))
            ) : filteredIncidents.length === 0 ? (
              <tr>
                <td colSpan="6" className="empty-cell">
                  {incidents.length === 0
                    ? 'No incidents reported. All services are running cleanly.'
                    : `No ${incidentFilter === 'All' ? '' : `${incidentFilter.toLowerCase()} `}incidents match your filters.`}
                </td>
              </tr>
            ) : (
              filteredIncidents.map((incident) => (
                <tr key={incident._id}>
                  <td>
                    <div className="incident-cell">
                      <button
                        type="button"
                        className="service-name-link"
                        onClick={() => handleViewIncident(incident._id)}
                      >
                        {incident.title}
                      </button>
                      {incident.description && (
                        <span
                          className="incident-desc mono"
                          title={incident.description}
                        >
                          {incident.description}
                        </span>
                      )}
                    </div>
                  </td>

                  <td>
                    <div className="service-mini">
                      <span>{incident.service?.name || 'Unknown Service'}</span>
                      {incident.service?.environment && (
                        <span className="muted-sm">
                          {incident.service.environment}
                        </span>
                      )}
                    </div>
                  </td>

                  <td>
                    <span className={`pill pill-severity-${incident.severity?.toLowerCase()}`}>
                      {incident.severity}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`pill ${
                        incident.status === 'Resolved' ? 'pill-operational' : 'pill-down'
                      }`}
                    >
                      <span className="status-dot" />
                      {incident.status}
                    </span>
                  </td>

                  <td>
                    <div className="time-cell">
                      <span
                        title={formatTimestamp(incident.startedAt || incident.createdAt)}
                      >
                        {formatRelativeTime(incident.startedAt || incident.createdAt)}
                      </span>
                      <span className="muted-sm mono">
                        {formatDuration(
                          incident.startedAt || incident.createdAt,
                          incident.resolvedAt
                        )}
                      </span>
                    </div>
                  </td>

                  <td className="td-right">
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-action-btn"
                        onClick={() => handleViewIncident(incident._id)}
                        title="View incident details & timeline"
                        aria-label={`View ${incident.title}`}
                      >
                        <EyeIcon />
                      </button>
                      {incident.status === 'Open' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          disabled={incidentActionId === incident._id}
                          onClick={() => handleResolveIncident(incident._id)}
                        >
                          {incidentActionId === incident._id ? 'Updating...' : 'Resolve'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="icon-action-btn"
                          disabled={incidentActionId === incident._id}
                          onClick={() => handleReopenIncident(incident._id)}
                          title="Reopen incident"
                          aria-label={`Reopen ${incident.title}`}
                        >
                          <RotateCcwIcon />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )

  return (
    <div className="app-layout">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Midnight Navy Sidebar */}
      <aside className={`sidebar ${mobileMenuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">
            <PulseIcon size={20} />
          </div>
          <div>
            <span className="sidebar-logo-text">CloudPulse</span>
            <span className="sidebar-logo-sub">Observability</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                className={`sidebar-link ${isActive ? 'active' : ''}`}
                onClick={() => navigateTo(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.id === 'incidents' && openIncidentsCount > 0 && (
                  <span className="nav-badge">{openIncidentsCount}</span>
                )}
                {item.id === 'services' && totalServices > 0 && (
                  <span className="nav-count">{totalServices}</span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-health-card">
            <div className="sidebar-health-row">
              <span className={`status-dot ${dbConnected ? 'dot-ok' : 'dot-err'}`} />
              <span>{dbConnected ? 'MongoDB Connected' : 'DB Disconnected'}</span>
            </div>
            <p className="sidebar-health-meta">
              Probes every {health?.monitoringIntervalSeconds || 30}s · Sync {refreshIntervalSec}s
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-wrapper">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <MenuIcon />
            </button>
            <div>
              <div className="brand-title-row">
                <h1>
                  {selectedServiceId
                    ? 'Service Diagnostics'
                    : NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'CloudPulse'}
                </h1>
                <span
                  className={`live-pill ${
                    dbConnected ? 'live-pill-ok' : 'live-pill-error'
                  }`}
                  title={
                    dbConnected
                      ? 'Backend API & MongoDB Atlas Connected'
                      : health?.database?.error || error || 'Connection issue'
                  }
                >
                  <span className="status-dot" />
                  {dbConnected ? 'System Healthy' : 'Degraded'}
                </span>
              </div>
              <p className="brand-subtitle">
                API Uptime Monitoring &amp; Incident Management
                {lastUpdated && (
                  <span className="last-sync">
                    {' '}· Synced {formatRelativeTime(lastUpdated)}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleManualRefresh}
              disabled={refreshing}
              title="Refresh dashboard now"
            >
              <RefreshIcon spinning={refreshing} />
              <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={openAddModal}
            >
              <PlusIcon />
              <span>Add Service</span>
            </button>
          </div>
        </header>

        <main className="main-content">
          {/* System / Database Alert Banner */}
          {(error || (health && !health.database?.connected)) && (
            <div className="system-banner" role="alert">
              <div className="system-banner-content">
                <AlertTriangleIcon size={20} />
                <div>
                  <strong>Backend / Database Connection Issue</strong>
                  <p>
                    {error ||
                      health?.database?.error ||
                      'Cannot reach MongoDB database.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleManualRefresh}
                disabled={refreshing}
              >
                Retry
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <>
              {/* 4 Core KPI Metrics */}
              <section className="metrics" aria-label="Service metrics">
                {loading ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="skeleton-card" />
                  ))
                ) : (
                  <>
                    <div className="metric-card">
                      <div className="metric-top">
                        <h3>Total Services</h3>
                        <span className="metric-icon metric-icon-blue">
                          <ServerIcon />
                        </span>
                      </div>
                      <div className="metric-value tabular">{totalServices}</div>
                      <p className="metric-sub">{envSummary}</p>
                    </div>

                    <div className="metric-card">
                      <div className="metric-top">
                        <h3>Operational</h3>
                        <span className="metric-icon metric-icon-emerald">
                          <CheckCircleIcon />
                        </span>
                      </div>
                      <div className="metric-value text-emerald tabular">
                        {operationalServices}
                      </div>
                      <p className="metric-sub">
                        {healthPercentage !== null
                          ? `${healthPercentage}% of monitored APIs healthy`
                          : 'Running normally'}
                      </p>
                    </div>

                    <div className="metric-card">
                      <div className="metric-top">
                        <h3>Services Needing Attention</h3>
                        <span
                          className={`metric-icon ${
                            servicesNeedingAttention > 0
                              ? 'metric-icon-rose'
                              : 'metric-icon-slate'
                          }`}
                        >
                          <AlertTriangleIcon />
                        </span>
                      </div>
                      <div
                        className={`metric-value tabular ${
                          servicesNeedingAttention > 0 ? 'text-rose' : ''
                        }`}
                      >
                        {servicesNeedingAttention}
                      </div>
                      <p className="metric-sub">
                        {servicesNeedingAttention > 0
                          ? `${openIncidentsCount} open incident${
                              openIncidentsCount === 1 ? '' : 's'
                            }`
                          : checkingServices > 0
                            ? `${checkingServices} pending initial check`
                            : 'All checked APIs healthy'}
                      </p>
                    </div>

                    <div className="metric-card">
                      <div className="metric-top">
                        <h3>Avg Response Time</h3>
                        <span className="metric-icon metric-icon-lavender">
                          <ClockIcon />
                        </span>
                      </div>
                      <div className="metric-value tabular">
                        {avgResponseTime !== null ? `${avgResponseTime} ms` : '—'}
                      </div>
                      <p className="metric-sub">
                        {avgResponseTime === null
                          ? 'Waiting for response metrics'
                          : avgResponseTime < 250
                            ? 'Fast latency across APIs'
                            : avgResponseTime < 700
                              ? 'Normal latency across APIs'
                              : 'Elevated latency detected'}
                      </p>
                    </div>
                  </>
                )}
              </section>

              {renderServicesTable()}
              {renderIncidentsTable(false)}
            </>
          )}

          {activeTab === 'services' &&
            (selectedServiceId ? (
              <ServiceDetailView
                serviceId={selectedServiceId}
                onBack={() => setSelectedServiceId(null)}
                onCheckNow={handleCheckNow}
                onEdit={openEditModal}
                onDelete={(svc) => setDeleteTarget(svc)}
                onViewIncident={handleViewIncident}
                checking={Boolean(checkingIds[selectedServiceId])}
              />
            ) : (
              renderServicesTable()
            ))}

          {activeTab === 'incidents' && (
            <div className="view-stack">
              <section className="metrics">
                <div className="metric-card">
                  <h3>Total Incidents</h3>
                  <div className="metric-value tabular">{incidents.length}</div>
                  <p className="metric-sub">Recorded across all services</p>
                </div>
                <div className="metric-card">
                  <h3>Open Incidents</h3>
                  <div className={`metric-value tabular ${openIncidentsCount > 0 ? 'text-rose' : ''}`}>
                    {openIncidentsCount}
                  </div>
                  <p className="metric-sub">Requiring investigation</p>
                </div>
                <div className="metric-card">
                  <h3>Resolved Incidents</h3>
                  <div className="metric-value text-emerald tabular">
                    {incidents.filter((i) => i.status === 'Resolved').length}
                  </div>
                  <p className="metric-sub">Recovered or closed manually</p>
                </div>
                <div className="metric-card">
                  <h3>Critical Severity</h3>
                  <div className="metric-value tabular">
                    {incidents.filter((i) => i.severity === 'Critical' && i.status === 'Open').length}
                  </div>
                  <p className="metric-sub">Active Production outages</p>
                </div>
              </section>
              {renderIncidentsTable(true)}
            </div>
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView onSelectService={openServiceDetails} />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              health={health}
              onSettingsApplied={(updated) => {
                if (updated?.dashboardRefreshSeconds) {
                  setRefreshIntervalSec(updated.dashboardRefreshSeconds)
                }
                fetchDashboardData()
              }}
              onToast={pushToast}
            />
          )}
        </main>
      </div>

      {/* Add / Edit Service Modal */}
      <ServiceModal
        isOpen={serviceModal.isOpen}
        mode={serviceModal.mode}
        formData={formData}
        setFormData={setFormData}
        submitting={submitting}
        formError={formError}
        onSubmit={handleSaveService}
        onClose={closeServiceModal}
      />

      {/* Incident Detail & Timeline Modal */}
      <IncidentModal
        incident={incidentDetail.incident}
        loading={incidentDetail.loading}
        error={incidentDetail.error}
        actionBusy={incidentActionId === incidentDetail.incident?._id}
        onResolve={handleResolveIncident}
        onReopen={handleReopenIncident}
        onAddNote={handleAddIncidentNote}
        onClose={() =>
          setIncidentDetail({ incident: null, loading: false, error: '' })
        }
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Monitored Service"
        message={
          deleteTarget
            ? `Are you sure you want to remove "${deleteTarget.name}"? This will stop monitoring its endpoint and remove its check logs and incident history.`
            : ''
        }
        confirmLabel="Delete Service"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => !deleting && setDeleteTarget(null)}
      />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast toast-${toast.type}`}>
              {toast.message}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default App
