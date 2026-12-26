import { apiRequest, ApiError } from './api'

const DEFAULT_TIMEOUT_MS = 20000
const PDF_TIMEOUT_MS = 90000
const UPLOAD_TIMEOUT_MS = 60000

function assertRole(role) {
  if (!role || !['kaprodi', 'kadep', 'manit'].includes(String(role).toLowerCase())) {
    throw new ApiError('Role approver tidak valid.', 400)
  }
  return String(role).toLowerCase()
}

function assertId(id, label = 'ID') {
  if (id === undefined || id === null || String(id).trim() === '') {
    throw new ApiError(`${label} tidak valid.`, 400)
  }
  return encodeURIComponent(String(id).trim())
}

async function request(path, options = {}) {
  const {
    method = 'GET',
    body,
    params,
    formData,
    responseType = 'json',
    timeoutMs = DEFAULT_TIMEOUT_MS,
    headers,
    ...rest
  } = options

  let normalizedBody = body
  let normalizedFormData = formData

  if (body instanceof FormData) {
    normalizedFormData = body
    normalizedBody = undefined
  } else if (typeof body === 'string') {
    try {
      normalizedBody = JSON.parse(body)
    } catch {
      normalizedBody = body
    }
  }

  return apiRequest(path, {
    ...rest,
    method,
    body: normalizedBody,
    formData: normalizedFormData,
    params,
    responseType,
    timeoutMs,
    headers,
  })
}

// =========================================================
// PROFIL & E-SIGNATURE (Kaprodi / Kadep / Manit)
// =========================================================
export function getMyProfile() {
  return request('/profile')
}

export function updateMyProfile(payload) {
  if (payload instanceof FormData) {
    if (!payload.has('_method')) {
      payload.append('_method', 'PUT')
    }
    return request('/profile', {
      method: 'POST',
      body: payload,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    })
  }
  return request('/profile', {
    method: 'PUT',
    body: payload ?? {},
  })
}

export function getMySignature() {
  return request('/signature/me')
}

export function saveMySignature(file, hasExisting = false) {
  if (!(file instanceof File) || file.size === 0) {
    return Promise.reject(new ApiError('Berkas tanda tangan tidak valid atau kosong.', 400))
  }

  const formData = new FormData()
  formData.append('file', file, file.name)

  if (hasExisting) {
    formData.append('_method', 'PUT')
    return request('/signature/me', {
      method: 'POST',
      body: formData,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    })
  }

  return request('/signature', {
    method: 'POST',
    body: formData,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  })
}

// =========================================================
// MASTER DATA
// =========================================================
export function getProgramStudiList(params = {}) {
  return request('/program-studi', { params })
}

export function getYudisiumEvents(params = {}) {
  return request('/yudisium-events', { params })
}

// =========================================================
// BERITA ACARA & APPROVAL (role: 'kaprodi' | 'kadep' | 'manit')
// =========================================================
export function getBeritaAcaraList(role, params = {}) {
  const validRole = assertRole(role)
  const queryParams = {}

  if (params.status) queryParams.status = params.status
  if (params.page) queryParams.page = params.page
  if (params.limit) queryParams.limit = params.limit
  if (params.search) queryParams.search = params.search
  if (params.periode) queryParams.periode = params.periode

  return request(`/${validRole}/berita-acara`, { params: queryParams })
}

export function getBeritaAcaraDetail(role, id) {
  const validRole = assertRole(role)
  const encodedId = assertId(id, 'ID Berita Acara')
  return request(`/${validRole}/berita-acara/${encodedId}`)
}

export function approveBeritaAcara(role, id, payload = undefined) {
  const validRole = assertRole(role)
  const encodedId = assertId(id, 'ID Berita Acara')
  return request(`/${validRole}/berita-acara/${encodedId}/approve`, {
    method: 'PATCH',
    ...(payload !== undefined ? { body: payload } : {}),
    timeoutMs: PDF_TIMEOUT_MS,
  })
}

export function rejectBeritaAcara(role, id, catatanRevisiInternal) {
  const validRole = assertRole(role)
  const encodedId = assertId(id, 'ID Berita Acara')
  return request(`/${validRole}/berita-acara/${encodedId}/reject`, {
    method: 'PATCH',
    body: {
      catatan_revisi_internal: catatanRevisiInternal ?? '',
    },
  })
}

export function previewBeritaAcaraHtml(id, options = {}) {
  const encodedId = assertId(id, 'ID Berita Acara')
  return request(`/berita-acara/${encodedId}/preview`, {
    timeoutMs: options.timeoutMs ?? UPLOAD_TIMEOUT_MS,
  })
}

export function exportBeritaAcaraPdf(id, options = {}) {
  const encodedId = assertId(id, 'ID Berita Acara')
  return request(`/berita-acara/${encodedId}/export`, {
    responseType: 'blob',
    timeoutMs: options.timeoutMs ?? PDF_TIMEOUT_MS,
  })
}