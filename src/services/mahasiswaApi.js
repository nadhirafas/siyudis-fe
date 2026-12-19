import { apiRequest, unwrap, unwrapList, ApiError } from './api'

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
const UPLOAD_TIMEOUT_MS = 60000
const PREVIEW_TIMEOUT_MS = 60000
const EXPORT_TIMEOUT_MS = 90000

function unsupportedEndpoint(fnName, endpoint) {
  return Promise.reject(
    new Error(`Endpoint ${endpoint} tidak ada di route:list BE untuk ${fnName}.`),
  )
}

/* =========================================================
   MAHASISWA — Auth / Profil
========================================================= */
export const getProfile = async () => unwrap(await apiRequest('/me'))
export const updateProfile = async (body) =>
  unwrap(await apiRequest('/me', { method: 'PATCH', body }))

/* =========================================================
   MAHASISWA — Dashboard & Pengajuan
========================================================= */
export const getMahasiswaDashboard = async () =>
  unwrap(await apiRequest('/mahasiswa/dashboard'))

export function listProgramStudi() {
  return unsupportedEndpoint('listProgramStudi', 'GET /program-studi')
}

export const listDosenPembimbing = async () =>
  unwrapList(await apiRequest('/dosen-pembimbing'))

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
  if (!(file instanceof File) || file.size === 0) {
    throw new Error('Berkas tidak valid atau kosong. Silakan pilih ulang berkas.')
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`Ukuran file "${file.name}" melebihi batas maksimal 5 MB.`)
  }
  const formData = new FormData()
  formData.append('file', file, file.name)
  return unwrap(
    await apiRequest('/uploads', {
      method: 'POST',
      formData,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    }),
  )
}

export const submitPengajuan = (body) =>
  apiRequest('/pengajuan', { method: 'POST', body })

export const revisiPengajuan = (body) =>
  apiRequest('/pengajuan', { method: 'PUT', body })

/* =========================================================
   MAHASISWA — Konfirmasi Data & Berita Acara
========================================================= */
export const getBeritaAcaraMahasiswa = async () =>
  unwrap(await apiRequest('/pengajuan/me/berita-acara'))

export const getRekap = () => getBeritaAcaraMahasiswa()

export const konfirmasiBeritaAcara = (body = {}) =>
  apiRequest('/pengajuan/me/berita-acara/konfirmasi', { method: 'POST', body })

// N7: tidak ada default `pernyataan: true` agar persetujuan tidak bisa terlewati
export const kirimCatatanRevisiBeritaAcara = ({ catatan, pernyataan }) => {
  const cleanCatatan = String(catatan || '').trim()
  const agreed = Boolean(pernyataan)
  if (!cleanCatatan) {
    return Promise.reject(
      new ApiError('Catatan revisi wajib diisi.', 422, {
        catatan: ['Catatan revisi wajib diisi.'],
      }),
    )
  }
  if (!agreed) {
    return Promise.reject(
      new ApiError('Persetujuan pernyataan wajib dicentang.', 422, {
        pernyataan: ['Persetujuan pernyataan wajib dicentang.'],
      }),
    )
  }
  return apiRequest('/pengajuan/me/berita-acara/catatan-revisi', {
    method: 'POST',
    body: {
      catatan: cleanCatatan,
      pernyataan: true,
    },
  })
}

export const konfirmasiData = async (body = {}) => {
  const rawCatatan = String(
    body?.catatan ?? body?.catatan_revisi ?? body?.catatan_koreksi_mahasiswa ?? '',
  ).trim()
  const isRevision = body?.konfirmasi === 'salah' || Boolean(rawCatatan)
  if (isRevision) {
    const pernyataan =
      body?.pernyataan !== undefined ? body.pernyataan : body?.agreeTerms
    return kirimCatatanRevisiBeritaAcara({
      catatan: rawCatatan,
      pernyataan,
    })
  }
  return konfirmasiBeritaAcara(body)
}

/* =========================================================
   Berita Acara — Preview & Export
========================================================= */
export const previewBeritaAcara = (id) =>
  apiRequest(`/berita-acara/${id}/preview`, {
    responseType: 'blob',
    timeoutMs: PREVIEW_TIMEOUT_MS,
  })

export const exportBeritaAcara = (id) =>
  apiRequest(`/berita-acara/${id}/export`, {
    responseType: 'blob',
    timeoutMs: EXPORT_TIMEOUT_MS,
  })

export { unwrap, unwrapList, ApiError }