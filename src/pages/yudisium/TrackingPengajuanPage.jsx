import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Home,
  FileText,
  ShieldCheck,
  BookOpen,
  UserRound,
  LogOut,
  Check,
  Pencil,
  Eye,
  Clock,
  CheckCircle2,
  ClipboardList,
  ShieldAlert,
  Ban,
  Lock,
  Menu,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react'

import { clearUser, logout } from '../../services/auth'
import { formatDate } from '../../services/normalize'
import { getActiveForm } from '../../services/mahasiswaApi'
import {
  findEventObject,
  getSuspensionInfo,
  trackingDates,
  trackingState,
} from '../../services/mahasiswaStatus'
import useCurrentUser from '../../hooks/useCurrentUser'
import useMyPengajuan from '../../hooks/useMyPengajuan'
import ugmLogo from '../../assets/ugm-logo.png'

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
            onClick={() => { onClose(); navigate('/pengajuan-yudisium') }}
            className="flex h-[43px] w-full items-center gap-4 rounded-xl bg-[#2D628F] px-4 text-left shadow-sm text-white"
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
            Pengajuan Yudisium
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

export default function TrackingPengajuanPage() {
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [activeEvent, setActiveEvent] = useState(null)

  const user = useCurrentUser()
  const { pengajuan, loading, error } = useMyPengajuan()

  useEffect(() => {
    let active = true
    getActiveForm()
      .then((res) => {
        if (active && res) setActiveEvent(findEventObject(res))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const { mode: status, step: activeStep } = trackingState(pengajuan, user)
  const isSuspended = status === 'skorsing'
  const dates = trackingDates(pengajuan)
  const revisionNote = pengajuan?.catatanRevisi || ''

  const suspension = getSuspensionInfo(user, pengajuan)
  const endDateFormatted = suspension.endDateFormatted

  const periodName =
    suspension.periode ||
    pengajuan?.raw?.event?.nama_event ||
    activeEvent?.nama_event ||
    activeEvent?.nama ||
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

  const suspendedStepNum = isSuspended ? (activeStep || 6) : null

  return (
    <div className="min-h-screen bg-[#EEF3F8] text-[#111827]">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header onOpenSidebar={() => setSidebarOpen(true)} />

      <main className="ml-0 lg:ml-[272px] pt-[88px]">
        <div className="mx-auto max-w-[1090px] px-4 sm:px-7 py-6 sm:py-8 space-y-6">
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

          {/* CARD ATAS: FORMULIR PENGAJUAN */}
          <div className="rounded-2xl bg-white p-5 sm:p-8 shadow-sm">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-950">Formulir Pengajuan Yudisium</h2>
            <p className="mt-2 text-xs sm:text-sm text-gray-500">
              Lengkapi identitas diri, data akademik, dan dokumen-dokumen yang dibutuhkan untuk melakukan pengajuan yudisium
            </p>

            {isSuspended ? (
              <div className="mt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-[#DCE3EB] bg-[#F8FAFC] p-4 shadow-2xs">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E2E8F0] text-[#475569]">
                    <Clock size={18} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                      Pengajuan Yudisium Ditangguhkan
                    </h4>
                    <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                      Diajukan pada {dates[1] || '-'} •{' '}
                      {endDateFormatted
                        ? `Dapat mendaftar kembali mulai ${endDateFormatted}`
                        : 'Dapat mendaftar kembali setelah masa skorsing berakhir'}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#64748B] shrink-0">
                  Skorsing Aktif
                  <Lock size={13} />
                </span>
              </div>
            ) : status === 'ditolak' ? (
              <div className="mt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-amber-200 bg-[#fffef5] p-4 shadow-2xs">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fef3c7] text-[#a16207]">
                    <Clock size={18} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                      Pengajuan Yudisium Dikembalikan
                    </h4>
                    <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                      Diajukan pada {dates[1] || '-'} • Perlu perbaikan data atau dokumen sebelum proses yudisium dilanjutkan
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/pengajuan-yudisium/edit')}
                  className="flex items-center gap-2 rounded-xl bg-[#142f57] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#0f2444] transition shrink-0 shadow-xs"
                >
                  <Pencil size={15} />
                  <span>Perbaiki Pengajuan</span>
                </button>
              </div>
            ) : (
              <div className="mt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                      Pengajuan Yudisium Telah Diajukan
                    </h4>
                    <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                      Diajukan pada {dates[1] || '-'} • Formulir pendaftaran dikunci selama proses verifikasi akademik berlangsung
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/pengajuan-yudisium/view')}
                  className="flex items-center gap-2 rounded-xl border border-[#142f57] bg-white px-5 py-2 text-xs sm:text-sm font-semibold text-[#142f57] hover:bg-slate-50 transition shrink-0"
                >
                  <Eye size={16} />
                  <span>Lihat Form Pengajuan</span>
                </button>
              </div>
            )}
          </div>

          {/* CARD BAWAH: PELACAKAN PROGRES */}
          <div className="rounded-2xl bg-white p-5 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef4ff] text-[#173b6d]">
                <ClipboardList size={22} />
              </div>
              <div>
                <h3 className="font-bold text-gray-950 text-base sm:text-lg">
                  Pelacakan Progres Pengajuan Yudisium
                </h3>
                <p className="text-xs sm:text-sm text-gray-500">
                  Pantau perkembangan tahapan kelulusan dan pengesahan Berita Acara secara real-time
                </p>
              </div>
            </div>

            <div className="overflow-x-auto pb-4 pt-2">
              <div className="min-w-[840px] relative px-6">
                <div className="absolute top-[20px] left-[7.14%] right-[7.14%] h-[4px] bg-slate-200 -z-0" />
                <div
                  className="absolute top-[20px] left-[7.14%] h-[4px] bg-[#173b6d] transition-all duration-500 -z-0"
                  style={{ width: `${(((isSuspended ? suspendedStepNum : activeStep) - 1) / 6) * 85.72}%` }}
                />

                <div className="grid grid-cols-7 gap-2 relative z-10 text-center">
                  {steps.map((step, idx) => {
                    const stepNum = idx + 1
                    const isStepSuspended = isSuspended && stepNum === suspendedStepNum
                    const isStepDeferred = isSuspended && stepNum > suspendedStepNum
                    const isCompleted =
                      !isStepSuspended &&
                      !isStepDeferred &&
                      (stepNum < activeStep || (stepNum === 7 && activeStep === 7 && status === 'selesai'))
                    const isActive = !isSuspended && stepNum === activeStep && !isCompleted

                    return (
                      <div key={stepNum} className="flex flex-col items-center">
                        {isStepSuspended ? (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-[#C93B2B] bg-[#FDF2F2] text-[#C93B2B] shadow-xs">
                            <Ban size={17} strokeWidth={2.2} />
                          </div>
                        ) : isCompleted ? (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#173b6d] text-white shadow-xs">
                            <Check size={18} strokeWidth={2.8} />
                          </div>
                        ) : isActive ? (
                          <div
                            className={`flex h-10 w-10 items-center justify-center rounded-full border-2 bg-white font-bold text-base shadow-md ring-4 ${
                              status === 'ditolak'
                                ? 'border-[#d97706] text-[#d97706] ring-[#fef3c7]'
                                : 'border-[#173b6d] text-[#173b6d] ring-[#d8e4f5]'
                            }`}
                          >
                            {stepNum}
                          </div>
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e9ecef] text-slate-500 font-semibold text-sm">
                            {stepNum}
                          </div>
                        )}

                        <div className="mt-3.5 h-9 flex items-start justify-center">
                          <h4
                            className={`text-xs font-bold leading-snug px-1 ${
                              isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-900'
                            }`}
                          >
                            {step.title}
                          </h4>
                        </div>

                        <div className="mt-1 h-9 flex items-start justify-center">
                          <p className="text-[11px] text-slate-500 leading-tight px-1">
                            {step.desc}
                          </p>
                        </div>

                        <div className="mt-2.5 h-6 flex items-center justify-center">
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
                              className={`rounded-full px-3.5 py-0.5 text-[11px] font-bold border-0 ${
                                status === 'ditolak'
                                  ? 'bg-[#fef3c7] text-[#92400e]'
                                  : 'bg-[#fef08a]/70 text-[#78350f]'
                              }`}
                            >
                              {status === 'ditolak' ? 'Perlu Revisi' : 'Proses Aktif'}
                            </span>
                          )}

                          {isCompleted && (
                            <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                              <Check size={13} strokeWidth={2.8} /> Selesai
                            </span>
                          )}

                          {!isStepSuspended && !isStepDeferred && !isCompleted && !isActive && (
                            <span className="text-[11px] text-slate-400 font-normal">Menunggu</span>
                          )}
                        </div>

                        <div className="mt-1 h-4 flex items-center justify-center">
                          {(isCompleted || isStepSuspended) && step.date ? (
                            <p
                              className={`text-[11px] font-medium ${
                                isStepSuspended ? 'text-[#C93B2B]' : 'text-slate-900'
                              }`}
                            >
                              {step.date}
                            </p>
                          ) : (
                            <span className="text-[11px] text-transparent">-</span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {isSuspended ? (
              <div className="rounded-xl bg-[#FDF2F2] p-4 sm:p-5 flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C53929] text-white">
                  <ShieldAlert size={20} strokeWidth={2.1} />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-[#B42318] text-xs sm:text-sm">
                    Pengajuan Yudisium Anda Dibatalkan Sementara (Masa Skorsing)
                  </h4>
                  <p className="mt-1 text-xs text-[#912018] leading-relaxed">
                    Berdasarkan hasil evaluasi Berita Acara oleh pimpinan departemen, Anda tidak dapat
                    diikutsertakan pada {periodName} karena sedang menjalani masa skorsing {durationText}.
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
            ) : status === 'ditolak' ? (
              <div className="rounded-xl border border-amber-300 bg-[#fffef5] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f59e0b] text-white font-bold text-lg">
                    !
                  </div>
                  <div>
                    <h4 className="font-bold text-amber-950 text-xs sm:text-sm">
                      Pengajuan Dikembalikan oleh Staf Akademik untuk Diperbaiki
                    </h4>
                    <p className="mt-1 text-xs text-amber-900 leading-relaxed">
                      Catatan Revisi: <span className="font-semibold">"{revisionNote}"</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/pengajuan-yudisium/edit')}
                  className="flex items-center gap-2 rounded-xl bg-[#142f57] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0f2444] transition shrink-0 shadow-xs"
                >
                  <Pencil size={14} />
                  <span>Perbaiki Pengajuan</span>
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-[#c7dcfa] bg-[#eef5ff] p-4 sm:p-5 flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#142f57] text-[#FFD32A]">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                    {status === 'selesai'
                      ? 'Berita Acara Resmi Telah Terbit'
                      : 'Verifikasi Berkas Sedang Berlangsung'}
                  </h4>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {status === 'selesai'
                      ? 'Seluruh proses pengesahan yudisium selesai. Silakan buka halaman Berita Acara untuk mengunduh PDF resmi.'
                      : 'Pengajuan telah diterima dan sedang diproses sesuai tahapan verifikasi akademik DTEDI SV UGM.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}