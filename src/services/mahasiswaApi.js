import { apiRequest, unwrap, unwrapList, ApiError } from './api'

/* =========================================================
   MAHASISWA — Auth / Profil  (Postman folder 1)
========================================================= */
export const getProfile = async () => unwrap(await apiRequest('/me'))

// Body: { nama, nomor_induk, program_studi_id } — semua opsional
export const updateProfile = async (body) =>
  unwrap(await apiRequest('/me', { method: 'PATCH', body }))

/* =========================================================
   MAHASISWA — Pengajuan  (Postman folder 2)
========================================================= */
export const listProgramStudi = async () => unwrapList(await apiRequest('/program-studi'))

// 404 = belum ada periode/form aktif -> null
export async function getActiveForm() {
  try {
    return unwrap(await apiRequest('/pengajuan/active-form'))
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

// 404 = mahasiswa belum pernah mengajukan -> null
export async function getMyPengajuan() {
  try {
    return unwrap(await apiRequest('/pengajuan/me'))
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

// Upload satu berkas (maks 5MB; pdf/jpg/jpeg/png). Mengembalikan data berisi file_url / dokumen_url.
export async function uploadDokumen(file) {
  const formData = new FormData()
  formData.append('file', file)
  return unwrap(await apiRequest('/uploads', { method: 'POST', formData }))
}

// Body: { yudisium_event_id, pakta_integritas: true, field_values: [{ form_field_id, value }] }
export const submitPengajuan = (body) =>
  apiRequest('/pengajuan', { method: 'POST', body })

// Body: { pakta_integritas: true, field_values: [...] }
export const revisiPengajuan = (body) =>
  apiRequest('/pengajuan', { method: 'PUT', body })

/* =========================================================
   MAHASISWA — Konfirmasi Data & Berita Acara (kontrak baru)
========================================================= */
export const getBeritaAcaraMahasiswa = async () =>
  unwrap(await apiRequest('/pengajuan/me/berita-acara'))

export const getRekap = async () => getBeritaAcaraMahasiswa()

export const konfirmasiBeritaAcara = (body = {}) =>
  apiRequest('/pengajuan/me/berita-acara/konfirmasi', {
    method: 'POST',
    body,
  })

export const kirimCatatanRevisiBeritaAcara = ({ catatan, pernyataan = true }) =>
  apiRequest('/pengajuan/me/berita-acara/catatan-revisi', {
    method: 'POST',
    body: {
      catatan: String(catatan || '').trim(),
      pernyataan: Boolean(pernyataan),
    },
  })

// Body: { konfirmasi?: 'benar' | 'salah', catatan?: '...', pernyataan?: boolean }
export const konfirmasiData = async (body = {}) => {
  const isRevision =
    body?.konfirmasi === 'salah' || Boolean(String(body?.catatan || '').trim())

  if (isRevision) {
    const noteText = String(
      body?.catatan ?? body?.catatan_revisi ?? body?.catatan_koreksi_mahasiswa ?? ''
    ).trim()
    const agreed = Boolean(body?.pernyataan ?? body?.agreeTerms ?? true)

    return kirimCatatanRevisiBeritaAcara({
      catatan: noteText,
      pernyataan: agreed,
    })
  }

  return konfirmasiBeritaAcara({})
}

/* =========================================================
   Berita Acara — Preview & Export  (Postman folder 10)
========================================================= */
export const previewBeritaAcara = async (id) =>
  unwrap(await apiRequest(`/berita-acara/${id}/preview`))

export const exportBeritaAcara = (id) =>
  apiRequest(`/berita-acara/${id}/export`, { responseType: 'blob' })