import { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Home,
  FileText,
  ShieldCheck,
  ShieldAlert,
  BookOpen,
  Clock3,
  FilePlus2,
  Check,
  Award,
  Pencil,
  Eye,
  ClipboardList,
  Menu,
  X,
  Lock,
  AlertCircle,
  AlertTriangle,
  Ban,
  Loader2,
  UserRound,
  LogOut,
} from 'lucide-react'

import { clearSession, logout } from '../../services/auth'
import { errorMessage } from '../../services/api'
import { formatDate, normalizeBaStatus } from '../../services/normalize'
import { getActiveForm, getMyPengajuan } from '../../services/mahasiswaApi'
import {
  findEventObject,
  getSuspensionInfo,
  normalizeMyPengajuan,
} from '../../services/mahasiswaStatus'
import useCurrentUser from '../../hooks/useCurrentUser'
import ugmLogo from '../../assets/ugm-logo.png'

const DEFAULT_STATUS = {
  registrationOpen: false,
  isSuspended: false,
  suspensionEndDate: null,
  suspensionDurationLabel: '',
  suspensionPeriodName: '',
  suspensionReason: '',
  suspendedAtStep: 6,
  isPostSuspensionReady: false,
  isReturned: false,
  revisionNote: '',
  periode: null,
  tahap1: { status: 'not_started', submittedAt: null, completedAt: null },
  tahap2: { status: 'waiting', completedAt: null },
  tahap3: { status: 'waiting', draftBAAvailable: false, studentConfirmed: false, completedAt: null },
  tahap4: { status: 'waiting', completedAt: null },
  tahap5: { status: 'waiting', completedAt: null },
  tahap6: { status: 'waiting', completedAt: null, suspendedAt: null },
  tahap7: { status: 'waiting', issuedAt: null },
}

function parseStartDateMs(value) {
  if (!value) return null
  const str = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T00:00:00`).getTime()
  }
  const ms = new Date(str).getTime()
  return Number.isNaN(ms) ? null : ms
}

function parseEndDateMs(value) {
  if (!value) return null
  const str = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T23:59:59`).getTime()
  }
  const ms = new Date(str).getTime()
  return Number.isNaN(ms) ? null : ms
}

function pickLatestBa(raw) {
  if (!raw) return null
  if (Array.isArray(raw)) return raw[raw.length - 1] ?? null
  return typeof raw === 'object' ? raw : null
}

function mapBackendToStatus(activeEvent, normalizedPengajuan, user) {
  const submission = normalizedPengajuan?.raw ?? normalizedPengajuan ?? null

  const nowMs = Date.now()
  const startMs = parseStartDateMs(activeEvent?.tgl_buka)
  const endMs = parseEndDateMs(activeEvent?.tgl_tutup)

  const inWindow =
    (startMs === null || startMs <= nowMs) && (endMs === null || endMs >= nowMs)

  const isEventOpen = Boolean(
    activeEvent &&
      inWindow &&
      (activeEvent.is_active === undefined ||
        activeEvent.is_active === true ||
        activeEvent.is_active === 1 ||
        activeEvent.status === 'active' ||
        activeEvent.status === 'open')
  )

  const periode = activeEvent
    ? {
        id: activeEvent.id,
        nama: activeEvent.nama_event || activeEvent.nama || 'Periode Yudisium',
        tglMulai:
          activeEvent.tgl_buka ||
          activeEvent.tgl_mulai ||
          activeEvent.tanggal_mulai ||
          null,
        tglSelesai:
          activeEvent.tgl_tutup ||
          activeEvent.tgl_selesai ||
          activeEvent.tanggal_selesai ||
          null,
        tglYudisium: activeEvent.tgl_yudisium || activeEvent.tanggal_yudisium || null,
      }
    : null

  const st = String(submission?.status || '').toLowerCase()
  const suspension = getSuspensionInfo(user, normalizedPengajuan)

  const latestBaEarly = pickLatestBa(
    normalizedPengajuan?.berita_acara ??
      submission?.berita_acara ??
      normalizedPengajuan?.beritaAcara ??
      null
  )
  const rawBaStatusEarly =
    normalizedPengajuan?.beritaAcaraStatus ??
    submission?.berita_acara_status ??
    latestBaEarly?.status ??
    ''

  const isSuspended = Boolean(suspension.isSuspended)
  const suspensionEndDate = suspension.endDate || submission?.skorsing_selesai_at || null
  const suspensionDurationLabel = suspension.durasi || submission?.durasi_skorsing || ''
  const suspensionReason =
    suspension.alasan ||
    submission?.alasan_skorsing ||
    submission?.catatan_revisi_internal ||
    ''

  const isPostSuspensionReady = Boolean(
    !isSuspended &&
      (submission?.is_post_suspension === true ||
        submission?.ex_suspended === true ||
        st === 'ready_resubmit')
  )

  if (!submission) {
    return {
      ...DEFAULT_STATUS,
      registrationOpen: isEventOpen,
      isSuspended,
      suspensionEndDate,
      suspensionDurationLabel,
      suspensionPeriodName: suspension.periode || periode?.nama || '',
      suspensionReason,
      periode,
    }
  }

  const latestBa = latestBaEarly
  const rawBaStatus = rawBaStatusEarly
  const normalizedBa = rawBaStatus ? normalizeBaStatus(rawBaStatus) : ''
  const baStatus = String(rawBaStatus || '').toLowerCase()

  const isReturned =
    !isSuspended &&
    (['dikembalikan', 'ditolak', 'revision_required', 'returned'].includes(st) ||
      normalizedBa === 'revision_requested')
  const revisionNote =
    submission.catatan_revisi_internal ||
    submission.catatan_koreksi_mahasiswa ||
    submission.revision_note ||
    ''

  const submittedAt = submission.submitted_at || submission.created_at || null
  const verifiedAt = submission.verified_at || null
  const confirmedAt = submission.student_confirmed_at || submission.confirmed_at || null
  const kaprodiAt = submission.kaprodi_approved_at || null
  const manitAt = submission.manit_signed_at || null
  const kadepAt = submission.kadep_signed_at || null
  const suspendedAt =
    submission.suspended_at ||
    latestBa?.suspended_at ||
    submission.updated_at ||
    kadepAt ||
    manitAt ||
    null
  const issuedAt = latestBa?.issued_at || kadepAt || null

  const t1Done = st !== '' && st !== 'draft' && st !== 'not_started'
  const t2Done =
    !isReturned &&
    (Boolean(verifiedAt) ||
      [
        'verified_akademik',
        'waiting_student_confirmation',
        'student_revision_requested',
        'confirmed_by_student',
        'final_checked_akademik',
        'submitted_to_kaprodi',
        'approved_kaprodi',
        'signed_manit',
        'signed_kadep',
        'completed',
      ].includes(st))

  const draftAvailable =
    !isReturned &&
    (Boolean(confirmedAt) ||
      Boolean(normalizedBa) ||
      [
        'waiting_student_confirmation',
        'student_revision_requested',
        'confirmed_by_student',
        'final_checked_akademik',
        'submitted_to_kaprodi',
        'approved_kaprodi',
        'signed_manit',
        'signed_kadep',
        'completed',
      ].includes(st))

  const studentConfirmed =
    !isReturned &&
    (Boolean(confirmedAt) ||
      [
        'confirmed_by_student',
        'final_checked_akademik',
        'submitted_to_kaprodi',
        'approved_kaprodi',
        'signed_manit',
        'signed_kadep',
        'completed',
      ].includes(st))

  const kaprodiDone =
    !isReturned &&
    (Boolean(kaprodiAt) ||
      ['approved_kaprodi', 'signed_manit', 'signed_kadep', 'completed'].includes(st) ||
      [
        'approved_kaprodi',
        'approved_manit',
        'approved_kadep',
        'completed',
        'published',
      ].includes(normalizedBa) ||
      [
        'approved_kaprodi',
        'signed_manit',
        'signed_kadep',
        'published',
        'completed',
      ].includes(baStatus))

  const manitDone =
    !isReturned &&
    (Boolean(manitAt) ||
      ['signed_manit', 'signed_kadep', 'completed'].includes(st) ||
      ['approved_manit', 'approved_kadep', 'completed', 'published'].includes(normalizedBa) ||
      ['signed_manit', 'signed_kadep', 'published', 'completed'].includes(baStatus))

  const kadepDone =
    !isReturned &&
    !isSuspended &&
    (['signed_kadep', 'completed'].includes(st) ||
      ['approved_kadep', 'completed', 'published'].includes(normalizedBa) ||
      ['signed_kadep', 'published', 'completed'].includes(baStatus))

  const finalDone =
    !isReturned &&
    !isSuspended &&
    (st === 'completed' ||
      ['completed', 'approved_kadep', 'published'].includes(normalizedBa) ||
      ['published', 'completed', 'signed_kadep'].includes(baStatus))

  const rawSuspendedStep = Number(
    submission?.suspended_at_step ??
      latestBa?.suspended_at_step ??
      normalizedPengajuan?.trackerStep ??
      0
  )
  const suspendedAtStep =
    Number.isFinite(rawSuspendedStep) && rawSuspendedStep >= 1 && rawSuspendedStep <= 7
      ? rawSuspendedStep
      : !t1Done
        ? 0
        : !t2Done
          ? 2
          : !studentConfirmed
            ? 3
            : !kaprodiDone
              ? 4
              : !manitDone
                ? 5
                : 6

  return {
    registrationOpen: isEventOpen,
    isSuspended,
    suspensionEndDate,
    suspensionDurationLabel,
    suspensionPeriodName:
      suspension.periode || submission?.event?.nama_event || periode?.nama || '',
    suspensionReason,
    suspendedAtStep,
    isPostSuspensionReady,
    isReturned,
    revisionNote,
    periode,
    tahap1: {
      status: t1Done ? 'completed' : 'not_started',
      submittedAt,
      completedAt: submittedAt,
    },
    tahap2: {
      status: t2Done ? 'completed' : t1Done ? 'processing' : 'waiting',
      completedAt: verifiedAt,
    },
    tahap3: {
      status: studentConfirmed ? 'completed' : draftAvailable ? 'processing' : 'waiting',
      draftBAAvailable: draftAvailable,
      studentConfirmed,
      needsRevision:
        st === 'student_revision_requested' || normalizedBa === 'revision_requested',
      completedAt: confirmedAt,
    },
    tahap4: {
      status: kaprodiDone ? 'completed' : studentConfirmed ? 'processing' : 'waiting',
      completedAt: kaprodiAt,
    },
    tahap5: {
      status: manitDone ? 'completed' : kaprodiDone ? 'processing' : 'waiting',
      completedAt: manitAt,
    },
    tahap6: {
      status:
        isSuspended && suspendedAtStep === 6
          ? 'suspended'
          : kadepDone
            ? 'completed'
            : manitDone
              ? 'processing'
              : 'waiting',
      completedAt: kadepAt,
      suspendedAt,
    },
    tahap7: {
      status: finalDone ? 'completed' : kadepDone ? 'processing' : 'waiting',
      issuedAt,
    },
  }
}

function getCurrentStep(status) {
  if (status.tahap1.status === 'not_started') return 0
  if (status.isSuspended) return status.suspendedAtStep || 6
  if (status.tahap1.status !== 'completed') return 1
  if (status.tahap2.status !== 'completed') return 2
  if (status.tahap3.status !== 'completed' && !status.tahap3.studentConfirmed) return 3
  if (status.tahap4.status !== 'completed') return 4
  if (status.tahap5.status !== 'completed') return 5
  if (status.tahap6.status !== 'completed') return 6
  return 7
}

function StudentDashboard() {
  const navigate = useNavigate()
  const user = useCurrentUser()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef(null)
  const mountedRef = useRef(true)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [yudisiumStatus, setYudisiumStatus] = useState(DEFAULT_STATUS)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const fetchDashboardData = useCallback(async () => {
    try {
      const [formRes, pengajuanRes] = await Promise.allSettled([
        getActiveForm(),
        getMyPengajuan(),
      ])

      if (!mountedRef.current) return

      let normalizedSubmission = null
      if (pengajuanRes.status === 'rejected') {
        const statusCode = pengajuanRes.reason?.status ?? pengajuanRes.reason?.response?.status
        if (statusCode !== 404) {
          throw pengajuanRes.reason
        }
      } else if (pengajuanRes.value) {
        normalizedSubmission = normalizeMyPengajuan(pengajuanRes.value)
      }

      const activeEvent =
        formRes.status === 'fulfilled' && formRes.value
          ? findEventObject(formRes.value)
          : null

      const mapped = mapBackendToStatus(activeEvent, normalizedSubmission, user)
      setYudisiumStatus(mapped)
      try {
        sessionStorage.setItem('siyudis_yudisium_status', JSON.stringify(mapped))
      } catch {
      }
      setLoadError('')
    } catch (err) {
      if (!mountedRef.current) return
      setLoadError(errorMessage(err, 'Gagal memuat status yudisium dari server'))
    } finally {
      if (mountedRef.current) {
        setLoading(false)
      }
    }
  }, [user])

  useEffect(() => {
    fetchDashboardData()

    const handleStatusUpdated = () => {
      fetchDashboardData()
    }
    window.addEventListener('siyudis-status-updated', handleStatusUpdated)
    return () => {
      window.removeEventListener('siyudis-status-updated', handleStatusUpdated)
    }
  }, [fetchDashboardData])

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      clearSession()
    }
    setProfileOpen(false)
    navigate('/')
  }

  const displayName = user?.nama || user?.name || 'Mahasiswa'
  const email = user?.email || '-'
  const currentStep = getCurrentStep(yudisiumStatus)
  const hasSubmitted = yudisiumStatus.tahap1.status !== 'not_started'
  const isRegistrationOpen = Boolean(yudisiumStatus.registrationOpen)
  const isSuspended = Boolean(yudisiumStatus.isSuspended)
  const finalBAAvailable = yudisiumStatus.tahap7.status === 'completed' && !isSuspended

  return (
    <div className="min-h-screen bg-[#EEF3F8] text-[#111827]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs transition-opacity lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed left-0 top-0 z-50 h-screen w-[272px] bg-[#063E73] text-white transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarOpen && (
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="shadow-lg absolute -right-12 top-5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/20 text-white backdrop-blur-md transition hover:bg-white/30 lg:hidden"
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
              setSidebarOpen(false)
              navigate('/dashboard')
            }}
            className="flex h-[43px] w-full cursor-pointer items-center gap-4 rounded-xl bg-[#2D628F] px-4 text-left shadow-sm"
          >
            <Home size={20} strokeWidth={2} className="text-[#FFD32A]" />
            <span className="text-sm font-semibold">Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false)
              navigate('/pengajuan-yudisium')
            }}
            className="flex h-[43px] w-full cursor-pointer items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <FileText size={20} strokeWidth={1.8} />
            <span className="text-sm">Pengajuan Yudisium</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false)
              navigate('/berita-acara')
            }}
            className="flex h-[43px] w-full cursor-pointer items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <ShieldCheck size={20} strokeWidth={1.8} />
            <span className="text-sm">Berita Acara</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false)
              navigate('/panduan')
            }}
            className="flex h-[43px] w-full cursor-pointer items-center gap-4 rounded-xl px-4 text-left text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <BookOpen size={20} strokeWidth={1.8} />
            <span className="text-sm">Panduan &amp; Dokumen</span>
          </button>
        </nav>
      </aside>

      <div className="min-h-screen lg:ml-[272px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-100 bg-white px-4 sm:h-[78px] sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#063E73] transition hover:bg-slate-100 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu size={22} />
            </button>

            <div className="min-w-0">
              <h2 className="truncate text-[18px] font-bold leading-tight text-[#111111] sm:text-[23px] lg:text-[25px]">
                Dashboard Mahasiswa
              </h2>
              <p className="mt-0.5 hidden text-[12px] text-[#687588] sm:block">
                Sistem Informasi Yudisium Terpadu DTEDI SV UGM
              </p>
            </div>
          </div>

          <div ref={profileRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setProfileOpen((open) => !open)}
              className="flex cursor-pointer items-center gap-2.5 rounded-full px-1.5 py-1 transition hover:bg-gray-50"
            >
              <ProfileAvatar
                photo={user?.avatar || user?.photo || user?.foto}
                email={email}
                name={displayName}
                size="small"
              />

              <span className="hidden max-w-[230px] truncate text-[14px] font-bold text-[#111111] md:inline">
                {displayName}
              </span>
            </button>

            {profileOpen && (
              <div className="shadow-xl absolute right-0 top-[54px] z-50 w-[300px] overflow-hidden rounded-[24px] border border-gray-200/80 bg-white p-5 sm:w-[380px] sm:p-6">
                <div className="border-b border-gray-100 pb-4">
                  <p className="text-left text-xs font-semibold text-gray-400">{email}</p>
                </div>

                <div className="flex flex-col items-center py-5">
                  <div className="relative flex items-center justify-center">
                    <div className="shadow-xs rounded-full border-[5px] border-[#e8edf5]">
                      <ProfileAvatar
                        photo={user?.avatar || user?.photo || user?.foto}
                        email={email}
                        name={displayName}
                        size="large"
                      />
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
                    className="flex w-full cursor-pointer items-center gap-4 rounded-xl p-2.5 text-left transition hover:bg-gray-50"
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
                    className="flex w-full cursor-pointer items-center gap-4 rounded-xl p-2.5 text-left transition hover:bg-red-50/60"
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

        <main className="px-4 py-6 sm:px-7 sm:py-7">
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#174A7C] to-[#3B6498] px-6 py-6 text-white shadow-sm sm:px-10 sm:py-9">
            <div className="pointer-events-none absolute -top-12 right-20 h-40 w-40 rounded-full bg-white/[0.06]" />
            <div className="pointer-events-none absolute -bottom-10 -right-2 h-44 w-44 rounded-full bg-white/[0.06]" />

            <div className="relative z-10">
              <h1 className="text-[22px] font-bold leading-tight sm:text-[28px] lg:text-[30px]">
                Selamat Datang, {displayName}!
              </h1>
              <p className="mt-2 text-[13px] text-white/95 sm:mt-3 sm:text-[16px]">
                Pusat kendali dan layanan terpadu pendaftaran yudisium Sarjana Terapan DTEDI SV UGM.
              </p>
            </div>
          </section>

          {loadError && (
            <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] text-rose-700">
              {loadError}
            </div>
          )}

          {loading ? (
            <div className="mt-6 flex min-h-[220px] items-center justify-center gap-2 rounded-2xl bg-white text-[13px] text-[#687588] shadow-[0_5px_15px_rgba(0,0,0,0.06)]">
              <Loader2 size={16} className="animate-spin" />
              Memuat informasi yudisium...
            </div>
          ) : isSuspended && !hasSubmitted ? (
            <>
              <SuspendedEmptyDashboardView status={yudisiumStatus} />
              <QuickAccess
                navigate={navigate}
                status={yudisiumStatus}
                hasSubmitted={false}
                isRegistrationOpen={isRegistrationOpen}
                isSuspended={true}
                finalBAAvailable={false}
              />
            </>
          ) : (
            <>
              {!hasSubmitted && (
                <PeriodeStudentBanner
                  isOpen={isRegistrationOpen}
                  periode={yudisiumStatus.periode}
                  onAction={() => navigate('/pengajuan-yudisium')}
                />
              )}

              {!hasSubmitted && (
                <InitialDashboard
                  isRegistrationOpen={isRegistrationOpen}
                  navigate={navigate}
                />
              )}

              {hasSubmitted && (
                <>
                  <ProgressTracker
                    status={yudisiumStatus}
                    currentStep={currentStep}
                    navigate={navigate}
                    finalBAAvailable={finalBAAvailable}
                    isRegistrationOpen={isRegistrationOpen}
                    isSuspended={isSuspended}
                  />

                  <section className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
                    <StatusCard
                      title="STATUS PENGAJUAN"
                      icon={<Clock3 size={20} strokeWidth={1.7} />}
                      heading={getApplicationHeading(yudisiumStatus)}
                      badge={getApplicationBadge(yudisiumStatus)}
                      badgeType={getApplicationBadgeType(yudisiumStatus)}
                      description={getApplicationDescription(yudisiumStatus, finalBAAvailable)}
                    />

                    <StatusCard
                      title="STATUS BERITA ACARA"
                      icon={<FileText size={20} strokeWidth={1.7} />}
                      heading={getBAHeading(yudisiumStatus)}
                      badge={getBABadge(yudisiumStatus)}
                      badgeType={getBABadgeType(yudisiumStatus)}
                      description={getBADescription(yudisiumStatus)}
                    />
                  </section>
                </>
              )}

              <QuickAccess
                navigate={navigate}
                status={yudisiumStatus}
                hasSubmitted={hasSubmitted}
                isRegistrationOpen={isRegistrationOpen}
                isSuspended={isSuspended}
                finalBAAvailable={finalBAAvailable}
              />
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function SuspendedEmptyDashboardView({ status }) {
  const endDateFormatted = status.suspensionEndDate ? formatDate(status.suspensionEndDate) : null
  const periodName = status.suspensionPeriodName || status.periode?.nama || 'Periode yudisium'
  const durationText = status.suspensionDurationLabel
    ? `masa skorsing ${status.suspensionDurationLabel}`
    : 'masa skorsing'

  return (
    <>
      <section className="mt-5 flex flex-col justify-between gap-3 rounded-2xl border border-[#DCE3EB] bg-[#F8FAFC] px-5 py-3.5 shadow-[0_2px_8px_rgba(0,0,0,0.02)] sm:flex-row sm:items-center">
        <div className="flex items-start gap-3 sm:items-center">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[#475569] sm:mt-0">
            <Clock3 size={16} />
          </div>

          <div className="min-w-0">
            <p className="text-[12.5px] font-bold text-[#151C2D]">
              Data Yudisium Tetap Tersimpan
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Data dan dokumen lama dapat dilihat.{' '}
              {endDateFormatted
                ? `Pengajuan ulang tersedia mulai ${endDateFormatted}.`
                : 'Pengajuan ulang tersedia setelah masa skorsing berakhir.'}
            </p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-[#E2E8F0] px-4 py-2 text-[11px] font-semibold text-[#64748B] sm:self-center">
          Skorsing Aktif
          <Ban size={13} />
        </span>
      </section>

      <section className="mt-5 rounded-2xl bg-white px-5 py-9 text-center shadow-[0_5px_15px_rgba(0,0,0,0.07)] sm:px-7 sm:py-11">
        <div className="relative mx-auto mb-5 flex h-[80px] w-[80px] items-center justify-center rounded-[20px] border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] sm:h-[88px] sm:w-[88px]">
          <FilePlus2 size={38} strokeWidth={1.8} className="text-[#64748B]" />
          <span className="absolute -right-1 -top-2 h-4 w-4 rounded-full bg-[#94A3B8]" />
        </div>

        <h2 className="text-[20px] font-bold text-[#475569] sm:text-[28px]">
          Pendaftaran Terkunci Sementara
        </h2>

        <p className="mx-auto mt-2 max-w-[660px] text-[13px] leading-6 text-[#64748B] sm:text-[15px]">
          {periodName} sedang dibuka, tetapi Anda masih dalam {durationText}
          {endDateFormatted ? ` hingga ${endDateFormatted}` : ''}. Akses akan terbuka otomatis
          setelah masa skorsing berakhir.
        </p>

        <button
          type="button"
          disabled
          className="mt-6 inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-[#F1F5F9] px-7 py-3 text-[13px] font-bold text-[#94A3B8]"
        >
          Masa Skorsing Aktif
          <Lock size={14} />
        </button>
      </section>

      <section className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <StatusCard
          title="STATUS PENGAJUAN"
          icon={<Clock3 size={20} strokeWidth={1.7} />}
          heading="Hanya Lihat"
          badge="Hanya Lihat"
          badgeType="neutral"
          description={
            endDateFormatted
              ? `Akses dibuka kembali mulai ${endDateFormatted}`
              : 'Akses dibuka kembali setelah masa skorsing selesai'
          }
        />

        <StatusCard
          title="STATUS BERITA ACARA"
          icon={<FileText size={20} strokeWidth={1.7} />}
          heading="Belum Tersedia"
          badge="Belum Ada Draft"
          badgeType="neutral"
          description="Data tersimpan selama masa skorsing"
        />
      </section>
    </>
  )
}

function PeriodeStudentBanner({ isOpen, periode, onAction }) {
  return (
    <section className="mt-5 flex flex-col justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3.5 shadow-[0_3px_10px_rgba(0,0,0,0.03)] sm:flex-row sm:items-center">
      <div className="flex items-start gap-3 sm:items-center">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[#475569] sm:mt-0">
          <Clock3 size={16} />
        </div>

        <div className="min-w-0">
          <p className="text-[12.5px] font-bold text-[#151C2D]">
            {isOpen
              ? `${periode?.nama || 'Periode Yudisium'} sedang dibuka`
              : 'Pendaftaran Yudisium Saat Ini Sedang Ditutup'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#687588]">
            {isOpen
              ? `Pendaftaran dibuka ${formatDate(periode?.tglMulai)} – ${formatDate(
                  periode?.tglSelesai
                )}, 23.59 WIB${
                  periode?.tglYudisium
                    ? `. Yudisium dilaksanakan ${formatDate(periode.tglYudisium)}.`
                    : '.'
                }`
              : 'Belum ada periode pendaftaran yudisium yang dibuka oleh Bagian Akademik DTEDI SV UGM.'}
          </p>
        </div>
      </div>

      {isOpen ? (
        <button
          type="button"
          onClick={onAction}
          className="flex shrink-0 cursor-pointer items-center justify-center gap-1.5 self-start rounded-xl bg-[#03447E] px-4 py-2 text-[11.5px] font-bold text-white transition hover:bg-[#063B69] sm:self-center"
        >
          Ajukan Sekarang <span>→</span>
        </button>
      ) : (
        <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-[#DCE3EB] bg-[#F1F5F9] px-3.5 py-2 text-[11px] font-semibold text-[#7A8493] sm:self-center">
          Pendaftaran Ditutup
          <Lock size={12} />
        </span>
      )}
    </section>
  )
}

function InitialDashboard({ isRegistrationOpen, navigate }) {
  return (
    <>
      <section className="mt-5 rounded-2xl bg-white px-5 py-9 text-center shadow-[0_5px_15px_rgba(0,0,0,0.07)] sm:px-7 sm:py-11">
        <div className="relative mx-auto mb-5 flex h-[80px] w-[80px] items-center justify-center rounded-[20px] border-2 border-dashed border-[#A9D0FF] bg-[#F7FBFF] sm:h-[88px] sm:w-[88px]">
          <FilePlus2 size={38} strokeWidth={1.8} className="text-[#06447B]" />
          <span
            className={`absolute -right-1 -top-2 h-4 w-4 rounded-full ${
              isRegistrationOpen ? 'bg-[#F59E0B]' : 'bg-[#94A3B8]'
            }`}
          />
        </div>

        <h2 className="text-[20px] font-bold text-[#151C2D] sm:text-[28px]">
          {isRegistrationOpen
            ? 'Anda Belum Memulai Pengajuan Yudisium'
            : 'Pendaftaran Yudisium Ditutup'}
        </h2>

        <p className="mx-auto mt-2 max-w-[660px] text-[13px] leading-6 text-[#5F6B7A] sm:text-[15px]">
          {isRegistrationOpen
            ? 'Lengkapi dan ajukan berkas persyaratan kelulusan Anda untuk memulai proses verifikasi yudisium.'
            : 'Periode pendaftaran yudisium saat ini sedang ditutup. Silakan pantau pengumuman resmi dari Bagian Akademik DTEDI SV UGM untuk jadwal pembukaan berikutnya.'}
        </p>

        {isRegistrationOpen ? (
          <button
            type="button"
            onClick={() => navigate('/pengajuan-yudisium')}
            className="mt-6 inline-flex cursor-pointer items-center gap-3 rounded-xl bg-[#03447E] px-7 py-3 text-[14px] font-bold text-white shadow-sm transition hover:bg-[#063B69]"
          >
            Mulai Pengajuan <span className="text-lg">→</span>
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="mt-6 inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-[#DCE3EB] bg-[#F1F5F9] px-6 py-3 text-[13px] font-bold text-[#94A3B8]"
          >
            Pendaftaran Ditutup
            <Lock size={14} />
          </button>
        )}
      </section>

      <section className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <StatusCard
          title="STATUS PENGAJUAN"
          icon={<Clock3 size={20} strokeWidth={1.7} />}
          heading="Belum Ada Pengajuan"
          badge={isRegistrationOpen ? 'Belum Dimulai' : 'Pendaftaran Ditutup'}
          badgeType="neutral"
          description={
            isRegistrationOpen
              ? 'Silakan ajukan pengajuan yudisium untuk memulai proses.'
              : 'Pendaftaran sedang ditutup.'
          }
        />

        <StatusCard
          title="STATUS BERITA ACARA"
          icon={<FileText size={20} strokeWidth={1.7} />}
          heading="Belum Tersedia"
          badge={isRegistrationOpen ? 'Menunggu Pengajuan' : 'Menunggu Pendaftaran Dibuka'}
          badgeType="neutral"
          description={
            isRegistrationOpen
              ? 'Draft akan muncul setelah pengajuan diajukan.'
              : 'Draft akan muncul setelah pendaftaran dibuka dan pengajuan diajukan.'
          }
        />
      </section>
    </>
  )
}

function ProgressTracker({
  status,
  currentStep,
  navigate,
  finalBAAvailable,
  isRegistrationOpen,
  isSuspended,
}) {
  const suspendedStepNum = isSuspended ? status.suspendedAtStep || currentStep || 6 : null

  const steps = [
    {
      number: 1,
      title: 'Pengajuan Yudisium',
      description: 'Unggah berkas persyaratan',
      date: status.tahap1.completedAt || status.tahap1.submittedAt,
    },
    {
      number: 2,
      title: 'Verifikasi Pengajuan Yudisium',
      description: 'Staf akademik memeriksa berkas',
      date: status.tahap2.completedAt,
    },
    {
      number: 3,
      title: 'Verifikasi Draft Berita Acara',
      description: 'Anda memeriksa data draft BA',
      date: status.tahap3.completedAt,
    },
    {
      number: 4,
      title: 'Validasi Kaprodi',
      description: 'Review & persetujuan',
      date: status.tahap4.completedAt,
    },
    {
      number: 5,
      title: 'Pengesahan Manit',
      description: 'TTE Manit setelah Kaprodi',
      date: status.tahap5.completedAt,
    },
    {
      number: 6,
      title: 'Pengesahan Kadep',
      description: 'TTE Kadep setelah Manit',
      date: isSuspended ? status.tahap6.suspendedAt : status.tahap6.completedAt,
    },
    {
      number: 7,
      title: 'Penerbitan Berita Acara Final',
      description: 'Berita Acara sah TTE siap unduh',
      date: status.tahap7.issuedAt,
    },
  ]

  const activeLineStep = isSuspended ? suspendedStepNum : currentStep

  return (
    <section className="mt-6 rounded-2xl bg-white px-4 py-6 shadow-[0_5px_15px_rgba(0,0,0,0.07)] sm:px-7 sm:py-7">
      <div className="flex items-center gap-3 border-b border-[#E7EBF0] pb-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C9E0FF] bg-[#F2F8FF]">
          <ClipboardList size={18} strokeWidth={1.8} className="text-[#06447B]" />
        </div>
        <div>
          <h2 className="text-[15px] font-bold text-[#172033] sm:text-[16px]">
            Pelacakan Progres Pengajuan Yudisium
          </h2>
          <p className="mt-0.5 text-[11px] text-[#7A8493]">
            Pantau perkembangan tahapan kelulusan dan pengesahan Berita Acara secara real-time
          </p>
        </div>
      </div>

      <div className="mt-7 overflow-x-auto pb-2">
        <div className="relative min-w-[680px] px-1">
          <div className="absolute left-[7%] right-[7%] top-[20px] h-[4px] rounded-full bg-[#E5E7EB]" />
          <div
            className="absolute left-[7%] top-[20px] h-[4px] rounded-full bg-[#06447B] transition-all duration-500"
            style={{
              width: activeLineStep <= 1 ? '0%' : `${((activeLineStep - 1) / 6) * 86}%`,
            }}
          />
          <div className="relative grid grid-cols-7">
            {steps.map((step) => {
              const stepSuspended = isSuspended && step.number === suspendedStepNum
              const stepDeferred = isSuspended && step.number > suspendedStepNum
              const completed =
                !stepSuspended &&
                !stepDeferred &&
                (step.number < currentStep || (step.number === 7 && finalBAAvailable))
              const active = !isSuspended && step.number === currentStep && !completed

              return (
                <div key={step.number} className="flex min-w-0 flex-col items-center text-center">
                  <div
                    className={`relative z-10 flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full ${
                      stepSuspended
                        ? 'border-[1.5px] border-[#C93B2B] bg-[#FDF2F2] text-[#C93B2B]'
                        : step.number === 7 && finalBAAvailable
                          ? 'bg-[#FDBF32] text-[#765400] ring-4 ring-[#FEF3C7]'
                          : completed
                            ? 'bg-[#06447B] text-white'
                            : active
                              ? status.isReturned
                                ? 'border-[3.5px] border-amber-500 bg-white text-amber-600 ring-4 ring-amber-100'
                                : 'border-[3.5px] border-[#06447B] bg-white text-[#06447B] ring-4 ring-[#DCEBFA]'
                              : 'bg-[#E5E7EB] text-[#566273]'
                    }`}
                  >
                    {stepSuspended ? (
                      <Ban size={17} strokeWidth={2.2} />
                    ) : step.number === 7 && finalBAAvailable ? (
                      <span className="h-3 w-3 rounded-full bg-[#765400]" />
                    ) : completed ? (
                      <Check size={17} strokeWidth={2.4} />
                    ) : (
                      <span className="text-[14px] font-bold">{step.number}</span>
                    )}
                  </div>

                  <p
                    className={`mt-3 min-h-[30px] w-full max-w-[115px] px-1 text-[10.5px] font-bold leading-[14px] ${
                      stepSuspended
                        ? 'text-[#C93B2B]'
                        : completed || active
                          ? 'text-[#0B3158]'
                          : 'text-[#4F5C6D]'
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="mt-1 min-h-[26px] w-full max-w-[115px] px-1 text-[9.5px] leading-[13px] text-[#8B95A3]">
                    {step.description}
                  </p>
                  <StepStatus
                    step={step}
                    completed={completed}
                    active={active}
                    stepSuspended={stepSuspended}
                    stepDeferred={stepDeferred}
                    finalBAAvailable={finalBAAvailable}
                    isReturned={status.isReturned}
                  />
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <ProgressDetail
        status={status}
        currentStep={currentStep}
        navigate={navigate}
        finalBAAvailable={finalBAAvailable}
        isRegistrationOpen={isRegistrationOpen}
        isSuspended={isSuspended}
      />
    </section>
  )
}

function StepStatus({
  step,
  completed,
  active,
  stepSuspended,
  stepDeferred,
  finalBAAvailable,
  isReturned,
}) {
  if (stepSuspended) {
    return (
      <div className="mt-1.5 text-center">
        <p className="text-[9.5px] font-bold text-[#C93B2B]">⊘ Ditangguhkan</p>
        {step.date && <p className="text-[9px] text-[#C93B2B]">{formatShortDate(step.date)}</p>}
      </div>
    )
  }
  if (stepDeferred) {
    return <p className="mt-1.5 text-[9.5px] text-[#A3ACB8]">Ditunda</p>
  }
  if (completed || (step.number === 7 && finalBAAvailable)) {
    return (
      <div className="mt-1.5 text-center">
        <p className="text-[9.5px] font-semibold text-[#059669]">✓ Selesai</p>
        {step.date && <p className="text-[9px] text-[#059669]">{formatShortDate(step.date)}</p>}
      </div>
    )
  }
  if (active) {
    if (isReturned) {
      return (
        <span className="mt-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[9px] font-bold text-amber-800">
          Perlu Revisi
        </span>
      )
    }
    return (
      <span className="mt-1.5 rounded-full bg-[#FFF0C2] px-2.5 py-0.5 text-[9px] font-bold text-[#C46A00]">
        Proses Aktif
      </span>
    )
  }
  return <p className="mt-1.5 text-[9.5px] text-[#A3ACB8]">Menunggu</p>
}

function ProgressDetail({
  status,
  currentStep,
  navigate,
  finalBAAvailable,
  isRegistrationOpen,
  isSuspended,
}) {
  if (isSuspended) {
    const periodName =
      status.suspensionPeriodName || status.periode?.nama || 'Yudisium Periode ini'
    const durationText = status.suspensionDurationLabel
      ? `selama ${status.suspensionDurationLabel}`
      : ''
    const endDateFormatted = status.suspensionEndDate ? formatDate(status.suspensionEndDate) : null

    return (
      <div className="mt-7 rounded-xl bg-[#FDF2F2] px-5 py-4">
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C53929] text-white">
            <ShieldAlert size={19} strokeWidth={2.1} />
          </div>
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-bold text-[#B42318]">
              Pengajuan Yudisium Anda Dibatalkan Sementara (Masa Skorsing)
            </h3>
            <p className="mt-1 max-w-[820px] text-[11.5px] leading-5 text-[#912018]">
              Berdasarkan hasil evaluasi Berita Acara oleh pimpinan departemen, Anda tidak dapat
              diikutsertakan pada {periodName} karena sedang menjalani masa skorsing {durationText}.
              {endDateFormatted
                ? ` Anda dapat mendaftar kembali pada periode yudisium mulai tanggal ${endDateFormatted}.`
                : ' Anda dapat mendaftar kembali pada periode yudisium setelah masa skorsing berakhir.'}
              {status.suspensionReason && (
                <>
                  <br />
                  Keterangan: {status.suspensionReason}
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (status.isReturned) {
    return (
      <div className="mt-7 flex flex-col justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50/80 px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
            <AlertTriangle size={19} />
          </div>
          <div>
            <h3 className="text-[13px] font-bold text-amber-950">
              Pengajuan Dikembalikan oleh Staf Akademik untuk Diperbaiki
            </h3>
            <p className="mt-1 max-w-[720px] text-[11.5px] leading-5 text-amber-900">
              {status.revisionNote
                ? `Catatan Revisi: "${status.revisionNote}"`
                : 'Terdapat berkas atau data pengajuan yang perlu diperbaiki sebelum dilanjutkan ke tahap Berita Acara.'}
            </p>
          </div>
        </div>

        {isRegistrationOpen ? (
          <button
            type="button"
            onClick={() => navigate('/pengajuan-yudisium/edit')}
            className="flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#03447E] px-5 py-3 text-[12px] font-bold text-white transition hover:bg-[#063B69]"
          >
            <Pencil size={14} /> Perbaiki Pengajuan
          </button>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-[11px] font-semibold text-amber-900">
            Periode Ditutup <Lock size={12} />
          </span>
        )}
      </div>
    )
  }

  if (finalBAAvailable) {
    return (
      <div className="mt-7 space-y-4">
        <div className="flex flex-col justify-between gap-4 rounded-xl bg-[#ECFBF4] px-5 py-5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-[43px] w-[43px] shrink-0 items-center justify-center rounded-xl bg-[#C9F7E1]">
              <Award size={22} strokeWidth={1.8} className="text-[#047857]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[14px] font-bold text-[#073B2B] sm:text-[15px]">
                Berita Acara Kelulusan Telah Terbit &amp; Sah
              </h3>
              <p className="mt-1 max-w-[650px] text-[12px] leading-[19px] text-[#28634F]">
                Dokumen resmi Berita Acara kelulusan Anda telah ditandatangani secara elektronik
                oleh pengurus pleno departemen dan siap diunduh untuk syarat wisuda.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/berita-acara')}
            className="flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#03447E] px-5 py-3 text-[12.5px] font-bold text-white transition hover:bg-[#063B69]"
          >
            Unduh Berita Acara Resmi <span className="text-[16px]">→</span>
          </button>
        </div>
        <HardcopyReminderBox />
      </div>
    )
  }

  if (currentStep === 1 || currentStep === 2) {
    return (
      <ProgressInfo
        icon={<ShieldCheck size={19} className="text-[#FFD32A]" />}
        title="Verifikasi Berkas Sedang Berlangsung"
        description="Pengajuan telah diterima dan sedang diperiksa oleh staf akademik sebelum Draft Berita Acara diterbitkan."
      />
    )
  }
  if (currentStep === 3) {
    if (status.tahap3.draftBAAvailable) {
      return (
        <div className="mt-7 flex flex-col justify-between gap-4 rounded-xl border border-[#BCD8FF] bg-[#F8FBFF] px-4 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#06447B]">
              <Pencil size={18} strokeWidth={2} className="text-[#FFD32A]" />
            </div>
            <div>
              <h3 className="text-[13px] font-bold text-[#172033]">
                {status.tahap3.needsRevision
                  ? 'Permintaan Koreksi Draft BA Sedang Diproses Staf Akademik'
                  : 'Draf Berita Acara Kelulusan Siap Dikonfirmasi Mahasiswa'}
              </h3>
              <p className="mt-1 max-w-[720px] text-[11px] leading-5 text-[#687588]">
                {status.tahap3.needsRevision
                  ? 'Anda telah mengirimkan catatan koreksi data. Anda tetap dapat meninjau halaman Berita Acara sambil menunggu pembaruan dari staf akademik.'
                  : 'Staf akademik telah menginput data kelulusan. Periksa data dengan teliti sebelum memberikan konfirmasi.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/berita-acara')}
            className="flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#03447E] px-5 py-3 text-[12px] font-bold text-white transition hover:bg-[#063B69]"
          >
            <Eye size={15} strokeWidth={2} /> Tinjau Draft BAK
          </button>
        </div>
      )
    }
    return (
      <ProgressInfo
        icon={<Clock3 size={19} className="text-[#FFD32A]" />}
        title="Menunggu Penerbitan Draft Berita Acara"
        description="Verifikasi berkas selesai. Staf akademik sedang menyusun Draft Berita Acara untuk Anda tinjau."
      />
    )
  }
  if (currentStep === 4) {
    return (
      <ProgressInfo
        icon={<ShieldCheck size={19} className="text-[#FFD32A]" />}
        title="Validasi Kaprodi Sedang Berlangsung"
        description="Berita Acara telah dikonfirmasi dan sedang direview oleh Ketua Program Studi."
      />
    )
  }
  if (currentStep === 5) {
    return (
      <ProgressInfo
        icon={<ShieldCheck size={19} className="text-[#FFD32A]" />}
        title="Menunggu Pengesahan Manajer Akademik & Kemahasiswaan (Manit)"
        description="Validasi Kaprodi selesai. Berita Acara menunggu Tanda Tangan Elektronik dari Manit."
      />
    )
  }
  if (currentStep === 6 || currentStep === 7) {
    return (
      <ProgressInfo
        icon={<Award size={19} className="text-[#FFD32A]" />}
        title="Menunggu Pengesahan Ketua Departemen & Penerbitan Final"
        description="Berita Acara sedang dalam proses penandatanganan elektronik akhir oleh Ketua Departemen."
      />
    )
  }
  return null
}

function HardcopyReminderBox() {
  const items = [
    {
      num: '01',
      title: 'Pasfoto 4×6 Latar Belakang Biru (1 Lembar)',
      desc: 'Kemeja putih dan jas/blazer hitam resmi (bukan jas almamater), latar belakang biru tua, cetak foto studio berkualitas tajam (bukan foto ponsel atau hasil scan).',
    },
    {
      num: '02',
      title: 'Sertifikat Kemampuan Bahasa Inggris',
      desc: 'Sertifikat asli atau legalisir. Wajib melampirkan sertifikat pendamping resmi apabila skor belum memenuhi batas standar minimal yudisium.',
    },
    {
      num: '03',
      title: 'Formulir Checklist Judul TA / Proyek Akhir',
      desc: 'Lembar cetak checklist judul TA/Proyek Akhir yang telah disetujui dan ditandatangani asli oleh Dosen Pembimbing TA.',
    },
    {
      num: '04',
      title: 'Lembar Pengesahan Asli TA / Proyek Akhir',
      desc: 'Lembar pengesahan asli (1 eksemplar) bertandatangan basah dan berstempel lengkap dari tim dosen penguji, dosen pembimbing, serta Ketua Departemen.',
    },
  ]

  return (
    <div className="rounded-xl border border-[#F6D47A] bg-[#FFFDF7] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
          <AlertCircle size={18} />
        </div>
        <div>
          <h4 className="text-[13px] font-bold text-[#78350F]">
            Pengingat Pengumpulan Berkas Hardcopy
          </h4>
          <p className="mt-0.5 text-[11px] text-[#92400E]">
            Mahasiswa wajib menyerahkan 4 berkas fisik cetak secara langsung ke Bagian Akademik.
            Abaikan jika Anda sudah menyerahkan berkas.
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((item) => (
          <div
            key={item.num}
            className="flex items-start gap-3 rounded-xl border border-[#FDE68A] bg-white p-3.5"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FEF3C7] text-[10px] font-bold text-[#B45309]">
              {item.num}
            </span>
            <div className="min-w-0">
              <p className="text-[11.5px] font-bold text-[#1E293B]">{item.title}</p>
              <p className="mt-1 text-[10.5px] leading-4 text-[#64748B]">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ProgressInfo({ icon, title, description }) {
  return (
    <div className="mt-7 rounded-xl border border-[#BCD8FF] bg-[#F8FBFF] px-5 py-4">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#06447B]">
          {icon}
        </div>
        <div>
          <h3 className="text-[13px] font-bold text-[#172033]">{title}</h3>
          <p className="mt-1 max-w-[800px] text-[11px] leading-5 text-[#687588]">{description}</p>
        </div>
      </div>
    </div>
  )
}

function StatusCard({ title, icon, heading, badge, badgeType = 'neutral', description }) {
  const badgeStyles = {
    success: { wrapper: 'bg-[#D1FAE5] text-[#047857]', dot: 'bg-[#059669]' },
    active: { wrapper: 'bg-[#FFF3C7] text-[#C46A00]', dot: 'bg-[#F59E0B]' },
    info: { wrapper: 'bg-[#E8F1FF] text-[#2457A6]', dot: 'bg-[#2563EB]' },
    neutral: { wrapper: 'bg-[#F1F5F9] text-[#5D6C7F]', dot: 'bg-[#9BAFC4]' },
    warning: { wrapper: 'bg-[#FFF4E5] text-[#C46A00]', dot: 'bg-[#F59E0B]' },
    danger: { wrapper: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  }
  const style = badgeStyles[badgeType] || badgeStyles.neutral

  return (
    <div className="rounded-2xl bg-white p-5 shadow-[0_5px_15px_rgba(0,0,0,0.07)] sm:p-6">
      <div className="flex items-start justify-between">
        <p className="text-[11px] font-bold tracking-wide text-[#6B7585] sm:text-[12px]">
          {title}
        </p>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E0E6EE] text-[#607086]">
          {icon}
        </div>
      </div>
      <h3 className="mt-4 text-[19px] font-bold text-[#111827] sm:text-[21px]">{heading}</h3>
      <div
        className={`mt-3 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-semibold ${style.wrapper}`}
      >
        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
        {badge}
      </div>
      <div className="my-3 h-px bg-[#E6EAF0]" />
      <p className="text-[12px] text-[#687588]">{description}</p>
    </div>
  )
}

function QuickAccess({
  navigate,
  status,
  hasSubmitted,
  isRegistrationOpen,
  isSuspended,
  finalBAAvailable,
}) {
  const draftAvailable = status.tahap3.draftBAAvailable && !isSuspended
  const suspendedSubmitted = isSuspended && hasSubmitted
  const suspendedEmpty = isSuspended && !hasSubmitted
  const isNeutralBA = suspendedEmpty || (!suspendedSubmitted && !finalBAAvailable && !draftAvailable)

  return (
    <section className="mt-7">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-7 w-2 rounded-full bg-[#03447E]" />
          <h2 className="text-[18px] font-bold text-[#111827] sm:text-[20px]">
            Akses Cepat Layanan
          </h2>
        </div>
        <p className="hidden text-[11px] text-[#7A8493] sm:block">
          Pilih layanan utama untuk mengelola yudisium
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="flex min-h-[250px] flex-col rounded-2xl bg-white p-6 shadow-[0_5px_15px_rgba(0,0,0,0.07)]">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF5FF]">
              <FileText size={22} strokeWidth={1.8} className="text-[#06447B]" />
            </div>
            <span
              className={`rounded-full border px-3.5 py-1 text-[10.5px] font-semibold ${
                suspendedSubmitted
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : suspendedEmpty
                    ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                    : status.isReturned
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : hasSubmitted
                        ? 'border-[#A9E7CF] bg-[#ECFBF4] text-[#047857]'
                        : isRegistrationOpen
                          ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-[#DCE3EB] bg-[#F1F5F9] text-[#7A8493]'
              }`}
            >
              {suspendedSubmitted
                ? 'Ditangguhkan'
                : suspendedEmpty
                  ? 'Hanya Lihat'
                  : status.isReturned
                    ? 'Perlu Perbaikan'
                    : hasSubmitted
                      ? 'Sudah Mengajukan'
                      : isRegistrationOpen
                        ? 'Formulir Terbuka'
                        : 'Pendaftaran Ditutup'}
            </span>
          </div>
          <h3 className="mt-5 text-[18px] font-bold">Pengajuan Yudisium</h3>
          <p className="mt-3 text-[12px] leading-5 text-[#596679]">
            {suspendedSubmitted
              ? `Pengajuan ditangguhkan selama masa skorsing akademik${
                  status.suspensionDurationLabel ? ` ${status.suspensionDurationLabel}` : ''
                }.`
              : suspendedEmpty
                ? 'Data dan dokumen lama dapat dilihat tanpa diubah selama skorsing.'
                : 'Lengkapi dan unggah berkas persyaratan kelulusan untuk memulai proses verifikasi.'}
          </p>
          {suspendedSubmitted ? (
            <button
              type="button"
              onClick={() => navigate('/pengajuan-yudisium')}
              className="mt-auto flex h-[46px] w-full cursor-pointer items-center justify-center rounded-xl bg-rose-50 text-[13px] font-bold text-rose-600 transition hover:bg-rose-100"
            >
              Pengajuan Ditangguhkan
            </button>
          ) : suspendedEmpty ? (
            <button
              type="button"
              onClick={() => navigate('/pengajuan-yudisium')}
              className="mt-auto flex h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#03447E] text-[13px] font-bold text-white transition hover:bg-[#063B69]"
            >
              Hanya Lihat <Lock size={14} />
            </button>
          ) : finalBAAvailable ? (
            <button
              type="button"
              disabled
              className="mt-auto flex h-[46px] w-full cursor-default items-center justify-center rounded-xl bg-[#ECFBF4] text-[13px] font-bold text-[#047857]"
            >
              Berkas Disetujui &amp; Selesai
            </button>
          ) : !hasSubmitted && !isRegistrationOpen ? (
            <button
              type="button"
              disabled
              className="mt-auto flex h-[46px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-[#DCE3EB] bg-[#F1F5F9] text-[13px] font-bold text-[#94A3B8]"
            >
              Pendaftaran Ditutup <Lock size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/pengajuan-yudisium')}
              className="mt-auto flex h-[46px] w-full cursor-pointer items-center justify-center gap-3 rounded-xl bg-[#03447E] text-[13px] font-bold text-white transition hover:bg-[#063B69]"
            >
              {hasSubmitted ? 'Lihat Pengajuan' : 'Mulai Pengajuan'} <span className="text-lg">→</span>
            </button>
          )}
        </div>

        <div className="flex min-h-[250px] flex-col rounded-2xl bg-white p-6 shadow-[0_5px_15px_rgba(0,0,0,0.07)]">
          <div className="flex items-center justify-between">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                isNeutralBA ? 'bg-[#F8FAFC]' : 'bg-[#FFF8E7]'
              }`}
            >
              <ShieldCheck
                size={22}
                strokeWidth={1.8}
                className={isNeutralBA ? 'text-[#94A3B8]' : 'text-[#E89B00]'}
              />
            </div>
            <span
              className={`rounded-full border px-3.5 py-1 text-[10.5px] font-semibold ${
                suspendedSubmitted
                  ? 'border-rose-200 bg-rose-50 text-rose-600'
                  : finalBAAvailable
                    ? 'border-[#A9E7CF] bg-[#ECFBF4] text-[#047857]'
                    : draftAvailable
                      ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
              }`}
            >
              {suspendedSubmitted
                ? 'Belum Terbit'
                : finalBAAvailable
                  ? 'Dokumen Terbit'
                  : draftAvailable
                    ? 'Draft Siap Ditinjau'
                    : 'Belum Ada Draft'}
            </span>
          </div>
          <h3 className="mt-5 text-[18px] font-bold">Berita Acara</h3>
          <p className="mt-3 text-[12px] leading-5 text-[#7A8493]">
            {suspendedSubmitted
              ? 'Berita Acara belum dapat diterbitkan karena pengajuan ditangguhkan.'
              : suspendedEmpty
                ? 'Draft Berita Acara belum tersedia selama masa skorsing.'
                : finalBAAvailable
                  ? 'Unduh Berita Acara kelulusan resmi ber-Tanda Tangan Elektronik.'
                  : draftAvailable
                    ? 'Draft Berita Acara Kelulusan telah diterbitkan dan siap diperiksa.'
                    : 'Draft Berita Acara Kelulusan diterbitkan otomatis setelah verifikasi berkas disetujui staf akademik.'}
          </p>
          {suspendedSubmitted ? (
            <button
              type="button"
              onClick={() => navigate('/berita-acara')}
              className="mt-auto flex h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#03447E] text-[13px] font-bold text-white transition hover:bg-[#063B69]"
            >
              Lihat Status Berita Acara <span className="text-lg">→</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={suspendedEmpty || (!draftAvailable && !finalBAAvailable)}
              onClick={() => navigate('/berita-acara')}
              className={`mt-auto flex h-[46px] w-full items-center justify-center gap-2 rounded-xl text-[13px] font-bold ${
                !suspendedEmpty && (draftAvailable || finalBAAvailable)
                  ? 'cursor-pointer bg-[#03447E] text-white transition hover:bg-[#063B69]'
                  : 'cursor-not-allowed border border-[#E2E8F0] bg-[#F1F5F9] text-[#94A3B8]'
              }`}
            >
              {finalBAAvailable
                ? 'Unduh Berita Acara'
                : draftAvailable
                  ? 'Periksa Draft Berita Acara'
                  : 'Belum Tersedia'}
              {!suspendedEmpty && (draftAvailable || finalBAAvailable) && (
                <span className="text-lg">→</span>
              )}
            </button>
          )}
        </div>

        <div className="flex min-h-[250px] flex-col rounded-2xl bg-white p-6 shadow-[0_5px_15px_rgba(0,0,0,0.07)]">
          <div className="flex items-center justify-between">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF5FF]">
              <BookOpen size={22} strokeWidth={1.8} className="text-[#06447B]" />
            </div>
            <span className="rounded-full border border-[#E0E4EA] bg-[#F6F7F8] px-3.5 py-1 text-[10.5px] font-semibold text-[#596679]">
              Dokumen Resmi
            </span>
          </div>
          <h3 className="mt-5 text-[18px] font-bold">Panduan dan Dokumen</h3>
          <p className="mt-3 text-[12px] leading-5 text-[#596679]">
            Akses format dokumen yang dibutuhkan untuk pengajuan yudisium.
          </p>
          <button
            type="button"
            onClick={() => navigate('/panduan')}
            className="mt-auto flex h-[46px] w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-[#DCE3EB] bg-white text-[13px] font-bold text-[#26354A] transition hover:bg-[#F7F9FC]"
          >
            Lihat Panduan &amp; Template <span className="text-lg text-[#687588]">→</span>
          </button>
        </div>
      </div>
    </section>
  )
}

function getApplicationHeading(status) {
  if (status.tahap1.status !== 'not_started') return 'Pengajuan Yudisium'
  return 'Pengajuan Sedang Diproses'
}

function getApplicationBadge(status) {
  if (status.isSuspended) return 'Ditangguhkan'
  if (status.isReturned) return 'Dikembalikan untuk Revisi'
  if (status.tahap7.status === 'completed') return 'Selesai & Lulus Pleno'
  if (status.tahap6.status === 'completed') return 'Pengesahan Kadep Selesai'
  if (status.tahap5.status === 'completed') return 'Tahap 6: Pengesahan Kadep'
  if (status.tahap4.status === 'completed') return 'Tahap 5: Pengesahan Manit'
  if (status.tahap3.studentConfirmed) return 'Tahap 4: Validasi Kaprodi'
  if (status.tahap3.draftBAAvailable) return 'Tahap 3: Verifikasi Draft BA'
  return 'Tahap 2: Sedang Diverifikasi Staf'
}

function getApplicationBadgeType(status) {
  if (status.isSuspended) return 'danger'
  if (status.isReturned) return 'warning'
  if (status.tahap7.status === 'completed') return 'success'
  if (status.tahap3.draftBAAvailable) return 'info'
  return 'active'
}

function getApplicationDescription(status, finalBAAvailable) {
  if (status.isSuspended) {
    const periodName = status.suspensionPeriodName || status.periode?.nama || 'Periode Berjalan'
    const durationText = status.suspensionDurationLabel
      ? ` • Masa skorsing ${status.suspensionDurationLabel}`
      : ''
    return `${periodName}${durationText}`
  }
  if (status.tahap1.submittedAt) {
    return `Diajukan pada ${formatDate(status.tahap1.submittedAt)} • ${
      status.isReturned
        ? 'Perlu Perbaikan Data'
        : finalBAAvailable
          ? 'Yudisium Selesai'
          : 'Sedang Diproses'
    }`
  }
  return 'Pengajuan sedang diproses'
}

function getBAHeading(status) {
  if (status.isSuspended) return 'Berita Acara Ditangguhkan'
  if (status.tahap7.status === 'completed') return 'Berita Acara Telah Tersedia'
  if (status.tahap3.draftBAAvailable) return 'Draft Siap Ditinjau'
  return 'Draft Belum Tersedia'
}

function getBABadge(status) {
  if (status.isSuspended) return 'Ditangguhkan'
  if (status.tahap7.status === 'completed') return 'Siap Diunduh'
  if (status.tahap3.draftBAAvailable) return 'Perlu Review Mahasiswa'
  return 'Menunggu Verifikasi Berkas'
}

function getBABadgeType(status) {
  if (status.isSuspended) return 'danger'
  if (status.tahap7.status === 'completed') return 'success'
  if (status.tahap3.draftBAAvailable) return 'info'
  return 'neutral'
}

function getBADescription(status) {
  if (status.isSuspended) {
    return status.suspensionEndDate
      ? `Dapat mengajukan kembali mulai ${formatDate(status.suspensionEndDate)}`
      : 'Dapat mengajukan kembali setelah masa skorsing berakhir'
  }
  if (status.tahap7.status === 'completed') {
    return 'Berita Acara resmi sudah tersedia dan siap diunduh.'
  }
  if (status.tahap3.draftBAAvailable) {
    return 'Draft Berita Acara telah diterbitkan dan menunggu konfirmasi Anda.'
  }
  return 'Draft BA diterbitkan setelah verifikasi berkas disetujui'
}

function formatShortDate(date) {
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(date))
  } catch {
    return date
  }
}

function ProfileAvatar({ photo, email = '', name = '', size = 'small' }) {
  const [imageError, setImageError] = useState(false)
  const savedPhoto = (email && localStorage.getItem(`profile_photo_${email}`)) || photo || null
  const showPhoto = Boolean(savedPhoto) && !imageError
  const sizeClass = size === 'large' ? 'h-20 w-20 sm:h-24 sm:w-24' : 'h-9 w-9 lg:h-10 lg:w-10'

  return (
    <div title={name} className={`${sizeClass} shrink-0 overflow-hidden rounded-full`}>
      {showPhoto ? (
        <img
          src={savedPhoto}
          alt={name ? `Foto profil ${name}` : 'Foto profil'}
          className="h-full w-full object-cover"
          onError={() => setImageError(true)}
        />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#c7cbd1]">
          <div className="absolute top-[22%] h-[36%] w-[36%] rounded-full bg-white" />
          <div className="absolute bottom-[-10%] h-[50%] w-[75%] rounded-full bg-white" />
        </div>
      )}
    </div>
  )
}

export default StudentDashboard