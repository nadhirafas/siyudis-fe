import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../services/api'
import { getMyPengajuan } from '../services/mahasiswaApi'
import { normalizeMyPengajuan } from '../services/mahasiswaStatus'

// Pengajuan milik mahasiswa yang login (GET /api/pengajuan/me). pengajuan = null bila belum mengajukan.
export default function useMyPengajuan() {
  const [pengajuan, setPengajuan] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const data = await getMyPengajuan()
      const normalized = normalizeMyPengajuan(data)

      if (import.meta.env?.DEV && typeof window !== 'undefined') {
        window.__LAST_PENGAJUAN_RAW__ = data
        window.__LAST_PENGAJUAN__ = normalized
      }

      setPengajuan(normalized)
      setError('')
      return normalized
    } catch (err) {
      setError(errorMessage(err, 'Gagal memuat data pengajuan'))
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const refetch = useCallback(() => {
    setLoading(true)
    return load()
  }, [load])

  return {
    pengajuan,
    loading,
    error,
    refetch,
    reload: refetch,
  }
}