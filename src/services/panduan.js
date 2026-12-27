import { apiRequest } from './api'

export const listPanduan = async () => {
  const res = await apiRequest('/panduan')
  return Array.isArray(res?.data) ? res.data : []
}

/** Dokumen panduan per kategori, atau null kalau belum diunggah. */
export const getPanduan = async (kategori) =>
  (await listPanduan()).find((doc) => doc.kategori === kategori) || null

/** Unggah PDF panduan. Kategori yang sudah ada filenya akan diganti. */
export const unggahPanduan = async (kategori, file) => {
  const formData = new FormData()
  formData.append('kategori', kategori)
  formData.append('file', file, file.name)
  const res = await apiRequest('/panduan', { method: 'POST', formData, timeoutMs: 60000 })
  return res.data
}

export const fetchPanduanBlob = async (id) => {
  const blob = await apiRequest(`/panduan/${encodeURIComponent(id)}/unduh`, {
    responseType: 'blob',
    timeoutMs: 60000,
  })
  return new Blob([blob], { type: 'application/pdf' })
}

/** Unduh dokumen sesuai kategori. Mengembalikan false kalau dokumennya belum diunggah. */
export const unduhPanduan = async (kategori) => {
  const doc = await getPanduan(kategori)
  if (!doc) return false

  const url = URL.createObjectURL(await fetchPanduanBlob(doc.id))
  const a = document.createElement('a')
  a.href = url
  a.download = doc.nama_file_asli || `${doc.judul}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  return true
}
