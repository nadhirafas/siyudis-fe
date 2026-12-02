import { useState, Fragment } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Home,
  FileText,
  ShieldCheck,
  BookOpen,
  UserRound,
  ChevronDown,
  LogOut,
  Eye,
  FileUp,
  Megaphone,
  AlertTriangle,
  MinusCircle,
  CalendarClock,
  BadgeCheck,
  Gavel,
  Info,
  Lock,
  Send,
  ArrowLeft,
  Menu,
  X,
  Loader2,
} from 'lucide-react'

import { clearUser, logout } from '../../services/auth'
import { formatBytes, isWhatsappField } from '../../services/mahasiswaStatus'
import useYudisiumForm from '../../hooks/useYudisiumForm'
import ugmLogo from '../../assets/ugm-logo.png'

function renderDescription(description) {
  if (typeof description !== 'string') return description
  return linkifyText(description)
}

function linkifyText(text) {
  const urlRegex = /(https?:\/\/[^\s]+)/g
  return text.split(urlRegex).map((part, i) => {
    if (!urlRegex.test(part)) return part
    const trailingMatch = part.match(/[),.]+$/)
    const trailing = trailingMatch ? trailingMatch[0] : ''
    const cleanUrl = trailing ? part.slice(0, -trailing.length) : part
    return (
      <Fragment key={i}>
        <a
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#1f3d6d] underline hover:text-[#0f2038]"
        >
          {cleanUrl}
        </a>
        {trailing}
      </Fragment>
    )
  })
}

function Sidebar({ isOpen, onClose }) {
  const navigate = useNavigate()

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-50 h-screen w-[272px] bg-[#063E73] text-white transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {isOpen && (
          <button
            type="button"
            onClick={onClose}
            className="absolute -right-12 top-5 flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md hover:bg-white/30 transition lg:hidden shadow-lg border border-white/20"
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
            onClick={() => { onClose(); navigate('/dashboard') }}
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <Home size={20} strokeWidth={2} />
            <span className="text-sm">Dashboard</span>
          </button>

          <button
            type="button"
            className="flex h-[43px] w-full items-center gap-4 rounded-xl bg-[#2D628F] px-4 text-left shadow-sm"
          >
            <FileText size={20} strokeWidth={2} className="text-[#FFD32A]" />
            <span className="text-sm font-semibold">Pengajuan Yudisium</span>
          </button>

          <button
            type="button"
            onClick={() => { onClose(); navigate('/berita-acara') }}
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <ShieldCheck size={20} strokeWidth={1.8} />
            <span className="text-sm">Berita Acara</span>
          </button>

          <button
            type="button"
            onClick={() => { onClose(); navigate('/panduan') }}
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <BookOpen size={20} strokeWidth={1.8} />
            <span className="text-sm">Panduan &amp; Dokumen</span>
          </button>
        </nav>
      </aside>
    </>
  )
}

function Header({ onOpenSidebar, user, isViewOnly }) {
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
          <h1 className="text-xl lg:text-[28px] font-bold leading-tight text-gray-950">
            {isViewOnly ? 'Detail Pengajuan Yudisium' : 'Pengajuan Yudisium'}
          </h1>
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
              <p className="text-xs font-semibold text-gray-400 text-left">
                {email}
              </p>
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

function DocumentCard({ document, file, error, disabled, readOnly, onFileChange, onErrorChange }) {
  const validateFile = (selectedFile) => {
    if (!selectedFile) return

    const extension = `.${selectedFile.name.split('.').pop().toLowerCase()}`
    const acceptedExtensions = document.accept.split(',').map((item) => item.trim())

    if (!acceptedExtensions.includes(extension)) {
      onErrorChange(document.id, `Format berkas tidak sesuai. Berkas harus berupa ${document.type}.`)
      onFileChange(document.id, null)
      return
    }

    if (selectedFile.size > 5 * 1024 * 1024) {
      onErrorChange(document.id, 'Ukuran berkas terlalu besar. Maksimal ukuran berkas adalah 5 MB.')
      onFileChange(document.id, null)
      return
    }

    onErrorChange(document.id, '')
    onFileChange(document.id, selectedFile)
  }

  if (disabled) {
    return (
      <div className="flex min-h-[322px] flex-col rounded-2xl border border-[#dbe1ef] bg-[#f0f3fc] p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#dce6fb] text-sm font-semibold text-[#8a6b00]">
            {String(document.no ?? document.id).padStart(2, '0')}
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold leading-5 text-gray-900">{document.title}</h3>
            <span className="mt-1 inline-block rounded-full bg-[#f3e6ae] px-2 py-0.5 text-[10px] font-semibold text-[#8a6b00]">
              Khusus mahasiswa Alih Program
            </span>
          </div>
        </div>

        <p className="mt-4 whitespace-pre-line text-sm leading-6 text-gray-600">
          {renderDescription(document.description)}
        </p>

        <div className="mt-auto flex items-center gap-2 rounded-lg border border-dashed border-[#cfd7e6] bg-white/50 px-3 py-2.5 text-xs text-[#66738a]">
          <MinusCircle size={19} className="shrink-0 text-[#9aa8bd]" />
          <div>
            <p>Tidak Berlaku (Mahasiswa Jalur Reguler)</p>
            <p className="mt-0.5 text-[10px] text-[#9aa8bd]">Bukan Mahasiswa Alih Program</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`flex min-h-[322px] flex-col rounded-2xl border p-5 ${
        error && !readOnly ? 'border-red-300 bg-[#fffafa]' : 'border-[#dbe1ef] bg-[#f0f3fc]'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${
            error && !readOnly ? 'bg-red-50 text-red-500' : 'bg-[#dce6fb] text-[#8a6b00]'
          }`}
        >
          {String(document.no ?? document.id).padStart(2, '0')}
        </div>

        <div className="min-w-0">
          <h3 className="font-semibold leading-5 text-gray-900">{document.title}</h3>
          <div className="mt-1 flex flex-wrap gap-1">
            {document.badge && (
              <span className="rounded-full bg-[#f3e6ae] px-2 py-0.5 text-[10px] font-semibold text-[#8a6b00]">
                {document.badge}
              </span>
            )}
            {document.optionalBadge && (
              <span className="rounded-full bg-[#f3e6ae] px-2 py-0.5 text-[10px] font-semibold text-[#8a6b00]">
                {document.optionalBadge}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 text-sm leading-6 text-gray-600">
        {renderDescription(document.description)}
      </div>

      <div className="mt-auto pt-4">
        {file ? (
          <>
            <div className="mb-2 rounded-lg border border-[#cfd7e6] bg-white px-3 py-2">
              <div className="flex items-center gap-2">
                <FileUp size={19} className="shrink-0 text-[#38a169]" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-gray-800">{file.name}</p>
                  <p className="text-[10px] text-gray-500">
                    {file.existing ? formatBytes(file.size) || 'Berkas tersimpan' : `${(file.size / 1024 / 1024).toFixed(1)} MB`}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              {!readOnly && (
                <label className="flex h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#b52f26] text-xs font-semibold text-white hover:bg-[#9f2921]">
                  <FileUp size={14} className="shrink-0" />
                  Ganti
                  <input
                    type="file"
                    className="hidden"
                    accept={document.accept}
                    onChange={(event) => {
                      validateFile(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                </label>
              )}

              <button
                type="button"
                onClick={() => window.open(file.existing ? file.url : URL.createObjectURL(file), '_blank', 'noopener,noreferrer')}
                className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-[#cfd7e6] bg-white text-xs font-semibold text-[#173b6d] hover:bg-gray-50"
              >
                <Eye size={14} className="shrink-0" />
                Lihat
              </button>
            </div>
          </>
        ) : readOnly ? (
          <div className="flex h-9 w-full items-center justify-center rounded-lg border border-[#cfd7e6] bg-white/70 px-3 text-xs font-medium text-[#64748B]">
            Tidak Ada Berkas Diunggah
          </div>
        ) : (
          <>
            {error && (
              <p className="mb-2 flex items-start gap-1.5 text-xs font-medium leading-4 text-red-500">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                {error}
              </p>
            )}

            <label
              className={`flex h-9 w-full cursor-pointer items-center justify-center gap-3 rounded-lg border bg-white pl-4 text-xs font-semibold ${
                error ? 'border-red-400 text-red-500' : 'border-[#d7dce6] text-gray-700'
              }`}
            >
              <FileUp size={15} className="shrink-0" />
              <span>Pilih Berkas {document.type}</span>
              <span className="ml-auto pr-3 font-normal text-gray-400">Maks 5MB</span>
              <input
                type="file"
                className="hidden"
                accept={document.accept}
                onChange={(event) => {
                  validateFile(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
            </label>
          </>
        )}
      </div>
    </div>
  )
}

function TextField({ label, value, onChange, placeholder, error, onBlur, disabled }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold">{label}</label>
      <input
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        disabled={disabled}
        placeholder={placeholder}
        className={`h-12 w-full rounded-xl border px-4 text-sm outline-none transition ${
          disabled
            ? 'bg-[#f8fafc] border-slate-200 text-slate-700 cursor-not-allowed'
            : error
              ? 'border-red-400'
              : 'border-gray-300 focus:border-[#1f3d6d]'
        }`}
      />
      {error && !disabled && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-500">
          <AlertTriangle size={12} className="shrink-0" />
          {error}
        </p>
      )}
    </div>
  )
}

function SelectField({ label, value, onChange, onBlur, error, placeholder, options, disabled }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold">{label}</label>
      <div className="relative">
        <select
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          disabled={disabled}
          className={`h-12 w-full appearance-none rounded-xl border px-4 pr-11 text-sm outline-none transition ${
            disabled
              ? 'bg-[#f8fafc] border-slate-200 text-slate-700 cursor-not-allowed'
              : error
                ? 'border-red-400 text-gray-700'
                : 'border-gray-300 text-gray-700 focus:border-[#1f3d6d]'
          }`}
        >
          <option value="">{placeholder}</option>
          {options.map((opt) =>
            typeof opt === 'string' ? (
              <option key={opt}>{opt}</option>
            ) : (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            )
          )}
        </select>
        <ChevronDown
          size={18}
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500"
        />
      </div>
      {error && !disabled && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-500">
          <AlertTriangle size={12} className="shrink-0" />
          {error}
        </p>
      )}
    </div>
  )
}

export default function FormEditPengajuanPage() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const isViewOnly = pathname.endsWith('/view')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const {
    user,
    loading,
    loadError,
    pengajuan,
    editBlocked,
    profile,
    setProfileField,
    changeProdi,
    changingProdi,
    prodiOptions,
    textFields,
    documents,
    values,
    setValue,
    files,
    setFile,
    fileErrors,
    setFileError,
    integrityChecked,
    setIntegrityChecked,
    markTouched,
    fieldError,
    canSubmit,
    footerState,
    submitting,
    submitError,
    submit,
  } = useYudisiumForm('edit')

  const isReadOnly = isViewOnly || Boolean(editBlocked)

  return (
    <div className="min-h-screen bg-[#EEF3F8] text-[#111827]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onOpenSidebar={() => setSidebarOpen(true)} user={user} isViewOnly={isViewOnly} />

      <main className="ml-0 lg:ml-[272px] pt-[88px]">
        <div className="mx-auto max-w-[1090px] px-4 sm:px-7 py-6 sm:py-8 space-y-6">
          
          {/* ========================================================= */}
          {/* SECTION HEADER FORMULIR & BANNER STATUS                   */}
          {/* ========================================================= */}
          <section className="space-y-4">
            <div className="rounded-2xl bg-white p-5 sm:p-8 shadow-sm">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-950">
                {isViewOnly ? 'Detail Berkas & Data Pengajuan Yudisium' : 'Formulir Pengajuan Yudisium'}
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-gray-500">
                {isViewOnly
                  ? 'Tinjau kembali identitas diri, data akademik, serta berkas persyaratan yang telah Anda ajukan'
                  : 'Lengkapi identitas diri, data akademik, dan dokumen-dokumen yang dibutuhkan untuk melakukan pengajuan yudisium'}
              </p>
            </div>

            {isViewOnly ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-2xl border border-[#bfdbfe] bg-[#eff6ff] p-5 shadow-xs">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#dbeaff] text-[#1d4ed8]">
                  <Eye size={20} />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-gray-900">
                    Mode Hanya Lihat (Read-Only)
                  </h4>
                  <p className="mt-0.5 text-xs sm:text-sm text-gray-600 leading-relaxed">
                    Data dan dokumen di bawah ini merupakan salinan pengajuan yudisium Anda yang tersimpan di sistem.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-start gap-4 rounded-2xl border border-[#fef08a] bg-[#fffdf0] p-5 sm:p-6 shadow-xs">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#78350f] text-white">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-gray-900">
                    {editBlocked
                      ? 'Pengajuan Sudah Diproses dan Tidak Dapat Diubah'
                      : 'Perbarui Pengajuan Yudisium Anda'}
                  </h4>
                  <div className="mt-1 text-xs sm:text-sm text-gray-700 leading-relaxed">
                    <p className="font-normal text-gray-600">
                      {editBlocked
                        ? 'Staf akademik sudah mulai memproses pengajuan Anda, sehingga data dan berkas tidak bisa diubah lagi.'
                        : 'Perubahan hanya dapat disimpan selama staf akademik belum mulai memproses pengajuan Anda.'}
                    </p>
                    {pengajuan?.catatan && (
                      <p className="mt-0.5 font-normal text-gray-600">{pengajuan.catatan}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {loadError && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}
          {loading && (
            <div className="flex items-center gap-2 rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">
              <Loader2 size={16} className="animate-spin" />
              Memuat data pengajuan...
            </div>
          )}

          {/* ========================================================= */}
          {/* SECTION KETENTUAN, ALUR & HARDCOPY                        */}
          {/* ========================================================= */}
          <section className="rounded-2xl bg-white p-5 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-start gap-4 border-b border-[#dce3ee] pb-5">
              <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff2ca] text-[#8a6b00]">
                <Megaphone size={20} className="sm:w-[22px] sm:h-[22px]" />
              </div>
              <div>
                <h3 className="font-bold text-[#172f55] text-sm sm:text-base">
                  Ketentuan Pengajuan &amp; Penyerahan Berkas Yudisium
                </h3>
                <p className="text-xs sm:text-sm text-gray-500">
                  Perhatikan alur pelaksanaan yudisium serta kewajiban penyerahan berkas cetak
                  (hardcopy) ke Bagian Akademik
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-base sm:text-lg font-bold text-gray-900">Alur &amp; Prosedur Yudisium</h3>

              <div className="mt-4 px-0 sm:px-4 lg:px-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      icon: <BookOpen size={18} className="text-[#855b14]" />,
                      title: 'Persyaratan & Dokumen',
                      text: 'Persyaratan lengkap serta berkas template resmi dapat diakses dan diunduh melalui menu Panduan & Dokumen.',
                      link: true,
                    },
                    {
                      icon: <CalendarClock size={18} className="text-[#855b14]" />,
                      title: 'Sidang Pleno Yudisium',
                      text: 'Penetapan kelulusan dilaksanakan melalui Rapat Pengurus Departemen sesuai jadwal kalender akademik DTEDI.',
                    },
                    {
                      icon: <BadgeCheck size={18} className="text-[#855b14]" />,
                      title: 'Penerbitan Berita Acara',
                      text: 'Dokumen Berita Acara resmi bertanda tangan elektronik dapat diunduh pada menu Berita Acara setelah seluruh verifikasi tuntas disahkan.',
                    },
                  ].map((item) => (
                    <div key={item.title} className="rounded-2xl border border-slate-100 bg-[#f0f3fc] p-4 sm:p-5 shadow-xs">
                      <div className="flex items-center gap-2">
                        {item.icon}
                        <h4 className="font-bold text-[#1f3d6d] text-sm">{item.title}</h4>
                      </div>
                      <p className="mt-3 text-xs leading-6 text-gray-600">{item.text}</p>
                      {item.link && (
                        <button
                          type="button"
                          onClick={() => navigate('/panduan')}
                          className="mt-3 text-xs font-bold text-[#172f55] hover:underline flex items-center gap-1"
                        >
                          <span>Lihat Panduan &amp; Dokumen</span>
                          <span>→</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2">
              <h3 className="text-base sm:text-lg font-bold text-gray-900">
                Kewajiban Penyerahan Berkas Fisik (Hardcopy)
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-gray-500">
                Selain mengunggah berkas digital pada sistem, mahasiswa wajib menyerahkan 4 berkas
                fisik cetak secara langsung ke Bagian Akademik
              </p>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  [
                    'Pasfoto 4×6 Latar Belakang Biru (1 Lembar)',
                    'Kemeja putih dan jas/blazer hitam resmi (bukan jas almamater), latar belakang biru tua, cetak foto studio berkualitas tajam (bukan foto ponsel atau hasil scan).',
                  ],
                  [
                    'Sertifikat Kemampuan Bahasa Inggris',
                    'Sertifikat asli atau legalisir. Wajib melampirkan sertifikat pendamping resmi apabila skor belum memenuhi batas standar minimal yudisium.',
                  ],
                  [
                    'Formulir Checklist Judul TA / Proyek Akhir',
                    'Lembar cetak checklist judul TA/Proyek Akhir yang telah disetujui dan ditandatangani asli oleh Dosen Pembimbing TA.',
                  ],
                  [
                    'Lembar Pengesahan Asli TA / Proyek Akhir',
                    'Lembar pengesahan asli (1 eksemplar) bertandatangan basah dan berstempel lengkap dari tim dosen penguji, dosen pembimbing, serta Ketua Departemen.',
                  ],
                ].map(([title, text], index) => (
                  <div key={title} className="rounded-2xl border border-[#e5d7c5] bg-[#f0f3fc] p-4 sm:p-5">
                    <div className="flex gap-3 sm:gap-4 items-start">
                      <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#e2eaf7] text-xs font-bold text-[#a3783e]">
                        {String(index + 1).padStart(2, '0')}
                      </div>
                      <div>
                        <h4 className="font-bold text-[#142f57] text-xs sm:text-sm">{title}</h4>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{text}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ========================================================= */}
          {/* SECTION IDENTITAS DIRI                                    */}
          {/* ========================================================= */}
          <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="border-b border-gray-200 bg-[#f7f8fc] px-5 sm:px-8 py-5 sm:py-6">
              <h2 className="text-xl sm:text-2xl font-bold text-[#172f55]">
                {isReadOnly ? 'Identitas Diri • Hanya Lihat' : 'Identitas Diri'}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5 sm:p-8">
              <TextField
                label="1. Nama Lengkap (Sesuai KTP/Ijazah/Akta)"
                value={profile.name}
                disabled={isReadOnly}
                onChange={(e) => setProfileField('name', e.target.value)}
                onBlur={() => markTouched('name')}
                placeholder="Masukkan nama lengkap sesuai KTP/Ijazah/Akta"
                error={fieldError.name}
              />
              <TextField
                label="2. Nomor Induk Mahasiswa (NIM)"
                value={profile.nim}
                disabled={isReadOnly}
                onChange={(e) => setProfileField('nim', e.target.value)}
                onBlur={() => markTouched('nim')}
                placeholder="Contoh: 21/478812/SV/18301"
                error={fieldError.nim}
              />
              <SelectField
                label="3. Program Studi"
                value={profile.prodiId}
                disabled={isReadOnly || changingProdi}
                onChange={(e) => changeProdi(e.target.value)}
                onBlur={() => markTouched('prodi')}
                error={fieldError.prodi}
                placeholder="Pilih Program Studi"
                options={prodiOptions}
              />

              {changingProdi && !isReadOnly && (
                <p className="md:col-span-2 flex items-center gap-2 text-xs text-gray-500">
                  <Loader2 size={14} className="animate-spin" /> Menyesuaikan form dengan program studi...
                </p>
              )}
              {textFields.map((field, idx) => {
                const key = `f_${field.id}`
                const label = `${idx + 4}. ${field.name}${field.required ? '' : ' (Opsional)'}`

                if (isWhatsappField(field)) {
                  return (
                    <div key={field.id}>
                      <label className="mb-2 block text-sm font-semibold">{label}</label>
                      <div
                        className={`flex overflow-hidden rounded-xl border ${
                          isReadOnly
                            ? 'border-slate-200 bg-[#f8fafc]'
                            : fieldError[key]
                              ? 'border-red-400'
                              : 'border-gray-300'
                        }`}
                      >
                        <span className={`flex items-center px-4 text-sm ${isReadOnly ? 'bg-slate-200/70 text-slate-600' : 'bg-[#dce6fb] text-[#1f3d6d]'}`}>
                          +62
                        </span>
                        <input
                          value={values[field.id] ?? ''}
                          disabled={isReadOnly}
                          onChange={(e) => setValue(field.id, e.target.value.replace(/\D/g, ''))}
                          onBlur={() => markTouched(key)}
                          placeholder="Contoh: 81234567890"
                          className="h-12 flex-1 px-4 text-sm outline-none bg-transparent text-slate-700 disabled:cursor-not-allowed"
                        />
                      </div>
                      {fieldError[key] && !isReadOnly && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-500">
                          <AlertTriangle size={12} className="shrink-0" /> {fieldError[key]}
                        </p>
                      )}
                    </div>
                  )
                }

                return (
                  <TextField
                    key={field.id}
                    label={label}
                    value={values[field.id] ?? ''}
                    disabled={isReadOnly}
                    onChange={(e) => setValue(field.id, e.target.value)}
                    onBlur={() => markTouched(key)}
                    placeholder={field.description || `Masukkan ${field.name}`}
                    error={fieldError[key]}
                  />
                )
              })}
            </div>
          </section>

          {/* ========================================================= */}
          {/* SECTION DOKUMEN PERSYARATAN                               */}
          {/* ========================================================= */}
          <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="border-b border-gray-200 bg-[#f7f8fc] px-5 sm:px-8 py-5 sm:py-6">
              <h2 className="text-xl sm:text-2xl font-bold text-[#172f55]">
                {isReadOnly ? 'Dokumen Persyaratan • Hanya Lihat' : 'Dokumen Persyaratan'}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 sm:p-6">
              {loading && (
                <p className="col-span-full flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 size={16} className="animate-spin" /> Memuat dokumen persyaratan...
                </p>
              )}
              {!loading && documents.length === 0 && (
                <p className="col-span-full text-sm text-gray-500">Belum ada dokumen persyaratan pada form ini.</p>
              )}
              {documents.map((document) => (
                <DocumentCard
                  key={document.id}
                  document={document}
                  file={files[document.id]}
                  error={fileErrors[document.id]}
                  disabled={Boolean(document.disabled)}
                  readOnly={isReadOnly}
                  onFileChange={setFile}
                  onErrorChange={setFileError}
                />
              ))}
            </div>
          </section>

          {/* ========================================================= */}
          {/* SECTION PAKTA INTEGRITAS                                  */}
          {/* ========================================================= */}
          <section className="rounded-2xl bg-white p-5 sm:p-7 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff2ca] text-[#8a6b00]">
                <Gavel size={20} />
              </div>
              <h2 className="font-bold text-[#172f55] text-base sm:text-lg">Pakta Integritas Mahasiswa Yudisium DTEDI</h2>
            </div>

            <label
              className={`mt-4 flex gap-3 rounded-2xl border p-4 sm:p-5 ${
                isReadOnly
                  ? 'border-slate-100 bg-[#f8fafc] cursor-not-allowed'
                  : 'border-[#dbe1ef] bg-[#f0f3fc] cursor-pointer'
              }`}
            >
              <input
                type="checkbox"
                checked={isReadOnly ? true : integrityChecked}
                disabled={isReadOnly}
                onChange={(e) => setIntegrityChecked(e.target.checked)}
                className="mt-1 h-4 w-4 rounded-md accent-[#1f3d6d] disabled:opacity-60"
              />
              <span className={`text-xs sm:text-sm leading-6 ${isReadOnly ? 'text-slate-500' : 'text-gray-700'}`}>
                Saya menyatakan dengan sadar bahwa seluruh berkas dan data akademik yang diunggah
                adalah{' '}
                <strong>benar, absah, dan sesuai dengan ketentuan DTEDI SV UGM.</strong> Saya
                memahami bahwa setelah diajukan, berkas akan langsung masuk ke tahap Verifikasi
                Akademik DTEDI dan{' '}
                <span className="font-semibold text-red-500">
                  tidak dapat diubah atau ditarik kembali secara sepihak
                </span>{' '}
                tanpa persetujuan Akademik.
              </span>
            </label>
          </section>

          {/* ========================================================= */}
          {submitError && !isReadOnly && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* SECTION FOOTER SUBMIT / KEMBALI                           */}
          {/* ========================================================= */}
          <section className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white px-5 sm:px-7 py-5">
            {isViewOnly ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-[#173b6d]">
                    <Info size={18} strokeWidth={2.2} />
                  </div>
                  <p className="text-xs sm:text-sm text-gray-600">
                    Anda sedang melihat salinan pengajuan yudisium dalam mode hanya baca.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/pengajuan-yudisium/tracking')}
                  className="flex h-12 w-full sm:w-auto min-w-[220px] items-center justify-center gap-2.5 rounded-xl bg-[#142f57] px-7 text-sm font-semibold text-white hover:bg-[#102647] cursor-pointer shadow-sm transition"
                >
                  <ArrowLeft size={17} className="shrink-0" />
                  <span>Kembali ke Pelacakan</span>
                </button>
              </>
            ) : editBlocked ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e2e8f0] text-[#475569]">
                    <Lock size={17} strokeWidth={2.2} />
                  </div>
                  <p className="text-xs sm:text-sm text-gray-600">
                    Pengajuan sudah diproses oleh akademik dan tidak dapat diubah lagi.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/pengajuan-yudisium/tracking')}
                  className="flex h-12 w-full sm:w-auto min-w-[220px] items-center justify-center gap-2.5 rounded-xl bg-[#142f57] px-7 text-sm font-semibold text-white hover:bg-[#102647] cursor-pointer shadow-sm transition"
                >
                  <ArrowLeft size={17} className="shrink-0" />
                  <span>Kembali ke Pelacakan</span>
                </button>
              </>
            ) : (
              <>
                <div className="flex max-w-[620px] items-center gap-3.5">
                  {footerState === 'error' ? (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f7ece9] text-[#a04638]">
                      <AlertTriangle size={18} strokeWidth={2.2} />
                    </div>
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fff2ca] text-[#8a6b00]">
                      <Info size={18} strokeWidth={2.2} />
                    </div>
                  )}

                  <p
                    className={`text-xs sm:text-sm leading-relaxed ${
                      footerState === 'error' ? 'font-semibold text-[#9e3a2b]' : 'font text-gray-600'
                    }`}
                  >
                    {footerState === 'error'
                      ? 'Lengkapi semua field dan dokumen yang ditandatai merah sebelum mengirimkan permohonan yudisium.'
                      : 'Pastikan Anda telah memeriksa kesesuaian berkas sebelum mengirimkan permohonan yudisium.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!canSubmit}
                  onClick={submit}
                  className={`flex h-12 w-full sm:w-auto min-w-[260px] items-center justify-center gap-2.5 rounded-xl px-7 text-sm font-semibold transition ${
                    canSubmit
                      ? 'bg-[#142f57] text-white hover:bg-[#102647] cursor-pointer shadow-sm'
                      : 'bg-[#8592a3] text-white cursor-not-allowed'
                  }`}
                >
                  <span>{submitting ? 'Menyimpan perubahan...' : 'Kirim Perbaikan Yudisium'}</span>
                  <Send size={17} className="rotate-45 shrink-0" />
                </button>
              </>
            )}
          </section>

        </div>
      </main>
    </div>
  )
}