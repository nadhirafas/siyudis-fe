import { Component, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MessageSquareWarning,
  Undo2,
  FilePenLine,
  CircleCheck,
  Search,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Loader2,
  AlertCircle,
  Ban,
  Calendar,
  UserRound,
  LogOut,
} from 'lucide-react'

import Sidebar from '../../components/Sidebar'
import { getUser, clearUser, logout } from '../../services/auth'
import { api, errorMessage } from '../../services/api'
import {
  CHANGE_TYPES,
  MODULES,
  ROLE_TABS,
  countByType,
} from '../../services/riwayat'

const PAGE_SIZE = 10
const SKORSING_META_STORAGE_KEY = 'siyudis_skorsing_meta_v1'

const LIST_ENDPOINTS = [
  '/admin/riwayat',
  '/super-admin/riwayat',
  '/riwayat',
  '/riwayat-perubahan',
]

const SUMMARY_ENDPOINTS = [
  '/admin/riwayat/ringkasan',
  '/super-admin/riwayat/ringkasan',
  '/riwayat/ringkasan',
]

class PageErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="m-6 space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-800">
          <p className="text-sm font-bold">Terjadi kesalahan saat menampilkan halaman riwayat.</p>
          <p className="font-mono text-[11px] text-rose-700">
            {String(this.state.error?.message || this.state.error)}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="rounded-xl border border-rose-300 bg-white px-4 py-2 font-bold text-rose-700 hover:bg-rose-100"
          >
            Muat Ulang Tampilan
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

async function fetchFirstAvailable(endpoints, params = {}) {
  let lastError = null
  for (const ep of endpoints) {
    try {
      const data = await api.get(ep, { params })
      return { ok: true, data, endpoint: ep, error: null }
    } catch (err) {
      lastError = err
      const status = err?.status ?? err?.response?.status
      if (status === 401 || status === 403) {
        return { ok: false, data: null, endpoint: ep, error: err }
      }
    }
  }
  return { ok: false, data: null, endpoint: null, error: lastError }
}

// ==========================================
// LOCAL STORAGE META SKORSING
// ==========================================
function readSkorsingMetaMap() {
  try {
    const raw = localStorage.getItem(SKORSING_META_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeSkorsingMeta(key, meta) {
  if (!key && key !== 0) return
  try {
    const map = readSkorsingMetaMap()
    if (!meta) {
      delete map[String(key)]
    } else {
      map[String(key)] = { ...map[String(key)], ...meta }
    }
    localStorage.setItem(SKORSING_META_STORAGE_KEY, JSON.stringify(map))
  } catch {
  }
}

// ==========================================
// PROFILE AVATAR & DROPDOWN
// ==========================================
function ProfileAvatar({ photo, name = '', size = 'normal' }) {
  const [imgError, setImgError] = useState(false)
  const large = size === 'large'
  const safeName = typeof name === 'string' ? name : String(name?.name || name?.nama || 'S')
  const initial = (safeName || 'S').trim().charAt(0).toUpperCase()

  if (photo && !imgError) {
    return (
      <img
        src={photo}
        alt="Foto profil"
        onError={() => setImgError(true)}
        className={`rounded-full border-4 border-[#EEF2F6] object-cover ${
          large ? 'h-20 w-20' : 'h-9 w-9 sm:h-10 sm:w-10'
        }`}
      />
    )
  }

  return (
    <div
      className={`flex items-center justify-center rounded-full bg-[#0E8388] font-bold text-white ${
        large ? 'h-20 w-20 text-2xl' : 'h-9 w-9 text-sm sm:h-10 sm:w-10'
      }`}
    >
      {initial}
    </div>
  )
}

function ProfileDropdown({ user, displayName, navigate, handleLogout, setProfileOpen }) {
  return (
    <div className="absolute right-0 top-[56px] z-50 w-[300px] overflow-hidden rounded-2xl border border-[#E1E7EF] bg-white shadow-[0_18px_45px_rgba(0,0,0,0.15)] sm:top-[65px] sm:w-[340px]">
      <div className="flex flex-col items-center px-5 pb-5 pt-6">
        <ProfileAvatar photo={user?.avatar} name={displayName} size="large" />
        <p className="mt-4 max-w-[260px] truncate text-center text-[17px] font-extrabold text-[#111827] sm:max-w-[290px] sm:text-[18px]">
          {displayName}
        </p>
      </div>

      <div className="h-px bg-[#EDF0F4]" />

      <button
        type="button"
        onClick={() => {
          setProfileOpen(false)
          navigate('/profile', { state: { fromSuperAdmin: true } })
        }}
        className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-[#F7F9FC]"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF5FF]">
          <UserRound size={20} strokeWidth={1.8} className="text-[#06447B]" />
        </div>
        <div>
          <p className="text-[13px] font-bold text-[#172033]">Profil Saya</p>
          <p className="mt-0.5 text-[11px] text-[#7A8493]">Ubah nama dan foto profil</p>
        </div>
      </button>

      <div className="mx-5 h-px bg-[#EDF0F4]" />

      <button
        type="button"
        onClick={handleLogout}
        className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-red-50"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE5E5]">
          <LogOut size={20} strokeWidth={2} className="text-[#EF4444]" />
        </div>
        <div>
          <p className="text-[13px] font-bold text-red-500">Keluar / Logout</p>
          <p className="mt-0.5 text-[11px] text-red-400">Akhiri sesi akun di perangkat ini</p>
        </div>
      </button>
    </div>
  )
}

// ==========================================
// STYLE BADGE & NORMALISASI DATA
// ==========================================
const ROLE_STYLE = {
  Mahasiswa: 'bg-slate-100 text-slate-600 border-slate-200',
  'Staf Administrasi': 'bg-teal-50 text-teal-700 border-teal-200',
  Kaprodi: 'bg-blue-50 text-blue-700 border-blue-200',
  Kadep: 'bg-amber-50 text-amber-700 border-amber-200',
  Manit: 'bg-purple-50 text-purple-700 border-purple-200',
  'Super Admin': 'bg-indigo-50 text-indigo-700 border-indigo-200',
}

const TYPE_STYLE = {
  'Pengajuan Revisi': 'bg-[#FFF8E1] text-[#B45309] border-[#FDE68A]',
  Dikembalikan: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
  'Perubahan Data & Berkas': 'bg-[#EEF4FF] text-[#1D4ED8] border-[#BFDBFE]',
  'Pengesahan Berita Acara': 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
}

function extractRoleLabel(role) {
  if (typeof role === 'string') return role
  if (role && typeof role === 'object') {
    return String(role.name || role.nama || role.label || role.title || role.id || '')
  }
  return String(role ?? '')
}

function normalizeRoleName(rawRole = '') {
  const s = extractRoleLabel(rawRole).trim()
  const lower = s.toLowerCase()
  if (!lower) return 'Pengguna'
  if (lower.includes('mahasiswa') || lower === 'student') return 'Mahasiswa'
  if (lower.includes('staf') || lower.includes('staff') || lower === 'admin') return 'Staf Administrasi'
  if (lower.includes('kaprodi') || lower.includes('ketua prodi')) return 'Kaprodi'
  if (lower.includes('kadep') || lower.includes('kepala departemen')) return 'Kadep'
  if (lower.includes('manit') || lower.includes('manajer')) return 'Manit'
  if (lower.includes('super')) return 'Super Admin'
  return s
}

function RoleChip({ role }) {
  const label = normalizeRoleName(role)
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
        ROLE_STYLE[label] || ROLE_STYLE.Mahasiswa
      }`}
    >
      {label || 'Pengguna'}
    </span>
  )
}

function TypeChip({ type, label }) {
  const safeType = extractRoleLabel(type)
  const safeLabel = label ? extractRoleLabel(label) : safeType
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
        TYPE_STYLE[safeType] || TYPE_STYLE['Perubahan Data & Berkas']
      }`}
    >
      <span className="text-[14px] leading-none">•</span>
      {safeLabel}
    </span>
  )
}

function initials(name = '') {
  const str = extractRoleLabel(name)
  return (
    String(str)
      .replace(/[^\p{L}\s&]/gu, '')
      .split(/\s+/)
      .filter((w) => w && w !== '&')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  )
}

function formatWaktu(value, withWib = false) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return extractRoleLabel(value) || '-'
  const date = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `${date}, ${time}${withWib ? ' WIB' : ''}`
}

function toInputDate(dateObj) {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return ''
  const y = dateObj.getFullYear()
  const m = String(dateObj.getMonth() + 1).padStart(2, '0')
  const d = String(dateObj.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseDateParts(dateStr) {
  const match = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    }
  }
  const d = dateStr ? new Date(dateStr) : new Date()
  if (Number.isNaN(d.getTime())) {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
  }
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }
}

function daysInMonth(year, month1Based) {
  return new Date(year, month1Based, 0).getDate()
}

function formatPartsToInputDate(year, month1Based, day) {
  const clampedDay = Math.min(day, daysInMonth(year, month1Based))
  const y = String(year).padStart(4, '0')
  const m = String(month1Based).padStart(2, '0')
  const d = String(clampedDay).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Menambah durasi tanpa overflow tanggal (mis. 31 Jan + 1 Bulan -> 28/29 Feb).
 */
function addDurationSafe(startDateStr, durationVal, unit) {
  const num = Math.max(1, Number(durationVal) || 1)
  const { year, month, day } = parseDateParts(startDateStr)

  if (unit === 'Hari' || unit === 'Minggu') {
    const daysToAdd = unit === 'Minggu' ? num * 7 : num
    const utcDate = new Date(Date.UTC(year, month - 1, day + daysToAdd))
    return toInputDate(
      new Date(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate())
    )
  }

  if (unit === 'Tahun') {
    const targetYear = year + num
    return formatPartsToInputDate(targetYear, month, day)
  }

  const totalMonths = year * 12 + (month - 1) + num
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = (totalMonths % 12) + 1
  return formatPartsToInputDate(targetYear, targetMonth, day)
}

function formatDisplayDate(dateStr) {
  if (!dateStr) return '-'
  const raw = String(dateStr).slice(0, 10)
  const d = new Date(`${raw}T00:00:00`)
  if (Number.isNaN(d.getTime())) return String(dateStr)
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

function formatDetailValue(val) {
  if (val === null || val === undefined || val === '') return '-'
  if (typeof val === 'object') return JSON.stringify(val, null, 2)
  return String(val)
}

function mapKategoriType(rawType = '') {
  const s = extractRoleLabel(rawType).toLowerCase()
  if (s.includes('revisi')) return 'Pengajuan Revisi'
  if (s.includes('kembali') || s.includes('tolak') || s.includes('reject')) return 'Dikembalikan'
  if (s.includes('sah') || s.includes('approve') || s.includes('setuju') || s.includes('ttd')) {
    return 'Pengesahan Berita Acara'
  }
  return 'Perubahan Data & Berkas'
}

function mapModulName(rawModule = '') {
  const raw = extractRoleLabel(rawModule).trim()
  if (!raw) return 'Riwayat Sistem'
  const lower = raw.toLowerCase()

  const exactMatch = (Array.isArray(MODULES) ? MODULES : []).find(
    (m) => extractRoleLabel(m).toLowerCase() === lower
  )
  if (exactMatch) return extractRoleLabel(exactMatch)

  if (lower.includes('template') && lower.includes('berita')) return 'Template Berita Acara'
  if (lower.includes('berita_acara') || lower.includes('berita acara')) return 'Berita Acara'
  if (lower.includes('form') && lower.includes('pengajuan')) return 'Form Pengajuan'
  if (lower.includes('pengajuan')) return 'Pengajuan Yudisium'
  if (lower.includes('role') || lower.includes('user') || lower.includes('pengguna') || lower.includes('akses')) {
    return 'Manajemen Role'
  }
  if (lower.includes('panduan') || lower.includes('dokumen')) return 'Panduan & Dokumen'
  if (lower.includes('event') || lower.includes('periode')) return 'Periode Yudisium'

  const cleaned = raw.split('\\').pop().replace(/[_-]+/g, ' ').trim()
  return cleaned || 'Riwayat Sistem'
}

function normalizeRiwayatRow(raw) {
  if (!raw || typeof raw !== 'object') return null
  const userObj = raw.user || raw.pelaku || raw.actor || {}

  const rawRoles = Array.isArray(raw.roles)
    ? raw.roles
    : raw.role
      ? [raw.role]
      : Array.isArray(userObj?.roles)
        ? userObj.roles
        : userObj?.role
          ? [userObj.role]
          : ['Super Admin']

  const rolesArr = rawRoles.map(normalizeRoleName).filter(Boolean)
  const finalRoles = rolesArr.length > 0 ? rolesArr : ['Super Admin']

  const rawCategory = extractRoleLabel(
    raw.kategori || raw.jenis || raw.type || raw.aksi || raw.action || ''
  )
  const mappedType = CHANGE_TYPES.includes(rawCategory) ? rawCategory : mapKategoriType(rawCategory)

  const rawModule = extractRoleLabel(
    raw.modul || raw.module || raw.subjek_tipe || raw.subject_type || 'Riwayat Sistem'
  )
  const mappedModule = mapModulName(rawModule)

  const details = Array.isArray(raw.detail)
    ? raw.detail
    : Array.isArray(raw.details)
      ? raw.details
      : []

  const beforeText =
    raw.before ??
    raw.kondisi_sebelumnya ??
    raw.nilai_lama ??
    (details.length > 0
      ? details
          .map(
            (d) =>
              `${extractRoleLabel(d.field || d.kolom || 'Field')}: ${formatDetailValue(
                d.nilai_lama ?? d.before
              )}`
          )
          .join('\n')
      : 'Tidak ada data kondisi sebelumnya yang tercatat.')

  const afterText =
    raw.after ??
    raw.kondisi_sesudah ??
    raw.nilai_baru ??
    raw.catatan ??
    raw.keterangan ??
    (details.length > 0
      ? details
          .map(
            (d) =>
              `${extractRoleLabel(d.field || d.kolom || 'Field')}: ${formatDetailValue(
                d.nilai_baru ?? d.after
              )}`
          )
          .join('\n')
      : raw.deskripsi || '-')

  return {
    id: raw.id,
    time: raw.created_at || raw.tanggal || raw.waktu || raw.time || '',
    actor:
      extractRoleLabel(
        raw.pelaku_nama || raw.actor || userObj?.nama || userObj?.name || 'Pengguna Sistem'
      ) || 'Pengguna Sistem',
    actorMeta: extractRoleLabel(
      raw.actorMeta || raw.pelaku_email || userObj?.email || userObj?.nim || ''
    ),
    roles: finalRoles,
    module: mappedModule,
    rawModule,
    type: mappedType,
    statusLabel:
      extractRoleLabel(raw.status_label || raw.aksi || raw.action || mappedType) || mappedType,
    detail: formatDetailValue(
      raw.deskripsi ?? raw.keterangan ?? raw.catatan ?? raw.detail ?? '-'
    ),
    title:
      extractRoleLabel(raw.judul || raw.title || raw.aksi || raw.action || mappedType) ||
      mappedType,
    subtitle: extractRoleLabel(raw.sub_judul || raw.subtitle || mappedModule) || '-',
    before: formatDetailValue(beforeText),
    after: formatDetailValue(afterText),
    details,
  }
}

function extractRiwayatCollection(payload) {
  const root = payload?.data ?? payload
  if (Array.isArray(root?.data)) {
    return {
      items: root.data.map(normalizeRiwayatRow).filter(Boolean),
      total: Number(root.total ?? root.data.length),
      lastPage: Number(root.last_page ?? 1),
      currentPage: Number(root.current_page ?? 1),
    }
  }
  if (Array.isArray(root)) {
    return {
      items: root.map(normalizeRiwayatRow).filter(Boolean),
      total: Number(payload?.meta?.total ?? root.length),
      lastPage: Number(payload?.meta?.last_page ?? 1),
      currentPage: Number(payload?.meta?.current_page ?? 1),
    }
  }
  return { items: [], total: 0, lastPage: 1, currentPage: 1 }
}

function isUserSuspendedOrInactive(rawUser) {
  if (!rawUser || typeof rawUser !== 'object') return false
  if (rawUser.is_active === false || rawUser.is_active === 0) return true
  if (rawUser.active === false || rawUser.active === 0) return true
  const statusLower = String(rawUser.status || rawUser.account_status || '').trim().toLowerCase()
  return ['inactive', 'nonaktif', 'suspended', 'skorsing', 'blocked', 'disabled'].includes(statusLower)
}

function isMahasiswaUser(rawUser) {
  if (!rawUser || typeof rawUser !== 'object') return false
  const roles = Array.isArray(rawUser.roles)
    ? rawUser.roles
    : rawUser.role
      ? [rawUser.role]
      : []
  const roleStr = roles.map(extractRoleLabel).join(' ').toLowerCase()
  return roleStr.includes('mahasiswa') || roleStr.includes('student') || Boolean(rawUser.nim)
}

function normalizeSkorsingFromUser(rawUser, metaMap) {
  if (!rawUser || typeof rawUser !== 'object') return null
  const userId = rawUser.user_id ?? rawUser.id
  const prodiObj =
    rawUser.program_studi ||
    rawUser.programStudi ||
    rawUser.prodi ||
    {}

  const prodiName =
    extractRoleLabel(
      prodiObj?.singkatan || prodiObj?.kode || prodiObj?.nama || prodiObj?.name || prodiObj
    ) || '-'

  const savedMeta = metaMap[String(userId)] || {}
  const active = isUserSuspendedOrInactive(rawUser)

  const startRaw =
    savedMeta.startDate ||
    rawUser.skorsing_mulai_at ||
    rawUser.suspended_at ||
    rawUser.updated_at ||
    toInputDate(new Date())
  const startDate = String(startRaw).slice(0, 10)
  const durationValue = Number(savedMeta.durationValue ?? rawUser.duration_value ?? 4) || 4
  const durationUnit = extractRoleLabel(savedMeta.durationUnit ?? rawUser.duration_unit ?? 'Bulan') || 'Bulan'

  const endRaw =
    savedMeta.endDate ||
    rawUser.skorsing_selesai_at ||
    addDurationSafe(startDate, durationValue, durationUnit)
  const endDate = String(endRaw).slice(0, 10)

  const statusLabel = active
    ? `Diskors ${durationValue} ${durationUnit} (s.d. ${formatDisplayDate(endDate)})`
    : 'Skorsing Dicabut (Aktif)'

  return {
    id: userId,
    userId,
    name:
      extractRoleLabel(rawUser.nama || rawUser.name || 'Mahasiswa') || 'Mahasiswa',
    nim:
      extractRoleLabel(rawUser.nomor_induk || rawUser.nim || rawUser.email || '-') || '-',
    prodi: prodiName,
    durationValue,
    durationUnit,
    startDate,
    endDate,
    reason:
      extractRoleLabel(
        savedMeta.reason || rawUser.reason || rawUser.alasan || ''
      ) || 'Akun mahasiswa dalam masa skorsing berdasarkan keputusan departemen.',
    active,
    statusLabel,
  }
}

function normalizeSkorsingItem(rawItem, metaMap = {}) {
  if (!rawItem || typeof rawItem !== 'object') return null
  const userObj = rawItem.user || rawItem.mahasiswa || {}
  const userId = rawItem.user_id ?? userObj.id ?? rawItem.id
  const savedMeta = metaMap[String(userId)] || metaMap[String(rawItem.id)] || {}

  const prodiObj =
    userObj.program_studi ||
    userObj.programStudi ||
    userObj.prodi ||
    rawItem.program_studi ||
    rawItem.prodi ||
    {}

  const prodiName =
    extractRoleLabel(
      prodiObj?.singkatan || prodiObj?.kode || prodiObj?.nama || prodiObj?.name || prodiObj
    ) || '-'

  const startRaw =
    savedMeta.startDate ||
    rawItem.start_date ||
    rawItem.tanggal_mulai ||
    rawItem.created_at ||
    toInputDate(new Date())
  const startDate = String(startRaw).slice(0, 10)
  const durationValue = Number(savedMeta.durationValue ?? rawItem.duration_value ?? rawItem.durasi_nilai ?? 4) || 4
  const durationUnit =
    extractRoleLabel(savedMeta.durationUnit ?? rawItem.duration_unit ?? rawItem.durasi_satuan ?? 'Bulan') || 'Bulan'

  const endRaw =
    savedMeta.endDate ||
    rawItem.end_date ||
    rawItem.tanggal_berakhir ||
    rawItem.skorsing_selesai_at ||
    addDurationSafe(startDate, durationValue, durationUnit)
  const endDate = String(endRaw).slice(0, 10)

  const statusLower = String(rawItem.status || '').toLowerCase()
  const active =
    rawItem.is_active === false ||
    rawItem.is_active === 0 ||
    ['inactive', 'revoked', 'dicabut', 'cancelled', 'expired', 'selesai', 'active'].includes(statusLower)
      ? false
      : true

  const statusLabel = active
    ? extractRoleLabel(rawItem.status_label) ||
      `Diskors ${durationValue} ${durationUnit} (s.d. ${formatDisplayDate(endDate)})`
    : extractRoleLabel(rawItem.status_label) || 'Skorsing Dicabut (Aktif)'

  return {
    id: rawItem.id,
    userId,
    name:
      extractRoleLabel(
        userObj.nama || userObj.name || rawItem.nama_mahasiswa || rawItem.nama || 'Mahasiswa'
      ) || 'Mahasiswa',
    nim:
      extractRoleLabel(
        userObj.nomor_induk || userObj.nim || userObj.email || rawItem.nim || '-'
      ) || '-',
    prodi: prodiName,
    durationValue,
    durationUnit,
    startDate,
    endDate,
    reason:
      extractRoleLabel(
        savedMeta.reason || rawItem.reason || rawItem.alasan || rawItem.keterangan || rawItem.catatan || ''
      ) || 'Akun mahasiswa dalam masa skorsing berdasarkan keputusan departemen.',
    active,
    statusLabel,
  }
}

function extractUsersArray(payload) {
  const root = payload?.data ?? payload
  if (Array.isArray(root?.data)) return root.data
  if (Array.isArray(root)) return root
  return []
}

function extractSkorsingCollection(payload, metaMap = {}) {
  const root = payload?.data ?? payload
  if (Array.isArray(root?.data)) {
    return root.data.map((item) => normalizeSkorsingItem(item, metaMap)).filter(Boolean)
  }
  if (Array.isArray(root)) {
    return root.map((item) => normalizeSkorsingItem(item, metaMap)).filter(Boolean)
  }
  return []
}

function applyRiwayatFilter(list, { role, module, type, query }) {
  const safeList = Array.isArray(list) ? list : []
  const targetRole = normalizeRoleName(role || '')
  const isAllRole = !role || role === 'Semua Role'
  const targetModule = String(module || '').trim().toLowerCase()
  const targetType = String(type || '').trim().toLowerCase()
  const q = String(query || '').trim().toLowerCase()

  return safeList.filter((item) => {
    if (!isAllRole) {
      const itemRoles = Array.isArray(item.roles) ? item.roles.map(normalizeRoleName) : []
      const roleMatched = itemRoles.some((r) => r.toLowerCase() === targetRole.toLowerCase())
      if (!roleMatched) return false
    }

    if (targetModule) {
      const mod = String(item.module || '').toLowerCase()
      const rawMod = String(item.rawModule || '').toLowerCase()
      if (mod !== targetModule && !mod.includes(targetModule) && !rawMod.includes(targetModule)) {
        return false
      }
    }

    if (targetType) {
      const itemType = String(item.type || '').toLowerCase()
      const itemStatus = String(item.statusLabel || '').toLowerCase()
      if (itemType !== targetType && !itemType.includes(targetType) && !itemStatus.includes(targetType)) {
        return false
      }
    }

    if (q) {
      const haystack = [
        item.actor,
        item.actorMeta,
        ...(Array.isArray(item.roles) ? item.roles : []),
        item.module,
        item.type,
        item.statusLabel,
        item.detail,
        item.title,
        item.subtitle,
        item.before,
        item.after,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      if (!haystack.includes(q)) return false
    }

    return true
  })
}

// ==========================================
// KARTU RINGKASAN
// ==========================================
const STAT_CARDS = [
  {
    type: 'Pengajuan Revisi',
    unit: 'Pengajuan',
    icon: MessageSquareWarning,
    color: 'text-[#D97706]',
    iconBox: 'bg-[#FFF8E1] text-[#D97706] border-[#FDE68A]',
    desc: 'Koreksi data draf Berita Acara yang diajukan oleh Mahasiswa',
  },
  {
    type: 'Dikembalikan',
    unit: 'Dikembalikan',
    icon: Undo2,
    color: 'text-[#DC2626]',
    iconBox: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    desc: 'Berkas/draf dikembalikan oleh Staf, Kaprodi, Kadep, atau Manit',
  },
  {
    type: 'Perubahan Data & Berkas',
    unit: 'Perubahan',
    icon: FilePenLine,
    color: 'text-[#0B3A68]',
    iconBox: 'bg-[#EEF4FF] text-[#1D4ED8] border-[#BFDBFE]',
    desc: 'Edit atribut Berita Acara, unggah ulang berkas, & konfigurasi',
  },
  {
    type: 'Pengesahan Berita Acara',
    unit: 'Pengesahan',
    icon: CircleCheck,
    color: 'text-[#047857]',
    iconBox: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
    desc: 'Persetujuan & TTD Elektronik oleh Kaprodi, Kadep, & Manit',
  },
]

// ==========================================
// MODAL DETAIL
// ==========================================
function DetailModal({ entry, loadingDetail, detailError, onClose }) {
  const safeRoles = Array.isArray(entry.roles) ? entry.roles.map(extractRoleLabel) : []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div className="max-h-[92vh] w-full max-w-[880px] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-7 py-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Detail Riwayat Perubahan</h3>
            <p className="mt-0.5 text-xs text-slate-500">{formatWaktu(entry.time, true)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Tutup"
          >
            <X size={20} />
          </button>
        </div>

        <div className="space-y-6 px-7 py-6">
          {loadingDetail && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
              <Loader2 size={14} className="animate-spin" /> Memperbarui rincian riwayat dari server...
            </div>
          )}

          {detailError && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
              <AlertCircle size={14} className="shrink-0" />
              <span>{detailError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm md:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Dilakukan Oleh</p>
              <div className="mt-3 flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#E0ECFB] text-lg font-bold text-[#0B3A68]">
                  {initials(entry.actor)}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold text-slate-900">{entry.actor}</p>
                  {entry.actorMeta && (
                    <p className="truncate text-xs text-slate-400">{entry.actorMeta}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {safeRoles.map((r, i) => (
                      <RoleChip key={`${r}-${i}`} role={r} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Kategori dan Modul
              </p>
              <p className="mt-3 text-lg font-bold text-slate-900">{entry.title}</p>
              <p className="mt-1 text-xs text-slate-500">{entry.subtitle}</p>
              <div className="mt-2">
                <TypeChip type={entry.type} label={entry.statusLabel} />
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-slate-900">Perbandingan Data / Catatan:</h4>
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="min-h-[130px] rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Kondisi Sebelumnya
                </p>
                <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                  {entry.before}
                </p>
              </div>
              <div className="min-h-[130px] rounded-2xl border border-blue-200 bg-[#EFF6FF] p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0B3A68]">
                  Kondisi Sesudah / Catatan
                </p>
                <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                  {entry.after}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ==========================================
// MODAL UBAH DURASI SKORSING (SUPER ADMIN)
// ==========================================
function SkorsingModal({ student, onClose, onSave }) {
  const initialDuration = student?.durationValue || 4
  const initialUnit = student?.durationUnit || 'Bulan'
  const startDateStr = student?.startDate || toInputDate(new Date())

  const [durationValue, setDurationValue] = useState(initialDuration)
  const [durationUnit, setDurationUnit] = useState(initialUnit)
  const [endDate, setEndDate] = useState(
    student?.endDate || addDurationSafe(startDateStr, initialDuration, initialUnit)
  )
  const [endDateManual, setEndDateManual] = useState(false)
  const [reason, setReason] = useState(student?.reason || '')
  const [errorMsg, setErrorMsg] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const nextDuration = student?.durationValue || 4
    const nextUnit = student?.durationUnit || 'Bulan'
    const nextStart = student?.startDate || toInputDate(new Date())
    setDurationValue(nextDuration)
    setDurationUnit(nextUnit)
    setEndDate(student?.endDate || addDurationSafe(nextStart, nextDuration, nextUnit))
    setEndDateManual(false)
    setReason(student?.reason || '')
    setErrorMsg('')
  }, [student])

  const handleDurationChange = (val) => {
    const parsed = Math.max(1, Number(val) || 1)
    setDurationValue(parsed)
    if (!endDateManual) {
      setEndDate(addDurationSafe(startDateStr, parsed, durationUnit))
    }
  }

  const handleUnitChange = (unit) => {
    setDurationUnit(unit)
    if (!endDateManual) {
      setEndDate(addDurationSafe(startDateStr, durationValue, unit))
    }
  }

  const handleEndDateChange = (val) => {
    setEndDate(val)
    setEndDateManual(Boolean(val))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!reason.trim()) {
      setErrorMsg('Keterangan / alasan skorsing wajib diisi.')
      return
    }
    const safeDuration = Math.max(1, Number(durationValue) || 1)
    const resolvedEndDate =
      endDate || addDurationSafe(startDateStr, safeDuration, durationUnit)

    setErrorMsg('')
    setSubmitting(true)
    try {
      await onSave({
        student,
        durationValue: safeDuration,
        durationUnit,
        startDate: startDateStr,
        endDate: resolvedEndDate,
        reason: reason.trim(),
      })
      onClose()
    } catch (err) {
      setErrorMsg(errorMessage(err, 'Gagal menyimpan perubahan skorsing'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-[460px] overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Ban size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Ubah Durasi Skorsing (Super Admin)
              </h3>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Masukkan lama skorsing sesuai catatan Kaprodi, Manit, atau Kadep.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Mahasiswa Terpilih:
            </p>
            <p className="mt-0.5 text-xs font-bold text-slate-900">
              {student?.name} ({student?.nim})
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              Durasi Skorsing <span className="text-rose-600">*</span>
            </label>
            <div className="mt-1.5 grid grid-cols-[110px_1fr] gap-2.5">
              <input
                type="number"
                min={1}
                value={durationValue}
                onChange={(e) => handleDurationChange(e.target.value)}
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
                required
              />
              <div className="relative">
                <select
                  value={durationUnit}
                  onChange={(e) => handleUnitChange(e.target.value)}
                  className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="Hari">Hari</option>
                  <option value="Minggu">Minggu</option>
                  <option value="Bulan">Bulan</option>
                  <option value="Tahun">Tahun</option>
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>
            </div>
            <p className="mt-1 text-[10.5px] text-slate-400">
              Dihitung otomatis mulai tanggal dokumen ({formatDisplayDate(startDateStr)}).
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              Tanggal Berakhir Skorsing (Otomatis / Opsional Edit)
            </label>
            <div className="relative mt-1.5">
              <input
                type="date"
                value={endDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 pr-9 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
              />
              <Calendar
                size={14}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              Keterangan / Alasan Skorsing <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tuliskan alasan atau catatan skorsing..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700 outline-none focus:border-blue-500"
              required
            />
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle size={14} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#B91C1C] disabled:opacity-60"
            >
              {submitting && <Loader2 size={13} className="animate-spin" />}
              Simpan &amp; Keluarkan dari Draf
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ==========================================
// HALAMAN UTAMA
// ==========================================
function RiwayatPerubahanContent() {
  const navigate = useNavigate()
  const currentUser = getUser()
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef(null)
  const loadSeqRef = useRef(0)

  const displayName = extractRoleLabel(currentUser?.nama || currentUser?.name) || 'Ningrum'

  useEffect(() => {
    const onDocClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      clearUser()
    }
    setProfileOpen(false)
    navigate('/')
  }

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [entries, setEntries] = useState([])
  const [summaryData, setSummaryData] = useState(null)
  const [activeListEndpoint, setActiveListEndpoint] = useState('/admin/riwayat')

  const [skorsingUsers, setSkorsingUsers] = useState([])
  const [loadingSkorsing, setLoadingSkorsing] = useState(true)
  const [skorsingError, setSkorsingError] = useState('')
  const [skorsingTarget, setSkorsingTarget] = useState(null)
  const [skorsingBusyId, setSkorsingBusyId] = useState(null)
  const [skorsingNotice, setSkorsingNotice] = useState('')

  const [role, setRole] = useState('Semua Role')
  const [query, setQuery] = useState('')
  const [module, setModule] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)

  const [selected, setSelected] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState('')

  const loadSkorsingList = useCallback(async (seq) => {
    setLoadingSkorsing(true)
    setSkorsingError('')
    const metaMap = readSkorsingMetaMap()

    try {
      const res = await api.get('/admin/users', {
        params: { limit: 200, per_page: 200 },
      })
      if (seq !== loadSeqRef.current) return

      const users = extractUsersArray(res)
      const suspendedUsers = users
        .filter((u) => isMahasiswaUser(u) && isUserSuspendedOrInactive(u))
        .map((u) => normalizeSkorsingFromUser(u, metaMap))
        .filter(Boolean)

      setSkorsingUsers(suspendedUsers)
    } catch (usersErr) {
      if (seq !== loadSeqRef.current) return
      try {
        const fallbackRes = await api.get('/admin/skorsing', {
          params: { limit: 50, per_page: 50 },
        })
        if (seq !== loadSeqRef.current) return
        setSkorsingUsers(extractSkorsingCollection(fallbackRes, metaMap))
      } catch {
        if (seq !== loadSeqRef.current) return
        setSkorsingUsers([])
        setSkorsingError(errorMessage(usersErr, 'Gagal memuat daftar mahasiswa diskors dari server'))
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoadingSkorsing(false)
      }
    }
  }, [])

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current
    setLoading(true)
    setLoadError('')
    try {
      const [listRes, sumRes] = await Promise.all([
        fetchFirstAvailable(LIST_ENDPOINTS, { limit: 100, per_page: 100 }),
        fetchFirstAvailable(SUMMARY_ENDPOINTS),
        loadSkorsingList(seq),
      ])

      if (seq !== loadSeqRef.current) return

      if (listRes.ok) {
        if (listRes.endpoint) setActiveListEndpoint(listRes.endpoint)
        const parsed = extractRiwayatCollection(listRes.data)
        setEntries(parsed.items)
      } else {
        setEntries([])
        const status = listRes.error?.status ?? listRes.error?.response?.status
        if (status === 401 || status === 403) {
          setLoadError(
            errorMessage(listRes.error, 'Sesi berakhir atau tidak memiliki akses riwayat')
          )
        } else {
          setLoadError('')
        }
      }

      if (sumRes.ok && sumRes.data) {
        setSummaryData(sumRes.data?.data ?? sumRes.data)
      } else {
        setSummaryData(null)
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false)
      }
    }
  }, [loadSkorsingList])

  useEffect(() => {
    load()
    return () => {
      loadSeqRef.current += 1
    }
  }, [load])

  const counts = useMemo(() => {
    try {
      const computed = countByType(Array.isArray(entries) ? entries : [])
      if (!summaryData || typeof summaryData !== 'object') return computed
      return {
        'Pengajuan Revisi':
          summaryData.pengajuan_revisi ??
          summaryData['Pengajuan Revisi'] ??
          computed['Pengajuan Revisi'] ??
          0,
        Dikembalikan:
          summaryData.dikembalikan ?? summaryData.Dikembalikan ?? computed.Dikembalikan ?? 0,
        'Perubahan Data & Berkas':
          summaryData.perubahan_data ??
          summaryData['Perubahan Data & Berkas'] ??
          computed['Perubahan Data & Berkas'] ??
          0,
        'Pengesahan Berita Acara':
          summaryData.pengesahan ??
          summaryData['Pengesahan Berita Acara'] ??
          computed['Pengesahan Berita Acara'] ??
          0,
      }
    } catch {
      return {
        'Pengajuan Revisi': 0,
        Dikembalikan: 0,
        'Perubahan Data & Berkas': 0,
        'Pengesahan Berita Acara': 0,
      }
    }
  }, [entries, summaryData])

  const moduleOptions = useMemo(() => {
    const base = Array.isArray(MODULES) ? MODULES.map(extractRoleLabel) : []
    const dynamic = (Array.isArray(entries) ? entries : [])
      .map((e) => extractRoleLabel(e?.module))
      .filter(Boolean)
    return [...new Set([...base, ...dynamic])]
  }, [entries])

  const filtered = useMemo(() => {
    return applyRiwayatFilter(entries, {
      role,
      module,
      type,
      query,
    })
  }, [entries, role, module, type, query])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const resetFilter = () => {
    setRole('Semua Role')
    setQuery('')
    setModule('')
    setType('')
    setPage(1)
  }

  const handleOpenDetail = async (entry) => {
    setSelected(entry)
    setDetailError('')
    if (!entry?.id) return

    setLoadingDetail(true)
    try {
      const res = await api.get(`${activeListEndpoint}/${entry.id}`)
      const normalized = normalizeRiwayatRow(res?.data ?? res)
      if (normalized) {
        setSelected((prev) => (prev ? { ...prev, ...normalized } : prev))
      }
    } catch (err) {
      setDetailError(errorMessage(err, 'Gagal memuat detail lengkap riwayat'))
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleSaveSkorsing = async ({
    student,
    durationValue,
    durationUnit,
    startDate,
    endDate,
    reason,
  }) => {
    setSkorsingNotice('')
    const targetUserId = student?.userId ?? student?.id

    await api.patch(`/admin/users/${targetUserId}/status`, {
      status: 'inactive',
      is_active: false,
      duration_value: durationValue,
      duration_unit: durationUnit,
      start_date: startDate,
      end_date: endDate,
      reason,
    })

    writeSkorsingMeta(targetUserId, {
      durationValue,
      durationUnit,
      startDate,
      endDate,
      reason,
      updatedAt: new Date().toISOString(),
    })

    await load()
    setSkorsingNotice(`Durasi skorsing ${student.name} berhasil diperbarui.`)
  }

  const handleCabutSkorsing = async (student) => {
    setSkorsingNotice('')
    setSkorsingBusyId(student.id)
    const targetUserId = student?.userId ?? student?.id

    try {
      try {
        await api.patch(`/admin/users/${targetUserId}/status`, {
          status: 'active',
          is_active: true,
        })
      } catch (patchErr) {
        const statusCode = patchErr?.status ?? patchErr?.response?.status
        if (statusCode === 404 || statusCode === 405) {
          await api.delete(`/admin/skorsing/${student.id}`)
        } else {
          throw patchErr
        }
      }

      writeSkorsingMeta(targetUserId, null)
      if (student.id !== targetUserId) {
        writeSkorsingMeta(student.id, null)
      }

      await load()
      setSkorsingNotice(
        `Skorsing ${student.name} berhasil dicabut dan tercatat di riwayat.`
      )
    } catch (err) {
      setSkorsingNotice(errorMessage(err, 'Gagal mencabut status skorsing mahasiswa'))
    } finally {
      setSkorsingBusyId(null)
    }
  }

  const selectCls =
    'h-[42px] w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 pr-9 text-xs text-slate-600 outline-none focus:border-blue-500'

  return (
    <div className="min-h-screen bg-[#F0F4F8] font-sans text-slate-800">
      <Sidebar admin />

      <div className="min-h-screen lg:pl-[295px]">
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-[#E2E8F0] bg-white px-4 pl-14 lg:px-8 lg:pl-8">
          <div>
            <h1 className="text-[20px] font-bold text-[#0F172A]">Riwayat Perubahan</h1>
            <p className="text-[10.5px] text-[#64748B]">
              Sistem Informasi Yudisium Terpadu DTEDI SV UGM
            </p>
          </div>

          <div ref={profileRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setProfileOpen((open) => !open)}
              className="flex items-center gap-2.5 rounded-full p-1 transition hover:bg-gray-50 sm:rounded-xl sm:px-2 sm:py-1.5"
            >
              <ProfileAvatar photo={currentUser?.avatar} name={displayName} size="normal" />
              <p className="hidden text-[14px] font-bold text-gray-900 md:block">{displayName}</p>
              <ChevronDown
                size={18}
                className={`hidden text-gray-500 transition md:block ${
                  profileOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {profileOpen && (
              <ProfileDropdown
                user={currentUser}
                displayName={displayName}
                navigate={navigate}
                handleLogout={handleLogout}
                setProfileOpen={setProfileOpen}
              />
            )}
          </div>
        </header>

        <main className="space-y-5 p-4 sm:p-6">
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">
              Riwayat Perubahan dan Aktivitas Sistem
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
              Pantau seluruh pengajuan revisi, pengembalian dokumen, perubahan data, dan pengesahan
              yang dilakukan oleh Mahasiswa, Staf Administrasi, Kaprodi, Manit, maupun Kadep.
            </p>
          </div>

          {/* KARTU RINGKASAN */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {STAT_CARDS.map((c) => {
              const Icon = c.icon
              const active = type === c.type
              return (
                <button
                  key={c.type}
                  type="button"
                  onClick={() => {
                    setType(active ? '' : c.type)
                    setPage(1)
                  }}
                  className={`rounded-2xl border bg-white p-5 text-left shadow-sm transition hover:shadow-md ${
                    active ? 'border-[#0B3A68] ring-1 ring-[#0B3A68]' : 'border-slate-100'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <p className="text-xs font-bold text-slate-800">{c.type}</p>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border ${c.iconBox}`}
                    >
                      <Icon size={16} />
                    </span>
                  </div>
                  <p className={`mt-3 text-2xl font-extrabold ${c.color}`}>
                    {loading ? '…' : `${counts[c.type] || 0} ${c.unit}`}
                  </p>
                  <p className="mt-2 text-[10.5px] leading-snug text-slate-400">{c.desc}</p>
                </button>
              )
            })}
          </div>

          {/* MANAJEMEN AKSES • DAFTAR PENGGUNA (TAB MAHASISWA) */}
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">
              Manajemen Akses • Daftar Pengguna (Tab Mahasiswa)
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Super Admin dapat mengubah durasi atau mencabut status skorsing lebih awal jika
              terdapat ralat keputusan departemen.
            </p>

            {skorsingNotice && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                {skorsingNotice}
              </div>
            )}

            {skorsingError && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800">
                <AlertCircle size={14} className="shrink-0" />
                <span>{skorsingError}</span>
              </div>
            )}

            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">Mahasiswa</th>
                    <th className="px-4 py-3">Prodi</th>
                    <th className="px-4 py-3">Status Akun</th>
                    <th className="px-4 py-3 text-right">Aksi Super Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingSkorsing && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                        <Loader2 size={16} className="mx-auto animate-spin" />
                      </td>
                    </tr>
                  )}
                  {!loadingSkorsing && skorsingUsers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                        Belum ada mahasiswa yang sedang diskors.
                      </td>
                    </tr>
                  )}
                  {!loadingSkorsing &&
                    skorsingUsers.map((u) => (
                      <tr key={u.id} className="align-middle hover:bg-slate-50/60">
                        <td className="px-4 py-4">
                          <p className="font-bold text-slate-900">{u.name}</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">{u.nim}</p>
                        </td>
                        <td className="px-4 py-4 font-medium text-slate-600">{u.prodi}</td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                              u.active
                                ? 'border-rose-200 bg-rose-50 text-rose-600'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            <span className="text-[12px] leading-none">•</span>
                            {u.statusLabel}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSkorsingTarget(u)}
                              className="shadow-2xs rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                            >
                              Ubah Durasi
                            </button>
                            <button
                              type="button"
                              disabled={!u.active || skorsingBusyId === u.id}
                              onClick={() => handleCabutSkorsing(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {skorsingBusyId === u.id && (
                                <Loader2 size={12} className="animate-spin" />
                              )}
                              Cabut Skorsing
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* DAFTAR RIWAYAT */}
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Daftar Riwayat Perubahan</h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Klik tab role atau pilih jenis perubahan untuk menyaring catatan aktivitas sistem.
                </p>
              </div>
              <button
                type="button"
                onClick={resetFilter}
                className="shrink-0 text-xs font-bold text-[#0B3A68] hover:underline"
              >
                Reset Filter
              </button>
            </div>

            {/* TAB ROLE */}
            <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
              {ROLE_TABS.map((tab) => {
                const tabLabel = extractRoleLabel(tab)
                const active = role === tabLabel
                return (
                  <button
                    key={tabLabel}
                    type="button"
                    onClick={() => {
                      setRole(tabLabel)
                      setPage(1)
                    }}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-[#0B3A68] text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {tabLabel}
                  </button>
                )
              })}
            </div>

            {/* PENCARIAN & FILTER */}
            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_220px_240px]">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Cari nama pengguna, mahasiswa, NIM, atau rincian perubahan..."
                  className="h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-xs outline-none focus:border-blue-500"
                />
              </div>
              <div className="relative">
                <select
                  value={module}
                  onChange={(e) => {
                    setModule(e.target.value)
                    setPage(1)
                  }}
                  className={selectCls}
                >
                  <option value="">Semua Modul</option>
                  {moduleOptions.map((modLabel) => (
                    <option key={modLabel} value={modLabel}>
                      {modLabel}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>
              <div className="relative">
                <select
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value)
                    setPage(1)
                  }}
                  className={selectCls}
                >
                  <option value="">Semua Jenis Perubahan</option>
                  {CHANGE_TYPES.map((t) => {
                    const typeLabel = extractRoleLabel(t)
                    return (
                      <option key={typeLabel} value={typeLabel}>
                        {typeLabel}
                      </option>
                    )
                  })}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>
            </div>

            {loadError && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <span className="flex items-center gap-2">
                  <AlertCircle size={14} /> {loadError}
                </span>
                <button
                  type="button"
                  onClick={load}
                  className="rounded-lg border border-rose-200 bg-white px-3 py-1 font-bold"
                >
                  Coba lagi
                </button>
              </div>
            )}

            {/* TABEL */}
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[860px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-4 py-3">Pengguna &amp; Role</th>
                    <th className="px-4 py-3">Modul &amp; Status Aksi</th>
                    <th className="px-4 py-3">Rincian Perubahan / Catatan</th>
                    <th className="px-4 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                        <Loader2 size={18} className="mx-auto animate-spin" />
                      </td>
                    </tr>
                  )}
                  {!loading && rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                        {entries.length === 0
                          ? 'Belum ada catatan riwayat perubahan.'
                          : 'Tidak ada riwayat yang cocok dengan filter.'}
                      </td>
                    </tr>
                  )}
                  {rows.map((e, idx) => {
                    const safeRoles = Array.isArray(e.roles) ? e.roles.map(extractRoleLabel) : []
                    return (
                      <tr key={e.id ?? idx} className="align-middle hover:bg-slate-50/60">
                        <td className="whitespace-nowrap px-5 py-5 text-slate-600">
                          {formatWaktu(e.time)}
                        </td>
                        <td className="px-4 py-5">
                          <p className="font-bold text-slate-900">{e.actor}</p>
                          {e.actorMeta && (
                            <p className="mt-0.5 text-[10px] text-slate-400">{e.actorMeta}</p>
                          )}
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {safeRoles.map((r, rIdx) => (
                              <RoleChip key={`${r}-${rIdx}`} role={r} />
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-5">
                          <p className="font-medium text-slate-800">{e.module}</p>
                          <div className="mt-1.5">
                            <TypeChip type={e.type} label={e.statusLabel} />
                          </div>
                        </td>
                        <td className="max-w-[320px] px-4 py-5 leading-relaxed text-slate-600">
                          {e.detail}
                        </td>
                        <td className="px-4 py-5 text-center">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(e)}
                            className="inline-flex flex-col items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-bold text-slate-700 shadow-sm hover:bg-slate-50"
                          >
                            <Eye size={13} className="text-[#0B3A68]" />
                            <span className="leading-tight">Lihat</span>
                            <span className="leading-tight">Detail</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* FOOTER */}
            <div className="mt-4 flex items-center justify-between gap-3 text-xs text-slate-400">
              <p>Menampilkan {filtered.length} riwayat perubahan</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage(safePage - 1)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 disabled:opacity-40"
                  aria-label="Sebelumnya"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="flex h-7 min-w-7 items-center justify-center rounded-lg border border-[#0B3A68] bg-[#E0ECFB] px-2 font-bold text-[#0B3A68]">
                  {safePage}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(safePage + 1)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 disabled:opacity-40"
                  aria-label="Berikutnya"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {selected && (
        <DetailModal
          entry={selected}
          loadingDetail={loadingDetail}
          detailError={detailError}
          onClose={() => {
            setSelected(null)
            setDetailError('')
          }}
        />
      )}
      {skorsingTarget && (
        <SkorsingModal
          student={skorsingTarget}
          onClose={() => setSkorsingTarget(null)}
          onSave={handleSaveSkorsing}
        />
      )}
    </div>
  )
}

export default function RiwayatPerubahan() {
  return (
    <PageErrorBoundary>
      <RiwayatPerubahanContent />
    </PageErrorBoundary>
  )
}