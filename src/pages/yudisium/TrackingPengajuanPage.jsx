import { useState, useEffect, useMemo } from 'react'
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
import { clearUser, logout } from '../../services/auth'
import { formatDate } from '../../services/normalize'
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

function resolveSyncedTracking(pengajuan, user) {
  const { mode: baseMode, step: rawStep } = trackingState(pengajuan, user)
  const rawObj = pengajuan?.raw || pengajuan || {}
  const baObj = rawObj?.berita_acara || pengajuan?.berita_acara || {}
  const trackerObj = pengajuan?.tracker || rawObj?.tracker || {}
  const trackerStep = Number(trackerObj?.tahap_aktif ?? pengajuan?.tahapAktif ?? 0)

  const subStatus = String(
    pengajuan?.status || rawObj?.status || rawObj?.status_pengajuan || ''
  ).toLowerCase()
  const baStatus = String(
    baObj?.status || baObj?.status_berita_acara || ''
  ).toLowerCase()

  const isRevision =
    baseMode === 'ditolak' ||
    baseMode === 'revisi' ||
    ['revision_required', 'returned', 'dikembalikan', 'ditolak', 'revisi'].includes(subStatus)

  const isSuspended =
    baseMode === 'skorsing' ||
    ['suspended', 'skorsing', 'ditangguhkan'].includes(subStatus) ||
    ['suspended', 'skorsing', 'ditangguhkan'].includes(baStatus)

  const hasKadepDone = Boolean(
    rawObj?.kadep_signed_at ||
      rawObj?.kadep_approved_at ||
      baObj?.kadep_signed_at ||
      baObj?.kadep_approved_at ||
      ['signed_kadep', 'approved_kadep'].includes(subStatus) ||
      ['signed_kadep'].includes(baStatus)
  )

  const hasManitDone = Boolean(
    rawObj?.manit_signed_at ||
      rawObj?.manit_approved_at ||
      baObj?.manit_signed_at ||
      baObj?.manit_approved_at ||
      ['signed_manit', 'approved_manit', 'waiting_kadep', 'menunggu_kadep'].includes(subStatus) ||
      ['signed_manit', 'waiting_kadep'].includes(baStatus)
  )

  const hasKaprodiDone = Boolean(
    rawObj?.kaprodi_approved_at ||
      rawObj?.kaprodi_validated_at ||
      baObj?.kaprodi_approved_at ||
      baObj?.kaprodi_validated_at ||
      rawObj?.is_kaprodi_approved === true ||
      baObj?.is_kaprodi_approved === true ||
      [
        'approved_kaprodi',
        'kaprodi_approved',
        'waiting_manit',
        'menunggu_manit',
      ].includes(subStatus) ||
      ['approved_kaprodi', 'waiting_manit'].includes(baStatus)
  )

  const hasStudentConfirmedBa = Boolean(
    rawObj?.student_confirmed_at ||
      rawObj?.confirmed_by_student_at ||
      rawObj?.draft_confirmed_at ||
      rawObj?.verified_draft_at ||
      baObj?.student_confirmed_at ||
      baObj?.confirmed_by_student_at ||
      baObj?.draft_confirmed_at ||
      [
        'confirmed_by_student',
        'draft_verified',
        'waiting_kaprodi',
        'menunggu_kaprodi',
        'menunggu_validasi_kaprodi',
      ].includes(subStatus) ||
      ['confirmed_by_student', 'waiting_kaprodi', 'menunggu_validasi_kaprodi'].includes(baStatus)
  )

  const isFinished =
    !isSuspended &&
    !isRevision &&
    (baseMode === 'selesai' ||
      baseMode === 'disetujui' ||
      trackerStep === 7 ||
      hasKadepDone ||
      ['completed', 'published', 'terbit', 'selesai'].includes(subStatus) ||
      ['published', 'completed', 'issued', 'terbit'].includes(baStatus))

  let inferredStep = rawStep || 1
  if (isSuspended) {
    inferredStep = rawStep || 6
  } else if (isRevision) {
    inferredStep = rawStep || 2
  } else if (Number.isFinite(trackerStep) && trackerStep >= 1 && trackerStep <= 7) {
    inferredStep = trackerStep
  } else if (isFinished) {
    inferredStep = 7
  } else if (hasManitDone) {
    inferredStep = 6
  } else if (hasKaprodiDone) {
    inferredStep = 5
  } else if (hasStudentConfirmedBa) {
    inferredStep = 4
  }

  const activeStep =
    isSuspended || isRevision
      ? inferredStep
      : Number.isFinite(trackerStep) && trackerStep >= 1 && trackerStep <= 7
        ? trackerStep
        : Math.max(rawStep || 1, inferredStep)

  return {
    status: isSuspended ? 'skorsing' : isFinished ? 'selesai' : baseMode,
    activeStep,
    isRevision,
    isSuspended,
    isFinished,
    rawObj,
    baObj,
    trackerTahapan: Array.isArray(trackerObj?.tahapan) ? trackerObj.tahapan : [],
  }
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
            className="shadow-lg absolute -right-12 top-5 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/20 text-white backdrop-blur-md transition hover:bg-white/30 lg:hidden"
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
            className="flex h-[43px] w-full items-center gap-4 rounded-xl bg-[#2D628F] px-4 text-left text-white shadow-sm"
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
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#c7cbd1]">
      <div className="absolute top-[22%] h-[36%] w-[36%] rounded-full bg-white" />
      <div className="absolute bottom-[-10%] h-[50%] w-[75%] rounded-full bg-white" />
    </div>
  )

  return (
    <header className="fixed left-0 right-0 top-0 z-30 flex h-[76px] items-center justify-between border-b border-gray-100 bg-white px-4 sm:h-[88px] lg:left-[272px] lg:px-8">
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="shrink-0 rounded-xl p-2 text-[#172f55] transition hover:bg-gray-100 lg:hidden"
          aria-label="Buka Menu"
        >
          <Menu size={22} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold leading-tight text-gray-950 sm:text-xl lg:text-[28px]">
            Pengajuan Yudisium
          </h1>
          <p className="mt-0.5 hidden text-xs text-gray-500 sm:block lg:text-sm">
            Sistem Informasi Yudisium Terpadu DTEDI SV UGM
          </p>
        </div>
      </div>

      <div className="relative shrink-0">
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
          <div className="shadow-xl absolute right-0 top-[54px] z-50 w-[290px] overflow-hidden rounded-[24px] border border-gray-200/80 bg-white p-5 sm:top-[58px] sm:w-[380px] sm:p-6">
            <div className="border-b border-gray-100 pb-4">
              <p className="truncate text-left text-xs font-semibold text-gray-400">{email}</p>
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
  const isRevisionSubmitted = Boolean(location.state?.isRevision)

  const user = useCurrentUser()
  const { pengajuan, loading, error, refetch } = useMyPengajuan()

  useEffect(() => {
    if (location.state?.submissionSuccess) {
      setShowSuccessBanner(true)
      window.history.replaceState({}, document.title)
    }
  }, [location.state])

  useEffect(() => {
    let active = true
    Promise.all([getActiveForm().catch(() => null), listProgramStudi().catch(() => [])]).then(
      ([formRes, prodisRes]) => {
        if (!active) return
        if (formRes) setNormalizedForm(normalizeActiveForm(formRes))
        if (Array.isArray(prodisRes)) setProdiList(prodisRes)
      }
    )
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (typeof refetch !== 'function') return
    const onStatusUpdated = () => refetch()
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refetch()
    }
    const onStorage = (e) => {
      if (e.key === 'siyudis_status_updated_at') refetch()
    }
    window.addEventListener('siyudis-status-updated', onStatusUpdated)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('siyudis-status-updated', onStatusUpdated)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [refetch])

  const { activeStep, isRevision, isSuspended, isFinished, rawObj, baObj, trackerTahapan } =
    useMemo(() => resolveSyncedTracking(pengajuan, user), [pengajuan, user])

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
      date: dates[1] || rawObj?.submitted_at || rawObj?.created_at || '',
    },
    {
      title: 'Verifikasi Pengajuan Yudisium',
      desc: 'Staf akademik memeriksa berkas',
      date: dates[2] || rawObj?.verified_at || '',
    },
    {
      title: 'Verifikasi Draft Berita Acara',
      desc: 'Anda memeriksa data draft BA',
      date:
        dates[3] ||
        rawObj?.student_confirmed_at ||
        baObj?.student_confirmed_at ||
        '',
    },
    {
      title: 'Validasi Kaprodi',
      desc: 'Review & persetujuan',
      date:
        dates[4] ||
        rawObj?.kaprodi_approved_at ||
        rawObj?.kaprodi_validated_at ||
        baObj?.kaprodi_approved_at ||
        '',
    },
    {
      title: 'Pengesahan Manit',
      desc: 'TTE Manit setelah Kaprodi',
      date:
        dates[5] ||
        rawObj?.manit_signed_at ||
        rawObj?.manit_approved_at ||
        baObj?.manit_signed_at ||
        '',
    },
    {
      title: 'Pengesahan Kadep',
      desc: 'TTE Kadep setelah Manit',
      date:
        dates[6] ||
        rawObj?.kadep_signed_at ||
        rawObj?.kadep_approved_at ||
        baObj?.kadep_signed_at ||
        '',
    },
    {
      title: 'Penerbitan Berita Acara Final',
      desc: 'Berita Acara sah TTE siap unduh',
      date: dates[7] || baObj?.issued_at || '',
    },
  ]

  const suspendedStepNum = isSuspended ? activeStep || 6 : null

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

  const activeStepBanner = useMemo(() => {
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
      }
    }
    if (activeStep === 5) {
      return {
        title: 'Pengesahan Manajer Akademik (Manit) Sedang Berlangsung',
        desc: 'Pengajuan telah divalidasi Kaprodi dan sedang menunggu tanda tangan elektronik (TTE) Manit.',
      }
    }
    if (activeStep === 6) {
      return {
        title: 'Pengesahan Ketua Departemen (Kadep) Sedang Berlangsung',
        desc: 'Pengajuan telah disahkan Manit dan sedang menunggu tanda tangan elektronik (TTE) Ketua Departemen.',
      }
    }
    return {
      title: 'Verifikasi Berkas Sedang Berlangsung',
      desc: 'Pengajuan telah diterima dan sedang diproses sesuai tahapan verifikasi akademik DTEDI SV UGM.',
    }
  }, [activeStep])

  const renderStepCircle = (stepNum, state) => {
    if (state.isStepSuspended) {
      return (
        <div className="shadow-xs flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#C93B2B] bg-[#FDF2F2] text-[#C93B2B] sm:h-10 sm:w-10">
          <Ban size={17} strokeWidth={2.2} />
        </div>
      )
    }
    if (state.isFinalPublishedStep) {
      return (
        <div className="shadow-xs flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#173b6d] sm:h-10 sm:w-10">
          <span className="h-4 w-4 rounded-full border-[3.5px] border-[#FFD32A]" />
        </div>
      )
    }
    if (state.isCompleted) {
      return (
        <div className="shadow-xs flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#173b6d] text-white sm:h-10 sm:w-10">
          <Check size={17} strokeWidth={2.8} />
        </div>
      )
    }
    if (state.isActive) {
      return (
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 bg-white text-sm font-bold shadow-md ring-4 sm:h-10 sm:w-10 sm:text-base ${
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
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e9ecef] text-xs font-semibold text-slate-500 sm:h-10 sm:w-10 sm:text-sm">
        {stepNum}
      </div>
    )
  }

  const getStepFlags = (stepNum) => {
    const apiItem = trackerTahapan.find((t) => Number(t?.no) === stepNum)
    const apiStatus = String(apiItem?.status || '').toLowerCase()

    const isStepSuspended = isSuspended && stepNum === suspendedStepNum
    const isStepDeferred = isSuspended && stepNum > suspendedStepNum
    const isFinalPublishedStep = stepNum === 7 && isFinished

    const isCompleted =
      !isStepSuspended &&
      !isStepDeferred &&
      !isFinalPublishedStep &&
      (apiStatus === 'selesai' || stepNum < activeStep)

    const isActive =
      !isSuspended &&
      !isFinalPublishedStep &&
      !isCompleted &&
      (apiStatus === 'berjalan' || stepNum === activeStep)

    return { isStepSuspended, isStepDeferred, isFinalPublishedStep, isCompleted, isActive }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#EEF3F8] text-[#111827]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onOpenSidebar={() => setSidebarOpen(true)} />

      <main className="ml-0 pt-[76px] sm:pt-[88px] lg:ml-[272px]">
        <div className="mx-auto max-w-[1090px] space-y-5 px-3.5 py-5 sm:space-y-6 sm:px-7 sm:py-8">
          {showSuccessBanner && (
            <div className="shadow-xs flex items-start justify-between gap-3.5 rounded-2xl border border-emerald-200 bg-[#ecfdf5] p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <CheckCircle2 size={21} strokeWidth={2.3} />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-emerald-950 sm:text-sm">
                    {isRevisionSubmitted
                      ? 'Perbaikan Pengajuan Yudisium Berhasil Dikirim!'
                      : 'Pengajuan Yudisium Berhasil Dikirim!'}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                    {isRevisionSubmitted
                      ? 'Berkas dan data perbaikan Anda telah terkirim ke Staf Akademik DTEDI SV UGM untuk diperiksa kembali.'
                      : 'Berkas dan data pengajuan yudisium Anda telah terkirim ke Staf Akademik DTEDI SV UGM.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSuccessBanner(false)}
                className="shrink-0 rounded-lg p-1 text-emerald-700 transition hover:bg-emerald-100"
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

          <div className="space-y-5 rounded-2xl bg-white p-4 shadow-sm sm:space-y-6 sm:p-8">
            <div className="flex flex-col justify-between gap-3.5 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:gap-4 sm:pb-5">
              <div className="flex items-start gap-3 sm:items-center">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef4ff] text-[#173b6d]">
                  <ClipboardList size={21} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold leading-snug text-gray-950 sm:text-lg">
                    Pelacakan Progres Pengajuan Yudisium
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-gray-500 sm:text-sm">
                    Pantau perkembangan tahapan kelulusan dan pengesahan Berita Acara secara real-time
                  </p>
                </div>
              </div>

              {canEditSubmission && (
                <button
                  type="button"
                  onClick={() => navigate('/pengajuan-yudisium/edit')}
                  className={`inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition sm:w-auto sm:py-2 ${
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

            <div className="space-y-0 pt-1 md:hidden">
              {steps.map((step, idx) => {
                const stepNum = idx + 1
                const isLast = idx === steps.length - 1
                const state = getStepFlags(stepNum)

                return (
                  <div key={stepNum} className="relative flex gap-3.5 pb-5 last:pb-1">
                    {!isLast && (
                      <div
                        className={`absolute bottom-0 left-[17px] top-10 w-[2.5px] ${
                          state.isCompleted ? 'bg-[#173b6d]' : 'bg-slate-200'
                        }`}
                      />
                    )}

                    <div className="relative z-10">{renderStepCircle(stepNum, state)}</div>

                    <div className="min-w-0 flex-1 pt-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4
                          className={`text-xs font-bold leading-snug ${
                            state.isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-900'
                          }`}
                        >
                          {step.title}
                        </h4>

                        {state.isStepSuspended && (
                          <span className="text-[11px] font-bold text-[#C93B2B]">
                            ⊘ Ditangguhkan
                          </span>
                        )}
                        {state.isStepDeferred && (
                          <span className="text-[11px] text-slate-400">Ditunda</span>
                        )}
                        {state.isActive && (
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
                        {(state.isCompleted || state.isFinalPublishedStep) && (
                          <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                            <Check size={12} strokeWidth={2.8} /> Selesai
                          </span>
                        )}
                        {!state.isStepSuspended &&
                          !state.isStepDeferred &&
                          !state.isCompleted &&
                          !state.isFinalPublishedStep &&
                          !state.isActive && <span className="text-[11px] text-slate-400">Menunggu</span>}
                      </div>

                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                        {step.desc}
                      </p>

                      {(state.isCompleted || state.isFinalPublishedStep || state.isStepSuspended) &&
                        step.date && (
                          <p
                            className={`mt-1 text-[11px] font-medium ${
                              state.isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-600'
                            }`}
                          >
                            {formatDate(step.date) || step.date}
                          </p>
                        )}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="hidden overflow-x-auto pb-2 pt-2 md:block">
              <div className="relative min-w-[840px] px-4">
                <div className="absolute left-[7.14%] right-[7.14%] top-[20px] -z-0 h-[4px] bg-slate-200" />
                <div
                  className="absolute left-[7.14%] top-[20px] -z-0 h-[4px] bg-[#173b6d] transition-all duration-500"
                  style={{
                    width: `${
                      ((Math.max(1, isSuspended ? suspendedStepNum : Math.min(activeStep, 7)) - 1) /
                        6) *
                      85.72
                    }%`,
                  }}
                />

                <div className="relative z-10 grid grid-cols-7 gap-2 text-center">
                  {steps.map((step, idx) => {
                    const stepNum = idx + 1
                    const state = getStepFlags(stepNum)

                    return (
                      <div key={stepNum} className="flex flex-col items-center">
                        {renderStepCircle(stepNum, state)}

                        <div className="mt-3.5 flex flex-col items-center justify-start px-1">
                          <h4
                            className={`text-xs font-bold leading-snug ${
                              state.isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-900'
                            }`}
                          >
                            {step.title}
                          </h4>
                          <p className="mt-1.5 text-[11px] leading-tight text-slate-500">
                            {step.desc}
                          </p>
                        </div>

                        <div className="mt-2.5 flex items-center justify-center">
                          {state.isStepSuspended && (
                            <span className="text-[11px] font-bold text-[#C93B2B]">
                              ⊘ Ditangguhkan
                            </span>
                          )}

                          {state.isStepDeferred && (
                            <span className="text-[11px] font-normal text-slate-400">Ditunda</span>
                          )}

                          {state.isActive && (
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

                          {(state.isCompleted || state.isFinalPublishedStep) && (
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                              <Check size={13} strokeWidth={2.8} /> Selesai
                            </span>
                          )}

                          {!state.isStepSuspended &&
                            !state.isStepDeferred &&
                            !state.isCompleted &&
                            !state.isFinalPublishedStep &&
                            !state.isActive && (
                              <span className="text-[11px] font-normal text-slate-400">
                                Menunggu
                              </span>
                            )}
                        </div>

                        {(state.isCompleted || state.isFinalPublishedStep || state.isStepSuspended) &&
                          step.date && (
                            <p
                              className={`mt-1 text-[11px] font-medium ${
                                state.isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-700'
                              }`}
                            >
                              {formatDate(step.date) || step.date}
                            </p>
                          )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {isSuspended ? (
              <div className="flex items-start gap-3.5 rounded-xl bg-[#FDF2F2] p-4 sm:gap-4 sm:p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C53929] text-white">
                  <ShieldAlert size={20} strokeWidth={2.1} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-[#B42318] sm:text-sm">
                    Pengajuan Yudisium Anda Dibatalkan Sementara (Masa Skorsing)
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#912018]">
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
              <div className="flex items-start gap-3.5 rounded-xl border border-[#fde68a] bg-[#fffdf0] p-4 sm:gap-4 sm:p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#78350f] text-white">
                  <AlertTriangle size={20} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-gray-900 sm:text-sm">
                    Pengajuan Yudisium Anda Dikembalikan oleh Staf Akademik
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600">
                    Terdapat hal yang perlu diperbaiki pada pengajuan yudisium Anda:
                    {revisionNote ? (
                      <span className="mt-1 block whitespace-pre-line font-medium text-gray-800">
                        {revisionNote}
                      </span>
                    ) : (
                      <span className="mt-1 block italic text-gray-500">
                        Silakan klik &ldquo;Perbaiki Pengajuan Yudisium&rdquo; untuk meninjau dan
                        memperbarui berkas/data Anda.
                      </span>
                    )}
                  </p>
                </div>
              </div>
            ) : isFinished ? (
              <div className="space-y-4">
                <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-emerald-200 bg-[#f0fdf4] p-4 sm:flex-row sm:items-center sm:p-5">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <ShieldCheck size={20} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-emerald-950 sm:text-sm">
                        Berita Acara Kelulusan Telah Terbit &amp; Sah
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                        Dokumen resmi Berita Acara kelulusan Anda telah ditandatangani secara
                        elektronik oleh pengurus pleno departemen dan siap diunduh untuk syarat
                        wisuda.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/berita-acara')}
                    className="shadow-xs flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#142f57] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0f2444] sm:w-auto"
                  >
                    <span>Unduh Berita Acara Resmi</span>
                    <ArrowRight size={14} />
                  </button>
                </div>

                <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-[#f8fafc] p-4 sm:p-6">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff2ca] text-[#8a6b00]">
                      <ClipboardList size={18} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-gray-900 sm:text-sm">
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
                        className="flex items-start gap-3 rounded-xl border border-[#dbe1ef] bg-[#f0f3fc] p-4"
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
              <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-[#c7dcfa] bg-[#eef5ff] p-4 sm:flex-row sm:items-center sm:p-5">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#142f57] text-[#FFD32A]">
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 sm:text-sm">
                      {activeStepBanner.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {activeStepBanner.desc}
                    </p>
                  </div>
                </div>

                {activeStepBanner.actionPath && (
                  <button
                    type="button"
                    onClick={() => navigate(activeStepBanner.actionPath)}
                    className="shadow-xs flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#142f57] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0f2444] sm:w-auto"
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
              <h2 className="text-base font-bold text-[#172f55] sm:text-xl">Identitas Diri</h2>
            </div>

            <div className="flex flex-col items-center gap-5 p-4 sm:flex-row sm:items-start sm:gap-6 sm:p-8">
              <div className="flex h-[132px] w-[100px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[#f1f5f9]">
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

              <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 sm:gap-y-5 lg:grid-cols-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    NAMA LENGKAP
                  </p>
                  <p className="mt-1 break-words text-sm font-bold text-slate-900">{studentName}</p>
                </div>

                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    NOMOR INDUK MAHASISWA (NIM)
                  </p>
                  <p className="mt-1 break-words text-sm font-bold text-slate-900">{studentNim}</p>
                </div>

                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    PROGRAM STUDI
                  </p>
                  <p className="mt-1 break-words text-sm font-bold text-slate-900">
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
                        className="mt-1 inline-flex items-center gap-1.5 break-all text-sm font-bold text-[#c23b22] hover:underline"
                      >
                        <ExternalLink size={14} className="shrink-0" />
                        <span>{item.value.replace(/^https?:\/\/(www\.)?/i, '')}</span>
                      </a>
                    ) : (
                      <p className="mt-1 break-words text-sm font-bold text-slate-900">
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
              <h2 className="text-base font-bold text-[#172f55] sm:text-xl">Dokumen Persyaratan</h2>
            </div>

            <div className="divide-y divide-slate-100 md:hidden">
              {documentItems.map((doc, idx) => (
                <div key={doc.id || idx} className="space-y-2.5 p-4">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0 text-xs font-bold text-slate-400">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-snug text-slate-900">{doc.title}</p>
                      {doc.subtitle && (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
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
                        className="group flex w-full min-w-0 cursor-pointer items-start gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-2.5 text-left disabled:opacity-60"
                      >
                        {openingDocId === doc.id ? (
                          <Loader2
                            size={15}
                            className="mt-0.5 shrink-0 animate-spin text-[#173b6d]"
                          />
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
                      <div className="flex items-center gap-2 text-xs text-slate-400">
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

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-white text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="w-14 py-3.5 pl-6 pr-3">NO</th>
                    <th className="px-4 py-3.5">DOKUMEN STATUTER</th>
                    <th className="w-[360px] py-3.5 pl-4 pr-6">BERKAS / TAUTAN TERUNGGAH</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {documentItems.map((doc, idx) => (
                    <tr key={doc.id || idx} className="transition hover:bg-slate-50/60">
                      <td className="py-4 pl-6 pr-3 align-top font-medium text-slate-400">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-4 py-4 align-top">
                        <p className="font-bold text-slate-900">{doc.title}</p>
                        {doc.subtitle && (
                          <p className="mt-0.5 text-[11px] text-slate-400">{doc.subtitle}</p>
                        )}
                      </td>
                      <td className="max-w-[360px] py-4 pl-4 pr-6 align-top">
                        {doc.fieldValueId || doc.href ? (
                          <button
                            type="button"
                            onClick={() => handleOpenDocument(doc)}
                            disabled={openingDocId === doc.id}
                            className="group flex min-w-0 cursor-pointer items-start gap-2.5 text-left disabled:opacity-60"
                          >
                            {openingDocId === doc.id ? (
                              <Loader2
                                size={16}
                                className="mt-0.5 shrink-0 animate-spin text-[#173b6d]"
                              />
                            ) : (
                              <FileText
                                size={16}
                                className="mt-0.5 shrink-0 text-[#c23b22] transition group-hover:scale-105"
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