import { useEffect, useState } from 'react'
import { CloseIcon, ExternalLinkIcon, RotateCcwIcon } from './Icons'
import { formatDuration, formatTimestamp } from '../utils/format'

export function IncidentModal({
  incident,
  loading,
  error,
  actionBusy,
  onResolve,
  onReopen,
  onAddNote,
  onClose
}) {
  const [noteText, setNoteText] = useState('')

  useEffect(() => {
    if (!incident && !loading && !error) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [incident, loading, error, onClose])

  if (!incident && !loading && !error) return null

  const handleNoteSubmit = async (e) => {
    e.preventDefault()
    const trimmed = noteText.trim()
    if (!trimmed) return
    const ok = await onAddNote(incident._id, trimmed)
    if (ok) setNoteText('')
  }

  const timeline =
    incident?.timeline && incident.timeline.length > 0
      ? incident.timeline
      : incident
        ? [
            {
              event: 'Created',
              message: incident.description || 'Incident opened',
              actor: 'Monitor',
              timestamp: incident.startedAt || incident.createdAt
            },
            ...(incident.resolvedAt
              ? [
                  {
                    event: 'Resolved',
                    message: 'Incident resolved',
                    actor: 'System',
                    timestamp: incident.resolvedAt
                  }
                ]
              : [])
          ]
        : []

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incident-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal modal-wide modal-scrollable">
        <div className="modal-header">
          <div>
            <h2 id="incident-modal-title">
              {loading ? 'Loading Incident...' : incident?.title || 'Incident Details'}
            </h2>
            {incident && (
              <div className="modal-badges">
                <span className={`pill pill-severity-${incident.severity?.toLowerCase()}`}>
                  {incident.severity}
                </span>
                <span className={`pill ${incident.status === 'Resolved' ? 'pill-operational' : 'pill-down'}`}>
                  <span className="status-dot" />
                  {incident.status}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <CloseIcon />
          </button>
        </div>

        {loading ? (
          <div className="modal-loading">Fetching incident details...</div>
        ) : error ? (
          <div className="inline-alert inline-alert-error">{error}</div>
        ) : incident ? (
          <div className="incident-detail-body">
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">Service</span>
                <span className="detail-value">
                  {incident.service?.name || 'Unknown Service'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Environment</span>
                <span className="detail-value">
                  {incident.service?.environment || '—'}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Started At</span>
                <span className="detail-value mono">
                  {formatTimestamp(incident.startedAt || incident.createdAt)}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">
                  {incident.status === 'Resolved' ? 'Resolved At & Duration' : 'Elapsed Duration'}
                </span>
                <span className="detail-value mono">
                  {incident.status === 'Resolved'
                    ? `${formatTimestamp(incident.resolvedAt)} (${formatDuration(incident.startedAt || incident.createdAt, incident.resolvedAt)})`
                    : `${formatDuration(incident.startedAt || incident.createdAt, null)} (ongoing)`}
                </span>
              </div>
            </div>

            {incident.service?.url && (
              <div className="detail-block">
                <span className="detail-label">Monitored Endpoint</span>
                <a
                  href={incident.service.url}
                  target="_blank"
                  rel="noreferrer"
                  className="endpoint-link"
                >
                  <span className="mono">{incident.service.url}</span>
                  <ExternalLinkIcon />
                </a>
              </div>
            )}

            <div className="detail-block">
              <span className="detail-label">Failure Diagnostic</span>
              <div className="diagnostic-box mono">
                {incident.description || 'No failure details recorded.'}
              </div>
            </div>

            <div className="detail-block">
              <span className="detail-label">Incident Timeline ({timeline.length})</span>
              <div className="timeline-list">
                {timeline.map((item, idx) => (
                  <div key={`${item.event}-${idx}`} className="timeline-item">
                    <span
                      className={`timeline-dot timeline-dot-${item.event?.toLowerCase() || 'note'}`}
                    />
                    <div className="timeline-content">
                      <div className="timeline-top">
                        <strong>{item.event}</strong>
                        <span className="muted-sm">
                          {item.actor || 'System'} · {formatTimestamp(item.timestamp)}
                        </span>
                      </div>
                      {item.message && <p>{item.message}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleNoteSubmit} className="timeline-note-form">
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add investigation or resolution note..."
                disabled={actionBusy}
              />
              <button
                type="submit"
                className="btn btn-secondary btn-sm"
                disabled={actionBusy || !noteText.trim()}
              >
                Add Note
              </button>
            </form>

            <div className="form-buttons">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
              {incident.status === 'Open' ? (
                <button
                  type="button"
                  className="btn btn-success"
                  disabled={actionBusy}
                  onClick={() => onResolve(incident._id)}
                >
                  {actionBusy ? 'Updating...' : 'Mark as Resolved'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={actionBusy}
                  onClick={() => onReopen(incident._id)}
                >
                  <RotateCcwIcon />
                  <span>{actionBusy ? 'Updating...' : 'Reopen Incident'}</span>
                </button>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
