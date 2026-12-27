import { useEffect, useState } from 'react'

import { getPanduan, fetchPanduanBlob } from '../services/panduan'

/**
 * URL blob PDF panduan sesuai kategori. String kosong kalau belum diunggah atau gagal dimuat,
 * supaya halaman tetap menampilkan gambar bawaan. Naikkan `versi` untuk memuat ulang.
 */
export default function usePanduanPdf(kategori, versi = 0) {
  const [pdfUrl, setPdfUrl] = useState('')

  useEffect(() => {
    let active = true
    let objectUrl = ''

    const load = async () => {
      try {
        const doc = await getPanduan(kategori)
        if (!doc || !active) return
        const blob = await fetchPanduanBlob(doc.id)
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setPdfUrl(objectUrl)
      } catch {
        if (active) setPdfUrl('')
      }
    }

    load()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [kategori, versi])

  return pdfUrl
}
