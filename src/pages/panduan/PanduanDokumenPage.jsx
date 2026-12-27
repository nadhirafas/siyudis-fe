import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Home,
  FileText,
  ShieldCheck,
  BookOpen,
  UserRound,
  LogOut,
  ZoomIn,
  ZoomOut,
  Printer,
  Maximize,
  Download,
  Menu,
  X,
} from 'lucide-react'

import { clearUser, logout } from '../../services/auth'
import { errorMessage } from '../../services/api'
import { unduhPanduan } from '../../services/panduan'
import useCurrentUser from '../../hooks/useCurrentUser'
import usePanduanPdf from '../../hooks/usePanduanPdf'
import ugmLogo from '../../assets/ugm-logo.png'
import persyaratanImage from '../../assets/persyaratan-yudisium.png'

// File diambil dari GET /panduan sesuai kategori; gambar persyaratan statis hanya cadangan.
const templates = [
  {
    id: 1,
    kategori: 'template_form_pengajuan',
    title: 'Form Pengajuan Yudisium',
    description: 'Dokumen induk pendaftaran yudisium yang memuat profil mahasiswa, riwayat...',
  },
  {
    id: 2,
    kategori: 'template_pembatalan_mk_pilihan',
    title: 'Form Permohonan Pembatalan Mata Kuliah Pilihan',
    description: 'Digunakan bagi mahasiswa yang ingin menggugurkan mata kuliah pilihan...',
  },
  {
    id: 3,
    kategori: 'template_checklist_judul_ta',
    title: 'Form Checklist Judul Tugas Akhir',
    description: 'Verifikasi format penulisan judul Tugas Akhir bahasa Indonesia dan bahasa...',
  },
]

function Sidebar({ isOpen, onClose }) {
  const navigate = useNavigate()

  return (
    <>
      {/* Overlay Backdrop Mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs transition-opacity lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-50 h-screen w-[272px] bg-[#063E73] text-white transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Tombol Close Mobile */}
        {isOpen && (
          <button
            type="button"
            onClick={onClose}
            className="absolute -right-12 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition hover:bg-white/30 lg:hidden shadow-lg border border-white/20"
            aria-label="Tutup Menu"
          >
            <X size={20} />
          </button>
        )}

        <div className="px-5 pt-5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center">
              <img src={ugmLogo} alt="Logo UGM" className="h-12 w-12 object-contain" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[16px] font-bold tracking-wide">SIYUDIS</h1>
              <p className="mt-0.5 whitespace-nowrap text-[9px] text-white/75">
                Departemen Teknik Elektro dan Informatika
              </p>
            </div>
          </div>
          <div className="mt-7 h-px bg-white/30" />
        </div>

        <nav className="mt-8 space-y-2 px-4">
          <button
            type="button"
            onClick={() => {
              onClose()
              navigate('/dashboard')
            }}
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <Home size={20} strokeWidth={2} />
            <span className="text-sm">Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose()
              navigate('/pengajuan-yudisium')
            }}
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <FileText size={20} strokeWidth={1.8} />
            <span className="text-sm">Pengajuan Yudisium</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose()
              navigate('/berita-acara')
            }}
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <ShieldCheck size={20} strokeWidth={1.8} />
            <span className="text-sm">Berita Acara</span>
          </button>

          <button
            type="button"
            className="flex h-[43px] w-full items-center gap-4 rounded-xl bg-[#2D628F] px-4 text-left shadow-sm text-white"
          >
            <BookOpen size={20} strokeWidth={2} className="text-[#FFD32A]" />
            <span className="text-sm font-semibold">Panduan &amp; Dokumen</span>
          </button>
        </nav>
      </aside>
    </>
  )
}

function Header({ onOpenSidebar, user }) {
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)

  const displayName = user?.nama || user?.name || 'Mahasiswa'
  const email = user?.email || '-'
  const savedPhoto =
    localStorage.getItem(`profile_photo_${email}`) ||
    user?.avatar ||
    user?.photo ||
    user?.foto ||
    null

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      clearUser()
    }
    setProfileOpen(false)
    navigate('/')
  }

  const DefaultAvatarIcon = () => (
    <div className="relative h-full w-full rounded-full bg-[#c7cbd1] flex items-center justify-center overflow-hidden">
      <div className="absolute top-[22%] h-[36%] w-[36%] rounded-full bg-white" />
      <div className="absolute bottom-[-10%] h-[50%] w-[75%] rounded-full bg-white" />
    </div>
  )

  return (
    <header className="fixed left-0 lg:left-[272px] right-0 top-0 z-30 flex h-[88px] items-center justify-between border-b border-gray-100 bg-white px-4 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-xl p-2 text-[#172f55] hover:bg-gray-100 transition lg:hidden"
          aria-label="Buka Menu"
        >
          <Menu size={24} />
        </button>
        <div>
          <h1 className="text-xl lg:text-[28px] font-bold leading-tight text-gray-950">Panduan &amp; Dokumen</h1>
          <p className="hidden sm:block mt-0.5 text-xs lg:text-sm text-gray-500">
            Sistem Informasi Yudisium Terpadu DTEDI SV UGM
          </p>
        </div>
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setProfileOpen((open) => !open)}
          className="flex items-center gap-2.5 rounded-full py-1 px-1.5 hover:bg-gray-50 transition"
        >
          {savedPhoto ? (
            <img src={savedPhoto} alt="" className="h-9 w-9 lg:h-10 lg:w-10 rounded-full object-cover" />
          ) : (
            <div className="h-9 w-9 lg:h-10 lg:w-10 shrink-0">
              <DefaultAvatarIcon />
            </div>
          )}

          <span className="hidden sm:inline-block text-xs lg:text-[15px] font-bold text-gray-900 tracking-tight">
            {displayName}
          </span>
        </button>

        {profileOpen && (
          <div className="absolute right-0 top-[58px] w-[300px] sm:w-[380px] overflow-hidden rounded-[24px] border border-gray-200/80 bg-white shadow-xl z-50 p-5 sm:p-6">
            <div className="border-b border-gray-100 pb-4">
              <p className="text-xs font-semibold text-gray-400 text-left">{email}</p>
            </div>

            <div className="flex flex-col items-center py-5">
              <div className="relative flex items-center justify-center">
                <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-full border-[5px] border-[#e8edf5] bg-[#c7cbd1] flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                  {savedPhoto ? (
                    <img src={savedPhoto} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <DefaultAvatarIcon />
                  )}
                </div>
                <span className="absolute bottom-0.5 right-0.5 h-4 w-4 sm:h-5 sm:w-5 rounded-full border-[2.5px] border-white bg-[#5dbb67]" />
              </div>

              <p className="mt-4 text-base sm:text-[18px] font-bold text-gray-900 text-center tracking-tight">
                {displayName}
              </p>
            </div>

            <div className="border-t border-gray-100 pt-3 space-y-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setProfileOpen(false)
                  navigate('/profile')
                }}
                className="flex w-full items-center gap-4 rounded-xl p-2.5 text-left hover:bg-gray-50 transition"
              >
                <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-[#eef4ff] text-[#163b6c]">
                  <UserRound size={18} />
                </span>
                <div>
                  <span className="block text-xs sm:text-sm font-bold text-gray-900">Profil Saya</span>
                  <span className="text-[10px] sm:text-xs text-gray-400">Ubah nama dan foto profil</span>
                </div>
              </button>

              <div className="border-t border-gray-100 my-1" />

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-4 rounded-xl p-2.5 text-left hover:bg-red-50/60 transition"
              >
                <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fde8e7] text-[#d9362b]">
                  <LogOut size={18} />
                </span>
                <div>
                  <span className="block text-xs sm:text-sm font-bold text-[#d9362b]">Keluar / Logout</span>
                  <span className="text-[10px] sm:text-xs text-red-400">Akhiri sesi akun di perangkat ini</span>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

export default function PanduanDokumenPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [zoom, setZoom] = useState(100)
  // Data akun terbaru dari GET /me (token session, via useCurrentUser)
  const user = useCurrentUser()
  const viewerRef = useRef(null)
  const pdfUrl = usePanduanPdf('panduan_pengajuan')

  const zoomOut = () => setZoom((z) => Math.max(50, z - 10))
  const zoomIn = () => setZoom((z) => Math.min(200, z + 10))

  const handleFullscreen = () => {
    if (viewerRef.current?.requestFullscreen) {
      viewerRef.current.requestFullscreen()
    }
  }

  const handleUnduh = async (kategori) => {
    try {
      if (!(await unduhPanduan(kategori))) alert('Dokumen belum tersedia.')
    } catch (err) {
      alert(errorMessage(err, 'Gagal mengunduh dokumen.'))
    }
  }

  const handlePrint = () => {
    if (pdfUrl) {
      window.open(pdfUrl, '_blank')
      return
    }
    const printWindow = window.open('', '_blank')
    if (!printWindow) return
    printWindow.document.write(`
      <html>
        <head><title>Cetak - Persyaratan Pengajuan Yudisium DTEDI</title></head>
        <body style="margin:0">
          <img src="${persyaratanImage}" style="width:100%" onload="window.print(); window.close();" />
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  return (
    <div className="min-h-screen bg-[#EEF3F8] text-[#111827]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onOpenSidebar={() => setSidebarOpen(true)} user={user} />

      <main className="ml-0 lg:ml-[272px] pt-[88px]">
        <div className="mx-auto max-w-[1090px] px-4 sm:px-7 py-6 sm:py-8">
          <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between border-b border-gray-200 px-4 sm:px-6 py-4 gap-2">
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-[#1f3d6d]" />
                <h3 className="font-semibold text-gray-900 text-xs sm:text-base">
                  Persyaratan Pengajuan Yudisium DTEDI
                </h3>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-1 py-1 shadow-2xs">
                <button
                  type="button"
                  onClick={zoomOut}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 transition"
                  title="Perkecil"
                >
                  <ZoomOut size={16} />
                </button>
                <span className="w-10 sm:w-12 text-center text-xs font-medium text-gray-600">{zoom}%</span>
                <button
                  type="button"
                  onClick={zoomIn}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 transition"
                  title="Perbesar"
                >
                  <ZoomIn size={16} />
                </button>
                <span className="mx-1 h-5 w-px bg-gray-200" />
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 transition"
                  title="Cetak"
                >
                  <Printer size={16} />
                </button>
                <button
                  type="button"
                  onClick={handleFullscreen}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 transition"
                  title="Layar penuh"
                >
                  <Maximize size={16} />
                </button>
              </div>
            </div>

            <div ref={viewerRef} className="overflow-auto bg-[#eef1f6] p-4 sm:p-6 min-h-[350px]">
              {pdfUrl ? (
                <iframe
                  src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`}
                  title="Persyaratan Pengajuan Yudisium DTEDI"
                  style={{ width: `${zoom}%` }}
                  className="mx-auto block h-[75vh] max-w-none rounded-lg border-0 bg-white shadow-sm"
                />
              ) : (
                <img
                  src={persyaratanImage}
                  alt="Persyaratan Pengajuan Yudisium DTEDI"
                  style={{ width: `${zoom}%` }}
                  className="mx-auto max-w-none rounded-lg bg-white shadow-sm transition-[width]"
                />
              )}
            </div>
          </section>

          {/* SECTION TEMPLATE DOKUMEN */}
          <section className="mt-6 overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="bg-[#f2f5fb] px-5 sm:px-8 py-4 sm:py-5 border-b border-[#e2e8f0]">
              <h3 className="text-lg sm:text-xl font-bold text-[#142642]">
                Template Dokumen
              </h3>
            </div>

            <div className="p-5 sm:p-8">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {templates.map((tpl) => (
                  <div key={tpl.id} className="flex flex-col justify-between rounded-2xl bg-[#eef3fb] p-5 sm:p-6 shadow-2xs">
                    <div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#dbe1ec] text-[#142642]">
                        <FileText size={22} />
                      </div>

                      <h4 className="mt-4 text-base font-bold leading-snug text-gray-900">{tpl.title}</h4>
                      <p className="mt-3 text-xs sm:text-sm leading-relaxed text-gray-500">{tpl.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUnduh(tpl.kategori)}
                      className="mt-6 flex h-11 items-center justify-center gap-2 w-full sm:w-auto self-end rounded-xl border border-gray-200 bg-white px-5 text-xs sm:text-sm font-semibold text-gray-800 shadow-xs transition hover:bg-gray-50"
                    >
                      <Download size={16} />
                      Unduh Dokumen
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}