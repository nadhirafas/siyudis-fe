import { apiRequest, unwrap, unwrapList } from './api'

/* =========================================================
   HELPER DOKUMEN, ID & NORMALISASI
========================================================= */
const getBackendOrigin = () => {
  const rawApiUrl = String(import.meta.env.VITE_API_URL || '').trim()
  if (!rawApiUrl) return ''
  return rawApiUrl.replace(/\/api\/?$/i, '').replace(/\/+$/, '')
}

const assertValidId = (id, label = 'ID') => {
  if (id === undefined || id === null) {
    throw new Error(`${label} tidak valid.`)
  }
  const normalized = String(id).trim()
  if (!normalized || normalized.startsWith('ba-')) {
    throw new Error(`${label} belum tersedia di server.`)
  }
  return encodeURIComponent(normalized)
}

const normalizePreviewPayload = (raw) => {
  if (!raw) return { html: '', raw: null }
  if (typeof raw === 'string') {
    return { html: raw, raw }
  }
  const data = raw?.data && typeof raw.data === 'object' ? raw.data : raw
  const html =
    data?.html ??
    data?.preview_html ??
    data?.document_html ??
    raw?.html ??
    ''
  return {
    ...data,
    html,
    raw,
  }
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
   REFERENSI (KONSISTEN DENGAN APPROVER & SUPER ADMIN)
========================================================= */
export const listProgramStudi = async () =>
  unwrapList(await apiRequest('/program-studi'))

/* =========================================================
   SUPER ADMIN — Roles & Users  (Postman folder 15)
========================================================= */
export const listRoles = async () =>
  unwrapList(await apiRequest('/admin/roles'))

export const listUsers = async (params = {}) =>
  unwrapList(await apiRequest('/admin/users', { params: { limit: 200, ...params } }))

export const createUser = (body) =>
  apiRequest('/admin/users', { method: 'POST', body })

export const updateUser = (id, body) =>
  apiRequest(`/admin/users/${assertValidId(id, 'ID user')}`, { method: 'PUT', body })

export const updateUserStatus = (id, isActive) =>
  apiRequest(`/admin/users/${assertValidId(id, 'ID user')}/status`, {
    method: 'PATCH',
    body: { is_active: isActive },
  })

export const deleteUser = (id) =>
  apiRequest(`/admin/users/${assertValidId(id, 'ID user')}`, { method: 'DELETE' })

/* =========================================================
   SUPER ADMIN — Forms & Fields  (folder 11 & 12)
========================================================= */
export const listForms = async () =>
  unwrapList(await apiRequest('/admin/forms'))

export const createForm = (body) =>
  apiRequest('/admin/forms', { method: 'POST', body })

export const updateForm = (id, body) =>
  apiRequest(`/admin/forms/${assertValidId(id, 'ID form')}`, { method: 'PUT', body })

export const deleteForm = (id) =>
  apiRequest(`/admin/forms/${assertValidId(id, 'ID form')}`, { method: 'DELETE' })

export const listFields = async (formId) =>
  unwrapList(await apiRequest(`/admin/forms/${assertValidId(formId, 'ID form')}/fields`))

export const createField = (formId, body) =>
  apiRequest(`/admin/forms/${assertValidId(formId, 'ID form')}/fields`, {
    method: 'POST',
    body,
  })

export const updateField = (formId, fieldId, body) =>
  apiRequest(
    `/admin/forms/${assertValidId(formId, 'ID form')}/fields/${assertValidId(fieldId, 'ID field')}`,
    { method: 'PATCH', body }
  )

export const deleteField = (formId, fieldId) =>
  apiRequest(
    `/admin/forms/${assertValidId(formId, 'ID form')}/fields/${assertValidId(fieldId, 'ID field')}`,
    { method: 'DELETE' }
  )

/* =========================================================
   PERIODE YUDISIUM / EVENTS
========================================================= */
export const listEvents = async (params) =>
  unwrapList(await apiRequest('/yudisium-events', { params }))

export const getEvent = async (id) =>
  unwrap(await apiRequest(`/yudisium-events/${assertValidId(id, 'ID event')}`))

export const createEvent = (body) =>
  apiRequest('/staf-akademik/yudisium-events', { method: 'POST', body })

export const updateEvent = (id, body) =>
  apiRequest(`/staf-akademik/yudisium-events/${assertValidId(id, 'ID event')}`, {
    method: 'PATCH',
    body,
  })

export const deleteEvent = (id) =>
  apiRequest(`/admin/events/${assertValidId(id, 'ID event')}`, { method: 'DELETE' })

/* =========================================================
   SUPER ADMIN — Template Berita Acara  (folder 14)
========================================================= */
export const getBeritaAcaraTemplate = async (prodiId) =>
  unwrap(
    await apiRequest(
      `/admin/program-studi/${assertValidId(prodiId, 'ID program studi')}/berita-acara-template`
    )
  )

export const updateBeritaAcaraTemplate = (prodiId, templateOrPayload, fileName = undefined) => {
  const body =
    templateOrPayload && typeof templateOrPayload === 'object'
      ? templateOrPayload
      : {
          template: templateOrPayload,
          ...(fileName !== undefined ? { file_name: fileName } : {}),
        }

  return apiRequest(
    `/admin/program-studi/${assertValidId(prodiId, 'ID program studi')}/berita-acara-template`,
    {
      method: 'PUT',
      body,
    }
  )
}

/* =========================================================
   ADMIN (Staf Akademik) — Pengajuan  (folder 4)
========================================================= */
export const listPengajuanStaf = async (params = {}) =>
  unwrapList(
    await apiRequest('/staf-akademik/pengajuan', { params: { limit: 200, ...params } })
  )

export const getPengajuanStaf = async (id) => {
  const res = unwrap(
    await apiRequest(`/staf-akademik/pengajuan/${assertValidId(id, 'ID pengajuan')}`)
  )
  return res?.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : res
}

export const kembalikanPengajuan = (id, catatan) =>
  apiRequest(`/staf-akademik/pengajuan/${assertValidId(id, 'ID pengajuan')}/kembalikan`, {
    method: 'POST',
    body: { catatan },
  })

export const uploadDokumenStaf = async (file) => {
  if (!(file instanceof File) || file.size === 0) {
    throw new Error('Berkas tidak valid atau kosong. Silakan pilih ulang berkas.')
  }

  const MAX_SIZE_BYTES = 5 * 1024 * 1024 
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error(`Ukuran file "${file.name}" melebihi batas maksimal 5 MB.`)
  }

  const fd = new FormData()
  fd.append('file', file, file.name)

  const rawRes = unwrap(
    await apiRequest('/uploads', {
      method: 'POST',
      formData: fd,
    })
  )
  const data = rawRes?.data && typeof rawRes.data === 'object' ? rawRes.data : rawRes

  return (
    data?.file_path ??
    data?.dokumen_url ??
    data?.file_url ??
    data?.url ??
    data?.path ??
    data?.data?.file_path ??
    data?.data?.dokumen_url ??
    data?.data?.file_url ??
    data?.data?.path ??
    ''
  )
}

export const updateFieldValuesStaf = (id, field_values) =>
  apiRequest(`/staf-akademik/pengajuan/${assertValidId(id, 'ID pengajuan')}/field-values`, {
    method: 'PATCH',
    body: { field_values },
  })

export const savePenilaian = (id, body) =>
  apiRequest(`/staf-akademik/pengajuan/${assertValidId(id, 'ID pengajuan')}/penilaian`, {
    method: 'PUT',
    body,
  })

export const checklistAkhir = (id) =>
  apiRequest(`/staf-akademik/pengajuan/${assertValidId(id, 'ID pengajuan')}/checklist`, {
    method: 'POST',
  })

/* =========================================================
   SUPER ADMIN — Riwayat Perubahan  (GET /admin/riwayat)
========================================================= */
export const listRiwayat = async (params = {}) =>
  unwrapList(await apiRequest('/admin/riwayat', { params: { limit: 500, ...params } }))

export const getRiwayatRingkasan = async (params = {}) =>
  unwrap(await apiRequest('/admin/riwayat/ringkasan', { params }))

/* =========================================================
   ADMIN (Staf Akademik) — Berita Acara (KONTRAK BERSAMA)
========================================================= */
export const listBeritaAcaraStaf = async (params = {}) =>
  unwrapList(
    await apiRequest('/staf-akademik/berita-acara', { params: { limit: 200, ...params } })
  )

export const createBeritaAcaraDraft = async (body = {}) =>
  unwrap(await apiRequest('/staf-akademik/berita-acara', { method: 'POST', body }))

export const kirimDraftBeritaAcara = async (id, body = {}) =>
  unwrap(
    await apiRequest(
      `/staf-akademik/berita-acara/${assertValidId(id, 'ID Berita Acara')}/kirim-draft`,
      {
        method: 'POST',
        body,
      }
    )
  )

export const ajukanBeritaAcara = async (id, body = {}) => {
  if (!id || String(id).trim().startsWith('ba-')) {
    return createBeritaAcaraDraft(body)
  }
  return unwrap(
    await apiRequest(
      `/staf-akademik/berita-acara/${assertValidId(id, 'ID Berita Acara')}/ajukan`,
      {
        method: 'POST',
        body,
      }
    )
  )
}

export const skorsingBeritaAcara = async (id, body = {}) =>
  unwrap(
    await apiRequest(
      `/staf-akademik/berita-acara/${assertValidId(id, 'ID Berita Acara')}/skorsing`,
      {
        method: 'POST',
        body,
      }
    )
  )

export const updateBeritaAcaraMeta = (id, body) =>
  apiRequest(`/staf-akademik/berita-acara/${assertValidId(id, 'ID Berita Acara')}`, {
    method: 'PATCH',
    body,
  })

export const previewBeritaAcara = async (id) => {
  const raw = await apiRequest(`/berita-acara/${assertValidId(id, 'ID Berita Acara')}/preview`)
  return normalizePreviewPayload(unwrap(raw))
}

export const exportBeritaAcara = (id) =>
  apiRequest(`/berita-acara/${assertValidId(id, 'ID Berita Acara')}/export`, {
    responseType: 'blob',
  })