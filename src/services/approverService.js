import { apiRequest, ApiError, errorMessage } from './api'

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

  try {
    return await apiRequest(path, {
      ...rest,
      method,
      body: normalizedBody,
      formData: normalizedFormData,
      params,
      responseType,
      timeoutMs,
      headers,
    })
  } catch (err) {
    // 422: tampilkan pesan validasi per field, bukan hanya `message`
    if (err && err.status === 422) {
      err.message = errorMessage(err, err.message)
    }
    // Pesan backend menyebut endpoint (POST /signature); ganti dengan bahasa pengguna
    if (err && /belum mengupload e-signature/i.test(err.message || '')) {
      err.message = 'Anda belum mengunggah tanda tangan elektronik. Unggah dulu di halaman Profil.'
    }
    throw err
  }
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

// Status BA per prodi untuk periode aktif (atau ?yudisium_event_id=)
export function getBeritaAcaraStatusProdi(role, params = {}) {
  const validRole = assertRole(role)
  return request(`/${validRole}/berita-acara/status-prodi`, {
    params: params.yudisiumEventId ? { yudisium_event_id: params.yudisiumEventId } : undefined,
  })
}

// Daftar mahasiswa dalam satu BA: nama, nomor_induk, predikat (bisa dicari dengan q)
export function getBeritaAcaraMahasiswa(role, id, params = {}) {
  const validRole = assertRole(role)
  const validId = assertId(id, 'ID Berita Acara')
  const queryParams = { limit: params.limit ?? 500 }
  if (params.q) queryParams.q = params.q
  if (params.page) queryParams.page = params.page
  return request(`/${validRole}/berita-acara/${validId}/mahasiswa`, { params: queryParams })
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

// =========================================================
// SHARED HELPERS (Sinkronisasi Dashboard, Panduan, Profile & 3 Role BA)
// =========================================================
export function normalizeRolePrefix(roleValue, pathname = '') {
  const raw =
    typeof roleValue === 'object' && roleValue !== null
      ? roleValue.name || roleValue.kode || roleValue.slug || ''
      : roleValue || ''

  const r = String(raw).trim().toLowerCase()
  if (r.includes('kadep') || r.includes('kepala_departemen') || r.includes('kepala departemen')) {
    return 'kadep'
  }
  if (r.includes('manit')) return 'manit'
  if (r.includes('kaprodi') || r.includes('kepala_program_studi')) return 'kaprodi'

  if (pathname.startsWith('/kadep')) return 'kadep'
  if (pathname.startsWith('/manit')) return 'manit'
  return 'kaprodi'
}

export function resolveProdiCode(ba) {
  const raw = (
    ba?.program_studi?.kode_prodi ||
    ba?.program_studi?.singkatan ||
    ba?.program_studi?.nama_prodi ||
    ba?.prodi ||
    ''
  ).toUpperCase()

  if (raw.includes('TRIK') || raw.includes('INSTRUMENTASI')) return 'TRIK'
  if (raw.includes('TRPL') || raw.includes('PERANGKAT LUNAK')) return 'TRPL'
  if (raw.includes('TRI') || raw.includes('INTERNET')) return 'TRI'
  if (raw.includes('TRE') || raw.includes('ELEKTRO')) return 'TRE'
  return raw || 'TRPL'
}

export function formatDateIndo(dateString) {
  if (!dateString) return '-'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return dateString
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

// Tanggal persetujuan suatu role. Backend menyimpannya di `approvals`
// (role, status, acted_at, cycle); kolom lama approved_{role}_at sudah dihapus.
export function getApprovalAt(item, role) {
  const list = Array.isArray(item?.approvals) ? item.approvals : []
  const cycle = item?.current_cycle
  const hit = list
    .filter(
      (a) =>
        a?.role === role &&
        a?.status === 'approved' &&
        (cycle == null || a?.cycle == null || Number(a.cycle) === Number(cycle))
    )
    .sort((a, b) => new Date(b.acted_at || 0) - new Date(a.acted_at || 0))[0]
  return hit?.acted_at || item?.[`approved_${role}_at`] || null
}

export function isPendingForRole(item, role) {
  const st = String(item?.status || '').toLowerCase()
  if (role === 'kaprodi') {
    return (st === 'diajukan' || st === 'submitted') && !getApprovalAt(item, 'kaprodi')
  }
  if (role === 'manit') {
    return st === 'approved_kaprodi' && !getApprovalAt(item, 'manit')
  }
  if (role === 'kadep') {
    return (
      (st === 'approved_manit' && !getApprovalAt(item, 'kadep')) ||
      (st === 'approved_kaprodi' && Boolean(getApprovalAt(item, 'manit')) && !getApprovalAt(item, 'kadep'))
    )
  }
  return false
}

export function injectBaMetaIntoHtml(html, { nomorSurat, tanggalFormatted } = {}) {
  if (!html || typeof html !== 'string') return ''
  let out = html
  if (nomorSurat) {
    out = out.replace(
      /(Nomor(?:\s+Surat|\s+Dokumen)?\s*:\s*(?:<[^>]+>)*)([-–—\s]*)(<|\n|$)/i,
      `$1<strong>${nomorSurat}</strong>$3`
    )
  }
  if (tanggalFormatted && tanggalFormatted !== '-') {
    out = out.replace(
      /(Tanggal(?:\s+Surat|\s+Dokumen)?\s*:\s*(?:<[^>]+>)*)([-–—\s]*)(<|\n|$)/i,
      `$1<strong>${tanggalFormatted}</strong>$3`
    )
  }
  return out
}