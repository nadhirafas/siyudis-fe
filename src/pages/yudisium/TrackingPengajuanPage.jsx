import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Home,
  FileText,
  ShieldCheck,
  BookOpen,
  UserRound,
  LogOut,
  Check,
  CheckCircle2,
  Pencil,
  ClipboardList,
  ShieldAlert,
  Ban,
  AlertTriangle,
  ArrowRight,
  MinusCircle,
  ExternalLink,
  Menu,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react'

import {
  errorMessage,
  fetchProtectedDocumentBlobUrl,
  fileUrl,
  getUploadedFileName,
  openProtectedDocument,
} from '../../services/api'
import { clearSession, logout } from '../../services/auth'
import {
  baStatusMeta,
  formatDate,
  normalizeBaStatus,
} from '../../services/normalize'
import { getActiveForm, listProgramStudi } from '../../services/mahasiswaApi'
import {
  cleanNim,
  formatBytes,
  getSuspensionInfo,
  isDuplicateIdentityField,
  isFileType,
  isLegacyTtlField,
  isWhatsappField,
  normalizeActiveForm,
  trackingDates,
  trackingState,
} from '../../services/mahasiswaStatus'
import useCurrentUser from '../../hooks/useCurrentUser'
import useMyPengajuan from '../../hooks/useMyPengajuan'
import ugmLogo from '../../assets/ugm-logo.png'

function pickLatestBa(raw) {
  if (!raw) return null
  if (Array.isArray(raw)) return raw[raw.length - 1] ?? null
  return typeof raw === 'object' ? raw : null
}

function resolvePreviewHref(rawVal) {
  if (!rawVal) return ''
  const str = String(
    typeof rawVal === 'object'
      ? rawVal.url || rawVal.file_url || rawVal.path || rawVal.value || ''
      : rawVal
  ).trim()
  if (!str) return ''
  if (/^(https?:\/\/|blob:|data:)/i.test(str)) return str
  return fileUrl(str)
}

function isPasFotoField(field = {}) {
  const combined = `${field?.name || ''} ${field?.description || ''}`.toLowerCase()
  return /pas\s*foto|pas\s*photo|pasfoto|pasphoto|foto\s*4\s*[x×]\s*6/i.test(combined)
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
            onClick={() => {
              onClose()
              navigate('/dashboard')
            }}
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white cursor-pointer"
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
            className="flex h-[43px] w-full items-center gap-4 rounded-xl bg-[#2D628F] px-4 text-left shadow-sm text-white cursor-pointer"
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
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white cursor-pointer"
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
            className="flex h-[43px] w-full items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <BookOpen size={18} strokeWidth={1.8} />
            <span className="text-sm">Panduan &amp; Dokumen</span>
          </button>
        </nav>
      </aside>
    </>
  )
}

function Header({ onOpenSidebar }) {
  const navigate = useNavigate()
  const user = useCurrentUser()
  const [profileOpen, setProfileOpen] = useState(false)
  const dropdownRef = useRef(null)

  const displayName = user?.nama || user?.name || 'Mahasiswa'
  const email = user?.email || '-'
  const savedPhoto =
    localStorage.getItem(`profile_photo_${email}`) ||
    user?.avatar ||
    user?.photo ||
    user?.foto ||
    null

  useEffect(() => {
    if (!profileOpen) return
    const handleOutsideClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [profileOpen])

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      clearSession()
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
    <header className="fixed left-0 lg:left-[272px] right-0 top-0 z-30 flex h-[76px] sm:h-[88px] items-center justify-between border-b border-gray-100 bg-white px-4 lg:px-8">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="rounded-xl p-2 text-[#172f55] hover:bg-gray-100 transition lg:hidden shrink-0 cursor-pointer"
          aria-label="Buka Menu"
        >
          <Menu size={22} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg sm:text-xl lg:text-[28px] font-bold leading-tight text-gray-950">
            Pengajuan Yudisium
          </h1>
          <p className="hidden sm:block mt-0.5 text-xs lg:text-sm text-gray-500">
            Sistem Informasi Yudisium Terpadu DTEDI SV UGM
          </p>
        </div>
      </div>

      <div className="relative shrink-0" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setProfileOpen((open) => !open)}
          className="flex items-center gap-2.5 rounded-full py-1 px-1.5 hover:bg-gray-50 transition cursor-pointer"
        >
          {savedPhoto ? (
            <img
              src={savedPhoto}
              alt=""
              className="h-9 w-9 lg:h-10 lg:w-10 rounded-full object-cover"
            />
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
          <div className="absolute right-0 top-[54px] sm:top-[58px] w-[290px] sm:w-[380px] overflow-hidden rounded-[24px] border border-gray-200/80 bg-white shadow-xl z-50 p-5 sm:p-6">
            <div className="border-b border-gray-100 pb-4">
              <p className="truncate text-xs font-semibold text-gray-400 text-left">{email}</p>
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
                className="flex w-full items-center gap-4 rounded-xl p-2.5 text-left hover:bg-gray-50 transition cursor-pointer"
              >
                <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-[#eef4ff] text-[#163b6c]">
                  <UserRound size={18} />
                </span>
                <div>
                  <span className="block text-xs sm:text-sm font-bold text-gray-900">
                    Profil Saya
                  </span>
                  <span className="text-[10px] sm:text-xs text-gray-400">
                    Ubah nama dan foto profil
                  </span>
                </div>
              </button>

              <div className="border-t border-gray-100 my-1" />

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-4 rounded-xl p-2.5 text-left hover:bg-red-50/60 transition cursor-pointer"
              >
                <span className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fde8e7] text-[#d9362b]">
                  <LogOut size={18} />
                </span>
                <div>
                  <span className="block text-xs sm:text-sm font-bold text-[#d9362b]">
                    Keluar / Logout
                  </span>
                  <span className="text-[10px] sm:text-xs text-red-400">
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

export default function TrackingPengajuanPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [normalizedForm, setNormalizedForm] = useState(null)
  const [prodiList, setProdiList] = useState([])
  const [pasFotoBlobUrl, setPasFotoBlobUrl] = useState('')
  const [openingDocId, setOpeningDocId] = useState(null)
  const [docOpenError, setDocOpenError] = useState('')
  const [showSuccessBanner, setShowSuccessBanner] = useState(() =>
    Boolean(location.state?.submissionSuccess)
  )
  const [isRevisionSubmitted] = useState(() => Boolean(location.state?.isRevision))

  const user = useCurrentUser()
  const { pengajuan, loading, error } = useMyPengajuan()

  useEffect(() => {
    if (location.state?.submissionSuccess) {
      setShowSuccessBanner(true)
      window.history.replaceState({}, document.title)
    }
  }, [location.state])

  useEffect(() => {
    let active = true
    Promise.all([
      getActiveForm().catch(() => null),
      listProgramStudi().catch(() => []),
    ]).then(([formRes, prodisRes]) => {
      if (!active) return
      if (formRes) setNormalizedForm(normalizeActiveForm(formRes))
      if (Array.isArray(prodisRes)) setProdiList(prodisRes)
    })
    return () => {
      active = false
    }
  }, [])

  const { mode: status, step: baseStep } = trackingState(pengajuan, user)

  const latestBa = useMemo(
    () =>
      pickLatestBa(
        pengajuan?.berita_acara ??
          pengajuan?.raw?.berita_acara ??
          pengajuan?.beritaAcara ??
          null,
      ),
    [pengajuan],
  )

  const rawBaStatus =
    pengajuan?.beritaAcaraStatus ??
    pengajuan?.raw?.berita_acara_status ??
    latestBa?.status ??
    null
  const normalizedBa = rawBaStatus ? normalizeBaStatus(rawBaStatus) : null
  const baMeta = normalizedBa ? baStatusMeta(normalizedBa) : null

  const activeStep = useMemo(() => {
    if (normalizedBa === 'completed' || normalizedBa === 'approved_kadep') return 7
    if (normalizedBa === 'approved_manit') return Math.max(baseStep, 6)
    if (normalizedBa === 'approved_kaprodi') return Math.max(baseStep, 5)
    if (normalizedBa === 'submitted') return Math.max(baseStep, 4)
    return baseStep
  }, [baseStep, normalizedBa])

  const rawStatus = String(pengajuan?.status || pengajuan?.raw?.status || '').toLowerCase()
  const isRevision =
    status === 'ditolak' ||
    status === 'revisi' ||
    normalizedBa === 'revision_requested' ||
    rawStatus.includes('revision') ||
    rawStatus.includes('revisi') ||
    rawStatus.includes('kembalikan') ||
    rawStatus.includes('returned')
  const isSuspended = status === 'skorsing'
  const isFinished =
    status === 'selesai' ||
    status === 'disetujui' ||
    normalizedBa === 'completed' ||
    normalizedBa === 'approved_kadep' ||
    activeStep >= 7

  const dates = trackingDates(pengajuan)
  const revisionNote = useMemo(() => {
    if (pengajuan?.catatan) return pengajuan.catatan
    const r = pengajuan?.raw || {}
    return (
      r.catatan_koreksi_mahasiswa ||
      r.catatan_revisi ||
      r.catatan_revisi_mahasiswa ||
      r.catatan_pengembalian ||
      r.catatan_admin ||
      r.alasan_revisi ||
      r.alasan_pengembalian ||
      r.keterangan_revisi ||
      r.catatan ||
      r.note ||
      r.notes ||
      ''
    )
  }, [pengajuan])

  const suspension = getSuspensionInfo(user, pengajuan)
  const endDateFormatted = suspension.endDateFormatted

  const periodName =
    suspension.periode ||
    pengajuan?.event?.periode ||
    pengajuan?.event?.nama ||
    normalizedForm?.event?.periode ||
    normalizedForm?.event?.nama ||
    'Yudisium Periode ini'

  const durationText = suspension.durasi ? `selama ${suspension.durasi}` : ''

  const steps = [
    {
      title: 'Pengajuan Yudisium',
      desc: 'Unggah berkas persyaratan',
      date: dates[1],
    },
    {
      title: 'Verifikasi Pengajuan Yudisium',
      desc: 'Staf akademik memeriksa berkas',
      date: dates[2],
    },
    {
      title: 'Verifikasi Draft Berita Acara',
      desc: 'Anda memeriksa data draft BA',
      date: dates[3],
    },
    {
      title: 'Validasi Kaprodi',
      desc: 'Review & persetujuan',
      date: dates[4],
    },
    {
      title: 'Pengesahan Manit',
      desc: 'TTE Manit setelah Kaprodi',
      date: dates[5],
    },
    {
      title: 'Pengesahan Kadep',
      desc: 'TTE Kadep setelah Manit',
      date: dates[6],
    },
    {
      title: 'Penerbitan Berita Acara Final',
      desc: 'Berita Acara sah TTE siap unduh',
      date: dates[7],
    },
  ]

  // Tahap tempat mahasiswa diskors mengikuti tracker server (tahap 3, dikeluarkan dari draf BA)
  const suspendedStepNum = isSuspended
    ? Number(pengajuan?.raw?.tracker?.tahap_aktif) || activeStep || 6
    : null

  const studentName =
    pengajuan?.raw?.mahasiswa?.nama ||
    pengajuan?.raw?.user?.nama ||
    user?.nama ||
    user?.name ||
    '-'

  const studentNim =
    cleanNim(
      pengajuan?.raw?.mahasiswa?.nim ||
        pengajuan?.raw?.mahasiswa?.nomor_induk ||
        pengajuan?.raw?.user?.nomor_induk ||
        user?.nomor_induk ||
        user?.nim
    ) || '-'

  const studentProdi = useMemo(() => {
    const directName =
      pengajuan?.raw?.program_studi?.nama ||
      pengajuan?.raw?.mahasiswa?.program_studi?.nama ||
      user?.program_studi?.nama ||
      user?.prodi?.nama
    if (directName) return directName

    const targetId = String(
      pengajuan?.raw?.program_studi_id ??
        pengajuan?.raw?.mahasiswa?.program_studi_id ??
        user?.program_studi_id ??
        ''
    ).trim()
    if (targetId && prodiList.length > 0) {
      const matched = prodiList.find((p) => String(p.id) === targetId)
      if (matched) return matched.nama ?? matched.nama_prodi ?? matched.nama_program_studi ?? '-'
    }
    return '-'
  }, [pengajuan, user, prodiList])

  const { identityItems, documentItems, pasFotoMeta, extractedProdi } = useMemo(() => {
    const submittedList = Array.isArray(pengajuan?.fieldValues) ? pengajuan.fieldValues : []
    const formFields = Array.isArray(normalizedForm?.fields) ? normalizedForm.fields : []

    const valueByFieldId = new Map()
    submittedList.forEach((fv) => {
      if (fv.fieldId !== undefined && fv.fieldId !== null) {
        valueByFieldId.set(String(fv.fieldId), fv)
      }
    })

    const texts = []
    const docs = []
    let photoMeta = null
    let prodiFromField = ''

    const findMatchingSubmission = (field) => {
      const memberIds = (field.memberFields?.length ? field.memberFields : [field]).map((m) =>
        String(m.id)
      )
      for (const mid of memberIds) {
        if (valueByFieldId.has(mid)) return valueByFieldId.get(mid)
      }
      return null
    }

    const usedSubmittedKeys = new Set()

    const processField = (field, fv) => {
      const rawVal = fv?.value ?? ''
      const strVal = String(rawVal || '').trim()
      const inferredType =
        field.type ||
        (/\.(pdf|png|jpg|jpeg|webp)$/i.test(strVal) || strVal.startsWith('pengajuan-dokumen/')
          ? 'file'
          : 'text')

      if (isLegacyTtlField(field)) return

      if (isFileType(inferredType)) {
        const fieldValueId = fv?.id ?? fv?.fieldValueId ?? null
        const href = resolvePreviewHref(fv?.url || strVal)
        const storedOriginalName =
          getUploadedFileName(strVal) || getUploadedFileName(fv?.url || '')
        const rawFileName =
          storedOriginalName ||
          fv?.fileName ||
          (strVal ? decodeURIComponent(strVal.split('/').pop()) : '')

        if (!photoMeta && isPasFotoField(field) && (fieldValueId || href)) {
          photoMeta = {
            fieldValueId,
            hint: rawFileName || href || 'pasfoto.jpg',
          }
        }

        docs.push({
          id: field.id,
          fieldValueId,
          no: docs.length + 1,
          title: field.name || `Dokumen ${docs.length + 1}`,
          subtitle: field.description || '',
          fileName: rawFileName,
          fileSize: fv?.size ? formatBytes(fv.size) : '',
          uploadedAt: fv?.uploadedAt ? formatDate(fv.uploadedAt) : dates[1] || '',
          href,
          isAlihProgram:
            Boolean(field.khususAlihProgram) ||
            /alih program|d3/i.test(`${field.name} ${field.description}`),
        })
      } else {
        if (isDuplicateIdentityField(field)) {
          if (/prodi|program\s*studi/i.test(field.name || '') && strVal && strVal !== '-') {
            prodiFromField = strVal
          }
          return
        }

        let displayVal = strVal || '-'
        if (isWhatsappField(field) && displayVal && displayVal !== '-') {
          const digits = displayVal.replace(/\D/g, '').replace(/^62/, '').replace(/^0/, '')
          displayVal = digits ? `+62 ${digits}` : displayVal
        }
        const isLink = /^https?:\/\//i.test(displayVal)
        texts.push({
          id: field.id,
          label: String(field.name || '')
            .replace(/^\d+\.\s*/, '')
            .toUpperCase(),
          value: displayVal,
          isLink,
        })
      }
    }

    if (formFields.length > 0) {
      formFields.forEach((field) => {
        const fv = findMatchingSubmission(field)
        if (fv) usedSubmittedKeys.add(fv.key)
        processField(field, fv)
      })
    }

    submittedList.forEach((fv, idx) => {
      if (usedSubmittedKeys.has(fv.key)) return
      processField(
        {
          id: fv.fieldId ?? `sub_${idx}`,
          name: fv.name || `Data ${idx + 1}`,
          description: fv.description || '',
          type: fv.type || '',
        },
        fv
      )
    })

    return {
      identityItems: texts,
      documentItems: docs,
      pasFotoMeta: photoMeta,
      extractedProdi: prodiFromField,
    }
  }, [pengajuan, normalizedForm, dates])

  useEffect(() => {
    let active = true
    let createdUrl = ''
    if (!pasFotoMeta) {
      setPasFotoBlobUrl('')
      return
    }
    fetchProtectedDocumentBlobUrl(pasFotoMeta.fieldValueId, pasFotoMeta.hint)
      .then((url) => {
        if (!active) {
          if (url && url.startsWith('blob:')) URL.revokeObjectURL(url)
          return
        }
        if (url && url.startsWith('blob:')) createdUrl = url
        setPasFotoBlobUrl(url)
      })
      .catch(() => {
        if (active) setPasFotoBlobUrl('')
      })
    return () => {
      active = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [pasFotoMeta])

  const handleOpenDocument = async (doc) => {
    if (!doc?.fieldValueId && !doc?.href) return
    setDocOpenError('')
    setOpeningDocId(doc.id)
    try {
      await openProtectedDocument(doc.fieldValueId, doc.fileName || doc.href)
    } catch (err) {
      setDocOpenError(errorMessage(err, 'Gagal membuka berkas dokumen.'))
    } finally {
      setOpeningDocId(null)
    }
  }

  const finalStudentProdi = studentProdi !== '-' ? studentProdi : extractedProdi || '-'
  const canEditSubmission = !isSuspended && !isFinished && (isRevision || activeStep <= 2)

  const activeStepBanner = (() => {
    if (activeStep === 3) {
      return {
        title: 'Verifikasi Draft Berita Acara Sedang Berlangsung',
        desc: 'Silakan periksa kesesuaian data diri dan kelulusan pada Draft Berita Acara Anda.',
        actionLabel: 'Periksa Draft Berita Acara',
        actionPath: '/berita-acara',
      }
    }
    if (activeStep === 4) {
      return {
        title: 'Validasi Ketua Program Studi Sedang Berlangsung',
        desc: 'Draft Berita Acara telah terverifikasi dan sedang menunggu validasi dari Ketua Program Studi.',
        actionLabel: 'Lihat Status Berita Acara',
        actionPath: '/berita-acara',
      }
    }
    if (activeStep === 5) {
      return {
        title: 'Pengesahan Manajer Akademik (Manit) Sedang Berlangsung',
        desc: 'Pengajuan telah divalidasi Kaprodi dan sedang menunggu tanda tangan elektronik (TTE) Manit.',
        actionLabel: 'Lihat Status Berita Acara',
        actionPath: '/berita-acara',
      }
    }
    if (activeStep === 6) {
      return {
        title: 'Pengesahan Ketua Departemen (Kadep) Sedang Berlangsung',
        desc: 'Pengajuan telah disahkan Manit dan sedang menunggu tanda tangan elektronik (TTE) Ketua Departemen.',
        actionLabel: 'Lihat Status Berita Acara',
        actionPath: '/berita-acara',
      }
    }
    return {
      title: 'Verifikasi Berkas Sedang Berlangsung',
      desc: 'Pengajuan telah diterima dan sedang diproses sesuai tahapan verifikasi akademik DTEDI SV UGM.',
    }
  })()

  const renderStepCircle = (stepNum, state) => {
    if (state.isStepSuspended) {
      return (
        <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#C93B2B] bg-[#FDF2F2] text-[#C93B2B] shadow-xs">
          <Ban size={17} strokeWidth={2.2} />
        </div>
      )
    }
    if (state.isFinalPublishedStep) {
      return (
        <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-[#173b6d] shadow-xs">
          <span className="h-4 w-4 rounded-full border-[3.5px] border-[#FFD32A]" />
        </div>
      )
    }
    if (state.isCompleted) {
      return (
        <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-[#173b6d] text-white shadow-xs">
          <Check size={17} strokeWidth={2.8} />
        </div>
      )
    }
    if (state.isActive) {
      return (
        <div
          className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full border-2 bg-white font-bold text-sm sm:text-base shadow-md ring-4 ${
            isRevision
              ? 'border-[#d97706] text-[#d97706] ring-[#fef3c7]'
              : 'border-[#173b6d] text-[#173b6d] ring-[#d8e4f5]'
          }`}
        >
          {isRevision ? <AlertTriangle size={17} strokeWidth={2.4} /> : stepNum}
        </div>
      )
    }
    return (
      <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-[#e9ecef] text-slate-500 font-semibold text-xs sm:text-sm">
        {stepNum}
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#EEF3F8] text-[#111827] overflow-x-hidden">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onOpenSidebar={() => setSidebarOpen(true)} />

      <main className="ml-0 lg:ml-[272px] pt-[76px] sm:pt-[88px]">
        <div className="mx-auto max-w-[1090px] px-3.5 sm:px-7 py-5 sm:py-8 space-y-5 sm:space-y-6">
          {showSuccessBanner && (
            <div className="flex items-start justify-between gap-3.5 rounded-2xl border border-emerald-200 bg-[#ecfdf5] p-4 sm:p-5 shadow-xs">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <CheckCircle2 size={21} strokeWidth={2.3} />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-emerald-950">
                    {isRevisionSubmitted
                      ? 'Perbaikan Pengajuan Yudisium Berhasil Dikirim!'
                      : 'Pengajuan Yudisium Berhasil Dikirim!'}
                  </h4>
                  <p className="mt-1 text-xs text-emerald-800 leading-relaxed">
                    {isRevisionSubmitted
                      ? 'Berkas dan data perbaikan Anda telah terkirim ke Staf Akademik DTEDI SV UGM untuk diperiksa kembali.'
                      : 'Berkas dan data pengajuan yudisium Anda telah terkirim ke Staf Akademik DTEDI SV UGM.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSuccessBanner(false)}
                className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 transition shrink-0 cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-2 rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">
              <Loader2 size={16} className="animate-spin" /> Memuat status pengajuan...
            </div>
          )}
          {error && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {docOpenError && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{docOpenError}</span>
            </div>
          )}

          <div className="rounded-2xl bg-white p-4 sm:p-8 shadow-sm space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 border-b border-slate-100 pb-4 sm:pb-5">
              <div className="flex items-start sm:items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef4ff] text-[#173b6d]">
                  <ClipboardList size={21} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-gray-950 text-base sm:text-lg leading-snug">
                      Pelacakan Progres Pengajuan Yudisium
                    </h3>
                    {baMeta && (
                      <span className="inline-flex items-center rounded-full bg-[#eef4ff] px-2.5 py-0.5 text-[10px] font-bold text-[#173b6d]">
                        {baMeta.label}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs sm:text-sm text-gray-500 leading-relaxed">
                    Pantau perkembangan tahapan kelulusan dan pengesahan Berita Acara secara real-time
                  </p>
                </div>
              </div>

              {canEditSubmission && (
                <button
                  type="button"
                  onClick={() => navigate('/pengajuan-yudisium/edit')}
                  className={`inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border px-4 py-2.5 sm:py-2 text-xs font-semibold transition shrink-0 cursor-pointer ${
                    isRevision
                      ? 'border-[#d97706] bg-[#fffbeb] text-[#92400e] hover:bg-[#fef3c7]'
                      : 'border-slate-200 bg-white text-[#173b6d] hover:bg-slate-50'
                  }`}
                >
                  <Pencil size={14} />
                  <span>
                    {isRevision ? 'Perbaiki Pengajuan Yudisium' : 'Edit Pengajuan Yudisium'}
                  </span>
                </button>
              )}
            </div>

            <div className="md:hidden space-y-0 pt-1">
              {steps.map((step, idx) => {
                const stepNum = idx + 1
                const isLast = idx === steps.length - 1
                const isStepSuspended = isSuspended && stepNum === suspendedStepNum
                const isStepDeferred = isSuspended && stepNum > suspendedStepNum
                const isFinalPublishedStep = stepNum === 7 && isFinished
                const isCompleted =
                  !isStepSuspended &&
                  !isStepDeferred &&
                  !isFinalPublishedStep &&
                  stepNum < (isSuspended ? suspendedStepNum : activeStep)
                const isActive =
                  !isSuspended && !isFinalPublishedStep && stepNum === activeStep && !isCompleted

                return (
                  <div key={stepNum} className="relative flex gap-3.5 pb-5 last:pb-1">
                    {!isLast && (
                      <div
                        className={`absolute left-[17px] top-10 bottom-0 w-[2.5px] ${
                          isCompleted ? 'bg-[#173b6d]' : 'bg-slate-200'
                        }`}
                      />
                    )}

                    <div className="relative z-10">
                      {renderStepCircle(stepNum, {
                        isStepSuspended,
                        isFinalPublishedStep,
                        isCompleted,
                        isActive,
                      })}
                    </div>

                    <div className="flex-1 min-w-0 pt-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4
                          className={`text-xs font-bold leading-snug ${
                            isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-900'
                          }`}
                        >
                          {step.title}
                        </h4>

                        {isStepSuspended && (
                          <span className="text-[11px] font-bold text-[#C93B2B]">
                            ⊘ Ditangguhkan
                          </span>
                        )}
                        {isStepDeferred && (
                          <span className="text-[11px] text-slate-400">Ditunda</span>
                        )}
                        {isActive && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              isRevision
                                ? 'bg-[#fef3c7] text-[#92400e]'
                                : 'bg-[#fef08a]/80 text-[#78350f]'
                            }`}
                          >
                            {isRevision ? 'Perlu Revisi' : 'Proses Aktif'}
                          </span>
                        )}
                        {(isCompleted || isFinalPublishedStep) && (
                          <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                            <Check size={12} strokeWidth={2.8} /> Selesai
                          </span>
                        )}
                        {!isStepSuspended &&
                          !isStepDeferred &&
                          !isCompleted &&
                          !isFinalPublishedStep &&
                          !isActive && (
                            <span className="text-[11px] text-slate-400">Menunggu</span>
                          )}
                      </div>

                      <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
                        {step.desc}
                      </p>

                      {(isCompleted || isFinalPublishedStep || isStepSuspended) && step.date && (
                        <p
                          className={`mt-1 text-[11px] font-medium ${
                            isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-600'
                          }`}
                        >
                          {step.date}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="hidden md:block overflow-x-auto pb-2 pt-2">
              <div className="min-w-[840px] relative px-4">
                <div className="absolute top-[20px] left-[7.14%] right-[7.14%] h-[4px] bg-slate-200 -z-0" />
                <div
                  className="absolute top-[20px] left-[7.14%] h-[4px] bg-[#173b6d] transition-all duration-500 -z-0"
                  style={{
                    width: `${
                      ((Math.max(1, isSuspended ? suspendedStepNum : Math.min(activeStep, 7)) - 1) /
                        6) *
                      85.72
                    }%`,
                  }}
                />

                <div className="grid grid-cols-7 gap-2 relative z-10 text-center">
                  {steps.map((step, idx) => {
                    const stepNum = idx + 1
                    const isStepSuspended = isSuspended && stepNum === suspendedStepNum
                    const isStepDeferred = isSuspended && stepNum > suspendedStepNum
                    const isFinalPublishedStep = stepNum === 7 && isFinished
                    const isCompleted =
                      !isStepSuspended &&
                      !isStepDeferred &&
                      !isFinalPublishedStep &&
                      stepNum < (isSuspended ? suspendedStepNum : activeStep)
                    const isActive =
                      !isSuspended && !isFinalPublishedStep && stepNum === activeStep && !isCompleted

                    return (
                      <div key={stepNum} className="flex flex-col items-center">
                        {renderStepCircle(stepNum, {
                          isStepSuspended,
                          isFinalPublishedStep,
                          isCompleted,
                          isActive,
                        })}

                        <div className="mt-3.5 flex flex-col items-center justify-start px-1">
                          <h4
                            className={`text-xs font-bold leading-snug ${
                              isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-900'
                            }`}
                          >
                            {step.title}
                          </h4>
                          <p className="mt-1.5 text-[11px] text-slate-500 leading-tight">
                            {step.desc}
                          </p>
                        </div>

                        <div className="mt-2.5 flex items-center justify-center">
                          {isStepSuspended && (
                            <span className="text-[11px] font-bold text-[#C93B2B]">
                              ⊘ Ditangguhkan
                            </span>
                          )}

                          {isStepDeferred && (
                            <span className="text-[11px] text-slate-400 font-normal">Ditunda</span>
                          )}

                          {isActive && (
                            <span
                              className={`rounded-full px-3.5 py-0.5 text-[11px] font-bold ${
                                isRevision
                                  ? 'bg-[#fef3c7] text-[#92400e]'
                                  : 'bg-[#fef08a]/80 text-[#78350f]'
                              }`}
                            >
                              {isRevision ? 'Perlu Revisi' : 'Proses Aktif'}
                            </span>
                          )}

                          {(isCompleted || isFinalPublishedStep) && (
                            <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                              <Check size={13} strokeWidth={2.8} /> Selesai
                            </span>
                          )}

                          {!isStepSuspended &&
                            !isStepDeferred &&
                            !isCompleted &&
                            !isFinalPublishedStep &&
                            !isActive && (
                              <span className="text-[11px] text-slate-400 font-normal">Menunggu</span>
                            )}
                        </div>

                        {(isCompleted || isFinalPublishedStep || isStepSuspended) && step.date && (
                          <p
                            className={`mt-1 text-[11px] font-medium ${
                              isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-700'
                            }`}
                          >
                            {step.date}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {isSuspended ? (
              <div className="rounded-xl bg-[#FDF2F2] p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C53929] text-white">
                  <ShieldAlert size={20} strokeWidth={2.1} />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-[#B42318] text-xs sm:text-sm">
                    Pengajuan Yudisium Anda Dibatalkan Sementara (Masa Skorsing)
                  </h4>
                  <p className="mt-1 text-xs text-[#912018] leading-relaxed">
                    Berdasarkan hasil evaluasi Berita Acara oleh pimpinan departemen, Anda tidak dapat
                    diikutsertakan pada {periodName} karena sedang menjalani masa skorsing{' '}
                    {durationText}.
                    {endDateFormatted
                      ? ` Anda dapat mendaftar kembali pada periode yudisium mulai tanggal ${endDateFormatted}.`
                      : ' Anda dapat mendaftar kembali pada periode yudisium setelah masa skorsing berakhir.'}
                    {suspension.alasan && (
                      <>
                        <br />
                        Keterangan: {suspension.alasan}
                      </>
                    )}
                  </p>
                </div>
              </div>
            ) : isRevision ? (
              <div className="rounded-xl border border-[#fde68a] bg-[#fffdf0] p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#78350f] text-white">
                  <AlertTriangle size={20} />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-gray-900 text-xs sm:text-sm">
                    Pengajuan Yudisium Anda Dikembalikan oleh Staf Akademik
                  </h4>
                  <p className="mt-1 text-xs text-gray-600 leading-relaxed">
                    Terdapat hal yang perlu diperbaiki pada pengajuan yudisium Anda:
                    {revisionNote ? (
                      <span className="mt-1 block font-medium text-gray-800 whitespace-pre-line">
                        {revisionNote}
                      </span>
                    ) : (
                      <span className="mt-1 block italic text-gray-500">
                        Silakan klik &ldquo;Perbaiki Pengajuan Yudisium&rdquo; untuk meninjau dan memperbarui berkas/data Anda.
                      </span>
                    )}
                  </p>
                </div>
              </div>
            ) : isFinished ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-[#f0fdf4] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <ShieldCheck size={20} />
                    </div>
                    <div>
                      <h4 className="font-bold text-emerald-950 text-xs sm:text-sm">
                        Berita Acara Kelulusan Telah Terbit &amp; Sah
                      </h4>
                      <p className="mt-1 text-xs text-emerald-800 leading-relaxed">
                        Dokumen resmi Berita Acara kelulusan Anda telah ditandatangani secara
                        elektronik oleh pengurus pleno departemen dan siap diunduh untuk syarat
                        wisuda.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/berita-acara')}
                    className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#142f57] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0f2444] transition shrink-0 shadow-xs cursor-pointer"
                  >
                    <span>Unduh Berita Acara Resmi</span>
                    <ArrowRight size={14} />
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-4 sm:p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff2ca] text-[#8a6b00]">
                      <ClipboardList size={18} />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-gray-900">
                        Pengingat Pengumpulan Berkas Hardcopy
                      </h4>
                      <p className="text-xs text-gray-500">
                        Mahasiswa wajib menyerahkan 4 berkas fisik cetak secara langsung ke Bagian
                        Akademik. Abaikan jika Anda sudah menyerahkan berkas.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                    ].map(([title, desc], i) => (
                      <div
                        key={title}
                        className="rounded-xl border border-[#dbe1ef] bg-[#f0f3fc] p-4 flex items-start gap-3"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#e2eaf7] text-[11px] font-bold text-[#8a6b00]">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <div>
                          <h5 className="text-xs font-bold text-[#142f57]">{title}</h5>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#c7dcfa] bg-[#eef5ff] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#142f57] text-[#FFD32A]">
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                      {activeStepBanner.title}
                    </h4>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {activeStepBanner.desc}
                    </p>
                  </div>
                </div>

                {activeStepBanner.actionPath && (
                  <button
                    type="button"
                    onClick={() => navigate(activeStepBanner.actionPath)}
                    className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#142f57] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0f2444] transition shrink-0 shadow-xs cursor-pointer"
                  >
                    <span>{activeStepBanner.actionLabel}</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="border-b border-gray-200 bg-[#f7f8fc] px-4 py-3.5 sm:px-8 sm:py-5">
              <h2 className="text-base sm:text-xl font-bold text-[#172f55]">Identitas Diri</h2>
            </div>

            <div className="p-4 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-5 sm:gap-6">
              <div className="h-[132px] w-[100px] shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-[#f1f5f9] flex items-center justify-center">
                {pasFotoBlobUrl ? (
                  <img
                    src={pasFotoBlobUrl}
                    alt="Pasfoto Mahasiswa"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserRound size={36} className="text-slate-400" />
                )}
              </div>

              <div className="grid flex-1 grid-cols-1 gap-x-8 gap-y-4 sm:gap-y-5 sm:grid-cols-2 lg:grid-cols-3 w-full min-w-0">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    NAMA LENGKAP
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900 break-words">{studentName}</p>
                </div>

                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    NOMOR INDUK MAHASISWA (NIM)
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900 break-words">{studentNim}</p>
                </div>

                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    PROGRAM STUDI
                  </p>
                  <p className="mt-1 text-sm font-bold text-slate-900 break-words">
                    {finalStudentProdi}
                  </p>
                </div>

                {identityItems.map((item) => (
                  <div key={item.id} className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {item.label}
                    </p>
                    {item.isLink ? (
                      <a
                        href={item.value}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-[#c23b22] hover:underline break-all"
                      >
                        <ExternalLink size={14} className="shrink-0" />
                        <span>{item.value.replace(/^https?:\/\/(www\.)?/i, '')}</span>
                      </a>
                    ) : (
                      <p className="mt-1 text-sm font-bold text-slate-900 break-words">
                        {item.value}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="border-b border-gray-200 bg-[#f7f8fc] px-4 py-3.5 sm:px-8 sm:py-5">
              <h2 className="text-base sm:text-xl font-bold text-[#172f55]">Dokumen Persyaratan</h2>
            </div>

            <div className="md:hidden divide-y divide-slate-100">
              {documentItems.map((doc, idx) => (
                <div key={doc.id || idx} className="p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 text-xs font-bold text-slate-400 shrink-0">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 leading-snug">{doc.title}</p>
                      {doc.subtitle && (
                        <p className="mt-0.5 text-[11px] text-slate-400 leading-relaxed">
                          {doc.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pl-6">
                    {doc.fieldValueId || doc.href ? (
                      <button
                        type="button"
                        onClick={() => handleOpenDocument(doc)}
                        disabled={openingDocId === doc.id}
                        className="group flex w-full items-start gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-left min-w-0 cursor-pointer disabled:opacity-60"
                      >
                        {openingDocId === doc.id ? (
                          <Loader2 size={15} className="mt-0.5 shrink-0 animate-spin text-[#173b6d]" />
                        ) : (
                          <FileText size={15} className="mt-0.5 shrink-0 text-[#c23b22]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[#173b6d] group-hover:underline">
                            {doc.fileName || 'Lihat Berkas'}
                          </p>
                          {(doc.fileSize || doc.uploadedAt) && (
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {[doc.fileSize, doc.uploadedAt].filter(Boolean).join(' • ')}
                            </p>
                          )}
                        </div>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-400 text-xs">
                        <MinusCircle size={14} className="shrink-0" />
                        <span>
                          Tidak Berlaku
                          {doc.isAlihProgram ? ' (Mahasiswa Jalur Reguler)' : ''}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {!loading && documentItems.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-400">
                  Belum ada dokumen persyaratan yang terunggah.
                </div>
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-white text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-3.5 pl-6 pr-3 w-14">NO</th>
                    <th className="py-3.5 px-4">DOKUMEN STATUTER</th>
                    <th className="py-3.5 pl-4 pr-6 w-[360px]">BERKAS / TAUTAN TERUNGGAH</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {documentItems.map((doc, idx) => (
                    <tr key={doc.id || idx} className="hover:bg-slate-50/60 transition">
                      <td className="py-4 pl-6 pr-3 font-medium text-slate-400 align-top">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-4 px-4 align-top">
                        <p className="font-bold text-slate-900">{doc.title}</p>
                        {doc.subtitle && (
                          <p className="mt-0.5 text-[11px] text-slate-400">{doc.subtitle}</p>
                        )}
                      </td>
                      <td className="py-4 pl-4 pr-6 align-top max-w-[360px]">
                        {doc.fieldValueId || doc.href ? (
                          <button
                            type="button"
                            onClick={() => handleOpenDocument(doc)}
                            disabled={openingDocId === doc.id}
                            className="group flex items-start gap-2.5 text-left min-w-0 cursor-pointer disabled:opacity-60"
                          >
                            {openingDocId === doc.id ? (
                              <Loader2
                                size={16}
                                className="mt-0.5 shrink-0 animate-spin text-[#173b6d]"
                              />
                            ) : (
                              <FileText
                                size={16}
                                className="mt-0.5 shrink-0 text-[#c23b22] group-hover:scale-105 transition"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-bold text-[#173b6d] group-hover:underline">
                                {doc.fileName || 'Lihat Berkas'}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {[doc.fileSize, doc.uploadedAt].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                          </button>
                        ) : (
                          <div className="flex items-start gap-2 text-slate-400">
                            <MinusCircle size={15} className="mt-0.5 shrink-0" />
                            <div>
                              <p className="font-semibold text-slate-500">Tidak Berlaku</p>
                              <p className="text-[11px] text-slate-400">
                                {doc.isAlihProgram
                                  ? 'Mahasiswa Jalur Reguler'
                                  : 'Tidak ada berkas diunggah'}
                              </p>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!loading && documentItems.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-xs text-slate-400">
                        Belum ada dokumen persyaratan yang terunggah.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}