import { apiRequest, unwrap, unwrapList, ApiError } from './api'

/* =========================================================
   MAHASISWA — Auth / Profil
========================================================= */
export const getProfile = async () => unwrap(await apiRequest('/me'))

export const updateProfile = async (body = {}) =>
  unwrap(await apiRequest('/me', { method: 'PATCH', body }))

/* =========================================================
   MAHASISWA — Referensi & Pengajuan
========================================================= */
export const listProgramStudi = async () => unwrapList(await apiRequest('/program-studi'))

export const listYudisiumEvents = async (params = {}) =>
  unwrapList(await apiRequest('/yudisium-events', { params }))

export async function getActiveForm() {
  try {
    return unwrap(await apiRequest('/pengajuan/active-form'))
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export async function getMyPengajuan() {
  try {
    return unwrap(await apiRequest('/pengajuan/me'))
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export async function uploadDokumen(file) {
  if (!file) {
    throw new ApiError('Berkas belum dipilih.', 422)
  }
  const formData = new FormData()
  formData.append('file', file)
  return unwrap(await apiRequest('/uploads', { method: 'POST', formData }))
}

export const submitPengajuan = async (body = {}) =>
  unwrap(await apiRequest('/pengajuan', { method: 'POST', body }))

export const revisiPengajuan = async (body = {}) =>
  unwrap(await apiRequest('/pengajuan', { method: 'PUT', body }))

/* =========================================================
   MAHASISWA — Konfirmasi Data & Berita Acara
========================================================= */
export async function getBeritaAcaraMahasiswa() {
  try {
    return unwrap(await apiRequest('/pengajuan/me/berita-acara'))
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}

export const getRekap = async () => getBeritaAcaraMahasiswa()

export const konfirmasiBeritaAcara = async (body = {}) =>
  unwrap(
    await apiRequest('/pengajuan/me/berita-acara/konfirmasi', {
      method: 'POST',
      body,
    }),
  )

export const kirimCatatanRevisiBeritaAcara = async ({ catatan, pernyataan = true } = {}) => {
  const cleanNote = String(catatan || '').trim()
  if (!cleanNote) {
    throw new ApiError('Catatan revisi wajib diisi.', 422, {
      catatan: ['Catatan revisi wajib diisi.'],
    })
  }
  return unwrap(
    await apiRequest('/pengajuan/me/berita-acara/catatan-revisi', {
      method: 'POST',
      body: {
        catatan: cleanNote,
        pernyataan: Boolean(pernyataan),
      },
    }),
  )
}

export const konfirmasiData = async (body = {}) => {
  const rawNote = String(
    body?.catatan ?? body?.catatan_revisi ?? body?.catatan_koreksi_mahasiswa ?? '',
  ).trim()
  const isRevision = body?.konfirmasi === 'salah' || Boolean(rawNote)

  if (isRevision) {
    const agreed = Boolean(body?.pernyataan ?? body?.agreeTerms ?? true)
    return kirimCatatanRevisiBeritaAcara({
      catatan: rawNote,
      pernyataan: agreed,
    })
  }

  return konfirmasiBeritaAcara({
    konfirmasi: 'benar',
    pernyataan: Boolean(body?.pernyataan ?? body?.agreeTerms ?? true),
  })
}

/* =========================================================
   Berita Acara — Preview & Export
========================================================= */
export const previewBeritaAcara = async (id) => {
  if (!id) throw new ApiError('ID Berita Acara tidak valid.', 422)
  return unwrap(await apiRequest(`/berita-acara/${id}/preview`))
}

export const exportBeritaAcara = async (id) => {
  if (!id) throw new ApiError('ID Berita Acara tidak valid.', 422)
  return apiRequest(`/berita-acara/${id}/export`, { responseType: 'blob' })
}