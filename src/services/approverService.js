import { apiRequest, errorMessage } from './api'

// Semua pemanggilan approver lewat apiRequest (api.js) supaya:
// - 401 otomatis menghapus sesi dan mengarahkan ke halaman login
// - error berbentuk ApiError (status, errors, data) yang konsisten
// - pesan validasi 422 per field ikut tampil, bukan hanya `message`
async function request(path, options = {}) {
  try {
    return await apiRequest(path, options)
  } catch (err) {
    if (err && err.status === 422) {
      err.message = errorMessage(err, err.message)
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
    payload.append('_method', 'PUT')
    return request('/profile', { method: 'POST', formData: payload, timeoutMs: 60000 })
  }
  return request('/profile', { method: 'PUT', body: payload })
}

export function getMySignature() {
  return request('/signature/me')
}

export function saveMySignature(file, hasExisting = false) {
  const formData = new FormData()
  formData.append('file', file)

  if (hasExisting) {
    formData.append('_method', 'PUT')
    return request('/signature/me', { method: 'POST', formData, timeoutMs: 60000 })
  }

  return request('/signature', { method: 'POST', formData, timeoutMs: 60000 })
}

// =========================================================
// MASTER DATA
// =========================================================
export function getProgramStudiList() {
  return request('/program-studi')
}

export function getYudisiumEvents() {
  return request('/yudisium-events')
}

// =========================================================
// PANDUAN (dokumen dari super admin, kategori panduan_penggunaan)
// =========================================================
export function getPanduanList() {
  return request('/panduan')
}

export function downloadPanduan(id) {
  return request(`/panduan/${id}/unduh`, { responseType: 'blob', timeoutMs: 60000 })
}

// =========================================================
// BERITA ACARA & APPROVAL (role: 'kaprodi' | 'kadep' | 'manit')
// =========================================================
export function getBeritaAcaraList(role, params = {}) {
  return request(`/${role}/berita-acara`, {
    params: {
      status: params.status,
      page: params.page,
      limit: params.limit,
    },
  })
}

// Status BA per prodi untuk periode aktif (atau ?yudisium_event_id=)
export function getBeritaAcaraStatusProdi(role, params = {}) {
  return request(`/${role}/berita-acara/status-prodi`, {
    params: { yudisium_event_id: params.yudisiumEventId },
  })
}

// Daftar mahasiswa dalam satu BA: nama, nomor_induk, predikat (bisa dicari dengan q)
export function getBeritaAcaraMahasiswa(role, id, params = {}) {
  return request(`/${role}/berita-acara/${id}/mahasiswa`, {
    params: { q: params.q, page: params.page, limit: params.limit ?? 500 },
  })
}

export function getBeritaAcaraDetail(role, id) {
  return request(`/${role}/berita-acara/${id}`)
}

export function approveBeritaAcara(role, id) {
  return request(`/${role}/berita-acara/${id}/approve`, { method: 'PATCH' })
}

export function rejectBeritaAcara(role, id, catatanRevisiInternal) {
  return request(`/${role}/berita-acara/${id}/reject`, {
    method: 'PATCH',
    body: { catatan_revisi_internal: catatanRevisiInternal },
  })
}

export function previewBeritaAcaraHtml(id) {
  return request(`/berita-acara/${id}/preview`)
}

export function exportBeritaAcaraPdf(id) {
  return request(`/berita-acara/${id}/export`, {
    responseType: 'blob',
    timeoutMs: 60000,
  })
}