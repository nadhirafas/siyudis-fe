import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  UserRound,
  FileText,
  FileSearch,
  Search,
  Eye,
  Download,
  Upload,
  CheckCircle2,
  MinusCircle,
  Pencil,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Clock3,
  History,
  Inbox,
  X,
  LogOut,
  AlertCircle,
  Lock,
  Check,
  Loader2,
  RotateCw,
  Send,
  Info,
  Save,
} from 'lucide-react'

import Sidebar from '../../components/Sidebar'
import { getUser, logout } from '../../services/auth'
import {
  errorMessage,
  fileUrl,
  getUploadedFileName,
  saveUploadedFileName,
  fetchProtectedDocumentBlobUrl,
  openProtectedDocument,
} from '../../services/api'
import {
  listPengajuanStaf,
  getPengajuanStaf,
  kembalikanPengajuan,
  uploadDokumenStaf,
  updateFieldValuesStaf,
  savePenilaian,
  checklistAkhir,
  listProgramStudi,
  listEvents,
  listForms,
  listFields,
  createEvent,
  updateEvent,
} from '../../services/adminApi'
import {
  normalizePengajuan,
  normalizeProdi,
  statusMeta,
  isActiveStatus,
  formatDate,
  STATUS_META,
} from '../../services/normalize'

const PAGE_SIZE = 10
const DRAFTS_STORAGE_KEY = 'ba_student_drafts_v1'

const PREDIKAT_OPTIONS = [
  'Dengan Pujian (Cumlaude)',
  'Sangat Memuaskan',
  'Memuaskan',
]

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000

function parseAsWibDate(value) {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }

  const str = String(value).trim()
  if (!str) return null

  if (/([zZ]|[+-]\d{2}:\d{2})$/.test(str)) {
    const d = new Date(str)
    return Number.isNaN(d.getTime()) ? null : d
  }

  const dtMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/)
  if (dtMatch) {
    const [, y, m, d, hh, mm, ss = '00'] = dtMatch
    return new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}+07:00`)
  }

  const dateOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (dateOnly) {
    const [, y, m, d] = dateOnly
    return new Date(`${y}-${m}-${d}T00:00:00+07:00`)
  }

  const d = new Date(str)
  return Number.isNaN(d.getTime()) ? null : d
}

function getWibParts(value) {
  if (!value) return null
  const str = String(value).trim()

  const plainMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (plainMatch && !/([zZ]|[+-]\d{2}:\d{2})$/.test(str)) {
    const [, yStr, mStr, dStr, hhStr, mmStr] = plainMatch
    return {
      year: Number(yStr),
      month: Number(mStr) - 1,
      monthNum: mStr,
      day: Number(dStr),
      dayStr: dStr,
      hour: hhStr,
      minute: mmStr,
    }
  }

  const d = parseAsWibDate(value)
  if (!d) return null

  const wibDate = new Date(d.getTime() + WIB_OFFSET_MS)
  const pad = (n) => String(n).padStart(2, '0')

  return {
    year: wibDate.getUTCFullYear(),
    month: wibDate.getUTCMonth(),
    monthNum: pad(wibDate.getUTCMonth() + 1),
    day: wibDate.getUTCDate(),
    dayStr: pad(wibDate.getUTCDate()),
    hour: pad(wibDate.getUTCHours()),
    minute: pad(wibDate.getUTCMinutes()),
  }
}

function formatIndoDate(value) {
  if (!value) return '-'
  const parts = getWibParts(value)
  if (!parts) return String(value)
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ]
  return `${parts.day} ${months[parts.month]} ${parts.year}`
}

function formatIndoShortDate(value) {
  if (!value) return '-'
  const parts = getWibParts(value)
  if (!parts) return String(value)
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ]
  return `${parts.day} ${months[parts.month]} ${parts.year}`
}

function toDateInput(value) {
  if (!value) return ''
  const parts = getWibParts(value)
  if (!parts) return ''
  return `${parts.year}-${parts.monthNum}-${parts.dayStr}`
}

function toTimeInput(value, fallback = '23:59') {
  if (!value) return fallback
  const str = String(value).trim()
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(str)) {
    return str.slice(0, 5)
  }
  const parts = getWibParts(value)
  if (!parts) return fallback
  return `${parts.hour}:${parts.minute}`
}

function combineDateTime(dateStr, timeStr = '00:00') {
  if (!dateStr) return null
  const cleanTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '00:00'
  return `${dateStr} ${cleanTime}:00`
}

function formatFileBytes(bytes) {
  if (!bytes || Number.isNaN(Number(bytes))) return ''
  const num = Number(bytes)
  if (num < 1024) return `${num} B`
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`
  return `${(num / (1024 * 1024)).toFixed(1)} MB`
}

const DOC_KEYS = ['dokumen', 'documents', 'berkas', 'uploads', 'files', 'attachments']
const ANSWER_KEYS = [
  'jawaban',
  'answers',
  'field_values',
  'values',
  'data_form',
  'form_data',
  'responses',
  'isian',
]

function toItems(raw, keys) {
  for (const k of keys) {
    const v = raw?.[k]
    if (Array.isArray(v)) return v
    if (v && typeof v === 'object') {
      return Object.entries(v).map(([label, value]) => ({ label, value }))
    }
  }
  return []
}

function normalizeItem(it, idx) {
  if (it === null || typeof it !== 'object') {
    return {
      key: idx,
      fieldValueId: null,
      formFieldId: null,
      label: `Isian ${idx + 1}`,
      value: it,
      file: '',
      fileName: '',
      fileSize: '',
      description: '',
    }
  }
  const field = it.field || it.form_field || {}
  const upload = it.upload || it.file || {}
  const fileRaw =
    it.file_url ??
    it.url ??
    it.path ??
    it.file_path ??
    upload.url ??
    upload.path ??
    upload.file_path ??
    ''
  const type = field.data_type ?? it.data_type ?? ''
  const valueRaw = it.value ?? it.nilai ?? it.jawaban ?? it.answer ?? it.text ?? null
  const fileStr =
    fileRaw ||
    (['pdf', 'image', 'file', 'png', 'jpg', 'jpeg', 'upload', 'document'].includes(
      String(type).toLowerCase()
    ) && typeof valueRaw === 'string'
      ? valueRaw
      : '')
  const cleanFile = typeof fileStr === 'string' ? fileStr.trim() : ''
  const storedName =
    getUploadedFileName(cleanFile) ||
    (typeof valueRaw === 'string' ? getUploadedFileName(valueRaw) : '')
  const backendName =
    it.original_name ?? it.file_name ?? upload.original_name ?? upload.file_name ?? ''
  const recordId = it.id ?? it.field_value_id ?? null

  return {
    key: recordId ?? idx,
    fieldValueId: recordId,
    formFieldId: it.form_field_id ?? field.id ?? it.field_id ?? null,
    label:
      field.field_name ?? it.field_name ?? it.label ?? it.nama ?? it.title ?? `Isian ${idx + 1}`,
    value: valueRaw,
    file: cleanFile,
    fileName: storedName || backendName,
    fileSize: it.file_size ?? it.size ?? upload.file_size ?? upload.size ?? '',
    description:
      field.field_desc ??
      field.description ??
      it.field_desc ??
      it.description ??
      it.keterangan ??
      '',
    badgeNote: field.note ?? it.badge_note ?? '',
    type,
    required: field.is_required ?? it.is_required,
  }
}

function findAnswerByKeywords(answers = [], keywords = []) {
  for (const item of answers) {
    const lbl = String(item.label || '').toLowerCase()
    if (keywords.some((kw) => lbl.includes(kw))) {
      const val = item.value
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        return String(val).trim()
      }
    }
  }
  return ''
}

function findFormFieldIdByKeywords(allItems = [], schemaFields = [], keywords = []) {
  for (const item of allItems) {
    const lbl = String(item.label || '').toLowerCase()
    if (item.formFieldId && keywords.some((kw) => lbl.includes(kw))) {
      return Number(item.formFieldId)
    }
  }
  for (const sf of schemaFields) {
    const lbl = String(sf.field_name ?? sf.label ?? sf.nama ?? '').toLowerCase()
    if (sf.id && keywords.some((kw) => lbl.includes(kw))) {
      return Number(sf.id)
    }
  }
  return null
}

function isStandardIdentityAnswer(item) {
  const lbl = String(item.label || '').trim().toLowerCase()
  return (
    lbl === 'nama lengkap' ||
    lbl === 'nama' ||
    lbl === 'nim' ||
    lbl === 'nomor induk mahasiswa' ||
    lbl === 'program studi' ||
    lbl === 'prodi' ||
    lbl.includes('no. wa') ||
    lbl.includes('whatsapp') ||
    lbl.includes('tempat/tanggal lahir') ||
    lbl.includes('tempat, tanggal lahir') ||
    lbl.includes('tempat tanggal lahir') ||
    lbl.includes('tempat lahir') ||
    lbl.includes('ttl') ||
    lbl.includes('dosen pembimbing') ||
    lbl.includes('dospem') ||
    lbl.includes('predikat kelulusan') ||
    lbl.includes('predikat') ||
    lbl.includes('tautan (link) video') ||
    lbl.includes('link video') ||
    lbl.includes('video presentasi')
  )
}

function resolveTtl(raw = {}, user = {}, answers = []) {
  const direct =
    raw.ttl ??
    raw.tempat_tanggal_lahir ??
    raw.tempat_tgl_lahir ??
    user.ttl ??
    user.tempat_tanggal_lahir ??
    user.tempat_tgl_lahir ??
    ''
  if (String(direct).trim()) return String(direct).trim()

  const tempat = raw.tempat_lahir ?? user.tempat_lahir ?? ''
  const tgl = raw.tanggal_lahir ?? user.tanggal_lahir ?? ''
  if (tempat && tgl) return `${tempat}, ${formatIndoDate(tgl)}`
  if (tempat) return String(tempat).trim()
  if (tgl) return formatIndoDate(tgl)

  return findAnswerByKeywords(answers, [
    'tempat/tanggal lahir',
    'tempat, tanggal lahir',
    'tempat tanggal lahir',
    'tempat lahir',
    'ttl',
  ])
}

function resolveWhatsapp(raw = {}, user = {}, answers = []) {
  const direct =
    raw.whatsapp ?? raw.no_wa ?? raw.no_hp ?? user.whatsapp ?? user.no_wa ?? user.no_hp ?? ''
  if (String(direct).trim()) return String(direct).trim()
  return findAnswerByKeywords(answers, ['no. wa', 'whatsapp', 'no wa', 'telepon'])
}

function resolveDosenPembimbing(raw = {}, user = {}, answers = []) {
  const direct =
    raw.dosen_pembimbing ??
    raw.dospem ??
    raw.pembimbing_utama ??
    raw.dosen_pembimbing_1 ??
    raw.dospem_1 ??
    user.dosen_pembimbing ??
    user.dospem ??
    user.pembimbing_utama ??
    ''
  if (typeof direct === 'object' && direct !== null) {
    const name = String(direct.nama ?? direct.name ?? '').trim()
    if (name) return name
  }
  if (String(direct ?? '').trim()) return String(direct).trim()
  return findAnswerByKeywords(answers, ['dosen pembimbing', 'dospem', 'pembimbing'])
}

function resolveVideoLink(raw = {}, answers = []) {
  const direct = raw.tautan_video ?? raw.link_video ?? raw.video_presentasi ?? ''
  if (String(direct).trim()) return String(direct).trim()
  return findAnswerByKeywords(answers, ['video presentasi', 'tautan (link) video', 'link video'])
}

function resolveRawPredikat(raw = {}, answers = []) {
  const penilaian = raw.penilaian || raw.data_penilaian || {}
  const val =
    raw.predikat_kelulusan ??
    raw.predikat ??
    penilaian.predikat_kelulusan ??
    penilaian.predikat ??
    findAnswerByKeywords(answers, ['predikat kelulusan', 'predikat', 'status kelulusan']) ??
    ''
  return String(val || '').trim()
}

function resolveRawIpk(raw = {}) {
  const penilaian = raw.penilaian || raw.data_penilaian || {}
  const val = raw.ipk ?? penilaian.ipk ?? ''
  return val !== null && val !== undefined && String(val).trim() !== '' ? String(val).trim() : ''
}

function extractDetail(raw = {}, schemaFields = []) {
  const user = raw.user || raw.mahasiswa || {}
  const items = [...toItems(raw, ANSWER_KEYS), ...toItems(raw, DOC_KEYS)].map(normalizeItem)
  const seen = new Set()
  const unique = items.filter((it) => {
    const id = `${it.fieldValueId ?? ''}|${it.formFieldId ?? ''}|${it.label}|${it.file}|${String(it.value)}`
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })

  const enriched = unique.map((it) => {
    if (it.formFieldId) return it
    const matched = schemaFields.find(
      (sf) =>
        String(sf.field_name ?? sf.label ?? '')
          .trim()
          .toLowerCase() === String(it.label || '').trim().toLowerCase()
    )
    return matched?.id ? { ...it, formFieldId: Number(matched.id) } : it
  })

  const isDoc = (it) =>
    Boolean(it.file) ||
    ['pdf', 'image', 'file', 'png', 'jpg', 'jpeg', 'upload', 'document'].includes(
      String(it.type).toLowerCase()
    )

  const allAnswers = enriched.filter((it) => !isDoc(it))
  const nonIdentityAnswers = allAnswers.filter((it) => !isStandardIdentityAnswer(it))

  return {
    whatsapp: resolveWhatsapp(raw, user, allAnswers),
    ttl: resolveTtl(raw, user, allAnswers),
    dosenPembimbing: resolveDosenPembimbing(raw, user, allAnswers),
    predikat: resolveRawPredikat(raw, allAnswers),
    ipk: resolveRawIpk(raw),
    videoLink: resolveVideoLink(raw, allAnswers),
    documents: enriched.filter(isDoc),
    answers: nonIdentityAnswers,
    allAnswers,
    fieldIds: {
      nama: findFormFieldIdByKeywords(allAnswers, schemaFields, ['nama lengkap', 'nama']),
      nim: findFormFieldIdByKeywords(allAnswers, schemaFields, ['nim', 'nomor induk mahasiswa']),
      whatsapp: findFormFieldIdByKeywords(allAnswers, schemaFields, [
        'no. wa',
        'whatsapp',
        'no wa',
        'telepon',
      ]),
      ttl: findFormFieldIdByKeywords(allAnswers, schemaFields, [
        'tempat/tanggal lahir',
        'tempat, tanggal lahir',
        'tempat tanggal lahir',
        'tempat lahir',
        'ttl',
      ]),
      dosenPembimbing: findFormFieldIdByKeywords(allAnswers, schemaFields, [
        'dosen pembimbing',
        'dospem',
        'pembimbing',
      ]),
      predikat: findFormFieldIdByKeywords(allAnswers, schemaFields, [
        'predikat kelulusan',
        'predikat',
        'status kelulusan',
      ]),
      videoLink: findFormFieldIdByKeywords(allAnswers, schemaFields, [
        'video presentasi',
        'tautan (link) video',
        'link video',
      ]),
    },
  }
}

function resolvePredikat(student) {
  if (!student) return 'Belum Ditentukan'
  if (student.predikat && student.predikat !== 'Belum Ditentukan') return student.predikat
  const rawPred = student.raw?.penilaian?.predikat_kelulusan ?? student.raw?.penilaian?.predikat
  if (rawPred) return rawPred
  return 'Belum Ditentukan'
}

function ProfileAvatar({ photo, size = 'normal' }) {
  const large = size === 'large'
  return photo ? (
    <img
      src={photo}
      alt="Foto profil"
      className={`rounded-full border-2 border-[#EEF2F6] object-cover ${
        large ? 'h-16 w-16' : 'h-8 w-8'
      }`}
    />
  ) : (
    <div
      className={`flex items-center justify-center rounded-full bg-[#CBD5E1] text-[#475569] ${
        large ? 'h-16 w-16' : 'h-8 w-8'
      }`}
    >
      <UserRound size={large ? 32 : 18} />
    </div>
  )
}

function ProfileDropdown({ user, displayName, navigate, handleLogout, setProfileOpen }) {
  return (
    <div className="absolute right-0 top-[52px] z-50 w-[260px] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
      <div className="flex flex-col items-center px-5 pb-4 pt-5">
        <ProfileAvatar photo={user?.avatar || user?.photo} size="large" />
        <p className="mt-3 max-w-[220px] truncate text-center text-[14px] font-bold text-[#0F172A]">
          {displayName}
        </p>
      </div>

      <div className="h-px bg-[#F1F5F9]" />

      <button
        type="button"
        onClick={() => {
          setProfileOpen(false)
          navigate('/profile')
        }}
        className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-[#F8FAFC]"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF5FF]">
          <UserRound size={16} strokeWidth={1.8} className="text-[#0A477F]" />
        </div>
        <div>
          <p className="text-[12px] font-bold text-[#1E293B]">Profil Saya</p>
          <p className="text-[10px] text-[#64748B]">Ubah nama dan foto profil</p>
        </div>
      </button>

      <div className="mx-5 h-px bg-[#F1F5F9]" />

      <button
        type="button"
        onClick={handleLogout}
        className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-red-50"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFE5E5]">
          <LogOut size={16} strokeWidth={2} className="text-[#DC2626]" />
        </div>
        <div>
          <p className="text-[12px] font-bold text-red-600">Keluar / Logout</p>
          <p className="text-[10px] text-red-400">Akhiri sesi akun di perangkat ini</p>
        </div>
      </button>
    </div>
  )
}

function StatusBadge({ status }) {
  const meta = statusMeta(status)
  const rawLower = String(status || '').toLowerCase()

  if (rawLower === 'submitted') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#CBD5E1] bg-white px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#475569]">
        <Clock3 size={11} className="text-[#64748B]" /> SUBMITTED
      </span>
    )
  }

  if (rawLower === 'student_revision_requested' || rawLower === 'dikembalikan') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#DC2626]">
        <RotateCw size={11} className="text-[#DC2626]" /> DIKEMBALIKAN
      </span>
    )
  }

  if (rawLower === 'checking_akademik' || rawLower === 'perbaikan_masuk') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#D97706]">
        <AlertCircle size={11} className="text-[#D97706]" /> PERBAIKAN MASUK
      </span>
    )
  }

  if (
    rawLower === 'final_checked_akademik' ||
    rawLower === 'confirmed_by_student' ||
    meta.tone === 'success'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#059669]">
        <CheckCircle2 size={11} className="text-[#059669]" /> TERVERIFIKASI
      </span>
    )
  }

  const tones = {
    warning: 'border border-[#FCD34D] bg-[#FFFBEB] text-[#D97706]',
    info: 'border border-[#BFD7F2] bg-[#EEF4FF] text-[#0A477F]',
    neutral: 'border border-[#D7DCE3] bg-white text-[#4B5563]',
  }
  const Icon = meta.tone === 'warning' ? AlertCircle : Clock3
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wide ${
        tones[meta.tone] || tones.neutral
      }`}
    >
      <Icon size={11} /> {meta.label}
    </span>
  )
}

function EmptyTableState({ title, description, onReload, reloading }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
      <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EEF2F6] text-[#94A3B8]">
        <FileSearch size={30} strokeWidth={1.75} />
        <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#FACC15] text-[11px] font-extrabold text-[#0F172A] shadow-xs">
          !
        </span>
      </div>
      <h4 className="mt-4 text-[14px] font-bold text-[#0F172A]">{title}</h4>
      <p className="mt-1 max-w-[360px] text-[11px] leading-relaxed text-[#64748B]">{description}</p>
      <button
        type="button"
        disabled={reloading}
        onClick={onReload}
        className="mt-4 inline-flex h-[34px] items-center gap-2 rounded-xl bg-[#E8EEF9] px-5 text-[10.5px] font-bold text-[#0A477F] transition hover:bg-[#DCE6F7] disabled:opacity-60"
      >
        <RotateCw size={12} className={reloading ? 'animate-spin' : ''} /> Muat Ulang Data
      </button>
    </div>
  )
}

function FilterSelect({ value, onChange, children, width = 'w-full sm:w-[140px]' }) {
  return (
    <div className={`relative ${width}`}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-[36px] w-full appearance-none rounded-xl border border-[#CBD5E1] bg-white px-3 pr-8 text-[11px] text-[#475569] outline-none focus:border-[#0A477F]"
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]"
      />
    </div>
  )
}

function DocumentCard({ docItem, index, editMode, replacementFile, onSelectFile }) {
  const fileInputRef = useRef(null)
  const [busyAction, setBusyAction] = useState('')
  const [actionError, setActionError] = useState('')

  const href = fileUrl(docItem.file)
  const localPreviewUrl = useMemo(
    () => (replacementFile ? URL.createObjectURL(replacementFile) : ''),
    [replacementFile]
  )

  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl)
      }
    }
  }, [localPreviewUrl])

  const no = String(index + 1).padStart(2, '0')
  const hasFile = Boolean(docItem.fieldValueId) || Boolean(docItem.file) || Boolean(replacementFile)
  const fileName = replacementFile
    ? replacementFile.name
    : docItem.fileName ||
      (docItem.file ? decodeURIComponent(docItem.file.split('/').pop() || 'berkas') : '')
  const fileSizeLabel = replacementFile ? formatFileBytes(replacementFile.size) : docItem.fileSize

  const handlePreview = async () => {
    setActionError('')
    if (replacementFile && localPreviewUrl) {
      window.open(localPreviewUrl, '_blank', 'noopener,noreferrer')
      return
    }
    if (!docItem.fieldValueId && !docItem.file) return
    setBusyAction('view')
    try {
      await openProtectedDocument(docItem.fieldValueId, docItem.file || href)
    } catch (err) {
      setActionError(errorMessage(err, 'Gagal membuka berkas.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleDownload = async () => {
    setActionError('')
    if (replacementFile && localPreviewUrl) {
      const a = document.createElement('a')
      a.href = localPreviewUrl
      a.download = replacementFile.name || 'berkas'
      document.body.appendChild(a)
      a.click()
      a.remove()
      return
    }
    if (!docItem.fieldValueId && !docItem.file) return
    setBusyAction('download')
    try {
      const blobUrl = await fetchProtectedDocumentBlobUrl(docItem.fieldValueId, docItem.file || href)
      if (!blobUrl) return
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = fileName || `dokumen-${no}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      if (blobUrl.startsWith('blob:')) {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000)
      }
    } catch (err) {
      setActionError(errorMessage(err, 'Gagal mengunduh berkas.'))
    } finally {
      setBusyAction('')
    }
  }

  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-[#DCE3F0] bg-[#F8FAFC] p-3.5">
      <div className="space-y-2.5">
        <div className="flex items-start gap-2.5">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold ${
              hasFile ? 'bg-[#E0ECFB] text-[#0A477F]' : 'bg-[#E2E8F0] text-[#475569]'
            }`}
          >
            {no}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold leading-4 text-[#0F172A]">{docItem.label}</p>
            {docItem.badgeNote && (
              <span className="mt-1 inline-block rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[8.5px] font-semibold text-[#B45309]">
                {docItem.badgeNote}
              </span>
            )}
          </div>
        </div>

        {docItem.description && (
          <p className="whitespace-pre-line text-[9.5px] leading-4 text-[#475569]">
            {docItem.description}
          </p>
        )}

        {hasFile ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#FEE2E2] text-[#EF4444]">
              <FileText size={13} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[9.5px] font-bold text-[#334155]">
                {fileName || 'Berkas Terunggah'}
              </p>
              {fileSizeLabel && <p className="text-[8.5px] text-[#94A3B8]">{fileSizeLabel}</p>}
            </div>
            {replacementFile && (
              <span className="shrink-0 rounded bg-[#E0ECFB] px-1.5 py-0.5 text-[8px] font-bold text-[#0A477F]">
                Baru
              </span>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-[#CBD5E1] bg-white p-2">
            <MinusCircle size={14} className="shrink-0 text-[#94A3B8]" />
            <p className="text-[9px] font-semibold text-[#64748B]">
              Tidak Berlaku / Belum diunggah
            </p>
          </div>
        )}

        {actionError && (
          <p className="text-[9.5px] font-medium text-[#DC2626]">{actionError}</p>
        )}
      </div>

      {editMode ? (
        <div className="flex gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onSelectFile?.(docItem.key, f)
            }}
          />
          {hasFile ? (
            <button
              type="button"
              onClick={handlePreview}
              disabled={busyAction === 'view'}
              className="flex h-7 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white text-[9.5px] font-bold text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-60"
            >
              {busyAction === 'view' ? (
                <Loader2 size={11} className="animate-spin" />
              ) : (
                <Eye size={11} />
              )}{' '}
              Lihat
            </button>
          ) : (
            <span className="flex h-7 flex-1 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] text-[9.5px] font-bold text-[#94A3B8]">
              <Eye size={11} /> Lihat
            </span>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-7 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0A477F] text-[9.5px] font-bold text-white hover:bg-[#083866]"
          >
            <Upload size={11} /> Ganti Berkas
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          {hasFile ? (
            <>
              <button
                type="button"
                onClick={handleDownload}
                disabled={busyAction === 'download'}
                className="flex h-7 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0A477F] text-[9.5px] font-bold text-white hover:bg-[#083866] disabled:opacity-60"
              >
                {busyAction === 'download' ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <Download size={11} />
                )}{' '}
                Unduh
              </button>
              <button
                type="button"
                onClick={handlePreview}
                disabled={busyAction === 'view'}
                className="flex h-7 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#CBD5E1] bg-white text-[9.5px] font-bold text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                {busyAction === 'view' ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <Eye size={11} />
                )}{' '}
                Lihat
              </button>
            </>
          ) : (
            <>
              <span className="flex h-7 flex-1 items-center justify-center gap-1 rounded-lg bg-[#CBD5E1] text-[9.5px] font-bold text-white">
                <Download size={11} /> Unduh
              </span>
              <span className="flex h-7 flex-1 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white text-[9.5px] font-bold text-[#94A3B8]">
                <Eye size={11} /> Lihat
              </span>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function RevisionNoteModal({ open, onClose, onSubmit, busy }) {
  const [catatan, setCatatan] = useState('')
  const [localError, setLocalError] = useState('')

  if (!open) return null

  const handleSend = async (e) => {
    e.preventDefault()
    if (!catatan.trim()) {
      setLocalError('Rincian kesalahan data dan catatan revisi wajib diisi.')
      return
    }
    if (catatan.trim().length > 2000) {
      setLocalError('Catatan revisi maksimal 2000 karakter.')
      return
    }
    setLocalError('')
    await onSubmit(catatan.trim())
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[600px] rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[17px] font-bold text-[#0F172A] sm:text-[18px]">
              Formulir Catatan Kesalahan Pengajuan Yudisium
            </h3>
            <p className="mt-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#DC2626]">
              SANGGAHAN KETIDAKSESUAIAN PENGAJUAN YUDISIUM
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSend} className="mt-5">
          <div className="flex items-center justify-between text-[10.5px]">
            <label className="font-bold text-[#1E293B]">
              Rincian Kesalahan Data &amp; Catatan Revisi Staff Administrasi{' '}
              <span className="text-[#DC2626]">*</span>
            </label>
            <span className="text-[#94A3B8]">{catatan.length} karakter</span>
          </div>

          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[10px] text-[#64748B]">
            <Info size={13} className="shrink-0 text-[#64748B]" />
            <span>
              Tuliskan secara lengkap dan jelas bagian data mana yang keliru pada pengajuan
              yudisium beserta rincian pembetulan yang benar.
            </span>
          </div>

          <textarea
            rows={5}
            maxLength={2000}
            value={catatan}
            onChange={(e) => {
              setCatatan(e.target.value)
              if (localError) setLocalError('')
            }}
            placeholder={`Contoh format catatan:\n1. Dokumen pelengkap Sertifikat Bahasa Inggris masih kurang.`}
            className="mt-3 w-full resize-y rounded-xl border border-[#CBD5E1] bg-white p-3.5 text-[11px] leading-relaxed text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#0A477F]"
          />

          {localError && <p className="mt-1.5 text-[10.5px] font-medium text-[#DC2626]">{localError}</p>}

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-[36px] items-center gap-2 rounded-xl bg-[#D92D20] px-4 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#B42318] disabled:opacity-60"
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              Kirim Catatan Revisi ke Mahasiswa
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function StudentDetailView({ studentId, initialMode = 'periksa', forms = [], onClose, onChanged }) {
  const [mode, setMode] = useState(initialMode)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState('')
  const [raw, setRaw] = useState(null)
  const [schemaFields, setSchemaFields] = useState([])
  const [replacedFiles, setReplacedFiles] = useState({})
  const [revisionModalOpen, setRevisionModalOpen] = useState(false)

  const [editForm, setEditForm] = useState({
    nama: '',
    nim: '',
    whatsapp: '',
    ttl: '',
    dosenPembimbing: '',
    predikat: '',
    ipk: '',
    videoLink: '',
    extraAnswers: {},
  })

  const hydrateEditForm = useCallback((rawData, fields = []) => {
    const st = normalizePengajuan(rawData)
    const dt = extractDetail(rawData, fields)
    const extraMap = {}
    dt.answers.forEach((a) => {
      extraMap[a.key] =
        a.value === null || a.value === undefined
          ? ''
          : typeof a.value === 'object'
          ? JSON.stringify(a.value)
          : String(a.value)
    })
    const initialPredikat =
      dt.predikat && dt.predikat !== 'Belum Ditentukan'
        ? dt.predikat
        : st.predikat && st.predikat !== 'Belum Ditentukan'
        ? st.predikat
        : ''
    setEditForm({
      nama: st.nama || '',
      nim: st.nim || '',
      whatsapp: dt.whatsapp || '',
      ttl: dt.ttl || '',
      dosenPembimbing: dt.dosenPembimbing || '',
      predikat: initialPredikat,
      ipk: dt.ipk || (st.ipk ? String(st.ipk) : ''),
      videoLink: dt.videoLink || '',
      extraAnswers: extraMap,
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    getPengajuanStaf(studentId)
      .then(async (data) => {
        if (cancelled) return
        const resolvedFormId =
          data?.form_id ?? data?.event?.form_id ?? data?.yudisium_event?.form_id ?? forms[0]?.id
        let fetchedFields = []
        if (resolvedFormId) {
          fetchedFields = await listFields(resolvedFormId).catch(() => [])
        }
        if (!cancelled) {
          setSchemaFields(fetchedFields)
          setRaw(data)
          hydrateEditForm(data, fetchedFields)
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, 'Gagal memuat detail pengajuan'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [studentId, forms, hydrateEditForm])

  const student = raw ? normalizePengajuan(raw) : null
  const detail = useMemo(() => (raw ? extractDetail(raw, schemaFields) : null), [raw, schemaFields])
  const status = student?.status
  const isEdit = mode === 'edit'
  const isPeriksa = mode === 'periksa'

  const reload = async (uploadedNamesByFieldId = {}) => {
    const fresh = await getPengajuanStaf(studentId)
    const fieldValues = fresh?.field_values || fresh?.values || []
    if (Array.isArray(fieldValues)) {
      fieldValues.forEach((fv) => {
        const ffId = Number(fv.form_field_id ?? fv.field?.id ?? 0)
        const originalName = uploadedNamesByFieldId[ffId]
        const storedVal = fv.value ?? fv.file_url ?? fv.path ?? ''
        if (originalName && typeof storedVal === 'string' && storedVal) {
          saveUploadedFileName(storedVal, originalName)
        }
      })
    }
    setRaw(fresh)
    hydrateEditForm(fresh, schemaFields)
    onChanged()
    return fresh
  }

  const pickVal = (...vals) => {
    for (const v of vals) {
      if (v !== undefined && v !== null && String(v).trim() !== '') return v
    }
    return ''
  }

  const toNumOrNull = (val) => {
    if (val === undefined || val === null) return null
    const clean = String(val).replace(',', '.').replace('%', '').trim()
    if (clean === '') return null
    const n = Number(clean)
    return Number.isNaN(n) ? null : n
  }

  const toBoolOrNull = (val) => {
    if (typeof val === 'boolean') return val
    if (val === undefined || val === null) return null
    const s = String(val).trim().toLowerCase()
    if (s === '') return null
    if (['true', '1', 'ya', 'yes', 'bebas', 'tidak ada', 'nihil', 'aman', '-'].includes(s)) {
      return true
    }
    if (['false', '0', 'tidak', 'no', 'ada pelanggaran', 'ada'].includes(s)) {
      return false
    }
    return null
  }

  const findAnswerByKeys = (answers = [], keys = []) => {
    if (!Array.isArray(answers)) return ''
    for (const ans of answers) {
      const hay = [ans?.key, ans?.name, ans?.slug, ans?.label, ans?.pertanyaan]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (keys.some((rx) => rx.test(hay))) {
        const val = ans?.value ?? ans?.jawaban ?? ''
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          return val
        }
      }
    }
    return ''
  }

  const readCachedDraftForStudent = (id) => {
    try {
      const stored = window.localStorage.getItem(DRAFTS_STORAGE_KEY)
      if (!stored) return {}
      const parsed = JSON.parse(stored)
      return parsed?.[String(id)] || parsed?.[id] || {}
    } catch {
      return {}
    }
  }

  const submitPenilaianToBackend = async (predikatVal, ipkVal) => {
    const trimmedPredikat = String(predikatVal || '').trim()
    const rawPenilaian = raw?.penilaian || raw?.data_penilaian || raw || {}
    const cachedDraft = readCachedDraftForStudent(studentId)
    const answersList = detail?.allAnswers || detail?.answers || []

    const persenNilaiDRaw = pickVal(
      rawPenilaian?.persen_nilai_d,
      rawPenilaian?.jumlah_nilai_d,
      findAnswerByKeys(answersList, [/nilai\s*d/, /persen.*d/]),
      cachedDraft?.jumlahNilaiD
    )

    const sksDitempuhRaw = pickVal(
      rawPenilaian?.sks_ditempuh,
      rawPenilaian?.total_sks,
      findAnswerByKeys(answersList, [/\bsks\b/, /sks.*ditempuh/]),
      cachedDraft?.sksDitempuh
    )

    const similarityRaw = pickVal(
      rawPenilaian?.similarity_index,
      rawPenilaian?.similarity,
      findAnswerByKeys(answersList, [/similarity/, /turnitin/, /plagiasi/]),
      cachedDraft?.similarityIndex
    )

    const skorInggrisRaw = pickVal(
      rawPenilaian?.skor_bahasa_inggris,
      rawPenilaian?.bahasa_inggris,
      findAnswerByKeys(answersList, [/bahasa.*inggris/, /toefl/, /tevocs/, /ielts/]),
      cachedDraft?.skorBahasaInggris
    )

    const statusJudulPaRaw = pickVal(
      rawPenilaian?.status_judul_pa,
      rawPenilaian?.judul_pa_status,
      findAnswerByKeys(answersList, [/status.*judul.*pa/, /judul.*pa.*disetujui/, /persetujuan.*pa/]),
      cachedDraft?.judulPaStatus
    )

    const statusBebasRaw = pickVal(
      rawPenilaian?.status_bebas_pelanggaran,
      rawPenilaian?.bebas_pelanggaran,
      rawPenilaian?.status_etik,
      findAnswerByKeys(answersList, [/pelanggaran/, /etika/, /etik/, /bebas.*pelanggaran/]),
      cachedDraft?.statusEtik
    )

    const persenNilaiD = toNumOrNull(persenNilaiDRaw)
    const sksDitempuh = toNumOrNull(sksDitempuhRaw)
    const similarityIndex = toNumOrNull(similarityRaw)
    // Skor harus angka; jawaban berupa alamat file (dokumen sertifikat) tidak dipakai
    const skorBahasaInggris = toNumOrNull(skorInggrisRaw)
    const statusJudulPa = String(statusJudulPaRaw || '').trim() || null
    const statusBebasPelanggaran = toBoolOrNull(statusBebasRaw)

    // Saat verifikasi cukup predikat. Atribut lain diisi staf di halaman Berita Acara dan
    // dicek lengkap oleh backend sebelum draft dikirim; atribut kosong tidak dikirim agar
    // isian staf yang sudah ada tidak tertimpa.
    const atribut = {
      persen_nilai_d: persenNilaiD,
      sks_ditempuh: sksDitempuh,
      similarity_index: similarityIndex,
      skor_bahasa_inggris: skorBahasaInggris,
      status_judul_pa: statusJudulPa,
      status_bebas_pelanggaran: statusBebasPelanggaran,
    }
    const payload = {
      predikat_kelulusan: trimmedPredikat,
      predikat: trimmedPredikat,
      ...Object.fromEntries(Object.entries(atribut).filter(([, value]) => value !== null)),
    }

    const effectiveIpk = pickVal(
      ipkVal,
      detail?.ipk,
      editForm?.ipk,
      rawPenilaian?.ipk,
      cachedDraft?.ipk
    )
    if (effectiveIpk !== '') {
      const numericIpk = Number(String(effectiveIpk).replace(',', '.'))
      if (!Number.isNaN(numericIpk)) {
        payload.ipk = numericIpk
      }
    }

    await savePenilaian(studentId, payload)
  }

  const handleVerifyAndSend = async () => {
    setBusy('verify')
    setNotice(null)
    try {
      const currentPredikat = (detail?.predikat || editForm.predikat || '').trim()
      if (!currentPredikat || currentPredikat === 'Belum Ditentukan') {
        setMode('edit')
        setNotice({
          type: 'error',
          text: 'Predikat Kelulusan wajib diisi terlebih dahulu sebelum verifikasi. Silakan pilih Predikat Kelulusan lalu klik Simpan Perubahan.',
        })
        return
      }

      await submitPenilaianToBackend(currentPredikat, detail?.ipk || editForm.ipk)
      await checklistAkhir(studentId)
      await reload()
      setNotice({
        type: 'success',
        text: 'Data dinyatakan benar dan pengajuan yudisium berhasil diverifikasi.',
      })
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Aksi verifikasi gagal diproses') })
    } finally {
      setBusy('')
    }
  }

  const handleSendRevision = async (catatanText) => {
    setBusy('revision')
    setNotice(null)
    try {
      await kembalikanPengajuan(studentId, catatanText)
      await reload()
      setRevisionModalOpen(false)
      setNotice({
        type: 'success',
        text: 'Pengajuan berhasil dikembalikan ke mahasiswa dengan catatan revisi.',
      })
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Gagal mengirim catatan revisi') })
      setRevisionModalOpen(false)
    } finally {
      setBusy('')
    }
  }

  const handleSaveEdit = async () => {
    if (!detail) return
    setBusy('save')
    setNotice(null)
    try {
      const payloadMap = new Map()
      const uploadedNamesByFieldId = {}

      const putField = (formFieldId, val) => {
        if (!formFieldId) return
        payloadMap.set(Number(formFieldId), {
          form_field_id: Number(formFieldId),
          value: val === undefined ? null : val,
        })
      }

      putField(detail.fieldIds.nama, editForm.nama)
      putField(detail.fieldIds.nim, editForm.nim)
      putField(detail.fieldIds.whatsapp, editForm.whatsapp)
      putField(detail.fieldIds.ttl, editForm.ttl)
      putField(detail.fieldIds.dosenPembimbing, editForm.dosenPembimbing)
      putField(detail.fieldIds.predikat, editForm.predikat)
      putField(detail.fieldIds.videoLink, editForm.videoLink)

      detail.answers.forEach((ans) => {
        if (ans.formFieldId) {
          putField(ans.formFieldId, editForm.extraAnswers[ans.key] ?? '')
        }
      })

      for (const [docKey, file] of Object.entries(replacedFiles)) {
        const targetDoc = detail.documents.find((d) => String(d.key) === String(docKey))
        if (targetDoc?.formFieldId && file instanceof File) {
          const ffId = Number(targetDoc.formFieldId)
          const filePath = await uploadDokumenStaf(file)
          if (!filePath) {
            throw new Error(`Gagal mendapatkan file_path untuk berkas "${targetDoc.label}".`)
          }
          putField(ffId, filePath)
          uploadedNamesByFieldId[ffId] = file.name
        }
      }

      const fieldValuesPayload = [...payloadMap.values()]
      if (fieldValuesPayload.length > 0) {
        await updateFieldValuesStaf(studentId, fieldValuesPayload)
      }

      if (editForm.predikat?.trim()) {
        await submitPenilaianToBackend(editForm.predikat, editForm.ipk)
      }

      await reload(uploadedNamesByFieldId)
      setReplacedFiles({})
      setNotice({ type: 'success', text: 'Data pengajuan dan penilaian berhasil diperbarui.' })
      if (initialMode !== 'edit') {
        setMode('periksa')
      }
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Gagal menyimpan perubahan data') })
    } finally {
      setBusy('')
    }
  }

  const showTtlField = Boolean(detail?.fieldIds?.ttl) || Boolean(detail?.ttl)
  const labelCls = 'mb-1 block text-[8.5px] font-bold uppercase tracking-wider text-[#64748B]'
  const readCls =
    'flex min-h-[36px] items-center rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-[11px] text-[#1E293B] break-words'
  const inputCls =
    'h-[36px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-[11px] text-[#0F172A] outline-none transition focus:border-[#0A477F] focus:ring-2 focus:ring-[#0A477F]/10'

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0F172A]/70 p-3 sm:p-6">
      <div className="relative my-auto max-h-[92vh] w-full max-w-[1040px] overflow-y-auto rounded-2xl bg-[#F8FAFC] shadow-2xl">
        <div className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-[11px] font-semibold text-[#475569] shadow-xs hover:bg-[#F1F5F9]"
            >
              <ChevronLeft size={14} /> Kembali
            </button>

            <div className="flex items-center gap-2">
              {isEdit && (
                <span className="rounded-full border border-[#BFD7F2] bg-[#EEF4FF] px-3 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#0A477F]">
                  Mode Edit Data
                </span>
              )}
              {status && <StatusBadge status={status} />}
            </div>
          </div>

          {loading && (
            <div className="mt-10 flex items-center justify-center gap-2 py-16 text-[12px] text-[#64748B]">
              <Loader2 size={16} className="animate-spin" /> Memuat detail pengajuan...
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-[11px] text-rose-700">
              {error}
            </div>
          )}

          {student && detail && (
            <>
              {notice && (
                <div
                  className={`mt-4 flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-[11px] font-medium ${
                    notice.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  <span>{notice.text}</span>
                  <button type="button" onClick={() => setNotice(null)} className="shrink-0">
                    <X size={13} />
                  </button>
                </div>
              )}

              {status === 'student_revision_requested' && student.catatanKoreksi && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] text-amber-900">
                  <p className="font-bold">Catatan revisi aktif:</p>
                  <p className="mt-1 whitespace-pre-line">{student.catatanKoreksi}</p>
                </div>
              )}

              {status === 'checking_akademik' && student.catatanInternal && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-[11px] text-rose-900">
                  <p className="font-bold">Dikembalikan oleh pejabat pengesah:</p>
                  <p className="mt-1 whitespace-pre-line">{student.catatanInternal}</p>
                </div>
              )}

              <section className="mt-4 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                <div className="flex h-[44px] items-center justify-between border-b border-[#E2E8F0] bg-[#EEF4FF] px-4 sm:px-5">
                  <div className="flex items-center gap-2">
                    <UserRound size={16} className="text-[#0A477F]" />
                    <h3 className="text-[14px] font-bold text-[#0A477F]">Identitas Mahasiswa</h3>
                  </div>
                  {isEdit && (
                    <span className="text-[10px] font-semibold text-[#0A477F]">
                      Klik kolom di bawah untuk mengubah data
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 sm:gap-4 sm:p-5">
                  <div>
                    <label className={labelCls}>NAMA LENGKAP</label>
                    {isEdit ? (
                      <input
                        type="text"
                        value={editForm.nama}
                        onChange={(e) => setEditForm({ ...editForm, nama: e.target.value })}
                        className={inputCls}
                      />
                    ) : (
                      <div className={readCls}>{student.nama || '-'}</div>
                    )}
                  </div>

                  <div>
                    <label className={labelCls}>NIM</label>
                    {isEdit ? (
                      <input
                        type="text"
                        value={editForm.nim}
                        onChange={(e) => setEditForm({ ...editForm, nim: e.target.value })}
                        className={inputCls}
                      />
                    ) : (
                      <div className={readCls}>{student.nim || '-'}</div>
                    )}
                  </div>

                  <div>
                    <label className={labelCls}>NO. WA</label>
                    {isEdit ? (
                      <input
                        type="text"
                        value={editForm.whatsapp}
                        onChange={(e) => setEditForm({ ...editForm, whatsapp: e.target.value })}
                        className={inputCls}
                      />
                    ) : (
                      <div className={readCls}>{detail.whatsapp || '-'}</div>
                    )}
                  </div>

                  {showTtlField && (
                    <div>
                      <label className={labelCls}>TEMPAT/TANGGAL LAHIR</label>
                      {isEdit && detail.fieldIds.ttl ? (
                        <input
                          type="text"
                          placeholder="Contoh: Yogyakarta, 12 Mei 2004"
                          value={editForm.ttl}
                          onChange={(e) => setEditForm({ ...editForm, ttl: e.target.value })}
                          className={inputCls}
                        />
                      ) : (
                        <div className={readCls}>{detail.ttl || '-'}</div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className={labelCls}>DOSEN PEMBIMBING</label>
                    {isEdit ? (
                      <input
                        type="text"
                        value={editForm.dosenPembimbing}
                        onChange={(e) =>
                          setEditForm({ ...editForm, dosenPembimbing: e.target.value })
                        }
                        className={inputCls}
                      />
                    ) : (
                      <div className={readCls}>{detail.dosenPembimbing || '-'}</div>
                    )}
                  </div>

                  <div>
                    <label className={labelCls}>
                      PREDIKAT KELULUSAN <span className="text-[#DC2626]">*</span>
                    </label>
                    {isEdit ? (
                      <div className="relative">
                        <input
                          list="predikat-kelulusan-options"
                          type="text"
                          placeholder="Pilih atau ketik Predikat Kelulusan..."
                          value={editForm.predikat}
                          onChange={(e) => setEditForm({ ...editForm, predikat: e.target.value })}
                          className={inputCls}
                        />
                        <datalist id="predikat-kelulusan-options">
                          {PREDIKAT_OPTIONS.map((opt) => (
                            <option key={opt} value={opt} />
                          ))}
                        </datalist>
                      </div>
                    ) : (
                      <div className={readCls}>{detail.predikat || resolvePredikat(student)}</div>
                    )}
                  </div>

                  {(isEdit || detail.ipk) && (
                    <div>
                      <label className={labelCls}>IPK (OPSIONAL / JIKA DIMINTA PENILAIAN)</label>
                      {isEdit ? (
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="Contoh: 3.85"
                          value={editForm.ipk}
                          onChange={(e) => setEditForm({ ...editForm, ipk: e.target.value })}
                          className={inputCls}
                        />
                      ) : (
                        <div className={readCls}>{detail.ipk || '-'}</div>
                      )}
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className={labelCls}>TAUTAN (LINK) VIDEO PRESENTASI TUGAS AKHIR</label>
                    {isEdit ? (
                      <textarea
                        rows={2}
                        value={editForm.videoLink}
                        onChange={(e) => setEditForm({ ...editForm, videoLink: e.target.value })}
                        className="min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-[11px] text-[#0F172A] outline-none transition focus:border-[#0A477F] focus:ring-2 focus:ring-[#0A477F]/10"
                      />
                    ) : (
                      <div className="min-h-[48px] rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] text-[#1E293B] break-all">
                        {detail.videoLink || '-'}
                      </div>
                    )}
                  </div>

                  {detail.answers.map((a) => (
                    <div key={a.key}>
                      <label className={labelCls}>{a.label}</label>
                      {isEdit ? (
                        <input
                          type="text"
                          value={editForm.extraAnswers[a.key] ?? ''}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              extraAnswers: {
                                ...editForm.extraAnswers,
                                [a.key]: e.target.value,
                              },
                            })
                          }
                          className={inputCls}
                        />
                      ) : (
                        <div className={readCls}>
                          {a.value === null || a.value === ''
                            ? '-'
                            : typeof a.value === 'object'
                            ? JSON.stringify(a.value)
                            : String(a.value)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-4 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                <div className="flex h-[44px] items-center justify-between border-b border-[#E2E8F0] bg-[#EEF4FF] px-4 sm:px-5">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-[#0A477F]" />
                    <h3 className="text-[14px] font-bold text-[#0A477F]">Dokumen Persyaratan</h3>
                  </div>
                  {isEdit && Object.keys(replacedFiles).length > 0 && (
                    <span className="rounded-full bg-[#0A477F] px-2.5 py-0.5 text-[9.5px] font-bold text-white">
                      {Object.keys(replacedFiles).length} berkas dipilih
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
                  {detail.documents.map((docItem, idx) => (
                    <DocumentCard
                      key={docItem.key}
                      docItem={docItem}
                      index={idx}
                      editMode={isEdit}
                      replacementFile={replacedFiles[docItem.key]}
                      onSelectFile={(key, file) =>
                        setReplacedFiles((prev) => ({ ...prev, [key]: file }))
                      }
                    />
                  ))}
                  {detail.documents.length === 0 && (
                    <p className="col-span-full text-[11px] text-[#64748B]">
                      Tidak ada dokumen yang terbaca dari response server.
                    </p>
                  )}
                </div>
              </section>

              {isEdit && (
                <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => {
                      setReplacedFiles({})
                      if (raw) hydrateEditForm(raw, schemaFields)
                      if (initialMode === 'edit') {
                        onClose()
                      } else {
                        setMode('periksa')
                      }
                    }}
                    className="h-[36px] rounded-xl border border-[#CBD5E1] bg-white px-5 text-[11px] font-bold text-[#475569] transition hover:bg-[#F1F5F9] disabled:opacity-60"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={handleSaveEdit}
                    className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#0A477F] px-5 text-[11px] font-bold text-white transition hover:bg-[#083866] disabled:opacity-60"
                  >
                    {busy === 'save' ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Save size={13} />
                    )}
                    Simpan Perubahan
                  </button>
                </div>
              )}

              {isPeriksa && (
                <div className="mt-5 flex flex-col justify-end gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => setRevisionModalOpen(true)}
                    className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-white px-4 text-[11px] font-bold text-[#DC2626] transition hover:bg-[#FEF2F2] disabled:opacity-60"
                  >
                    <AlertCircle size={13} /> Data Salah / Catatan Revisi
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => setMode('edit')}
                    className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 text-[11px] font-bold text-[#334155] transition hover:bg-[#F1F5F9] disabled:opacity-60"
                  >
                    <Pencil size={13} /> Masuk ke Menu Edit
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={handleVerifyAndSend}
                    className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#0A477F] px-5 text-[11px] font-bold text-white transition hover:bg-[#083866] disabled:opacity-60"
                  >
                    {busy === 'verify' ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={13} />
                    )}
                    Data Benar &amp; Verifikasi Yudisium
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <RevisionNoteModal
        open={revisionModalOpen}
        onClose={() => setRevisionModalOpen(false)}
        onSubmit={handleSendRevision}
        busy={busy === 'revision'}
      />
    </div>
  )
}

const EMPTY_PERIOD = {
  form_id: '',
  nama_event: '',
  tgl_buka: '',
  tgl_tutup: '',
  batas_waktu: '23:59',
  tgl_yudisium: '',
  jam_yudisium: '09:00',
}

function periodFromEvent(ev) {
  return {
    form_id: ev.form_id ?? ev.form?.id ?? '',
    nama_event: ev.nama_event || ev.periode || '',
    tgl_buka: toDateInput(ev.tgl_buka),
    tgl_tutup: toDateInput(ev.tgl_tutup),
    batas_waktu: toTimeInput(ev.tgl_tutup, '23:59'),
    tgl_yudisium: toDateInput(ev.tgl_yudisium),
    jam_yudisium: toTimeInput(ev.tgl_yudisium, '09:00'),
  }
}

function PeriodSection({ events, forms, onReload }) {
  const [open, setOpen] = useState(true)
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [now] = useState(() => Date.now())

  const current = useMemo(() => {
    if (!events || events.length === 0) return null
    return events.find((e) => e.is_active) || events[0]
  }, [events])

  const form =
    draft ?? (current ? periodFromEvent(current) : { ...EMPTY_PERIOD, form_id: forms[0]?.id ?? '' })
  const setForm = (next) => setDraft(next)

  const running =
    current?.is_active &&
    (!current.tgl_buka || (parseAsWibDate(current.tgl_buka)?.getTime() ?? 0) <= now) &&
    (!current.tgl_tutup || (parseAsWibDate(current.tgl_tutup)?.getTime() ?? Infinity) >= now)

  const isClosed = Boolean(current) && !current.is_active

  const isFormComplete =
    Boolean(form.nama_event?.trim()) &&
    Boolean(form.tgl_buka) &&
    Boolean(form.tgl_tutup) &&
    Boolean(form.batas_waktu) &&
    Boolean(form.tgl_yudisium) &&
    Boolean(form.jam_yudisium)

  const buildBody = (activeFlag) => {
    const resolvedFormId = Number(form.form_id || current?.form_id || forms[0]?.id || 0)
    const nama = form.nama_event.trim()
    return {
      form_id: resolvedFormId,
      nama_event: nama,
      periode: nama,
      tgl_buka: combineDateTime(form.tgl_buka, '00:00'),
      tgl_tutup: combineDateTime(form.tgl_tutup, form.batas_waktu || '23:59'),
      tgl_yudisium: combineDateTime(form.tgl_yudisium, form.jam_yudisium || '09:00'),
      is_active: activeFlag,
    }
  }

  const handleOpenOrCreatePeriod = async () => {
    if (!isFormComplete) {
      return setNotice({
        type: 'error',
        text: 'Semua field periode wajib diisi sebelum membuka periode.',
      })
    }
    const payload = buildBody(true)
    if (!payload.form_id) {
      return setNotice({
        type: 'error',
        text: 'Belum ada form pengajuan. Minta Super Admin menambahkan field di menu Form Pengajuan terlebih dahulu.',
      })
    }
    setBusy(true)
    setNotice(null)
    try {
      // Selalu membuat periode baru (beserta 4 draf BA); periode yang sudah ditutup tidak dibuka ulang
      await createEvent(payload)
      await onReload()
      setDraft(null)
      setNotice({ type: 'success', text: 'Periode yudisium baru berhasil dibuka.' })
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Gagal membuka periode') })
    } finally {
      setBusy(false)
    }
  }

  const handleSaveChanges = async () => {
    if (!isFormComplete) {
      return setNotice({ type: 'error', text: 'Semua field periode wajib diisi.' })
    }
    setBusy(true)
    setNotice(null)
    try {
      await updateEvent(current.id, buildBody(Boolean(current.is_active)))
      await onReload()
      setDraft(null)
      setNotice({ type: 'success', text: 'Perubahan periode yudisium berhasil disimpan.' })
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Gagal menyimpan perubahan periode') })
    } finally {
      setBusy(false)
    }
  }

  const handleClosePeriod = async () => {
    setBusy(true)
    setNotice(null)
    try {
      await updateEvent(current.id, { is_active: false })
      await onReload()
      setDraft(null)
      setNotice({ type: 'success', text: 'Periode yudisium telah ditutup.' })
    } catch (err) {
      setNotice({ type: 'error', text: errorMessage(err, 'Gagal menutup periode') })
    } finally {
      setBusy(false)
    }
  }

  const fieldCls =
    'h-[38px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-[11px] text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#0A477F]'
  const labelCls = 'mb-1.5 flex items-center justify-between text-[10px] font-bold text-[#334155]'

  return (
    <section className="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13.5px] font-bold text-[#0F172A]">Periode Yudisium</h3>
          {open ? (
            <p className="mt-0.5 text-[10.5px] text-[#64748B]">
              Atur jadwal pembukaan pendaftaran dan pelaksanaan sidang pleno yudisium.
            </p>
          ) : (
            current && (
              <p className="mt-0.5 text-[10.5px] text-[#64748B]">
                Pendaftaran: {formatIndoShortDate(current.tgl_buka)} –{' '}
                {formatIndoShortDate(current.tgl_tutup)} ({toTimeInput(current.tgl_tutup, '23:59')}{' '}
                WIB) • Tanggal Yudisium: {formatIndoShortDate(current.tgl_yudisium)}
              </p>
            )
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {!current ? (
            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-[10px] font-bold text-[#475569]">
              Belum Ada Periode
            </span>
          ) : isClosed ? (
            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-[10px] font-bold text-[#475569]">
              {current.nama_event || current.periode} Telah Ditutup
            </span>
          ) : running ? (
            <span className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1 text-[10px] font-bold text-[#059669]">
              {current.nama_event || current.periode} Sedang Berjalan
            </span>
          ) : (
            <span className="rounded-lg border border-[#BFD7F2] bg-[#EEF4FF] px-3 py-1 text-[10px] font-bold text-[#0A477F]">
              {current.nama_event || current.periode} Aktif
            </span>
          )}

          {current && (
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-label="Toggle periode"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
            >
              {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="mt-4">
          {notice && (
            <div
              className={`mb-3 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[10.5px] font-medium ${
                notice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="shrink-0">
                <X size={12} />
              </button>
            </div>
          )}

          <div className="space-y-3.5">
            <div>
              <label className={labelCls}>
                <span>Nama Periode</span>
                <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                value={form.nama_event}
                onChange={(e) => setForm({ ...form, nama_event: e.target.value })}
                placeholder="Contoh: Periode Oktober 2026"
                className={fieldCls}
              />
            </div>

            <div className="grid grid-cols-1 gap-x-5 gap-y-3.5 sm:grid-cols-2">
              <div>
                <label className={labelCls}>
                  <span>Tanggal Pendaftaran Dibuka</span>
                  <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="date"
                  value={form.tgl_buka}
                  onChange={(e) => setForm({ ...form, tgl_buka: e.target.value })}
                  className={fieldCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  <span>Tanggal Pendaftaran Ditutup</span>
                  <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="date"
                  value={form.tgl_tutup}
                  onChange={(e) => setForm({ ...form, tgl_tutup: e.target.value })}
                  className={fieldCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  <span>Batas Waktu Penutupan (WIB)</span>
                  <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="time"
                  value={form.batas_waktu}
                  onChange={(e) => setForm({ ...form, batas_waktu: e.target.value })}
                  className={fieldCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  <span>Tanggal Yudisium</span>
                  <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="date"
                  value={form.tgl_yudisium}
                  onChange={(e) => setForm({ ...form, tgl_yudisium: e.target.value })}
                  className={fieldCls}
                />
              </div>

              <div>
                <label className={labelCls}>
                  <span>Jam Yudisium (WIB)</span>
                  <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="time"
                  value={form.jam_yudisium}
                  onChange={(e) => setForm({ ...form, jam_yudisium: e.target.value })}
                  className={fieldCls}
                />
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col justify-end gap-2.5 sm:flex-row">
            {current && current.is_active ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleClosePeriod}
                  className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#C81E1E] px-5 text-[11px] font-bold text-white transition hover:bg-[#9B1C1C] disabled:opacity-60"
                >
                  Tutup Periode <Lock size={12} />
                </button>
                <button
                  type="button"
                  disabled={busy || !isFormComplete}
                  onClick={handleSaveChanges}
                  className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#0A477F] px-5 text-[11px] font-bold text-white transition hover:bg-[#083866] disabled:bg-[#CBD5E1] disabled:text-[#94A3B8]"
                >
                  {busy ? <Loader2 size={12} className="animate-spin" /> : null}
                  Simpan Perubahan <Check size={13} />
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy || !isFormComplete}
                onClick={handleOpenOrCreatePeriod}
                className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#0A477F] px-5 text-[11px] font-bold text-white transition hover:bg-[#083866] disabled:bg-[#E2E8F0] disabled:text-[#94A3B8]"
              >
                {busy ? <Loader2 size={12} className="animate-spin" /> : null}
                Buka Periode <Check size={13} />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

export default function AdminPengajuanYudisium() {
  const navigate = useNavigate()
  const profileRef = useRef(null)

  const [user] = useState(() => getUser())
  const [profileOpen, setProfileOpen] = useState(false)
  const displayName = user?.nama || user?.name || 'Staf Akademik'

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [pengajuan, setPengajuan] = useState([])
  const [prodis, setProdis] = useState([])
  const [events, setEvents] = useState([])
  const [forms, setForms] = useState([])

  const [activeTab, setActiveTab] = useState('active')
  const [selectedPeriodKey, setSelectedPeriodKey] = useState(null)

  const [search, setSearch] = useState('')
  const [prodi, setProdi] = useState('')
  const [status, setStatus] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [page, setPage] = useState(1)
  const [searchFocused, setSearchFocused] = useState(false)

  const [selected, setSelected] = useState(null)

  useEffect(() => {
    const onDocClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false)
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setProfileOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const loadAll = useCallback(
    () =>
      Promise.all([
        listPengajuanStaf(),
        listProgramStudi().catch(() => []),
        listEvents().catch(() => []),
        listForms().catch(() => []),
      ])
        .then(([pengajuanRes, prodiRes, eventRes, formRes]) => {
          setPengajuan(pengajuanRes.map(normalizePengajuan))
          setProdis(prodiRes.map(normalizeProdi))
          setEvents(eventRes)
          setForms(formRes)
          setLoadError('')
        })
        .catch((err) => setLoadError(errorMessage(err, 'Gagal memuat data pengajuan')))
        .finally(() => setLoading(false)),
    []
  )

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleLogout = async () => {
    await logout()
    setProfileOpen(false)
    navigate('/')
  }

  const activePeriod = useMemo(() => {
    if (!events || events.length === 0) return null
    return events.find((e) => e.is_active) || events[0]
  }, [events])

  const activeList = useMemo(() => pengajuan.filter((p) => isActiveStatus(p.status)), [pengajuan])
  const historyList = useMemo(() => pengajuan.filter((p) => !isActiveStatus(p.status)), [pengajuan])

  const eventById = useCallback(
    (id) => events.find((e) => String(e.id) === String(id)) || null,
    [events]
  )

  const periods = useMemo(() => {
    const map = new Map()
    historyList.forEach((p) => {
      const key = String(p.eventId ?? 'none')
      if (!map.has(key)) {
        const ev = eventById(p.eventId)
        map.set(key, {
          key,
          nama: ev?.nama_event || ev?.periode || p.eventName || 'Periode Yudisium',
          pendaftaran: ev
            ? `${formatIndoDate(ev.tgl_buka)} - ${formatIndoDate(ev.tgl_tutup)}`
            : '-',
          tanggalYudisium: ev?.tgl_yudisium ? formatIndoDate(ev.tgl_yudisium) : '-',
          students: [],
        })
      }
      map.get(key).students.push(p)
    })
    return [...map.values()]
  }, [historyList, eventById])

  const selectedPeriod = periods.find((p) => p.key === selectedPeriodKey) || null

  const applyFilters = useCallback(
    (list) => {
      const keyword = search.toLowerCase().trim()
      return list.filter((s) => {
        const matchSearch =
          !keyword ||
          s.nama.toLowerCase().includes(keyword) ||
          String(s.nim).toLowerCase().includes(keyword)
        const matchProdi = !prodi || String(s.prodiId) === String(prodi)
        const matchStatus = !status || s.status === status
        const matchDate =
          !dateFilter || (s.submittedAt && toDateInput(s.submittedAt) === dateFilter)
        return matchSearch && matchProdi && matchStatus && matchDate
      })
    },
    [search, prodi, status, dateFilter]
  )

  const baseList = useMemo(
    () => (activeTab === 'active' ? activeList : selectedPeriod ? selectedPeriod.students : []),
    [activeTab, activeList, selectedPeriod]
  )

  const filteredStudents = useMemo(
    () => applyFilters(baseList),
    [applyFilters, baseList]
  )

  const historySearchMatches = useMemo(() => {
    const keyword = search.toLowerCase().trim()
    if (!keyword) return []
    return historyList
      .filter(
        (s) =>
          s.nama.toLowerCase().includes(keyword) ||
          String(s.nim).toLowerCase().includes(keyword)
      )
      .map((s) => {
        const ev = eventById(s.eventId)
        return {
          ...s,
          periodLabel: ev?.nama_event || ev?.periode || s.eventName || 'Periode Yudisium',
        }
      })
  }, [historyList, search, eventById])

  const showingPeriods = activeTab === 'history' && !selectedPeriod
  const totalRows = showingPeriods ? periods.length : filteredStudents.length
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const slice = (list) => list.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const resetFilters = () => {
    setSearch('')
    setProdi('')
    setStatus('')
    setDateFilter('')
    setPage(1)
  }

  const switchTab = (tab) => {
    setActiveTab(tab)
    setSelectedPeriodKey(null)
    resetFilters()
  }

  const thCls =
    'whitespace-nowrap px-4 py-3 text-left text-[8.5px] font-bold uppercase tracking-wider text-[#64748B] sm:px-5'

  return (
    <div className="min-h-screen bg-[#F1F5F9] font-sans text-[#1E293B]">
      <Sidebar admin />

      <main className="min-h-screen lg:ml-[280px]">
        <header className="relative z-30 flex h-[64px] items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 pl-14 sm:h-[72px] sm:px-6 sm:pl-14 lg:px-8 lg:pl-8">
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-bold text-[#0F172A] sm:text-[20px]">
              Pengajuan Yudisium Staff Administrasi
            </h1>
            <p className="hidden truncate text-[10.5px] text-[#64748B] sm:block">
              Sistem Informasi Yudisium Terpadu DTEDI SV UGM
            </p>
          </div>

          <div ref={profileRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setProfileOpen(!profileOpen)}
              className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-[#F8FAFC] sm:gap-2.5 sm:p-1.5"
            >
              <ProfileAvatar photo={user?.avatar || user?.photo} />
              <span className="hidden max-w-[200px] truncate text-[12px] font-bold text-[#1E293B] sm:inline">
                {displayName}
              </span>
              <ChevronDown
                size={14}
                className={`hidden text-[#64748B] transition-transform sm:block ${
                  profileOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {profileOpen && (
              <ProfileDropdown
                user={user}
                displayName={displayName}
                navigate={navigate}
                handleLogout={handleLogout}
                setProfileOpen={setProfileOpen}
              />
            )}
          </div>
        </header>

        <div className="mx-auto max-w-[1100px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-[18px] font-bold text-[#0F172A] sm:text-[20px]">
              Verifikasi Pengajuan Yudisium
            </h2>
            <p className="mt-1 text-[11.5px] text-[#64748B]">
              Verifikasi identitas dan berkas mahasiswa yang mendaftar yudisium.
            </p>
          </section>

          {loadError && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[11px] text-rose-700 sm:px-5">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => {
                  setLoading(true)
                  loadAll()
                }}
                className="rounded-lg border border-rose-200 bg-white px-3 py-1 font-bold"
              >
                Coba lagi
              </button>
            </div>
          )}

          <PeriodSection events={events} forms={forms} onReload={loadAll} />

          <div className="mt-5 inline-flex w-full flex-col rounded-xl bg-[#E2E8F0] p-1 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={() => switchTab('active')}
              className={`flex h-[32px] items-center justify-center gap-2 rounded-lg px-3.5 text-[11px] font-bold transition sm:justify-start ${
                activeTab === 'active'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#334155]'
              }`}
            >
              <Inbox size={13} className={activeTab === 'active' ? 'text-[#0A477F]' : ''} />
              <span>Antrean Pengajuan Aktif</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                  activeTab === 'active'
                    ? 'bg-[#E0ECFB] text-[#0A477F]'
                    : 'bg-[#CBD5E1]/70 text-[#475569]'
                }`}
              >
                {activeList.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => switchTab('history')}
              className={`flex h-[32px] items-center justify-center gap-2 rounded-lg px-3.5 text-[11px] font-bold transition sm:justify-start ${
                activeTab === 'history'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#334155]'
              }`}
            >
              <History size={13} className={activeTab === 'history' ? 'text-[#0A477F]' : ''} />
              <span>Histori Verifikasi</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                  activeTab === 'history'
                    ? 'bg-[#E0ECFB] text-[#0A477F]'
                    : 'bg-[#CBD5E1]/70 text-[#475569]'
                }`}
              >
                {historyList.length}
              </span>
            </button>
          </div>

          <section className="mt-3.5 rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
            <div className="p-5 pb-0">
              {activeTab === 'history' && selectedPeriod && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPeriodKey(null)
                    resetFilters()
                  }}
                  className="mb-3.5 inline-flex h-[30px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-[10.5px] font-bold text-[#475569] hover:bg-[#F1F5F9]"
                >
                  <ChevronLeft size={13} /> Kembali
                </button>
              )}

              <h3 className="text-[14px] font-bold text-[#0F172A]">
                {activeTab === 'active'
                  ? activeList.length > 0 && activePeriod
                    ? `Antrean Pengajuan Aktif • ${activePeriod.nama_event || activePeriod.periode}`
                    : 'Antrean Pengajuan Aktif'
                  : selectedPeriod
                  ? `Histori Pengajuan Yudisium - ${selectedPeriod.nama}`
                  : historyList.length > 0
                  ? 'Histori Pengajuan Yudisium'
                  : 'Histori Verifikasi'}
              </h3>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                {activeTab === 'active'
                  ? activeList.length > 0
                    ? 'Periksa kelengkapan dokumen, lalu verifikasi atau kembalikan dengan catatan revisi.'
                    : 'Pengajuan ditampilkan pada tampilan ini'
                  : selectedPeriod
                  ? 'Pengajuan yudisium yang sudah dilakukan verifikasi akan tampil disini.'
                  : historyList.length > 0
                  ? 'Pengajuan yudisium yang sudah dilakukan verifikasi akan tampil disini.'
                  : 'Histori verifikasi ditampilkan pada halaman ini'}
              </p>

              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                {showingPeriods && historyList.length > 0 ? (
                  <div className="relative w-full">
                    <Search
                      size={14}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                    />
                    <input
                      type="text"
                      value={search}
                      onFocus={() => setSearchFocused(true)}
                      onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                      onChange={(e) => {
                        setSearch(e.target.value)
                        setSearchFocused(true)
                        setPage(1)
                      }}
                      placeholder="Cari Nama Periode, Nama Mahasiswa, / NIM..."
                      className="h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white pl-9 pr-8 text-[11px] text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#0A477F]"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569]"
                      >
                        <X size={13} />
                      </button>
                    )}

                    {searchFocused && search.trim() !== '' && (
                      <div className="absolute left-0 right-0 top-[44px] z-40 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
                        <div className="border-b border-[#F1F5F9] px-4 py-2.5">
                          <p className="text-[11px] font-bold text-[#0F172A]">Hasil Pencarian</p>
                        </div>
                        {historySearchMatches.length > 0 ? (
                          <div className="max-h-[260px] divide-y divide-[#F1F5F9] overflow-y-auto">
                            {historySearchMatches.map((m) => (
                              <div
                                key={m.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[#F8FAFC]"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E0ECFB] text-[10px] font-bold text-[#0A477F]">
                                    {m.nama
                                      .split(' ')
                                      .map((n) => n[0])
                                      .slice(0, 2)
                                      .join('')}
                                  </div>
                                  <div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[11.5px] font-bold text-[#0F172A]">
                                        {m.nama}
                                      </span>
                                      <span className="text-[10px] text-[#64748B]">{m.nim}</span>
                                      <span className="rounded bg-[#E0ECFB] px-1.5 py-0.5 text-[8.5px] font-bold text-[#0A477F]">
                                        {m.prodiKode}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center gap-1.5 text-[9.5px] text-[#64748B]">
                                      <span>Terverifikasi di:</span>
                                      <span className="rounded-md bg-[#ECFDF5] px-2 py-0.5 font-semibold text-[#059669]">
                                        {m.periodLabel}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onMouseDown={() => setSelected({ id: m.id, mode: 'lihat' })}
                                  className="inline-flex h-[30px] items-center gap-1.5 rounded-lg bg-[#0A477F] px-3.5 text-[10px] font-bold text-white hover:bg-[#083866]"
                                >
                                  <Eye size={12} /> Buka Data Mahasiswa
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="px-4 py-8 text-center">
                            <p className="text-[12px] font-bold text-[#0F172A]">
                              Mahasiswa atau Periode tidak ditemukan
                            </p>
                            <p className="mt-1 text-[10.5px] text-[#64748B]">
                              Pastikan ejaan nama lengkap atau NIM sudah sesuai.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="relative w-full sm:w-[240px]">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                      />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => {
                          setSearch(e.target.value)
                          setPage(1)
                        }}
                        placeholder="Cari Nama / NIM..."
                        className="h-[36px] w-full rounded-xl border border-[#CBD5E1] bg-white pl-8 pr-3 text-[11px] text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#0A477F]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
                      <FilterSelect
                        value={prodi}
                        onChange={(v) => {
                          setProdi(v)
                          setPage(1)
                        }}
                      >
                        <option value="">Semua Prodi</option>
                        {prodis.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.kode || p.nama}
                          </option>
                        ))}
                      </FilterSelect>

                      <FilterSelect
                        value={status}
                        onChange={(v) => {
                          setStatus(v)
                          setPage(1)
                        }}
                        width="w-full sm:w-[155px]"
                      >
                        <option value="">Status</option>
                        {Object.entries(STATUS_META)
                          .filter(([key]) =>
                            activeTab === 'active' ? isActiveStatus(key) : !isActiveStatus(key)
                          )
                          .map(([key, meta]) => (
                            <option key={key} value={key}>
                              {meta.label}
                            </option>
                          ))}
                      </FilterSelect>

                      <div className="relative w-full sm:w-[165px]">
                        <input
                          type={dateFilter ? 'date' : 'text'}
                          onFocus={(e) => {
                            e.target.type = 'date'
                          }}
                          onBlur={(e) => {
                            if (!e.target.value) e.target.type = 'text'
                          }}
                          value={dateFilter}
                          onChange={(e) => {
                            setDateFilter(e.target.value)
                            setPage(1)
                          }}
                          placeholder="Tanggal Pengajuan"
                          className="h-[36px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 pr-8 text-[11px] text-[#475569] outline-none placeholder:text-[#475569] focus:border-[#0A477F]"
                        />
                        {!dateFilter && (
                          <ChevronDown
                            size={14}
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                          />
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="mt-4">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-[11.5px] text-[#64748B]">
                  <Loader2 size={16} className="animate-spin" /> Memuat data pengajuan...
                </div>
              ) : showingPeriods ? (
                periods.length === 0 ? (
                  <EmptyTableState
                    title="Belum Ada Histori Verifikasi"
                    description="Belum ada berkas pengajuan yudisium mahasiswa yang masuk ataupun histori verifikasi pada periode ini."
                    reloading={loading}
                    onReload={() => {
                      setLoading(true)
                      loadAll()
                    }}
                  />
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] border-collapse">
                        <thead>
                          <tr className="border-y border-[#E2E8F0] bg-[#F8FAFC]">
                            <th className={thCls}>NO</th>
                            <th className={thCls}>NAMA PERIODE</th>
                            <th className={thCls}>TANGGAL YUDISIUM</th>
                            <th className={thCls}>JUMLAH LULUSAN</th>
                            <th className={`${thCls} text-center`}>AKSI</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9]">
                          {slice(periods).map((p, idx) => (
                            <tr key={p.key} className="hover:bg-[#F8FAFC]">
                              <td className="whitespace-nowrap px-4 py-4 text-[11px] text-[#64748B] sm:px-5">
                                {String((safePage - 1) * PAGE_SIZE + idx + 1).padStart(2, '0')}
                              </td>
                              <td className="px-4 py-4 sm:px-5">
                                <p className="text-[11.5px] font-bold text-[#0F172A]">{p.nama}</p>
                                <p className="mt-0.5 text-[9px] text-[#64748B]">
                                  Pendaftaran: {p.pendaftaran}
                                </p>
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-[11px] text-[#0F172A] sm:px-5">
                                {p.tanggalYudisium}
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-[11px] text-[#0F172A] sm:px-5">
                                {p.students.length} Mahasiswa
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-center sm:px-5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPeriodKey(p.key)
                                    resetFilters()
                                  }}
                                  className="inline-flex h-[28px] items-center gap-1.5 rounded-lg bg-[#0A477F] px-3.5 text-[10px] font-bold text-white transition hover:bg-[#083866]"
                                >
                                  <Eye size={11} /> Lihat
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-3.5 sm:px-5">
                      <p className="text-[10.5px] text-[#64748B]">
                        Menampilkan {periods.length} periode
                      </p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setPage(safePage - 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#64748B] disabled:opacity-40"
                        >
                          <ChevronLeft size={13} />
                        </button>
                        <span className="flex h-7 min-w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white px-2 text-[10.5px] font-bold text-[#0F172A]">
                          {safePage}
                        </span>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setPage(safePage + 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#64748B] disabled:opacity-40"
                        >
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    </div>
                  </>
                )
              ) : baseList.length === 0 ? (
                <EmptyTableState
                  title={
                    activeTab === 'active'
                      ? 'Belum Ada Pengajuan Yudisium'
                      : 'Belum Ada Histori Verifikasi'
                  }
                  description="Belum ada berkas pengajuan yudisium mahasiswa yang masuk ataupun histori verifikasi pada periode ini."
                  reloading={loading}
                  onReload={() => {
                    setLoading(true)
                    loadAll()
                  }}
                />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] border-collapse">
                      <thead>
                        <tr className="border-y border-[#E2E8F0] bg-[#F8FAFC]">
                          <th className={thCls}>NO</th>
                          <th className={thCls}>MAHASISWA</th>
                          <th className={thCls}>NIM</th>
                          <th className={thCls}>PRODI</th>
                          <th className={thCls}>PREDIKAT KELULUSAN</th>
                          <th className={thCls}>STATUS</th>
                          <th className={thCls}>AKSI</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {slice(filteredStudents).map((student, idx) => {
                          const isReturned =
                            String(student.status || '').toLowerCase() ===
                              'student_revision_requested' ||
                            String(student.status || '').toLowerCase() === 'dikembalikan'
                          return (
                            <tr key={student.id} className="hover:bg-[#F8FAFC]">
                              <td className="whitespace-nowrap px-4 py-3.5 text-[11px] text-[#64748B] sm:px-5">
                                {String((safePage - 1) * PAGE_SIZE + idx + 1).padStart(2, '0')}
                              </td>
                              <td className="px-4 py-3.5 sm:px-5">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E0ECFB] text-[10px] font-bold text-[#0A477F]">
                                    {student.nama
                                      .split(' ')
                                      .map((n) => n[0])
                                      .slice(0, 2)
                                      .join('')}
                                  </div>
                                  <div>
                                    <p className="text-[11px] font-bold leading-snug text-[#0F172A]">
                                      {student.nama}
                                    </p>
                                    <p className="text-[8.5px] text-[#64748B]">
                                      {isReturned ? 'Dikembalikan' : 'Diajukan'}:{' '}
                                      {formatDate(student.submittedAt, true)}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 text-[10.5px] font-semibold text-[#0F172A] sm:px-5">
                                {student.nim}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 sm:px-5">
                                <span className="rounded-lg bg-[#E0ECFB] px-2.5 py-0.5 text-[9.5px] font-bold text-[#0A477F]">
                                  {student.prodiKode}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 text-[10.5px] text-[#475569] sm:px-5">
                                {resolvePredikat(student)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 sm:px-5">
                                <StatusBadge status={student.status} />
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 sm:px-5">
                                <div className="flex items-center gap-1.5">
                                  {activeTab === 'active' ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelected({ id: student.id, mode: 'periksa' })}
                                      className="inline-flex h-[28px] items-center gap-1 rounded-lg bg-[#0A477F] px-3 text-[10px] font-bold text-white hover:bg-[#083866]"
                                    >
                                      <Eye size={11} /> Periksa
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setSelected({ id: student.id, mode: 'lihat' })}
                                      className="inline-flex h-[28px] items-center gap-1 rounded-lg bg-[#0A477F] px-3 text-[10px] font-bold text-white hover:bg-[#083866]"
                                    >
                                      <Eye size={11} /> Lihat
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSelected({ id: student.id, mode: 'edit' })}
                                    className="inline-flex h-[28px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[10px] font-bold text-[#475569] hover:bg-[#F1F5F9]"
                                  >
                                    <Pencil size={11} /> Edit
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {filteredStudents.length === 0 && (
                          <tr>
                            <td
                              colSpan={7}
                              className="px-5 py-10 text-center text-[11px] text-[#94A3B8]"
                            >
                              Tidak ada pengajuan yang cocok dengan filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-3.5 sm:px-5">
                    <p className="text-[10.5px] text-[#64748B]">
                      Menampilkan {filteredStudents.length} pengajuan
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage(safePage - 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#64748B] disabled:opacity-40"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <span className="flex h-7 min-w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white px-2 text-[10.5px] font-bold text-[#0F172A]">
                        {safePage}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage(safePage + 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-[#64748B] disabled:opacity-40"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </main>

      {selected && (
        <StudentDetailView
          key={`${selected.id}-${selected.mode}`}
          studentId={selected.id}
          initialMode={selected.mode}
          forms={forms}
          onClose={() => setSelected(null)}
          onChanged={loadAll}
        />
      )}
    </div>
  )
}