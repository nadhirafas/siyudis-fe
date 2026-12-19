import { apiRequest, ApiError, unwrap, unwrapList } from './api'

const DEFAULT_TIMEOUT_MS = 20000
const PDF_TIMEOUT_MS = 90000
const UPLOAD_TIMEOUT_MS = 60000

function unwrapObject(res) {
  const payload = res?.data ?? res
  if (payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    return payload.data
  }
  return payload
}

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
export async function getMyProfile() {
  const res = await request('/profile')
  return unwrapObject(res)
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

export async function getMySignature() {
  const res = await request('/signature/me')
  return unwrapObject(res)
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
export async function getProgramStudiList(params = {}) {
  const res = await request('/program-studi', { params })
  return unwrapList(res)
}

export async function getYudisiumEvents(params = {}) {
  const res = await request('/yudisium-events', { params })
  return unwrapList(res)
}

// =========================================================
// BERITA ACARA & APPROVAL (role: 'kaprodi' | 'kadep' | 'manit')
// =========================================================
export async function getBeritaAcaraList(role, params = {}) {
  const validRole = assertRole(role)
  const queryParams = {}

  if (params.status) queryParams.status = params.status
  if (params.page) queryParams.page = params.page
  if (params.limit) queryParams.limit = params.limit
  if (params.search) queryParams.search = params.search
  if (params.periode) queryParams.periode = params.periode

  const res = await request(`/${validRole}/berita-acara`, { params: queryParams })
  return unwrapList(res)
}

export async function getBeritaAcaraDetail(role, id) {
  const validRole = assertRole(role)
  assertId(id, 'ID Berita Acara')
  const res = await request(`/${validRole}/berita-acara/${id}`)
  return unwrapObject(res)
}

export function approveBeritaAcara(role, id, payload = undefined) {
  const validRole = assertRole(role)
  assertId(id, 'ID Berita Acara')
  return request(`/${validRole}/berita-acara/${id}/approve`, {
    method: 'PATCH',
    ...(payload !== undefined ? { body: payload } : {}),
    timeoutMs: PDF_TIMEOUT_MS,
  })
}

export function rejectBeritaAcara(role, id, catatanRevisiInternal) {
  const validRole = assertRole(role)
  assertId(id, 'ID Berita Acara')
  return request(`/${validRole}/berita-acara/${id}/reject`, {
    method: 'PATCH',
    body: {
      catatan_revisi_internal: catatanRevisiInternal ?? '',
    },
  })
}

export async function previewBeritaAcaraHtml(id, options = {}) {
  assertId(id, 'ID Berita Acara')
  const res = await request(`/berita-acara/${id}/preview`, {
    timeoutMs: options.timeoutMs ?? UPLOAD_TIMEOUT_MS,
  })
  return unwrap(res)
}

export function exportBeritaAcaraPdf(id, options = {}) {
  assertId(id, 'ID Berita Acara')
  return request(`/berita-acara/${id}/export`, {
    responseType: 'blob',
    timeoutMs: options.timeoutMs ?? PDF_TIMEOUT_MS,
  })
}