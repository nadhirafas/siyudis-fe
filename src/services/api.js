import { clearToken, clearUser, getToken } from './auth'

export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

export const BACKEND_ORIGIN = API_URL.replace(/\/api\/?$/i, '').replace(/\/+$/, '')

const FILE_NAME_MAP_KEY = 'siyudis_uploaded_file_names_v1'

let unauthorizedRedirectInFlight = false

export function resetUnauthorizedRedirectFlag() {
  unauthorizedRedirectInFlight = false
}

export function saveUploadedFileName(filePath, originalName) {
  if (!filePath || !originalName) return
  try {
    const raw = localStorage.getItem(FILE_NAME_MAP_KEY)
    const map = raw ? JSON.parse(raw) : {}
    map[String(filePath).trim()] = String(originalName).trim()
    localStorage.setItem(FILE_NAME_MAP_KEY, JSON.stringify(map))
  } catch {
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

function normalizeValidationErrors(rawErrors) {
  if (!rawErrors) return null
  if (Array.isArray(rawErrors)) {
    const messages = rawErrors.map((v) => String(v || '').trim()).filter(Boolean)
    return messages.length ? { _general: messages } : null
  }
  if (typeof rawErrors === 'string') {
    const trimmed = rawErrors.trim()
    return trimmed ? { _general: [trimmed] } : null
  }
  if (typeof rawErrors === 'object') {
    const normalized = {}
    Object.entries(rawErrors).forEach(([field, val]) => {
      const list = Array.isArray(val)
        ? val.map((v) => String(v || '').trim()).filter(Boolean)
        : [String(val || '').trim()].filter(Boolean)
      if (list.length) normalized[field] = list
    })
    return Object.keys(normalized).length ? normalized : null
  }
  return null
}

export class ApiError extends Error {
  constructor(message, status = 0, errors = null, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = normalizeValidationErrors(errors)
    this.data = data || null
  }

  get isUnauthorized() {
    return this.status === 401
  }

  get isValidationError() {
    return this.status === 422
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

// Nama file dari server, mis. "Berita Acara Yudisium TRIK - 30 Juni 2026.pdf"
function getServerFileName(response) {
  const disposition = response.headers.get('content-disposition') || ''
  const match = disposition.match(/filename="([^"]+)"/i) || disposition.match(/filename=([^;]+)/i)
  return match ? match[1].trim() : ''
}

async function parseBlobErrorPayload(response) {
  const fallback = `Gagal mengunduh file (${response.status})`
  try {
    const rawText = await response.text()
    if (!rawText) return { message: fallback, errors: null, data: null }
    try {
      const json = JSON.parse(rawText)
      return {
        message: json?.message || fallback,
        errors: json?.errors || null,
        data: json,
      }
    } catch {
      const cleanText = rawText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
      return {
        message: cleanText ? cleanText.slice(0, 240) : fallback,
        errors: null,
        data: { message: rawText },
      }
    }
  } catch {
    return { message: fallback, errors: null, data: null }
  }
}

function handleUnauthorized(redirectOn401 = true) {
  clearToken()
  clearUser()

  if (!redirectOn401 || typeof window === 'undefined') return
  const currentPath = window.location.pathname || '/'
  const isLoginRoute = currentPath === '/' || currentPath.startsWith('/login')
  if (isLoginRoute) {
    unauthorizedRedirectInFlight = false
    return
  }
  if (!unauthorizedRedirectInFlight) {
    unauthorizedRedirectInFlight = true
    window.location.replace('/')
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
    redirectOn401 = true,
    headers: customHeaders,
  } = options

  const headers = {
    Accept:
      responseType === 'blob'
        ? 'application/pdf, application/octet-stream, application/json'
        : 'application/json',
    ...(customHeaders || {}),
  }

  const token = getToken()
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`
  }

  const isFormData = Boolean(formData) || body instanceof FormData

  let payload
  if (isFormData) {
    payload = formData || body
    delete headers['Content-Type']
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const cleanPath = String(path || '').startsWith('/') ? String(path) : `/${String(path || '')}`
  const requestUrl = `${API_URL}${cleanPath}${buildQuery(params)}`

  const controller = new AbortController()
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null

  let response
  try {
    response = await fetch(requestUrl, {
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
    handleUnauthorized(redirectOn401)
    let message = 'Sesi berakhir, silakan login kembali.'
    let data = null
    try {
      const text = await response.text()
      if (text) {
        data = JSON.parse(text)
        if (data?.message) message = data.message
      }
    } catch {
    }
    throw new ApiError(message, 401, data?.errors, data)
  }

  unauthorizedRedirectInFlight = false

  if (responseType === 'blob') {
    if (!response.ok) {
      const parsed = await parseBlobErrorPayload(response)
      throw new ApiError(parsed.message, response.status, parsed.errors, parsed.data)
    }

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    const blob = await response.blob()

    if (!blob || blob.size === 0) {
      throw new ApiError('Berkas yang diunduh kosong.', response.status || 204)
    }

    if (contentType.includes('application/json') || contentType.includes('text/html')) {
      const text = await blob.text()
      try {
        const json = JSON.parse(text)
        throw new ApiError(
          json?.message || 'Respons berkas tidak valid.',
          response.status === 422 ? 422 : 400,
          json?.errors,
          json,
        )
      } catch (err) {
        if (err instanceof ApiError) throw err
      }
    }

    // File adalah Blob yang punya nama, jadi halaman bisa memakai blob.name saat mengunduh
    const serverFileName = getServerFileName(response)
    return serverFileName ? new File([blob], serverFileName, { type: blob.type }) : blob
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
    const rawErrors = data?.errors ?? (response.status === 422 ? data?.message : null)
    const defaultMessage =
      response.status === 422
        ? 'Data yang dikirim tidak valid. Periksa kembali isian formulir.'
        : `Permintaan gagal (${response.status})`

    throw new ApiError(
      data?.message || defaultMessage,
      response.status,
      rawErrors,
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

export function extractValidationErrors(err) {
  const normalized = normalizeValidationErrors(err?.errors)
  if (!normalized) return {}
  const flat = {}
  Object.entries(normalized).forEach(([field, msgs]) => {
    flat[field] = msgs[0] || ''
  })
  return flat
}

export function errorMessage(err, fallback = 'Terjadi kesalahan') {
  if (!err) return fallback
  const normalized = normalizeValidationErrors(err.errors)
  if (normalized) {
    const lines = Object.values(normalized).flat().filter(Boolean)
    if (lines.length) {
      if (err.message && !lines.some((l) => l.includes(err.message))) {
        return `${err.message}: ${lines.join(' ')}`
      }
      return lines.join(' ')
    }
  }
  return err.message || fallback
}

export function fileUrl(path) {
  if (!path) return ''
  const raw = String(path).trim()
  if (/^(https?:\/\/|blob:|data:)/i.test(raw)) return raw
  const clean = raw.replace(/^\/+/, '').replace(/^public\//i, '')
  if (clean.startsWith('api/')) {
    return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/${clean}` : `/${clean}`
  }
  if (clean.startsWith('pengajuan-dokumen/')) {
    return API_URL ? `${API_URL}/${clean}` : `/${clean}`
  }
  if (clean.startsWith('storage/')) {
    return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/${clean}` : `/${clean}`
  }
  return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/storage/${clean}` : `/storage/${clean}`
}

function normalizeProtectedDocPath(input) {
  if (!input) return ''
  const raw = String(input).trim()
  if (/^(blob:|data:)/i.test(raw)) return raw

  if (/^https?:\/\//i.test(raw)) {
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
  if (lower.endsWith('.pdf')) return 'application/pdf'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  return currentType || 'application/octet-stream'
}

export async function fetchProtectedDocumentBlobUrl(fieldValueIdOrUrl, fallbackUrl = '') {
  const candidate =
    fieldValueIdOrUrl !== undefined &&
    fieldValueIdOrUrl !== null &&
    String(fieldValueIdOrUrl).trim() !== ''
      ? fieldValueIdOrUrl
      : fallbackUrl

  if (!candidate) return ''

  const normalized = normalizeProtectedDocPath(candidate)
  if (/^(blob:|data:)/i.test(normalized)) return normalized

  if (/^https?:\/\//i.test(normalized)) {
    const allowedOrigin = API_URL || BACKEND_ORIGIN
    if (!allowedOrigin || !normalized.startsWith(allowedOrigin)) {
      return normalized
    }
  }

  const blob = await apiRequest(normalized, { responseType: 'blob' })
  if (!blob) return ''
  const mime = inferMimeType(fallbackUrl || String(candidate), blob.type)
  const typedBlob = mime !== blob.type ? new Blob([blob], { type: mime }) : blob
  return URL.createObjectURL(typedBlob)
}

export async function openProtectedDocument(fieldValueIdOrUrl, fallbackUrl = '') {
  const url = await fetchProtectedDocumentBlobUrl(fieldValueIdOrUrl, fallbackUrl)
  if (!url) return

  const win = window.open(url, '_blank', 'noopener,noreferrer')
  if (!win) {
    const a = document.createElement('a')
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  if (url.startsWith('blob:')) {
    setTimeout(() => URL.revokeObjectURL(url), 120000)
  }
}

export default api