import { useState, useEffect, useRef, Fragment } from 'react'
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
  CheckCircle2,
  Gavel,
  Clock,
  Info,
  Lock,
  Send,
  ArrowLeft,
  Menu,
  X,
  Loader2,
} from 'lucide-react'

import { fileUrl, openProtectedDocument } from '../../services/api'
import { clearUser, logout } from '../../services/auth'
import { formatDate } from '../../services/normalize'
import {
  formatBytes,
  getSuspensionInfo,
  isDuplicateIdentityField,
  isSelectLikeField,
  isWhatsappField,
  resolveDocumentBadges,
  resolveFieldOptions,
  trackingState,
} from '../../services/mahasiswaStatus'
import useYudisiumForm from '../../hooks/useYudisiumForm'
import ugmLogo from '../../assets/ugm-logo.png'

const URL_SPLIT_REGEX = /(https?:\/\/[^\s]+)/g
const URL_CHECK_REGEX = /^https?:\/\/[^\s]+$/i

function parseMaxFileBytes(maxFileSize) {
  const match = String(maxFileSize || '5 MB').match(/(\d+(?:\.\d+)?)/)
  const mb = match ? parseFloat(match[1]) : 5
  return (Number.isFinite(mb) && mb > 0 ? mb : 5) * 1024 * 1024
}

function linkifyText(text) {
  return text.split(URL_SPLIT_REGEX).map((part, i) => {
    if (!URL_CHECK_REGEX.test(part)) return part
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

function renderDescription(description) {
  if (!description) return null
  if (typeof description !== 'string') return description

  const lines = description
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  if (lines.length === 0) return null

  return (
    <div className="space-y-1 text-xs leading-5 text-slate-600">
      {lines.map((line, i) => {
        const isBullet = line.startsWith('•') || line.startsWith('-')
        const cleanLine = isBullet ? line.replace(/^[•-]\s*/, '') : line
        const boldMatch = cleanLine.match(
          /^(Angkatan\s+\d{4}\s*&\s*(?:sebelumnya|seterusnya)\s*:|Ketentuan\s*:)(.*)$/i
        )

        if (isBullet) {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-0.5">
              <span className="mt-[1px] select-none text-slate-600">•</span>
              <span>{linkifyText(cleanLine)}</span>
            </div>
          )
        }

        if (boldMatch) {
          return (
            <p key={i}>
              <strong className="font-semibold text-slate-800">{boldMatch[1]}</strong>
              {linkifyText(boldMatch[2])}
            </p>
          )
        }

        return <p key={i}>{linkifyText(cleanLine)}</p>
      })}
    </div>
  )
}

function getBadgeStyleClass(badgeText) {
  const text = String(badgeText || '').trim().toLowerCase()
  const isOptional = text.includes('opsional') || text.includes('optional')
  if (isOptional) {
    return 'bg-[#E2E8F0] text-[#475569]'
  }
  return 'bg-[#f3e6ae] text-[#8a6b00]'
}

function resolveDocumentPreviewUrl(file) {
  if (!file) return ''
  if (file instanceof File) {
    return URL.createObjectURL(file)
  }
  const rawCandidate = file.url || file.file_url || file.path || file.value || ''
  const str = String(rawCandidate).trim()
  if (!str) return ''
  if (/^(https?:\/\/|blob:|data:)/i.test(str)) {
    return str
  }
  return fileUrl(str)
}

function DefaultAvatarIcon() {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#c7cbd1]">
      <div className="absolute top-[22%] h-[36%] w-[36%] rounded-full bg-white" />
      <div className="absolute bottom-[-10%] h-[50%] w-[75%] rounded-full bg-white" />
    </div>
  )
}

function Sidebar({ isOpen, onClose }) {
  const navigate = useNavigate()

  return (
    <>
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
        {isOpen && (
          <button
            type="button"
            onClick={onClose}
            className="absolute -right-12 top-5 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/20 text-white shadow-lg backdrop-blur-md transition hover:bg-white/30 lg:hidden"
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
            className="flex h-[43px] w-full items-center gap-4 rounded-xl bg-[#2D628F] px-4 text-left shadow-sm"
          >
            <FileText size={20} strokeWidth={2} className="text-[#FFD32A]" />
            <span className="text-sm font-semibold">Pengajuan Yudisium</span>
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
            onClick={() => {
              onClose()
              navigate('/panduan')
            }}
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

function Header({ onOpenSidebar, user, isViewOnly, isFormOpen }) {
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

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

  return (
    <header className="fixed left-0 right-0 top-0 z-30 flex h-[88px] items-center justify-between border-b border-gray-100 bg-white px-4 lg:left-[272px] lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-xl p-2 text-[#172f55] transition hover:bg-gray-100 lg:hidden"
          aria-label="Buka Menu"
        >
          <Menu size={24} />
        </button>
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold leading-tight text-gray-950 lg:text-[28px]">
              {isViewOnly ? 'Detail Pengajuan Yudisium' : 'Pengajuan Yudisium'}
            </h1>
            {isFormOpen && (
              <span className="rounded-full bg-[#e6effd] px-3 py-1 text-xs font-semibold text-[#173b6d]">
                Formulir Terbuka
              </span>
            )}
          </div>
          <p className="mt-0.5 hidden text-xs text-gray-500 sm:block lg:text-sm">
            Sistem Informasi Yudisium Terpadu DTEDI SV UGM
          </p>
        </div>
      </div>

      <div ref={profileRef} className="relative">
        <button
          type="button"
          onClick={() => setProfileOpen((open) => !open)}
          className="flex items-center gap-2.5 rounded-full px-1.5 py-1 transition hover:bg-gray-50"
        >
          {savedPhoto ? (
            <img
              src={savedPhoto}
              alt=""
              className="h-9 w-9 rounded-full object-cover lg:h-10 lg:w-10"
            />
          ) : (
            <div className="h-9 w-9 shrink-0 lg:h-10 lg:w-10">
              <DefaultAvatarIcon />
            </div>
          )}

          <span className="hidden text-xs font-bold tracking-tight text-gray-900 sm:inline-block lg:text-[15px]">
            {displayName}
          </span>
        </button>

        {profileOpen && (
          <div className="shadow-xl z-50 absolute right-0 top-[58px] w-[300px] overflow-hidden rounded-[24px] border border-gray-200/80 bg-white p-5 sm:w-[380px] sm:p-6">
            <div className="border-b border-gray-100 pb-4">
              <p className="text-left text-xs font-semibold text-gray-400">{email}</p>
            </div>

            <div className="flex flex-col items-center py-5">
              <div className="relative flex items-center justify-center">
                <div className="shadow-xs flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-[5px] border-[#e8edf5] bg-[#c7cbd1] sm:h-24 sm:w-24">
                  {savedPhoto ? (
                    <img src={savedPhoto} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <DefaultAvatarIcon />
                  )}
                </div>
                <span className="absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full border-[2.5px] border-white bg-[#5dbb67] sm:h-5 sm:w-5" />
              </div>

              <p className="mt-4 text-center text-base font-bold tracking-tight text-gray-900 sm:text-[18px]">
                {displayName}
              </p>
            </div>

            <div className="space-y-1.5 border-t border-gray-100 pt-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setProfileOpen(false)
                  navigate('/profile')
                }}
                className="flex w-full items-center gap-4 rounded-xl p-2.5 text-left transition hover:bg-gray-50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#eef4ff] text-[#163b6c] sm:h-11 sm:w-11">
                  <UserRound size={18} />
                </span>
                <div>
                  <span className="block text-xs font-bold text-gray-900 sm:text-sm">
                    Profil Saya
                  </span>
                  <span className="text-[10px] text-gray-400 sm:text-xs">
                    Ubah nama dan foto profil
                  </span>
                </div>
              </button>

              <div className="my-1 border-t border-gray-100" />

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-4 rounded-xl p-2.5 text-left transition hover:bg-red-50/60"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#fde8e7] text-[#d9362b] sm:h-11 sm:w-11">
                  <LogOut size={18} />
                </span>
                <div>
                  <span className="block text-xs font-bold text-[#d9362b] sm:text-sm">
                    Keluar / Logout
                  </span>
                  <span className="text-[10px] text-red-400 sm:text-xs">
                    Akhiri sesi akun di perangkat ini
                  </span>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

function DocumentCard({
  document,
  file,
  error,
  disabled,
  readOnly,
  onFileChange,
  onErrorChange,
}) {
  const badges = resolveDocumentBadges(document)
  const rawDescription =
    document.description ?? document.field_desc ?? document.desc ?? document.keterangan ?? ''
  const hasDescription =
    typeof rawDescription === 'string' && rawDescription.trim().length > 0
  const acceptString = document.accept || '.pdf,.png'
  const displayType = document.type || 'PDF/PNG'
  const maxFileLabel = document.maxFileSize || '5 MB'
  const maxFileBytes = parseMaxFileBytes(maxFileLabel)
  const [openingPreview, setOpeningPreview] = useState(false)

  const validateFile = (selectedFile) => {
    if (!selectedFile) return

    const extension = `.${selectedFile.name.split('.').pop().toLowerCase()}`
    const acceptedExtensions = acceptString
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)

    if (acceptedExtensions.length > 0 && !acceptedExtensions.includes(extension)) {
      onErrorChange(
        document.id,
        `Format berkas tidak sesuai. Berkas harus berupa ${displayType}.`
      )
      onFileChange(document.id, null)
      return
    }

    if (selectedFile.size > maxFileBytes) {
      onErrorChange(
        document.id,
        `Ukuran berkas terlalu besar. Maksimal ukuran berkas adalah ${maxFileLabel}.`
      )
      onFileChange(document.id, null)
      return
    }

    onErrorChange(document.id, '')
    onFileChange(document.id, selectedFile)
  }

  const handlePreview = async () => {
    if (file instanceof File) {
      const objectUrl = URL.createObjectURL(file)
      window.open(objectUrl, '_blank', 'noopener,noreferrer')
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000)
      return
    }
    const previewUrl = resolveDocumentPreviewUrl(file)
    setOpeningPreview(true)
    try {
      await openProtectedDocument(file?.fieldValueId, previewUrl)
    } catch {
      onErrorChange(document.id, 'Gagal membuka berkas dokumen.')
    } finally {
      setOpeningPreview(false)
    }
  }

  const canPreview = Boolean(
    file instanceof File || file?.fieldValueId || resolveDocumentPreviewUrl(file)
  )

  if (disabled) {
    return (
      <div className="flex h-full flex-col justify-between gap-3.5 rounded-2xl border border-[#dbe1ef] bg-[#f0f3fc] p-4 sm:p-5">
        <div className="flex flex-1 flex-col gap-3">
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

          {hasDescription && renderDescription(rawDescription)}
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-dashed border-[#cfd7e6] bg-white/50 px-3 py-2.5 text-xs text-[#66738a]">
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
      className={`flex h-full flex-col justify-between gap-3.5 rounded-2xl border p-4 sm:p-5 ${
        error && !readOnly ? 'border-red-300 bg-[#fffafa]' : 'border-[#dbe1ef] bg-[#f0f3fc]'
      }`}
    >
      <div className="flex flex-1 flex-col gap-3">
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
            {badges.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {badges.map((badgeText) => (
                  <span
                    key={badgeText}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getBadgeStyleClass(
                      badgeText
                    )}`}
                  >
                    {badgeText}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {hasDescription && renderDescription(rawDescription)}
      </div>

      <div>
        {file ? (
          <>
            <div className="mb-2 rounded-lg border border-[#cfd7e6] bg-white px-3 py-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0 text-[#16A34A]" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-gray-800">{file.name}</p>
                  <p className="text-[10px] text-gray-500">
                    {file.existing
                      ? formatBytes(file.size) || 'Berkas tersimpan'
                      : `${(file.size / 1024 / 1024).toFixed(1)} MB`}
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
                    accept={acceptString}
                    onChange={(event) => {
                      validateFile(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                </label>
              )}

              <button
                type="button"
                onClick={handlePreview}
                disabled={!canPreview || openingPreview}
                className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-[#cfd7e6] bg-white text-xs font-semibold text-[#173b6d] hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {openingPreview ? (
                  <Loader2 size={14} className="shrink-0 animate-spin" />
                ) : (
                  <Eye size={14} className="shrink-0" />
                )}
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
              <span>Pilih Berkas {displayType}</span>
              <span className="ml-auto pr-3 font-normal text-gray-400">
                Maks {maxFileLabel.replace(/\s+/g, '')}
              </span>
              <input
                type="file"
                className="hidden"
                accept={acceptString}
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
            ? 'cursor-not-allowed border-slate-200 bg-[#f8fafc] text-slate-700'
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
              ? 'cursor-not-allowed border-slate-200 bg-[#f8fafc] text-slate-700'
              : error
                ? 'border-red-400 text-gray-700'
                : 'border-gray-300 text-gray-700 focus:border-[#1f3d6d]'
          }`}
        >
          <option value="">{placeholder}</option>
          {options.map((opt) =>
            typeof opt === 'string' ? (
              <option key={opt} value={opt}>
                {opt}
              </option>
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

  const { mode: trackingMode } = trackingState(pengajuan, user)
  const rawStatus = String(pengajuan?.status || pengajuan?.raw?.status || '').toLowerCase()
  const suspension = getSuspensionInfo(user, pengajuan)

  const isSuspended = Boolean(suspension.isSuspended)
  const endDateFormatted =
    suspension.endDateFormatted ||
    (suspension.endDate ? formatDate(suspension.endDate) : null)

  const isPostSuspensionReady = Boolean(
    !isSuspended &&
      (pengajuan?.raw?.is_post_suspension === true ||
        pengajuan?.raw?.ex_suspended === true ||
        rawStatus === 'ready_resubmit')
  )

  const isRevisionFlow =
    !isSuspended &&
    (trackingMode === 'ditolak' ||
      rawStatus.includes('revision') ||
      rawStatus.includes('revisi') ||
      rawStatus.includes('kembalikan') ||
      rawStatus.includes('returned'))

  const isActuallyBlocked = Boolean(editBlocked) && !isRevisionFlow && !isPostSuspensionReady
  const isReadOnly = isViewOnly || isActuallyBlocked || isSuspended
  const hasFileErrors = Object.values(fileErrors).some(Boolean)
  const revisionNote =
    pengajuan?.catatanRevisi ||
    pengajuan?.catatan ||
    pengajuan?.raw?.catatan_revisi ||
    pengajuan?.raw?.catatan ||
    ''

  const extraIdentityFields = textFields.filter((field) => !isDuplicateIdentityField(field))

  const handleSubmitForm = async () => {
    await submit()
  }

  return (
    <div className="min-h-screen bg-[#EEF3F8] text-[#111827]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header
        onOpenSidebar={() => setSidebarOpen(true)}
        user={user}
        isViewOnly={isViewOnly}
        isFormOpen={!isReadOnly || isPostSuspensionReady}
      />

      <main className="ml-0 pt-[88px] lg:ml-[272px]">
        <div className="mx-auto max-w-[1090px] space-y-6 px-4 py-6 sm:px-7 sm:py-8">
          <section className="space-y-4">
            <div className="rounded-2xl bg-white p-5 shadow-sm sm:p-8">
              <h2 className="text-2xl font-bold text-gray-950 sm:text-3xl">
                {isViewOnly
                  ? 'Detail Berkas & Data Pengajuan Yudisium'
                  : 'Formulir Pengajuan Yudisium'}
              </h2>
              <p className="mt-2 text-xs text-gray-500 sm:text-sm">
                {isSuspended
                  ? 'Data dan dokumen pengajuan sebelumnya tetap tersimpan selama masa skorsing.'
                  : isPostSuspensionReady
                    ? 'Data dan dokumen dari pengajuan sebelumnya sudah terisi, Anda dapat mengajukan kembali tanpa perlu mengisi atau mengunggah ulang.'
                    : isViewOnly
                      ? 'Tinjau kembali identitas diri, data akademik, serta berkas persyaratan yang telah Anda ajukan'
                      : 'Lengkapi identitas diri, data akademik, dan dokumen-dokumen yang dibutuhkan untuk melakukan pengajuan yudisium'}
              </p>
            </div>

            {isSuspended ? (
              <div className="shadow-xs flex items-start gap-4 rounded-2xl border border-[#cbd5e1] bg-[#F8FAFC] p-5 sm:items-center">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E2E8F0] text-[#475569]">
                  <Clock size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Skorsing aktif • Hanya lihat</h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Data dapat dilihat tanpa diubah.{' '}
                    {endDateFormatted
                      ? `Anda dapat mengajukan kembali mulai ${endDateFormatted}.`
                      : 'Anda dapat mengajukan kembali setelah masa skorsing berakhir.'}
                  </p>
                </div>
              </div>
            ) : isPostSuspensionReady ? (
              <div className="shadow-xs flex items-start gap-4 rounded-2xl border border-[#bfdbfe] bg-[#eff6ff] p-5 sm:items-center">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#dbeaff] text-[#1d4ed8]">
                  <Clock size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Masa skorsing selesai • Siap diajukan kembali
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Data dan dokumen lama tetap terisi. Periksa kembali kelengkapannya, lalu ajukan
                    ulang.
                  </p>
                </div>
              </div>
            ) : isViewOnly ? (
              <div className="shadow-xs flex flex-col items-start gap-4 rounded-2xl border border-[#bfdbfe] bg-[#eff6ff] p-5 sm:flex-row sm:items-center">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#dbeaff] text-[#1d4ed8]">
                  <Eye size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-900 sm:text-base">
                    Mode Hanya Lihat (Read-Only)
                  </h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-gray-600 sm:text-sm">
                    Data dan dokumen di bawah ini merupakan salinan pengajuan yudisium Anda yang
                    tersimpan di sistem.
                  </p>
                </div>
              </div>
            ) : (
              <div className="shadow-xs flex flex-col items-start gap-4 rounded-2xl border border-[#fef08a] bg-[#fffdf0] p-5 sm:flex-row sm:p-6">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#78350f] text-white">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-900 sm:text-base">
                    {isActuallyBlocked
                      ? 'Pengajuan Sudah Diproses dan Tidak Dapat Diubah'
                      : isRevisionFlow
                        ? 'Pengajuan Yudisium Anda Dikembalikan oleh Staf Akademik'
                        : 'Perbarui Pengajuan Yudisium Anda'}
                  </h4>
                  <div className="mt-1 text-xs leading-relaxed text-gray-700 sm:text-sm">
                    <p className="font-normal text-gray-600">
                      {isActuallyBlocked
                        ? 'Staf akademik sudah mulai memproses pengajuan Anda, sehingga data dan berkas tidak bisa diubah lagi.'
                        : isRevisionFlow
                          ? 'Terdapat hal yang perlu diperbaiki pada pengajuan yudisium Anda:'
                          : 'Perubahan hanya dapat disimpan selama staf akademik belum mulai memproses pengajuan Anda atau saat diminta melakukan revisi.'}
                    </p>
                    {revisionNote && (
                      <p className="mt-1 font-medium text-gray-800">{revisionNote}</p>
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

          <section className="space-y-6 rounded-2xl bg-white p-5 shadow-sm sm:p-8">
            <div className="flex items-start gap-4 border-b border-[#dce3ee] pb-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff2ca] text-[#8a6b00] sm:h-11 sm:w-11">
                <Megaphone size={20} className="sm:h-[22px] sm:w-[22px]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#172f55] sm:text-base">
                  Ketentuan Pengajuan &amp; Penyerahan Berkas Yudisium
                </h3>
                <p className="text-xs text-gray-500 sm:text-sm">
                  Perhatikan alur pelaksanaan yudisium serta kewajiban penyerahan berkas cetak
                  (hardcopy) ke Bagian Akademik
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-base font-bold text-gray-900 sm:text-lg">
                Alur &amp; Prosedur Yudisium
              </h3>

              <div className="mt-4 px-0 sm:px-4 lg:px-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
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
                    <div
                      key={item.title}
                      className="shadow-xs rounded-2xl border border-slate-100 bg-[#f0f3fc] p-4 sm:p-5"
                    >
                      <div className="flex items-center gap-2">
                        {item.icon}
                        <h4 className="text-sm font-bold text-[#1f3d6d]">{item.title}</h4>
                      </div>
                      <p className="mt-3 text-xs leading-6 text-gray-600">{item.text}</p>
                      {item.link && (
                        <button
                          type="button"
                          onClick={() => navigate('/panduan')}
                          className="mt-3 flex items-center gap-1 text-xs font-bold text-[#172f55] hover:underline"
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
              <h3 className="text-base font-bold text-gray-900 sm:text-lg">
                Kewajiban Penyerahan Berkas Fisik (Hardcopy)
              </h3>
              <p className="mt-1 text-xs text-gray-500 sm:text-sm">
                Selain mengunggah berkas digital pada sistem, mahasiswa wajib menyerahkan 4 berkas
                fisik cetak secara langsung ke Bagian Akademik
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  <div
                    key={title}
                    className="rounded-2xl border border-[#e5d7c5] bg-[#f0f3fc] p-4 sm:p-5"
                  >
                    <div className="flex items-start gap-3 sm:gap-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#e2eaf7] text-xs font-bold text-[#a3783e] sm:h-9 sm:w-9">
                        {String(index + 1).padStart(2, '0')}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-[#142f57] sm:text-sm">{title}</h4>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{text}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="border-b border-gray-200 bg-[#f7f8fc] px-5 py-5 sm:px-8 sm:py-6">
              <h2 className="text-xl font-bold text-[#172f55] sm:text-2xl">
                {isReadOnly ? 'Identitas Diri • Hanya Lihat' : 'Identitas Diri'}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 p-5 sm:p-8 md:grid-cols-2">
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
                <p className="flex items-center gap-2 text-xs text-gray-500 md:col-span-2">
                  <Loader2 size={14} className="animate-spin" /> Menyesuaikan form dengan program
                  studi...
                </p>
              )}

              {extraIdentityFields.map((field, idx) => {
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
                        <span
                          className={`flex items-center px-4 text-sm ${
                            isReadOnly
                              ? 'bg-slate-200/70 text-slate-600'
                              : 'bg-[#dce6fb] text-[#1f3d6d]'
                          }`}
                        >
                          +62
                        </span>
                        <input
                          value={values[field.id] ?? ''}
                          disabled={isReadOnly}
                          onChange={(e) => setValue(field.id, e.target.value.replace(/\D/g, ''))}
                          onBlur={() => markTouched(key)}
                          placeholder="Contoh: 81234567890"
                          className="h-12 flex-1 bg-transparent px-4 text-sm text-slate-700 outline-none disabled:cursor-not-allowed"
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

                if (isSelectLikeField(field)) {
                  const selectOptions = resolveFieldOptions(field)
                  const currentVal = values[field.id] ?? ''
                  const hasCurrentInOptions = selectOptions.some(
                    (o) => String(o.value) === String(currentVal)
                  )
                  const mergedOptions =
                    currentVal && !hasCurrentInOptions
                      ? [{ value: String(currentVal), label: String(currentVal) }, ...selectOptions]
                      : selectOptions

                  return (
                    <SelectField
                      key={field.id}
                      label={label}
                      value={currentVal}
                      disabled={isReadOnly}
                      onChange={(e) => setValue(field.id, e.target.value)}
                      onBlur={() => markTouched(key)}
                      error={fieldError[key]}
                      placeholder={`Pilih ${field.name}`}
                      options={mergedOptions}
                    />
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

          <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="border-b border-gray-200 bg-[#f7f8fc] px-5 py-5 sm:px-8 sm:py-6">
              <h2 className="text-xl font-bold text-[#172f55] sm:text-2xl">
                {isReadOnly ? 'Dokumen Persyaratan • Hanya Lihat' : 'Dokumen Persyaratan'}
              </h2>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-4 p-4 sm:p-6 md:grid-cols-2 lg:grid-cols-3">
              {loading && (
                <p className="col-span-full flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 size={16} className="animate-spin" /> Memuat dokumen persyaratan...
                </p>
              )}
              {!loading && documents.length === 0 && (
                <p className="col-span-full text-sm text-gray-500">
                  Belum ada dokumen persyaratan pada form ini.
                </p>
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

          <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-7">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff2ca] text-[#8a6b00]">
                <Gavel size={20} />
              </div>
              <h2 className="text-base font-bold text-[#172f55] sm:text-lg">
                Pakta Integritas Mahasiswa Yudisium DTEDI
              </h2>
            </div>

            <label
              className={`mt-4 flex gap-3 rounded-2xl border p-4 sm:p-5 ${
                isReadOnly
                  ? 'cursor-not-allowed border-slate-100 bg-[#f8fafc]'
                  : 'cursor-pointer border-[#dbe1ef] bg-[#f0f3fc]'
              }`}
            >
              <input
                type="checkbox"
                checked={isReadOnly ? true : integrityChecked}
                disabled={isReadOnly}
                onChange={(e) => setIntegrityChecked(e.target.checked)}
                className="mt-1 h-4 w-4 rounded-md accent-[#1f3d6d] disabled:opacity-60"
              />
              <span
                className={`text-xs leading-6 sm:text-sm ${
                  isReadOnly ? 'text-slate-500' : 'text-gray-700'
                }`}
              >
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

          {submitError && !isReadOnly && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <section className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white px-5 py-5 sm:flex-row sm:px-7">
            {isSuspended ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[#475569]">
                    <Info size={16} strokeWidth={2.5} />
                  </div>
                  <div className="text-xs text-slate-600 sm:text-sm">
                    <p>Data dan dokumen lama sudah tersimpan.</p>
                    <p className="text-slate-500">Anda belum dapat mengubah atau mengajukan ulang.</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled
                  className="flex h-12 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-xl bg-[#94A3B8] px-7 text-sm font-semibold text-white sm:w-auto"
                >
                  <span>Sedang Skorsing</span>
                  <Lock size={15} className="shrink-0" />
                </button>
              </>
            ) : isPostSuspensionReady ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[#855B14]">
                    <Info size={16} strokeWidth={2.5} />
                  </div>
                  <div className="text-xs text-slate-600 sm:text-sm">
                    <p>Data dan dokumen lama tetap tersimpan.</p>
                    <p className="text-slate-500">Tidak perlu mengisi atau mengunggah ulang.</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting || hasFileErrors || !integrityChecked}
                  onClick={handleSubmitForm}
                  className={`shadow-sm flex h-12 w-full min-w-[240px] items-center justify-center gap-2.5 rounded-xl px-7 text-sm font-semibold text-white transition sm:w-auto ${
                    submitting || hasFileErrors || !integrityChecked
                      ? 'cursor-not-allowed bg-[#8592a3]'
                      : 'cursor-pointer bg-[#03447E] hover:bg-[#063B69]'
                  }`}
                >
                  <span>{submitting ? 'Mengirim pengajuan...' : 'Ajukan Ulang Yudisium'}</span>
                  <Send size={16} className="shrink-0 rotate-45" />
                </button>
              </>
            ) : isViewOnly ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-[#173b6d]">
                    <Info size={18} strokeWidth={2.2} />
                  </div>
                  <p className="text-xs text-gray-600 sm:text-sm">
                    Anda sedang melihat salinan pengajuan yudisium dalam mode hanya baca.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/pelacakan-yudisium')}
                  className="shadow-sm flex h-12 w-full min-w-[220px] cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#142f57] px-7 text-sm font-semibold text-white transition hover:bg-[#102647] sm:w-auto"
                >
                  <ArrowLeft size={17} className="shrink-0" />
                  <span>Kembali ke Pelacakan</span>
                </button>
              </>
            ) : isActuallyBlocked ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e2e8f0] text-[#475569]">
                    <Lock size={17} strokeWidth={2.2} />
                  </div>
                  <p className="text-xs text-gray-600 sm:text-sm">
                    Pengajuan sudah diproses oleh akademik dan tidak dapat diubah lagi.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/pelacakan-yudisium')}
                  className="shadow-sm flex h-12 w-full min-w-[220px] cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#142f57] px-7 text-sm font-semibold text-white transition hover:bg-[#102647] sm:w-auto"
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
                    className={`text-xs leading-relaxed sm:text-sm ${
                      footerState === 'error' ? 'font-semibold text-[#9e3a2b]' : 'text-gray-600'
                    }`}
                  >
                    {footerState === 'error'
                      ? 'Lengkapi semua field dan dokumen yang ditandatai merah sebelum mengirimkan permohonan yudisium.'
                      : 'Pastikan Anda telah memeriksa kesesuaian berkas sebelum mengirimkan permohonan yudisium.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!canSubmit || submitting}
                  onClick={handleSubmitForm}
                  className={`flex h-12 w-full min-w-[260px] items-center justify-center gap-2.5 rounded-xl px-7 text-sm font-semibold transition sm:w-auto ${
                    canSubmit && !submitting
                      ? 'shadow-sm cursor-pointer bg-[#142f57] text-white hover:bg-[#102647]'
                      : 'cursor-not-allowed bg-[#8592a3] text-white'
                  }`}
                >
                  <span>
                    {submitting
                      ? 'Mengirimkan perbaikan...'
                      : isRevisionFlow
                        ? 'Kirim Perbaikan Yudisium'
                        : 'Simpan Perubahan Yudisium'}
                  </span>
                  <Send size={17} className="shrink-0 rotate-45" />
                </button>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}