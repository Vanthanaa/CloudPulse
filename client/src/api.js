const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    },
    ...options
  })

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    const message = payload?.message || `Request failed with status ${response.status}`
    throw new Error(message)
  }

  return payload
}

export const api = {
  getHealth: () => request('/api/health'),
  getServices: () => request('/api/services'),
  getServiceById: (id, range = 'daily') =>
    request(`/api/services/${id}?range=${encodeURIComponent(range)}`),
  getServiceHistory: (id, range = 'daily') =>
    request(`/api/services/${id}/history?range=${encodeURIComponent(range)}`),
  createService: (data) =>
    request('/api/services', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateService: (id, data) =>
    request(`/api/services/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  checkServiceNow: (id) =>
    request(`/api/services/${id}/check`, {
      method: 'POST'
    }),
  deleteService: (id) =>
    request(`/api/services/${id}`, {
      method: 'DELETE'
    }),
  getIncidents: (status) => {
    const query = status && status !== 'All' ? `?status=${encodeURIComponent(status)}` : ''
    return request(`/api/incidents${query}`)
  },
  getIncidentById: (id) => request(`/api/incidents/${id}`),
  resolveIncident: (id, note) =>
    request(`/api/incidents/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify(note ? { note } : {})
    }),
  reopenIncident: (id, note) =>
    request(`/api/incidents/${id}/reopen`, {
      method: 'PATCH',
      body: JSON.stringify(note ? { note } : {})
    }),
  addIncidentNote: (id, message) =>
    request(`/api/incidents/${id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ message })
    }),
  getAnalytics: (range = 'daily') =>
    request(`/api/analytics?range=${encodeURIComponent(range)}`),
  getSettings: () => request('/api/settings'),
  updateSettings: (data) =>
    request('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(data)
    })
}
