import { apiRequest, unwrap, unwrapList } from './api'

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

function unwrapListSafe(res) {
  const payload = res?.data ?? res
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.data?.data)) return payload.data.data
  return unwrapList(res)
}

function unwrapObject(res) {
  const payload = res?.data ?? res
  if (payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    return payload.data
  }
  return payload
}

function unsupportedEndpoint(fnName, endpoint) {
  return Promise.reject(
    new Error(`Endpoint ${endpoint} tidak ada di route:list BE untuk ${fnName}.`),
  )
}

/* =========================================================
   HELPER DOKUMEN & URL
========================================================= */
const getBackendOrigin = () => {
  const rawApiUrl = String(import.meta.env.VITE_API_URL || '').trim()
  if (!rawApiUrl) return ''
  return rawApiUrl.replace(/\/api\/?$/i, '').replace(/\/+$/, '')
}

export const resolveDocumentUrl = (value) => {
  if (!value) return ''
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed || trimmed === '-') return ''
    if (/^(https?:\/\/|data:|blob:)/i.test(trimmed)) return trimmed
    const cleanPath = trimmed.replace(/^\/+/, '')
    if (cleanPath.startsWith('api/')) {
      const origin = getBackendOrigin()
      return origin ? `${origin}/${cleanPath}` : `/${cleanPath}`
    }
    return `/${cleanPath}`
  }
  if (typeof value === 'object') {
    const candidates = [
      value.dokumen_url,
      value.url,
      value.file_url,
      value.download_url,
      value.preview_url,
      value.link,
      value.href,
      value.file_path,
      value.path,
      value.value,
    ]
    for (const candidate of candidates) {
      const resolved = resolveDocumentUrl(candidate)
      if (resolved) return resolved
    }
  }
  return ''
}

/* =========================================================
   REFERENSI
========================================================= */
export const listProgramStudi = async (params = {}) =>
  unwrapListSafe(await apiRequest('/program-studi', { params }))

export const listDosenPembimbing = async () =>
  unwrapListSafe(await apiRequest('/dosen-pembimbing'))

/* =========================================================
   ROLES & USERS (SUPER ADMIN)
========================================================= */
export const listRoles = async () => unwrapListSafe(await apiRequest('/admin/roles'))
export const listUsers = async (params = {}) =>
  unwrapListSafe(await apiRequest('/admin/users', { params: { limit: 200, ...params } }))
export const getUser = async (id) => unwrap(await apiRequest(`/admin/users/${id}`))
export const createUser = (body) => apiRequest('/admin/users', { method: 'POST', body })
export const updateUser = (id, body) => apiRequest(`/admin/users/${id}`, { method: 'PUT', body })
export const updateUserStatus = (id, body) =>
  apiRequest(`/admin/users/${id}/status`, { method: 'PATCH', body })
export const deleteUser = (id) => apiRequest(`/admin/users/${id}`, { method: 'DELETE' })
export const listUserRiwayat = async (id, params = {}) =>
  unwrapListSafe(await apiRequest(`/admin/users/${id}/riwayat`, { params }))

/* =========================================================
   DOSEN PEMBIMBING (ADMIN)
========================================================= */
export const listAdminDosenPembimbing = async (params = {}) =>
  unwrapListSafe(await apiRequest('/admin/dosen-pembimbing', { params }))
export const createDosenPembimbing = (body) =>
  apiRequest('/admin/dosen-pembimbing', { method: 'POST', body })
export const updateDosenPembimbing = (id, body) =>
  apiRequest(`/admin/dosen-pembimbing/${id}`, { method: 'PATCH', body })
export const deleteDosenPembimbing = (id) =>
  apiRequest(`/admin/dosen-pembimbing/${id}`, { method: 'DELETE' })

/* =========================================================
   FORMS & FIELDS
========================================================= */
// Catatan: jika dipanggil dari halaman staf sebelum endpoint baca staf tersedia,
// tangani 403 di caller agar pesan error tidak tertelan diam-diam.
export const listForms = async (params = {}) =>
  unwrapListSafe(await apiRequest('/admin/forms', { params }))
export const getForm = async (id) => unwrap(await apiRequest(`/admin/forms/${id}`))
export const previewForm = async (id) => unwrap(await apiRequest(`/admin/forms/${id}/preview`))
export const createForm = (body) => apiRequest('/admin/forms', { method: 'POST', body })
export const updateForm = (id, body) => apiRequest(`/admin/forms/${id}`, { method: 'PUT', body })
export const deleteForm = (id) => apiRequest(`/admin/forms/${id}`, { method: 'DELETE' })

export const listFields = async (formId, params = {}) => {
  if (!formId) return []
  return unwrapListSafe(await apiRequest(`/admin/forms/${formId}/fields`, { params }))
}
export const createField = (formId, body) =>
  apiRequest(`/admin/forms/${formId}/fields`, { method: 'POST', body })
export const updateField = (formId, fieldId, body) =>
  apiRequest(`/admin/forms/${formId}/fields/${fieldId}`, { method: 'PATCH', body })
export const deleteField = (formId, fieldId) =>
  apiRequest(`/admin/forms/${formId}/fields/${fieldId}`, { method: 'DELETE' })

/* =========================================================
   PERIODE YUDISIUM / EVENTS
========================================================= */
export const listEvents = async (params = {}) =>
  unwrapListSafe(await apiRequest('/yudisium-events', { params }))

// N3: endpoint detail event tidak ada di BE (hanya index)
export function getEvent(id) {
  return unsupportedEndpoint('getEvent', `GET /yudisium-events/${id}`)
}

export const createEvent = async (body) =>
  unwrapObject(await apiRequest('/admin/events', { method: 'POST', body }))
export const updateEvent = async (id, body) =>
  unwrapObject(await apiRequest(`/admin/events/${id}`, { method: 'PUT', body }))
export const deleteEvent = (id) => apiRequest(`/admin/events/${id}`, { method: 'DELETE' })

/* =========================================================
   TEMPLATE BERITA ACARA
========================================================= */
export const getBeritaAcaraTemplate = async (prodiId) =>
  unwrap(await apiRequest(`/admin/program-studi/${prodiId}/berita-acara-template`))
export const updateBeritaAcaraTemplate = (prodiId, template) =>
  apiRequest(`/admin/program-studi/${prodiId}/berita-acara-template`, {
    method: 'PUT',
    body: { template },
  })
export const previewBeritaAcaraTemplate = (prodiId, body = {}) =>
  apiRequest(`/admin/program-studi/${prodiId}/berita-acara-template/preview`, {
    method: 'POST',
    body,
  })

/* =========================================================
   PENGAJUAN & PENILAIAN (STAF AKADEMIK)
========================================================= */
export const listPengajuanStaf = async (params = {}) =>
  unwrapListSafe(await apiRequest('/staf-akademik/pengajuan', { params: { limit: 200, ...params } }))

export const getPengajuanStaf = async (id) => {
  const res = unwrap(await apiRequest(`/staf-akademik/pengajuan/${id}`))
  return unwrapObject(res)
}

export const kembalikanPengajuan = (id, catatanOrPayload) => {
  const body =
    typeof catatanOrPayload === 'object' && catatanOrPayload !== null
      ? catatanOrPayload
      : { catatan: catatanOrPayload }
  return apiRequest(`/staf-akademik/pengajuan/${id}/kembalikan`, { method: 'POST', body })
}

export function uploadDokumenStaf() {
  return unsupportedEndpoint('uploadDokumenStaf', 'POST /staf-akademik/dokumen/upload')
}

export const uploadDokumenUploadEndpoint = async (file) => {
  if (!(file instanceof File) || file.size === 0) {
    throw new Error('Berkas tidak valid atau kosong. Silakan pilih ulang berkas.')
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`Ukuran file "${file.name}" melebihi batas maksimal 5 MB.`)
  }
  const fd = new FormData()
  fd.append('file', file, file.name)
  const rawRes = unwrap(
    await apiRequest('/uploads', { method: 'POST', formData: fd, timeoutMs: 60000 }),
  )
  const data = unwrapObject(rawRes)
  return data?.file_path ?? data?.dokumen_url ?? data?.file_url ?? data?.url ?? data?.path ?? ''
}

export const updateFieldValuesStaf = (id, fieldValuesOrPayload) => {
  const body = Array.isArray(fieldValuesOrPayload)
    ? { field_values: fieldValuesOrPayload }
    : fieldValuesOrPayload
  return apiRequest(`/staf-akademik/pengajuan/${id}/field-values`, { method: 'PATCH', body })
}

export const savePenilaian = (id, body) => {
  const { is_skorsing: _ignored, ...cleanPayload } = body || {}
  return apiRequest(`/staf-akademik/pengajuan/${id}/penilaian`, {
    method: 'PUT',
    body: cleanPayload,
  })
}

export const checklistAkhir = (id, payload = {}) =>
  apiRequest(`/staf-akademik/pengajuan/${id}/checklist`, { method: 'POST', body: payload })

/* =========================================================
   DASHBOARD & NOTIFIKASI (STAF AKADEMIK)
========================================================= */
export const getStafDashboard = async (params = {}) =>
  unwrap(await apiRequest('/staf-akademik/dashboard', { params }))
export const listNotifikasiStaf = async (params = {}) =>
  unwrapListSafe(await apiRequest('/staf-akademik/notifikasi', { params }))
export const kirimUlangNotifikasiStaf = (notificationLogId) =>
  apiRequest(`/staf-akademik/notifikasi/${notificationLogId}/kirim-ulang`, { method: 'POST' })

/* =========================================================
   RIWAYAT PERUBAHAN
========================================================= */
export const listRiwayat = async (params = {}) =>
  unwrapListSafe(await apiRequest('/admin/riwayat', { params: { limit: 500, ...params } }))
export const getRiwayatDetail = async (id) => unwrap(await apiRequest(`/admin/riwayat/${id}`))
export const getRiwayatRingkasan = async (params = {}) =>
  unwrap(await apiRequest('/admin/riwayat/ringkasan', { params }))

/* =========================================================
   BERITA ACARA (STAF AKADEMIK & PDF)
========================================================= */
export const listBeritaAcaraStaf = async (params = {}) =>
  unwrapListSafe(await apiRequest('/staf-akademik/berita-acara', { params }))

export const getBeritaAcaraStaf = async (id) =>
  unwrapObject(await apiRequest(`/staf-akademik/berita-acara/${id}`))

export const createBeritaAcaraStaf = async (payload = {}) =>
  unwrapObject(await apiRequest('/staf-akademik/berita-acara', { method: 'POST', body: payload }))

export const createBeritaAcaraDraft = createBeritaAcaraStaf

export const kirimDraftBeritaAcara = async (id, payload) => {
  if (!id) {
    throw new Error('ID Berita Acara tidak valid untuk mengirim draft.')
  }
  const options = { method: 'POST' }
  if (payload && typeof payload === 'object') {
    options.body = payload
  }
  return unwrapObject(await apiRequest(`/staf-akademik/berita-acara/${id}/kirim-draft`, options))
}

export const ajukanBeritaAcara = async (id, payload) => {
  if (!id) {
    throw new Error('ID Berita Acara tidak valid untuk mengajukan ke Kaprodi.')
  }
  const options = { method: 'POST' }
  if (payload && typeof payload === 'object') {
    options.body = payload
  }
  return unwrapObject(await apiRequest(`/staf-akademik/berita-acara/${id}/ajukan`, options))
}

export const getCatatanBeritaAcaraStaf = async (id) =>
  unwrapObject(await apiRequest(`/staf-akademik/berita-acara/${id}/catatan`))

export const getCatatanBeritaAcara = getCatatanBeritaAcaraStaf

export const updateBeritaAcaraMeta = (id, meta = {}) =>
  apiRequest(`/staf-akademik/berita-acara/${id}`, {
    method: 'PATCH',
    body: {
      nomor_surat: meta.nomor_surat ?? '',
      tanggal_surat: meta.tanggal_surat ?? '',
      periode: meta.periode ?? '',
    },
  })

export const skorsingBeritaAcara = (id, payload) =>
  apiRequest(`/staf-akademik/berita-acara/${id}/skorsing`, { method: 'POST', body: payload })

export const previewBeritaAcara = async (id) =>
  unwrapObject(
    await apiRequest(`/berita-acara/${id}/preview`, { method: 'GET', timeoutMs: 60000 }),
  )

export const exportBeritaAcara = async (id) => {
  const payload = await apiRequest(`/berita-acara/${id}/export`, {
    method: 'GET',
    responseType: 'blob',
    timeoutMs: 90000,
  })
  if (payload instanceof Blob) return payload
  return new Blob([payload], { type: 'application/pdf' })
}