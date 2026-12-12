import { useEffect } from 'react'
import { CloseIcon } from './Icons'

export function ServiceModal({
  isOpen,
  mode,
  formData,
  setFormData,
  submitting,
  formError,
  onSubmit,
  onClose
}) {
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, submitting, onClose])

  if (!isOpen) return null

  const isEdit = mode === 'edit'

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <div>
            <h2 id="service-modal-title">
              {isEdit ? 'Edit Monitored Service' : 'Add New Service'}
            </h2>
            <p className="modal-subtitle">
              {isEdit
                ? 'Update endpoint details or environment classification.'
                : 'Register an HTTP/HTTPS endpoint for automated 30s health checks.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
          >
            <CloseIcon />
          </button>
        </div>

        {formError && (
          <div className="inline-alert inline-alert-error" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={onSubmit} className="modal-form">
          <div className="form-field">
            <label htmlFor="service-name">Service Name</label>
            <input
              id="service-name"
              type="text"
              required
              autoFocus
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              placeholder="e.g., Auth Gateway API"
            />
          </div>

          <div className="form-field">
            <label htmlFor="service-url">Health Check URL</label>
            <input
              id="service-url"
              type="url"
              required
              value={formData.url}
              onChange={(e) =>
                setFormData({ ...formData, url: e.target.value })
              }
              placeholder="https://api.example.com/health"
            />
          </div>

          <div className="form-field">
            <label htmlFor="service-env">Environment</label>
            <select
              id="service-env"
              value={formData.environment}
              onChange={(e) =>
                setFormData({ ...formData, environment: e.target.value })
              }
            >
              <option value="Production">Production</option>
              <option value="Staging">Staging</option>
              <option value="Development">Development</option>
            </select>
          </div>

          <div className="form-buttons">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? isEdit
                  ? 'Saving...'
                  : 'Adding...'
                : isEdit
                  ? 'Save Changes'
                  : 'Add Service'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
