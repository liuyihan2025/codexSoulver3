const STORAGE_KEY = 'suanjian.workspaces.v1'
const DATA_MODE = import.meta.env.VITE_DATA_MODE || 'local'
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'
const API_TIMEOUT = Number(import.meta.env.VITE_API_TIMEOUT || 8000)

async function request(path, options = {}) {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), API_TIMEOUT)
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
      signal: controller.signal,
    })
    const body = response.status === 204 ? null : await response.json().catch(() => null)
    if (!response.ok) {
      const error = new Error(body?.message || `接口请求失败：${response.status}`)
      error.status = response.status
      error.code = body?.code
      throw error
    }
    return body
  } finally {
    window.clearTimeout(timeout)
  }
}

export const isRemoteMode = () => DATA_MODE === 'remote'

export function loadLocalWorkspaces(fallback) {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(stored) && stored.length ? stored : fallback
  } catch {
    return fallback
  }
}

export function saveLocalWorkspaces(workspaces) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(workspaces))
}

export const workspaceApi = {
  list: () => request('/worksheets'),
  get: (id) => request(`/worksheets/${id}`),
  create: (payload) => request('/worksheets', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id, payload) => request(`/worksheets/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  remove: (id) => request(`/worksheets/${id}`, { method: 'DELETE' }),
  evaluate: (payload) => request('/calculations/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
}
