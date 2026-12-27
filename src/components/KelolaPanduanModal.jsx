import { useEffect, useRef, useState } from 'react'
import { Eye, FileText, Loader2, Upload, X } from 'lucide-react'

import { errorMessage } from '../services/api'
import { fetchPanduanBlob, listPanduan, unggahPanduan } from '../services/panduan'

const MAX_SIZE_BYTES = 10 * 1024 * 1024

const ACTION_BUTTON =
  'flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 text-[13px] font-semibold text-gray-800 transition hover:bg-gray-50 disabled:opacity-50'

const DOKUMEN = [
  { kategori: 'panduan_pengajuan', judul: 'Persyaratan Pengajuan Yudisium DTEDI', letak: 'Tampil di halaman mahasiswa' },
  { kategori: 'template_form_pengajuan', judul: 'Form Pengajuan Yudisium', letak: 'Diunduh mahasiswa' },
  {
    kategori: 'template_pembatalan_mk_pilihan',
    judul: 'Form Permohonan Pembatalan Mata Kuliah Pilihan',
    letak: 'Diunduh mahasiswa',
  },
  { kategori: 'template_checklist_judul_ta', judul: 'Form Checklist Judul Tugas Akhir', letak: 'Diunduh mahasiswa' },
  {
    kategori: 'panduan_penggunaan',
    judul: 'Petunjuk Penggunaan SIYUDIS',
    letak: 'Tampil di halaman staf dan pejabat',
    khususSuperAdmin: true,
  },
]

function formatUkuran(bytes) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

export default function KelolaPanduanModal({ superAdmin, onClose, onUploaded }) {
  const inputRef = useRef(null)
  const kategoriRef = useRef('')
  const [dokumen, setDokumen] = useState({})
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState('')
  const [opening, setOpening] = useState('')
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let active = true

    listPanduan()
      .then((list) => {
        if (active) setDokumen(Object.fromEntries(list.map((doc) => [doc.kategori, doc])))
      })
      .catch((err) => {
        if (active) setNotice({ type: 'error', text: errorMessage(err, 'Gagal memuat daftar dokumen.') })
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const pilihFile = (kategori) => {
    kategoriRef.current = kategori
    inputRef.current?.click()
  }

  const handleLihat = async (doc) => {
    // Tab dibuka sebelum file dimuat supaya tidak dianggap popup oleh browser
    const tab = window.open('', '_blank')
    if (!tab) {
      setNotice({ type: 'error', text: 'Tab baru diblokir browser. Izinkan popup untuk melihat dokumen.' })
      return
    }

    setOpening(doc.kategori)
    setNotice(null)
    try {
      const url = URL.createObjectURL(await fetchPanduanBlob(doc.id))
      tab.location.href = url
      setTimeout(() => URL.revokeObjectURL(url), 120000)
    } catch (err) {
      tab.close()
      setNotice({ type: 'error', text: errorMessage(err, 'Gagal membuka dokumen.') })
    } finally {
      setOpening('')
    }
  }

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    const kategori = kategoriRef.current
    e.target.value = ''
    if (!file) return

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setNotice({ type: 'error', text: 'File harus berformat PDF.' })
      return
    }
    if (file.size > MAX_SIZE_BYTES) {
      setNotice({ type: 'error', text: 'Ukuran file melebihi batas maksimal 10 MB.' })
      return
    }

    const { judul } = DOKUMEN.find((item) => item.kategori === kategori)
    setUploading(kategori)
    setNotice(null)
    try {
      const doc = await unggahPanduan(kategori, file)
      setDokumen((prev) => ({ ...prev, [kategori]: doc }))
      setNotice({ type: 'success', text: `${judul} berhasil diunggah.` })
      onUploaded(kategori)
    } catch (err) {
      setNotice({
        type: 'error',
        text:
          err?.status === 403
            ? 'Akun Anda tidak berwenang mengunggah dokumen ini.'
            : errorMessage(err, 'Gagal mengunggah dokumen.'),
      })
    } finally {
      setUploading('')
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Kelola Dokumen"
        className="flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 sm:px-6 py-5">
          <div>
            <h3 className="text-base font-bold text-[#111827]">Kelola Dokumen</h3>
            <p className="mt-0.5 text-xs text-gray-500">
              PDF, maksimal 10 MB. Mengunggah ulang akan mengganti file lama.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(uploading)}
            aria-label="Tutup"
            className="rounded-lg p-1 text-[#94A3B8] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-40"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 sm:px-6 py-2">
          {notice && (
            <p
              className={`mt-2 rounded-xl border px-4 py-3 text-xs font-medium ${
                notice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              {notice.text}
            </p>
          )}

          <div className="divide-y divide-slate-100">
            {DOKUMEN.filter((item) => superAdmin || !item.khususSuperAdmin).map((item) => {
              const doc = dokumen[item.kategori]
              const busy = uploading === item.kategori

              return (
                <div key={item.kategori} className="flex flex-wrap items-center gap-3.5 py-3.5 sm:flex-nowrap">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EEF5FC]">
                    <FileText size={18} className="text-[#063E73]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#111827]">{item.judul}</p>
                    <p className="mt-0.5 truncate text-xs text-gray-500">
                      {item.letak} ·{' '}
                      {loading ? (
                        'Memuat...'
                      ) : doc ? (
                        [doc.nama_file_asli, formatUkuran(doc.ukuran)].filter(Boolean).join(' · ')
                      ) : (
                        <span className="text-amber-700">Belum diunggah</span>
                      )}
                    </p>
                  </div>
                  <div className="flex w-full shrink-0 justify-end gap-2 sm:w-auto">
                    {doc && (
                      <button
                        type="button"
                        onClick={() => handleLihat(doc)}
                        disabled={Boolean(uploading) || Boolean(opening)}
                        className={ACTION_BUTTON}
                      >
                        {opening === item.kategori ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
                        Lihat
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => pilihFile(item.kategori)}
                      disabled={loading || Boolean(uploading)}
                      className={ACTION_BUTTON}
                    >
                      {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                      {busy ? 'Mengunggah...' : doc ? 'Ganti' : 'Unggah'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <input ref={inputRef} type="file" accept=".pdf,application/pdf" onChange={handleFile} className="hidden" />
      </div>
    </div>
  )
}
