import { clearToken, clearUser, getToken } from './auth'

export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export const BACKEND_ORIGIN = API_URL.replace(/\/api$/, '')

const FILE_NAME_MAP_KEY = 'siyudis_uploaded_file_names_v1'

export function saveUploadedFileName(filePath, originalName) {
  if (!filePath || !originalName) return
  try {
    const raw = localStorage.getItem(FILE_NAME_MAP_KEY)
    const map = raw ? JSON.parse(raw) : {}
    map[String(filePath).trim()] = String(originalName).trim()
    localStorage.setItem(FILE_NAME_MAP_KEY, JSON.stringify(map))
  } catch {
    // ignore storage errors
  }
}

export function getUploadedFileName(filePath) {
  if (!filePath) return ''
  try {
    const raw = localStorage.getItem(FILE_NAME_MAP_KEY)
    if (!raw) return ''
    const map = JSON.parse(raw)
    return map[String(filePath).trim()] || ''
  } catch {
    return ''
  }
}

export function clearUploadedFileNames() {
  try {
    localStorage.removeItem(FILE_NAME_MAP_KEY)
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  constructor(message, status, errors, data) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors || null
    this.data = data || null
  }
}

function buildQuery(params) {
  if (!params) return ''
  const q = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    if (Array.isArray(value)) {
      value.forEach((v) => {
        if (v !== undefined && v !== null && v !== '') q.append(key, v)
      })
      return
    }
    q.append(key, value)
  })
  const str = q.toString()
  return str ? `?${str}` : ''
}

function handleUnauthorized() {
  clearToken()
  clearUser()
  clearUploadedFileNames()
  if (typeof window !== 'undefined' && window.location.pathname !== '/') {
    window.location.href = '/'
  }
}

export async function apiRequest(path, options = {}) {
  const {
    method = 'GET',
    body,
    params,
    formData,
    responseType = 'json',
    timeoutMs = 20000,
    skipAuthRedirect = false,
  } = options

  const headers = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const isFormData = Boolean(formData) || body instanceof FormData

  let payload
  if (isFormData) {
    payload = formData || body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const controller = new AbortController()
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null

  const rawPath = String(path || '')
  const isAbsoluteUrl = /^https?:\/\//i.test(rawPath)
  const normalizedPath = isAbsoluteUrl
    ? rawPath
    : rawPath.startsWith('/')
      ? rawPath
      : `/${rawPath}`
  const url = `${isAbsoluteUrl ? '' : API_URL}${normalizedPath}${buildQuery(params)}`

  let response
  try {
    response = await fetch(url, {
      method,
      headers,
      body: payload,
      signal: controller.signal,
    })
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new ApiError('Waktu permintaan ke server habis. Silakan coba lagi.', 408)
    }
    throw new ApiError(
      'Tidak dapat terhubung ke server. Periksa koneksi atau pastikan backend berjalan.',
      0,
    )
  } finally {
    if (timer) clearTimeout(timer)
  }

  if (response.status === 401) {
    if (!skipAuthRedirect) handleUnauthorized()
    let message = 'Sesi berakhir, silakan login kembali.'
    let data = null
    try {
      const raw = await response.text()
      if (raw) {
        data = JSON.parse(raw)
        message = data?.message || message
      }
    } catch {
      // ignore non-json 401 body
    }
    throw new ApiError(message, 401, data?.errors, data)
  }

  if (responseType === 'blob') {
    if (!response.ok) {
      let message = 'Gagal mengunduh file'
      let data = null
      try {
        const raw = await response.text()
        if (raw) {
          data = JSON.parse(raw)
          message = data?.message || message
        }
      } catch {
        // ignore non-json error body
      }
      throw new ApiError(message, response.status, data?.errors, data)
    }
    return response.blob()
  }

  let data = null
  const text = await response.text()
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { message: text }
    }
  }

  if (!response.ok) {
    throw new ApiError(
      data?.message || `Permintaan gagal (${response.status})`,
      response.status,
      data?.errors,
      data,
    )
  }

  return data
}

export const api = {
  get: (path, options = {}) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: 'POST', body }),
  put: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, options = {}) => apiRequest(path, { ...options, method: 'DELETE' }),
  request: apiRequest,
}

export function unwrap(res) {
  if (res && typeof res === 'object' && 'data' in res) return res.data
  return res
}

export function unwrapList(res) {
  if (Array.isArray(res)) return res
  const d = res?.data
  if (Array.isArray(d)) return d
  if (Array.isArray(d?.data)) return d.data
  if (Array.isArray(d?.items)) return d.items
  if (Array.isArray(res?.items)) return res.items
  return []
}

export function errorMessage(err, fallback = 'Terjadi kesalahan') {
  if (!err) return fallback
  if (err.errors && typeof err.errors === 'object') {
    const lines = Object.values(err.errors).flat().filter(Boolean)
    if (lines.length) return lines.join(' ')
  }
  return err.message || fallback
}

export function fileUrl(path) {
  if (!path) return ''
  const raw = String(path).trim()
  if (/^(https?:\/\/|blob:|data:)/i.test(raw)) return raw
  const clean = raw.replace(/^\/+/, '').replace(/^public\//i, '')
  if (clean.startsWith('api/')) {
    return `${BACKEND_ORIGIN}/${clean}`
  }
  if (
    clean.startsWith('panduan/') ||
    clean.startsWith('berita-acara/') ||
    clean.startsWith('signature/')
  ) {
    return `${API_URL}/${clean}`
  }
  if (clean.startsWith('pengajuan-dokumen/')) {
    return `${API_URL}/${clean}`
  }
  if (clean.startsWith('storage/')) {
    return `${BACKEND_ORIGIN}/${clean}`
  }
  return `${BACKEND_ORIGIN}/storage/${clean}`
}

function isSameBackendOrigin(urlStr) {
  try {
    const target = new URL(urlStr)
    const bases = [API_URL, BACKEND_ORIGIN].filter(Boolean)
    return bases.some((base) => {
      try {
        return new URL(base).origin === target.origin
      } catch {
        return false
      }
    })
  } catch {
    return false
  }
}

function normalizeProtectedDocPath(input) {
  if (!input) return ''
  const raw = String(input).trim()
  if (/^(blob:|data:)/i.test(raw)) return raw

  if (/^https?:\/\//i.test(raw)) {
    // N5: pertahankan URL eksternal di luar origin backend agar tidak dipaksa ke BE
    if (!isSameBackendOrigin(raw)) {
      return raw
    }
    try {
      const u = new URL(raw)
      let pathname = u.pathname
      if (pathname.startsWith('/api/')) {
        pathname = pathname.slice(4)
      }
      return `${pathname}${u.search}`
    } catch {
      return raw
    }
  }

  let clean = raw.replace(/^\/+/, '').replace(/^public\//i, '')
  if (clean.startsWith('api/')) {
    clean = clean.slice(4)
  }
  if (/^\d+$/.test(clean)) {
    return `/pengajuan-dokumen/${clean}`
  }
  return `/${clean}`
}

function inferMimeType(hint = '', currentType = '') {
  if (currentType && currentType !== 'application/octet-stream') return currentType
  const lower = String(hint || '').toLowerCase()
  if (lower.endsWith('.pdf') || lower.includes('/export') || lower.includes('/preview')) {
    return 'application/pdf'
  }
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  return currentType || 'application/octet-stream'
}

export async function fetchProtectedDocumentBlobUrl(
  fieldValueIdOrUrl,
  fallbackUrl = '',
  options = {},
) {
  const candidate =
    fieldValueIdOrUrl !== undefined &&
    fieldValueIdOrUrl !== null &&
    String(fieldValueIdOrUrl).trim() !== ''
      ? fieldValueIdOrUrl
      : fallbackUrl

  if (!candidate) return ''

  const normalized = normalizeProtectedDocPath(candidate)
  if (/^(blob:|data:)/i.test(normalized)) return normalized

  // Link eksternal lintas origin tidak membutuhkan Bearer token backend
  if (/^https?:\/\//i.test(normalized) && !isSameBackendOrigin(normalized)) {
    return normalized
  }

  const blob = await apiRequest(normalized, {
    responseType: 'blob',
    timeoutMs: options.timeoutMs ?? 60000,
  })
  if (!blob) return ''
  const mime = inferMimeType(fallbackUrl || String(candidate), blob.type)
  const typedBlob = mime !== blob.type ? new Blob([blob], { type: mime }) : blob
  return URL.createObjectURL(typedBlob)
}

export async function openProtectedDocument(fieldValueIdOrUrl, fallbackUrl = '', options = {}) {
  const url = await fetchProtectedDocumentBlobUrl(fieldValueIdOrUrl, fallbackUrl, options)
  if (!url) return

  // N4: jangan memanggil window.open + klik <a> sekaligus karena noopener mengembalikan null
  const a = document.createElement('a')
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  document.body.appendChild(a)
  a.click()
  a.remove()

  if (url.startsWith('blob:')) {
    setTimeout(() => URL.revokeObjectURL(url), 120000)
  }
}

export default api