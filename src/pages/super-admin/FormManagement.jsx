import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  X,
  Eye,
  AlertTriangle,
  Info,
  ChevronDown,
  ChevronUp,
  Loader2,
  UserRound,
  LogOut,
  Ban,
  GripVertical,
  CheckCircle2,
  Upload,
} from 'lucide-react'

import Sidebar from '../../components/Sidebar'
import { getUser, clearUser, logout } from '../../services/auth'
import { errorMessage } from '../../services/api'
import { normalizeProdi } from '../../services/normalize'
import {
  listForms,
  createForm,
  listFields,
  createField,
  updateField,
  deleteField,
  listProgramStudi,
} from '../../services/adminAPI'
import {
  isWhatsappField,
  isSelectLikeField,
  uploadRule,
  DEFAULT_DOSEN_PEMBIMBING_OPTIONS,
} from '../../services/mahasiswaStatus'

const CONDITIONAL_STORAGE_KEY = 'siyudis_admin_conditional_rules_v3'
const ADMIN_FORM_SNAPSHOT_KEY = 'siyudis_admin_active_form_snapshot_v1'

function readSavedConditionalMap() {
  try {
    const raw = localStorage.getItem(CONDITIONAL_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeSavedConditionalRule(key, rules) {
  if (!key) return
  try {
    const current = readSavedConditionalMap()
    current[String(key)] = Array.isArray(rules) ? rules : []
    localStorage.setItem(CONDITIONAL_STORAGE_KEY, JSON.stringify(current))
  } catch {
    return
  }
}

function getFieldStorageKey(field) {
  const normName = String(field?.name || '').trim().toLowerCase()
  const group = field?.group || ''
  return `${group}::${normName}`
}

function isLegacyTtlField(field) {
  const name = String(field?.name || '').trim().toLowerCase()
  return (
    name === 'tempat/tanggal lahir' ||
    name === 'tempat tanggal lahir' ||
    name === 'tempat, tanggal lahir' ||
    name === 'ttl'
  )
}

function getPreviewPlaceholder(field) {
  if (field.description) return field.description
  const lower = String(field.name || '').toLowerCase()
  if (lower.includes('nama lengkap')) return 'Masukkan nama lengkap sesuai KTP/Ijazah/Akta'
  if (lower.includes('nim') || lower.includes('nomor induk')) return 'Contoh: 21/478812/SV/19301'
  if (lower.includes('whatsapp') || /\bwa\b/.test(lower)) return 'Contoh: 81234567890'
  if (lower.includes('video')) return 'Tautan video diseminasi tugas akhir, minimal 3 menit'
  return `Masukkan ${field.name}`
}

function renderFormattedDescription(desc) {
  if (!desc) return null
  const lines = String(desc)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  return (
    <div className="mt-2 space-y-1 text-[11px] leading-[1.55] text-[#64748B]">
      {lines.map((line, i) => {
        const isBullet = line.startsWith('•') || line.startsWith('-')
        const cleanLine = isBullet ? line.replace(/^[•-]\s*/, '') : line
        const boldMatch = cleanLine.match(
          /^(Angkatan\s+\d{4}\s*&\s*(?:sebelumnya|seterusnya)\s*:|Ketentuan\s*:)(.*)$/i
        )

        if (isBullet) {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-0.5">
              <span className="mt-[1px] select-none text-[#64748B]">•</span>
              <span>{cleanLine}</span>
            </div>
          )
        }

        if (boldMatch) {
          return (
            <p key={i}>
              <strong className="font-semibold text-[#334155]">{boldMatch[1]}</strong>
              {boldMatch[2]}
            </p>
          )
        }

        return <p key={i}>{cleanLine}</p>
      })}
    </div>
  )
}

function ProfileAvatar({ photo, name = '', size = 'normal' }) {
  const [imgError, setImgError] = useState(false)
  const large = size === 'large'
  const initial = (name || 'S').trim().charAt(0).toUpperCase()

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
          navigate('/profile')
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

function ToggleSwitch({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
        checked ? 'bg-[#0B3A68]' : 'bg-slate-300'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

function ModalWrapper({ title, onClose, children, maxWidth = 'max-w-2xl' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[2px]">
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-100 bg-[#F8FAFC] p-6 shadow-2xl transition-all`}
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-200/60 pb-3">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/50 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

const DATA_TYPES = [
  { value: 'freetext', label: 'Teks Singkat', chipLabel: 'Teks Singkat', group: 'identitas' },
  { value: 'number', label: 'Angka', chipLabel: 'Angka', group: 'identitas' },
  { value: 'link', label: 'Tautan/Link', chipLabel: 'Tautan/Link', group: 'identitas' },
  { value: 'single_option', label: 'Pilihan Tunggal', chipLabel: 'Pilihan Tunggal', group: 'identitas' },
  { value: 'pdf', label: 'Unggah PDF/PNG', chipLabel: 'PDF/PNG', group: 'dokumen' },
  { value: 'image', label: 'Unggah Gambar (JPG/PNG)', chipLabel: 'JPG/PNG', group: 'dokumen' },
]

const FILE_TYPES = ['pdf', 'image', 'file', 'png', 'jpg', 'jpeg', 'upload', 'document']

const typeLabel = (t) => DATA_TYPES.find((d) => d.value === t)?.label || t || '-'

const typeChipLabel = (field) => {
  const t = String(field?.type || '').toLowerCase()
  const desc = String(field?.description || '').toLowerCase()
  const name = String(field?.name || '').toLowerCase()
  if (t === 'pdf') {
    const onlyPdf =
      (desc.includes('pdf') && !desc.includes('png') && !desc.includes('jpg')) ||
      name.includes('form pengajuan yudisium') ||
      name.includes('transkrip nilai sementara')
    return onlyPdf ? 'PDF' : 'PDF/PNG'
  }
  return DATA_TYPES.find((d) => d.value === t)?.chipLabel || t || '-'
}

const isFileType = (t) => FILE_TYPES.includes(String(t || '').toLowerCase())

const FOUR_PRODI = [
  { id: 'tri', kode: 'TRI', nama: 'Teknologi Rekayasa Internet' },
  { id: 'trpl', kode: 'TRPL', nama: 'Teknologi Rekayasa Perangkat Lunak' },
  { id: 'tre', kode: 'TRE', nama: 'Teknologi Rekayasa Elektro' },
  { id: 'trik', kode: 'TRIK', nama: 'Teknologi Rekayasa Instrumentasi dan Kontrol' },
]

const matchFourProdiKey = (p = {}) => {
  const text = `${p.kode || ''} ${p.nama || ''}`.toLowerCase()
  if (text.includes('trik') || text.includes('instrumentasi') || text.includes('kontrol')) return 'trik'
  if (text.includes('trpl') || text.includes('perangkat lunak')) return 'trpl'
  if (text.includes('tre') || text.includes('elektro')) return 'tre'
  if (text.includes('tri') || text.includes('internet')) return 'tri'
  return null
}

const getFourProdiList = (apiProdiList = []) => {
  const byKey = new Map()
  apiProdiList.forEach((p) => {
    const k = matchFourProdiKey(p)
    if (k && !byKey.has(k)) {
      byKey.set(k, {
        ...p,
        id: p.id ?? k,
        kode: k.toUpperCase(),
        nama: p.nama || FOUR_PRODI.find((item) => item.id === k)?.nama || k.toUpperCase(),
      })
    }
  })

  return FOUR_PRODI.map((fallback) => byKey.get(fallback.id) || fallback)
}

function groupFieldsByLogicalItem(rawFields = []) {
  const map = new Map()

  rawFields.forEach((f) => {
    if (isLegacyTtlField(f)) return
    const key = getFieldStorageKey(f)
    if (!map.has(key)) {
      map.set(key, {
        ...f,
        memberFields: [f],
      })
    } else {
      const existing = map.get(key)
      existing.memberFields.push(f)
      if ((f.order ?? 0) < (existing.order ?? 0)) {
        existing.order = f.order
      }
      if (f.visible) {
        existing.visible = true
      }
    }
  })

  return Array.from(map.values()).sort((a, b) => {
    const diff = (a.order ?? 0) - (b.order ?? 0)
    return diff !== 0 ? diff : Number(a.id) - Number(b.id)
  })
}

function resolveEffectiveConditionalRules(field, prodiList = []) {
  const savedMap = readSavedConditionalMap()
  const storageKey = getFieldStorageKey(field)
  const hasSavedOverride =
    Object.prototype.hasOwnProperty.call(savedMap, storageKey) ||
    Object.prototype.hasOwnProperty.call(savedMap, String(field.id))

  if (hasSavedOverride) {
    const rawSaved = Object.prototype.hasOwnProperty.call(savedMap, storageKey)
      ? savedMap[storageKey]
      : savedMap[String(field.id)]
    return Array.isArray(rawSaved)
      ? rawSaved.map((r) => ({
          operator: r.operator === '!=' || r.operator === '≠' ? '≠' : '=',
          prodiId: String(r.prodiId ?? ''),
          action: r.action || 'Wajib',
        }))
      : []
  }

  if (Array.isArray(field.conditionalRules) && field.conditionalRules.length > 0) {
    return field.conditionalRules.map((r) => {
      const rawId = String(r.prodiId ?? r.prodi_id ?? r.program_studi_id ?? r.prodi ?? '')
      const matched = prodiList.find(
        (p) => String(p.id) === rawId || matchFourProdiKey(p) === rawId.toLowerCase()
      )
      return {
        operator: r.operator === '!=' || r.operator === '≠' ? '≠' : '=',
        prodiId: matched ? String(matched.id) : rawId,
        action: r.action || (r.is_required === false ? 'Opsional' : 'Wajib'),
      }
    })
  }

  const membersWithProdi = (field.memberFields || []).filter(
    (m) => m.prodiId !== null && m.prodiId !== undefined
  )
  if (membersWithProdi.length > 0) {
    return membersWithProdi.map((m) => {
      const matched = prodiList.find((p) => String(p.id) === String(m.prodiId))
      return {
        operator: '=',
        prodiId: matched ? String(matched.id) : String(m.prodiId),
        action: m.required ? 'Wajib' : 'Opsional',
      }
    })
  }

  const lowerName = String(field.name || '').toLowerCase()
  const triProdi = prodiList.find((p) => matchFourProdiKey(p) === 'tri')
  const triId = String(triProdi?.id ?? 'tri')

  if (lowerName.includes('sertifikat kompetensi')) {
    return [
      { operator: '=', prodiId: triId, action: 'Wajib' },
      { operator: '≠', prodiId: triId, action: 'Opsional' },
    ]
  }

  if (lowerName.includes('bebas lab')) {
    return [{ operator: '=', prodiId: triId, action: 'Wajib' }]
  }

  return []
}

function evaluateActionForProdi(prodi, rules = [], defaultRequired = true) {
  if (!rules.length) return Boolean(defaultRequired)

  const pId = String(prodi.id)
  const pKey = matchFourProdiKey(prodi)

  const matchesProdi = (ruleProdiId) => {
    const rStr = String(ruleProdiId || '')
    return rStr === pId || (pKey && rStr.toLowerCase() === pKey)
  }

  const exactEq = rules.find((r) => (r.operator || '=') === '=' && matchesProdi(r.prodiId))
  if (exactEq) {
    return (exactEq.action || 'Wajib') === 'Wajib'
  }

  const notEq = rules.find(
    (r) => (r.operator === '!=' || r.operator === '≠') && !matchesProdi(r.prodiId)
  )
  if (notEq) {
    return (notEq.action || 'Wajib') === 'Wajib'
  }

  const hasAnyEq = rules.some((r) => (r.operator || '=') === '=')
  if (hasAnyEq) {
    return false
  }

  return Boolean(defaultRequired)
}

function deriveBackendFlagsFromRules(cleanRules = [], defaultRequired = true) {
  if (!cleanRules.length) {
    return {
      is_required: Boolean(defaultRequired),
      program_studi_id: null,
    }
  }

  if (
    cleanRules.length === 1 &&
    (cleanRules[0].operator || '=') === '=' &&
    cleanRules[0].action === 'Wajib' &&
    !Number.isNaN(Number(cleanRules[0].prodiId))
  ) {
    return {
      is_required: true,
      program_studi_id: Number(cleanRules[0].prodiId),
    }
  }

  const allOptional = cleanRules.every((r) => (r.action || 'Wajib') === 'Opsional')
  if (allOptional) {
    return {
      is_required: false,
      program_studi_id: null,
    }
  }

  const hasAnyOptional = cleanRules.some((r) => (r.action || 'Wajib') === 'Opsional')
  return {
    is_required: hasAnyOptional ? false : Boolean(defaultRequired),
    program_studi_id: null,
  }
}

const getFieldStatusBadges = (field, prodiList = [], compactPreview = false) => {
  const rules = resolveEffectiveConditionalRules(field, prodiList).filter(
    (r) => r && (r.prodiId || r.prodi)
  )

  if (rules.length > 0) {
    const eqRules = rules.filter((r) => (r.operator || '=') === '=')
    if (eqRules.length >= 3 && eqRules.length === rules.length) {
      const wajibRules = eqRules.filter((r) => (r.action || 'Wajib') === 'Wajib')
      const opsionalRules = eqRules.filter((r) => (r.action || 'Wajib') === 'Opsional')

      if (wajibRules.length === eqRules.length) {
        return [{ label: 'Wajib untuk semua prodi', variant: 'amber' }]
      }
      if (opsionalRules.length === eqRules.length) {
        return [{ label: 'Opsional untuk semua prodi', variant: 'slate' }]
      }

      if (wajibRules.length > 0 && opsionalRules.length >= 2) {
        const badges = wajibRules.map((r) => {
          const rawId = String(r.prodiId ?? '')
          const matched = prodiList.find(
            (p) => String(p.id) === rawId || matchFourProdiKey(p) === rawId.toLowerCase()
          )
          const kode = matched?.kode || matchFourProdiKey({ nama: rawId })?.toUpperCase() || rawId
          return {
            label: compactPreview ? `Wajib ${kode}` : `Wajib untuk prodi ${kode}`,
            variant: 'amber',
          }
        })
        badges.push({
          label: compactPreview ? 'Prodi Lain Opsional' : 'Opsional prodi lain',
          variant: 'slate',
        })
        return badges
      }

      if (opsionalRules.length > 0 && wajibRules.length >= 2) {
        const badges = opsionalRules.map((r) => {
          const rawId = String(r.prodiId ?? '')
          const matched = prodiList.find(
            (p) => String(p.id) === rawId || matchFourProdiKey(p) === rawId.toLowerCase()
          )
          const kode = matched?.kode || matchFourProdiKey({ nama: rawId })?.toUpperCase() || rawId
          return {
            label: compactPreview ? `Opsional ${kode}` : `Opsional untuk prodi ${kode}`,
            variant: 'slate',
          }
        })
        badges.push({
          label: compactPreview ? 'Prodi Lain Wajib' : 'Wajib prodi lain',
          variant: 'amber',
        })
        return badges
      }
    }

    const badges = []
    const seenLabels = new Set()
    rules.forEach((r) => {
      const rawId = String(r.prodiId ?? r.prodi ?? '')
      const matched = prodiList.find(
        (p) => String(p.id) === rawId || matchFourProdiKey(p) === rawId.toLowerCase()
      )
      const labelKode = matched?.kode || matchFourProdiKey({ nama: rawId })?.toUpperCase() || rawId
      const isNotEqual = r.operator === '!=' || r.operator === '≠'
      const action = r.action || 'Wajib'

      const text = isNotEqual
        ? compactPreview
          ? `Prodi Lain ${action}`
          : `${action} prodi lain`
        : compactPreview
          ? `${action} ${labelKode}`
          : `${action} untuk prodi ${labelKode}`

      if (!seenLabels.has(text)) {
        seenLabels.add(text)
        badges.push({
          label: text,
          variant: action === 'Wajib' ? 'amber' : 'slate',
        })
      }
    })
    return badges
  }

  const lowerName = String(field.name || '').toLowerCase()
  if (lowerName.includes('publikasi') || lowerName.includes('makalah')) {
    return compactPreview
      ? []
      : [
          { label: field.required ? 'Wajib' : 'Opsional', variant: field.required ? 'rose' : 'slate' },
          { label: 'Syarat berbeda per angkatan', variant: 'amber' },
        ]
  }
  if (lowerName.includes('alih program') || lowerName.includes('d3')) {
    return [
      {
        label: compactPreview ? 'Khusus Mahasiswa Alih Program' : 'Khusus mahasiswa Alih Program',
        variant: 'amber',
      },
    ]
  }

  if (compactPreview) return []

  return [
    {
      label: field.required ? 'Wajib' : 'Opsional',
      variant: field.required ? 'rose' : 'slate',
    },
  ]
}

const GROUPS = { IDENTITAS: 'Identitas Diri', DOKUMEN: 'Dokumen Persyaratan' }

function normalizeField(f) {
  return {
    id: f.id,
    name: f.field_name ?? '',
    description: f.field_desc ?? '',
    type: f.data_type ?? 'freetext',
    required: Boolean(f.is_required),
    visible: f.is_visible === undefined || f.is_visible === null ? true : Boolean(f.is_visible),
    order: Number(f.order_position ?? 0),
    prodiId: f.program_studi_id ?? null,
    group: isFileType(f.data_type) ? GROUPS.DOKUMEN : GROUPS.IDENTITAS,
    maxFileSize: f.max_file_size ?? '5 MB',
    conditionalRules: Array.isArray(f.conditional_rules) ? f.conditional_rules : [],
  }
}

const EMPTY_NEW = {
  name: '',
  description: '',
  type: 'freetext',
  required: true,
  visible: true,
  prodiId: '',
  maxFileSize: '5 MB',
  conditionalRules: [],
}

function ConditionalRulesEditor({ rules = [], prodiList = [], onChange }) {
  const handleUpdateRule = (idx, patch) => {
    const next = [...rules]
    next[idx] = { ...next[idx], ...patch }
    onChange(next)
  }

  const handleRemoveRule = (idx) => {
    onChange(rules.filter((_, i) => i !== idx))
  }

  const handleAddRule = () => {
    const defaultProdiId = prodiList[0]?.id ? String(prodiList[0].id) : ''
    onChange([...rules, { operator: '=', prodiId: defaultProdiId, action: 'Wajib' }])
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-amber-200/90 bg-[#FDF8EC] p-4">
      <div className="flex items-center gap-1.5 text-xs font-bold text-[#92400E]">
        <Info size={14} className="shrink-0 text-[#B45309]" />
        <span>Aturan Kondisional</span>
      </div>

      {rules.length === 0 ? (
        <p className="text-[11px] text-slate-600">
          Belum ada aturan kondisional. Field ini memakai pengaturan &quot;Wajib Diisi (Default)&quot; di atas.
        </p>
      ) : (
        <div className="space-y-2">
          {rules.map((rule, idx) => (
            <div
              key={idx}
              className="shadow-2xs flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/80 bg-white px-3 py-2 text-xs sm:flex-nowrap"
            >
              <span className="shrink-0 text-xs text-slate-600">Jika Program Studi</span>

              <div className="relative shrink-0">
                <select
                  value={rule.operator || '='}
                  onChange={(e) => handleUpdateRule(idx, { operator: e.target.value })}
                  className="appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pl-2.5 pr-6 text-xs font-medium text-slate-700 outline-none focus:border-[#0B3A68]"
                >
                  <option value="=">=</option>
                  <option value="≠">≠</option>
                </select>
                <ChevronDown
                  size={12}
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-500"
                />
              </div>

              <div className="relative min-w-0 flex-1">
                <select
                  value={rule.prodiId ?? ''}
                  onChange={(e) => handleUpdateRule(idx, { prodiId: e.target.value })}
                  className="w-full appearance-none truncate rounded-lg border border-slate-200 bg-white py-1.5 pl-3 pr-7 text-xs font-medium text-slate-700 outline-none focus:border-[#0B3A68]"
                >
                  <option value="">Pilih Program Studi</option>
                  {prodiList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nama}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={12}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500"
                />
              </div>

              <span className="shrink-0 text-xs text-slate-500">→</span>

              <div className="relative shrink-0">
                <select
                  value={rule.action || 'Wajib'}
                  onChange={(e) => handleUpdateRule(idx, { action: e.target.value })}
                  className="appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pl-3 pr-7 text-xs font-medium text-slate-700 outline-none focus:border-[#0B3A68]"
                >
                  <option value="Wajib">Wajib</option>
                  <option value="Opsional">Opsional</option>
                </select>
                <ChevronDown
                  size={12}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500"
                />
              </div>

              <button
                type="button"
                onClick={() => handleRemoveRule(idx)}
                className="shrink-0 rounded-lg p-1 text-[#92400E]/70 transition hover:bg-amber-100/70 hover:text-[#92400E]"
                aria-label="Hapus aturan"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={handleAddRule}
        className="inline-flex items-center gap-1 pt-0.5 text-xs font-bold text-[#92400E] hover:underline"
      >
        + Tambah Aturan Kondisional
      </button>
    </div>
  )
}

export default function SuperAdminFormManagement() {
  const navigate = useNavigate()
  const currentUser = getUser()
  const [profileOpen, setProfileOpen] = useState(false)
  const displayName = currentUser?.nama || currentUser?.name || 'Ningrum'

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      clearUser()
    }
    setProfileOpen(false)
    navigate('/')
  }

  const [notice, setNotice] = useState(null)
  const [loading, setLoading] = useState(true)
  const [fieldsLoading, setFieldsLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')

  const [forms, setForms] = useState([])
  const [selectedFormId, setSelectedFormId] = useState('')
  const [rawFields, setRawFields] = useState([])
  const [prodiList, setProdiList] = useState([])

  const [currentView, setCurrentView] = useState('management')
  const [previewValues, setPreviewValues] = useState({})

  const [draggedFieldId, setDraggedFieldId] = useState(null)
  const [dragOverFieldId, setDragOverFieldId] = useState(null)

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState(GROUPS.IDENTITAS)
  const [newFieldData, setNewFieldData] = useState(EMPTY_NEW)
  const [activeReviewField, setActiveReviewField] = useState(null)
  const [reviewTab, setReviewTab] = useState('Lihat')
  const [deleteConfirmField, setDeleteConfirmField] = useState(null)

  const notify = useCallback((type, text) => {
    setNotice({ id: Date.now(), type, text })
  }, [])

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(null), 4500)
    return () => clearTimeout(timer)
  }, [notice])

  const selectedForm = forms.find((f) => String(f.id) === String(selectedFormId)) || null
  const displayProdiList = useMemo(() => getFourProdiList(prodiList), [prodiList])
  const fields = useMemo(() => groupFieldsByLogicalItem(rawFields), [rawFields])

  useEffect(() => {
    if (!selectedFormId || fieldsLoading || fields.length === 0) return
    try {
      const snapshotPayload = {
        formId: String(selectedFormId),
        formName: selectedForm?.nama_form || 'Form Pengajuan Yudisium',
        updatedAt: Date.now(),
        fields: fields.map((f, idx) => ({
          id: f.id,
          field_name: f.name,
          field_desc: f.description,
          data_type: f.type,
          section: f.group,
          is_required: Boolean(f.required),
          is_visible: Boolean(f.visible),
          order_position: Number(f.order ?? idx + 1),
          program_studi_id: f.prodiId ?? null,
          max_file_size: f.maxFileSize || '5 MB',
          conditional_rules: resolveEffectiveConditionalRules(f, displayProdiList),
        })),
      }
      localStorage.setItem(ADMIN_FORM_SNAPSHOT_KEY, JSON.stringify(snapshotPayload))
      window.dispatchEvent(new Event('siyudis-form-updated'))
    } catch {
      return
    }
  }, [selectedFormId, selectedForm, fields, fieldsLoading, displayProdiList])

  const prodiFullName = (id) => {
    if (!id) return 'Semua Program Studi'
    const p = displayProdiList.find(
      (x) => String(x.id) === String(id) || matchFourProdiKey(x) === String(id).toLowerCase()
    )
    return p ? p.nama : `Prodi #${id}`
  }

  const loadForms = useCallback(
    (preferId) =>
      Promise.all([listForms(), listProgramStudi().catch(() => [])])
        .then(([formRes, prodiRes]) => {
          setForms(formRes)
          setProdiList(prodiRes.map(normalizeProdi))
          setSelectedFormId((current) => {
            const wanted = preferId ?? current
            if (wanted && formRes.some((f) => String(f.id) === String(wanted))) return String(wanted)
            return formRes[0] ? String(formRes[0].id) : ''
          })
          setLoadError('')
        })
        .catch((err) => setLoadError(errorMessage(err, 'Gagal memuat daftar form')))
        .finally(() => setLoading(false)),
    []
  )

  useEffect(() => {
    loadForms()
  }, [loadForms])

  const loadFields = useCallback(
    (formId) =>
      listFields(formId)
        .then((res) => {
          setRawFields(
            res
              .map(normalizeField)
              .filter((f) => !isLegacyTtlField(f))
              .sort((a, b) => a.order - b.order)
          )
          setLoadError('')
        })
        .catch((err) => setLoadError(errorMessage(err, 'Gagal memuat field form')))
        .finally(() => setFieldsLoading(false)),
    []
  )

  useEffect(() => {
    if (!selectedFormId) return
    loadFields(selectedFormId)
  }, [selectedFormId, loadFields])

  const identityFields = useMemo(() => fields.filter((f) => f.group === GROUPS.IDENTITAS), [fields])
  const documentFields = useMemo(() => fields.filter((f) => f.group === GROUPS.DOKUMEN), [fields])

  const persistGroupOrder = async (groupName, reorderedList, movedFieldName) => {
    const startOrder = groupName === GROUPS.IDENTITAS ? 1 : 100
    const orderByMemberId = new Map()
    const updates = []

    reorderedList.forEach((logicalField, idx) => {
      const targetOrder = startOrder + idx
      const members = logicalField.memberFields?.length ? logicalField.memberFields : [logicalField]
      members.forEach((m) => {
        orderByMemberId.set(String(m.id), targetOrder)
        if (Number(m.order) !== targetOrder) {
          updates.push(updateField(selectedFormId, m.id, { order_position: targetOrder }))
        }
      })
    })

    setRawFields((prev) =>
      prev
        .map((f) =>
          orderByMemberId.has(String(f.id))
            ? { ...f, order: orderByMemberId.get(String(f.id)) }
            : f
        )
        .sort((a, b) => a.order - b.order)
    )

    if (updates.length === 0) return

    setSaving(true)
    try {
      await Promise.all(updates)
      await loadFields(selectedFormId)
      notify('success', `Urutan "${movedFieldName}" berhasil diperbarui.`)
    } catch (err) {
      await loadFields(selectedFormId)
      notify('error', errorMessage(err, 'Gagal mengubah urutan field'))
    } finally {
      setSaving(false)
    }
  }

  const handleMove = async (field, direction) => {
    const list = field.group === GROUPS.IDENTITAS ? identityFields : documentFields
    const idx = list.findIndex((f) => f.id === field.id)
    const targetIdx = idx + direction
    if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return

    const reordered = [...list]
    const [moved] = reordered.splice(idx, 1)
    reordered.splice(targetIdx, 0, moved)

    await persistGroupOrder(field.group, reordered, field.name)
  }

  const handleDropOnField = async (targetField) => {
    if (!draggedFieldId || draggedFieldId === targetField.id) {
      setDraggedFieldId(null)
      setDragOverFieldId(null)
      return
    }

    const list = targetField.group === GROUPS.IDENTITAS ? identityFields : documentFields
    const fromIdx = list.findIndex((f) => f.id === draggedFieldId)
    const toIdx = list.findIndex((f) => f.id === targetField.id)

    setDraggedFieldId(null)
    setDragOverFieldId(null)

    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return

    const reordered = [...list]
    const [moved] = reordered.splice(fromIdx, 1)
    reordered.splice(toIdx, 0, moved)

    await persistGroupOrder(targetField.group, reordered, moved.name)
  }

  const handleOpenAddModal = (group) => {
    setSelectedGroup(group)
    setNewFieldData({ ...EMPTY_NEW, type: group === GROUPS.DOKUMEN ? 'pdf' : 'freetext' })
    setIsAddModalOpen(true)
  }

  const handleSaveNewField = async (e) => {
    e.preventDefault()
    if (!newFieldData.name.trim()) return notify('error', 'Nama field wajib diisi!')

    const cleanRules = (newFieldData.conditionalRules || []).filter((r) => r && r.prodiId)
    const derived = deriveBackendFlagsFromRules(cleanRules, newFieldData.required)

    const targetList = selectedGroup === GROUPS.IDENTITAS ? identityFields : documentFields
    const baseOrder = selectedGroup === GROUPS.IDENTITAS ? 1 : 100
    const nextOrder =
      targetList.reduce((max, f) => Math.max(max, Number(f.order) || 0), baseOrder - 1) + 1

    const body = {
      field_name: newFieldData.name.trim(),
      field_desc: newFieldData.description.trim(),
      data_type: newFieldData.type,
      is_required: derived.is_required,
      is_visible: newFieldData.visible,
      order_position: nextOrder,
      ...(isFileType(newFieldData.type) ? { max_file_size: newFieldData.maxFileSize } : {}),
      ...(cleanRules.length > 0 ? { conditional_rules: cleanRules } : {}),
    }
    if (derived.program_studi_id) body.program_studi_id = derived.program_studi_id

    setSaving(true)
    try {
      let formId = selectedFormId
      if (!formId) {
        const res = await createForm({
          nama_form: 'Form Pengajuan Yudisium',
          deskripsi: 'Formulir pengajuan yudisium mahasiswa',
        })
        const created = res?.data ?? res
        formId = String(created?.id ?? '')
        if (!formId) throw new Error('Form baru gagal dibuat: server tidak mengembalikan ID form.')
        await loadForms(formId)
      }
      await createField(formId, body)
      const createdGroup = isFileType(newFieldData.type) ? GROUPS.DOKUMEN : GROUPS.IDENTITAS
      writeSavedConditionalRule(`${createdGroup}::${newFieldData.name.trim().toLowerCase()}`, cleanRules)
      setIsAddModalOpen(false)
      await loadFields(formId)
      notify('success', `Field "${newFieldData.name.trim()}" berhasil ditambahkan!`)
    } catch (err) {
      notify('error', errorMessage(err, 'Gagal menambahkan field'))
    } finally {
      setSaving(false)
    }
  }

  const handleSaveFieldEdit = async () => {
    if (!activeReviewField) return
    if (!activeReviewField.name.trim()) return notify('error', 'Nama field wajib diisi!')

    const cleanRules = (activeReviewField.conditionalRules || []).filter((r) => r && r.prodiId)
    const derived = deriveBackendFlagsFromRules(cleanRules, activeReviewField.required)
    const members = activeReviewField.memberFields?.length
      ? activeReviewField.memberFields
      : [activeReviewField]

    setSaving(true)
    try {
      await Promise.all(
        members.map((member) => {
          let memberRequired = derived.is_required
          let memberProdiId = derived.program_studi_id

          if (member.prodiId !== null && member.prodiId !== undefined) {
            const matchedProdi = displayProdiList.find(
              (p) => String(p.id) === String(member.prodiId)
            ) || { id: member.prodiId }
            memberRequired = evaluateActionForProdi(
              matchedProdi,
              cleanRules,
              activeReviewField.required
            )
            memberProdiId = member.prodiId
          }

          return updateField(selectedFormId, member.id, {
            field_name: activeReviewField.name.trim(),
            field_desc: activeReviewField.description,
            data_type: activeReviewField.type,
            is_required: memberRequired,
            is_visible: activeReviewField.visible,
            program_studi_id: memberProdiId,
            ...(isFileType(activeReviewField.type)
              ? { max_file_size: activeReviewField.maxFileSize }
              : {}),
            conditional_rules: cleanRules,
          })
        })
      )

      const updatedGroup = isFileType(activeReviewField.type) ? GROUPS.DOKUMEN : GROUPS.IDENTITAS
      writeSavedConditionalRule(
        `${updatedGroup}::${activeReviewField.name.trim().toLowerCase()}`,
        cleanRules
      )
      const savedName = activeReviewField.name.trim()
      setActiveReviewField(null)
      await loadFields(selectedFormId)
      notify('success', `Perubahan pada "${savedName}" berhasil disimpan!`)
    } catch (err) {
      notify('error', errorMessage(err, 'Gagal menyimpan perubahan field'))
    } finally {
      setSaving(false)
    }
  }

  const handleExecuteDelete = async () => {
    if (!deleteConfirmField) return
    const members = deleteConfirmField.memberFields?.length
      ? deleteConfirmField.memberFields
      : [deleteConfirmField]
    const deletedName = deleteConfirmField.name
    setSaving(true)
    try {
      await Promise.all(members.map((m) => deleteField(selectedFormId, m.id)))
      setDeleteConfirmField(null)
      setActiveReviewField(null)
      await loadFields(selectedFormId)
      notify('success', `Field "${deletedName}" berhasil dihapus.`)
    } catch (err) {
      setDeleteConfirmField(null)
      notify('error', errorMessage(err, 'Gagal menghapus field'))
    } finally {
      setSaving(false)
    }
  }

  const floatingToast = notice && (
    <div
      role="status"
      aria-live="polite"
      className={`fixed right-5 top-5 z-[100] flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3.5 text-xs font-semibold shadow-[0_14px_34px_rgba(15,23,42,0.16)] transition-all ${
        notice.type === 'success'
          ? 'border-emerald-200 bg-white text-emerald-800'
          : 'border-rose-200 bg-white text-rose-700'
      }`}
    >
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          notice.type === 'success'
            ? 'bg-emerald-100 text-emerald-600'
            : 'bg-rose-100 text-rose-600'
        }`}
      >
        {notice.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
      </div>
      <span className="leading-snug">{notice.text}</span>
      <button
        type="button"
        onClick={() => setNotice(null)}
        className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
      >
        <X size={14} />
      </button>
    </div>
  )

  const headerBar = (
    <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-[#E2E8F0] bg-white px-4 pl-14 lg:px-8 lg:pl-8">
      <div>
        <h1 className="text-[20px] font-bold text-[#0F172A]">Form Pengajuan</h1>
        <p className="text-[10.5px] text-[#64748B]">
          Sistem Informasi Yudisium Terpadu DTEDI SV UGM
        </p>
      </div>

      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setProfileOpen((open) => !open)}
          className="flex items-center gap-2.5 rounded-full p-1 transition hover:bg-gray-50 sm:rounded-xl sm:px-2 sm:py-1.5"
        >
          <ProfileAvatar photo={currentUser?.avatar} name={displayName} size="normal" />
          <p className="hidden max-w-[220px] truncate text-[14px] font-bold text-gray-900 md:block">
            {displayName}
          </p>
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
  )

  if (currentView === 'preview') {
    const visibleIdentity = identityFields.filter((f) => f.visible)
    const visibleDocs = documentFields.filter((f) => f.visible)

    const selectedPreviewProdiField = visibleIdentity.find((f) =>
      /program\s*studi/i.test(f.name)
    )
    const selectedPreviewProdiId = selectedPreviewProdiField
      ? previewValues[selectedPreviewProdiField.id] || ''
      : ''
    const selectedPreviewProdiObj = displayProdiList.find(
      (p) => String(p.id) === String(selectedPreviewProdiId)
    )

    return (
      <div className="min-h-screen bg-[#F0F4F8] font-sans text-slate-800">
        {floatingToast}
        <Sidebar admin />
        <div className="min-h-screen lg:pl-[295px]">
          {headerBar}
          <main className="space-y-5 p-6">
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-blue-200 bg-[#EBF3FB] px-5 py-3.5 text-xs text-slate-700 shadow-sm sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <Info size={18} className="shrink-0 text-[#0B3A68]" />
                <span>
                  <b>Mode Pratinjau.</b> Tampilan ini sama dengan form yang diakses mahasiswa,
                  mengikuti susunan field saat ini. Isian tidak dikirim dan tidak disimpan.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCurrentView('management')}
                className="shrink-0 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] shadow-sm transition hover:bg-slate-50"
              >
                Kembali ke Form Pengajuan
              </button>
            </div>

            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-6 shadow-sm">
              <h2 className="text-[19px] font-bold text-[#0F172A]">Pratinjau Form Mahasiswa</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Lengkapi identitas diri, data akademik, dan dokumen-dokumen yang dibutuhkan untuk
                melakukan pengajuan yudisium.
              </p>
            </div>

            <div className="space-y-5 rounded-2xl border border-[#E8EEF5] bg-white p-6 shadow-sm">
              <h3 className="border-b border-slate-100 pb-3 text-[15px] font-bold text-[#0F172A]">
                Identitas Diri
              </h3>
              <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
                {visibleIdentity.map((field, idx) => {
                  const val = previewValues[field.id] ?? ''
                  const isProdi = /program\s*studi/i.test(field.name)
                  const isDosen = /dosen\s*pembimbing/i.test(field.name)
                  const isSelect = isSelectLikeField(field) || isProdi || isDosen
                  const isWa = isWhatsappField(field)
                  const isLink = String(field.type).toLowerCase() === 'link'
                  const isNum = String(field.type).toLowerCase() === 'number'

                  const selectOptions = isProdi
                    ? displayProdiList.map((p) => ({ value: String(p.id), label: p.nama }))
                    : isDosen
                      ? DEFAULT_DOSEN_PEMBIMBING_OPTIONS.map((d) => ({ value: d, label: d }))
                      : []

                  return (
                    <div key={field.id} className="space-y-1.5">
                      <label className="block text-[12px] font-bold text-[#1E293B]">
                        {idx + 1}. {field.name}
                      </label>

                      {isSelect ? (
                        <div className="relative">
                          <select
                            value={val}
                            onChange={(e) =>
                              setPreviewValues((prev) => ({
                                ...prev,
                                [field.id]: e.target.value,
                              }))
                            }
                            className={`w-full appearance-none rounded-xl border border-[#DCE3EC] bg-white px-3.5 py-2.5 pr-9 text-xs outline-none transition focus:border-[#0B3A68] ${
                              val ? 'text-[#0F172A]' : 'text-[#64748B]'
                            }`}
                          >
                            <option value="">
                              {isProdi
                                ? 'Pilih Program Studi'
                                : isDosen
                                  ? 'Pilih Dosen Pembimbing Proyek Akhir'
                                  : `Pilih ${field.name}`}
                            </option>
                            {selectOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            size={15}
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                          />
                        </div>
                      ) : isWa ? (
                        <div className="flex items-stretch overflow-hidden rounded-xl border border-[#DCE3EC] bg-white focus-within:border-[#0B3A68]">
                          <span className="flex items-center border-r border-[#DCE3EC] bg-[#F8FAFC] px-3.5 text-xs font-semibold text-[#475569]">
                            +62
                          </span>
                          <input
                            type="tel"
                            value={val}
                            onChange={(e) =>
                              setPreviewValues((prev) => ({
                                ...prev,
                                [field.id]: e.target.value.replace(/\D/g, ''),
                              }))
                            }
                            placeholder={getPreviewPlaceholder(field)}
                            className="w-full px-3.5 py-2.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none"
                          />
                        </div>
                      ) : (
                        <input
                          type={isLink ? 'url' : isNum ? 'number' : 'text'}
                          value={val}
                          onChange={(e) =>
                            setPreviewValues((prev) => ({
                              ...prev,
                              [field.id]: e.target.value,
                            }))
                          }
                          placeholder={getPreviewPlaceholder(field)}
                          className="w-full rounded-xl border border-[#DCE3EC] bg-white px-3.5 py-2.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:border-[#0B3A68]"
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="space-y-5 rounded-2xl border border-[#E8EEF5] bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h3 className="text-[15px] font-bold text-[#0F172A]">Dokumen Persyaratan</h3>
                {selectedPreviewProdiObj && (
                  <span className="rounded-lg bg-[#EBF3FE] px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8]">
                    Simulasi Prodi: {selectedPreviewProdiObj.kode}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visibleDocs.map((field, idx) => {
                  const rule = uploadRule(field.type, field)
                  const isPhoto =
                    String(field.type).toLowerCase() === 'image' ||
                    /pas\s*photo|foto/i.test(field.name)
                  const buttonText = isPhoto
                    ? 'Pilih Foto JPG/PNG'
                    : `Pilih Berkas ${rule.label}`

                  const badges = getFieldStatusBadges(field, displayProdiList, true)
                  const effectiveRules = resolveEffectiveConditionalRules(field, displayProdiList)
                  const isRequiredForSelectedProdi = selectedPreviewProdiObj
                    ? evaluateActionForProdi(selectedPreviewProdiObj, effectiveRules, field.required)
                    : null

                  return (
                    <div
                      key={field.id}
                      className="flex h-full flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#FAFBFD] p-4 transition hover:border-[#CBD5E1]"
                    >
                      <div>
                        <div className="flex items-start gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EEF2F6] text-[11px] font-bold text-[#475569]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-[12.5px] font-bold leading-snug text-[#0F172A]">
                              {field.name}
                            </h4>
                            {badges.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {badges.map((b, bIdx) => (
                                  <span
                                    key={bIdx}
                                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                      b.variant === 'amber'
                                        ? 'bg-[#FEF3C7] text-[#B45309]'
                                        : 'bg-[#F1F5F9] text-[#475569]'
                                    }`}
                                  >
                                    {b.label}
                                  </span>
                                ))}
                              </div>
                            )}
                            {selectedPreviewProdiObj && effectiveRules.length > 0 && (
                              <div className="mt-1.5">
                                <span
                                  className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                    isRequiredForSelectedProdi
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-slate-200/70 text-slate-600'
                                  }`}
                                >
                                  {isRequiredForSelectedProdi
                                    ? `Wajib untuk ${selectedPreviewProdiObj.kode}`
                                    : `Opsional untuk ${selectedPreviewProdiObj.kode}`}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {renderFormattedDescription(field.description)}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E8EEF5] pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            notify(
                              'success',
                              `Pratinjau: tombol "${buttonText}" siap digunakan oleh mahasiswa.`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3EC] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#1E293B] shadow-2xs transition hover:bg-slate-50"
                        >
                          <Upload size={12} className="text-[#475569]" />
                          <span>{buttonText}</span>
                        </button>
                        <span className="shrink-0 text-[10px] font-medium text-[#94A3B8]">
                          Maks {field.maxFileSize || '5 MB'}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </main>
        </div>
      </div>
    )
  }

  const renderFieldRow = (field, idx, list, padded) => {
    const statusBadges = getFieldStatusBadges(field, displayProdiList, false)
    const isDragging = draggedFieldId === field.id
    const isDragOver = dragOverFieldId === field.id && draggedFieldId !== field.id

    return (
      <div
        key={field.id}
        draggable={!saving}
        onDragStart={(e) => {
          setDraggedFieldId(field.id)
          e.dataTransfer.effectAllowed = 'move'
        }}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          if (dragOverFieldId !== field.id) setDragOverFieldId(field.id)
        }}
        onDragLeave={() => {
          if (dragOverFieldId === field.id) setDragOverFieldId(null)
        }}
        onDrop={(e) => {
          e.preventDefault()
          handleDropOnField(field)
        }}
        onDragEnd={() => {
          setDraggedFieldId(null)
          setDragOverFieldId(null)
        }}
        className={`flex items-center justify-between rounded-xl border bg-white px-3.5 py-3 transition ${
          isDragOver
            ? 'border-[#0B3A68] bg-[#F0F7FF] ring-2 ring-[#0B3A68]/20'
            : 'border-[#E8EEF5] hover:border-[#CBD5E1]'
        } ${isDragging ? 'opacity-50' : field.visible ? '' : 'opacity-60'}`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-1">
            <span
              title="Seret untuk mengurutkan"
              className="cursor-grab text-[#94A3B8] hover:text-slate-600 active:cursor-grabbing"
            >
              <GripVertical size={16} />
            </span>
            <div className="flex flex-col">
              <button
                type="button"
                title="Geser ke atas"
                disabled={idx === 0 || saving}
                onClick={() => handleMove(field, -1)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B3A68] disabled:cursor-not-allowed disabled:opacity-25"
              >
                <ChevronUp size={13} />
              </button>
              <button
                type="button"
                title="Geser ke bawah"
                disabled={idx === list.length - 1 || saving}
                onClick={() => handleMove(field, 1)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B3A68] disabled:cursor-not-allowed disabled:opacity-25"
              >
                <ChevronDown size={13} />
              </button>
            </div>
          </div>

          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] text-[11px] font-bold text-[#475569]">
            {padded ? String(idx + 1).padStart(2, '0') : idx + 1}
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-semibold text-[#1E293B]">{field.name}</span>
              <span className="rounded-md bg-[#EBF3FE] px-2 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                {typeChipLabel(field)}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {statusBadges.map((b, i) => {
                if (b.variant === 'amber') {
                  return (
                    <span
                      key={i}
                      className="rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309]"
                    >
                      {b.label}
                    </span>
                  )
                }
                if (b.variant === 'slate') {
                  return (
                    <span
                      key={i}
                      className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]"
                    >
                      {b.label}
                    </span>
                  )
                }
                return (
                  <span
                    key={i}
                    className="rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[10px] font-semibold text-[#DC2626]"
                  >
                    {b.label}
                  </span>
                )
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const effectiveRules = resolveEffectiveConditionalRules(field, displayProdiList)
            setActiveReviewField({
              ...field,
              conditionalRules: effectiveRules,
            })
            setReviewTab('Lihat')
          }}
          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
          title="Tinjau & Edit Field"
        >
          <Eye size={16} />
        </button>
      </div>
    )
  }

  const typeOptions = (group) => DATA_TYPES.filter((d) => d.group === group)

  const activeRulesForView = activeReviewField
    ? (activeReviewField.conditionalRules || []).filter((r) => r && r.prodiId)
    : []

  return (
    <div className="min-h-screen bg-[#F0F4F8] font-sans text-slate-800">
      {floatingToast}
      <Sidebar admin />

      <div className="min-h-screen lg:pl-[295px]">
        {headerBar}

        <main className="space-y-5 p-6">
          {loadError && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              <span>{loadError}</span>
              <button
                onClick={() => {
                  setLoading(true)
                  loadForms()
                }}
                className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-bold"
              >
                Coba lagi
              </button>
            </div>
          )}

          <div className="space-y-6 rounded-2xl border border-[#E8EEF5] bg-white p-6 shadow-sm">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-[17px] font-bold text-[#0F172A]">
                  {selectedForm?.nama_form || 'Form Pengajuan Yudisium'}
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  {fields.length} field aktif ({identityFields.length} identitas,{' '}
                  {documentFields.length} dokumen) · perubahan berlaku untuk pengajuan baru
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                <button
                  type="button"
                  disabled={!selectedFormId}
                  onClick={() => setCurrentView('preview')}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-bold text-[#1E293B] transition hover:bg-slate-50"
                >
                  Pratinjau Form Mahasiswa
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    if (selectedFormId) {
                      setSaving(true)
                      await loadFields(selectedFormId)
                      setSaving(false)
                    }
                    notify('success', 'Semua perubahan form pengajuan berhasil disimpan!')
                  }}
                  className="rounded-xl bg-[#0B3A68] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#072F57] disabled:opacity-60"
                >
                  Simpan Perubahan
                </button>
              </div>
            </div>

            {(loading || fieldsLoading) && (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                <Loader2 size={16} className="animate-spin" /> Memuat...
              </div>
            )}

            {!loading && !selectedFormId && !loadError && (
              <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-slate-50 p-4 text-xs text-slate-500">
                Belum ada form pengajuan. Form dibuat otomatis saat Anda menambahkan field pertama di
                bawah.
              </p>
            )}

            {!loading && !fieldsLoading && (
              <>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="border-l-[3px] border-[#0B3A68] pl-2.5 text-[13px] font-bold text-[#0F172A]">
                      Identitas Diri
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      {identityFields.length} field
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {identityFields.map((field, idx) =>
                      renderFieldRow(field, idx, identityFields, false)
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenAddModal(GROUPS.IDENTITAS)}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-[#CBD5E1] bg-white py-3 text-xs font-bold text-[#0B3A68] transition hover:border-[#0B3A68]/60 hover:bg-[#F8FAFC]"
                  >
                    + Tambah Field Identitas
                  </button>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="border-l-[3px] border-[#0B3A68] pl-2.5 text-[13px] font-bold text-[#0F172A]">
                      Dokumen Persyaratan
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      {documentFields.length} dokumen
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {documentFields.map((field, idx) =>
                      renderFieldRow(field, idx, documentFields, true)
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenAddModal(GROUPS.DOKUMEN)}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-[#CBD5E1] bg-white py-3 text-xs font-bold text-[#0B3A68] transition hover:border-[#0B3A68]/60 hover:bg-[#F8FAFC]"
                  >
                    + Tambah Dokumen Persyaratan
                  </button>
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {isAddModalOpen && (
        <ModalWrapper
          title="Tambah Field Baru"
          onClose={() => setIsAddModalOpen(false)}
          maxWidth="max-w-3xl"
        >
          <form onSubmit={handleSaveNewField} className="space-y-4">
            <div className="space-y-4 rounded-xl border border-slate-100 bg-white p-5">
              <div>
                <h4 className="text-xs font-bold text-slate-900">Tambah Field Baru</h4>
                <p className="text-[11px] text-slate-400">Field baru untuk grup {selectedGroup}</p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Nama Field</label>
                <input
                  type="text"
                  value={newFieldData.name}
                  onChange={(e) => setNewFieldData({ ...newFieldData, name: e.target.value })}
                  placeholder="Masukkan nama field"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Deskripsi / Petunjuk Pengisian
                </label>
                <textarea
                  value={newFieldData.description}
                  onChange={(e) =>
                    setNewFieldData({ ...newFieldData, description: e.target.value })
                  }
                  placeholder="Ketikkan Deskripsi / Petunjuk Pengisian"
                  rows={3}
                  className="w-full rounded-xl border border-slate-200 p-3.5 text-xs outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tipe Data</label>
                <div className="relative">
                  <select
                    value={newFieldData.type}
                    onChange={(e) => setNewFieldData({ ...newFieldData, type: e.target.value })}
                    className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-8 text-xs outline-none focus:border-blue-500"
                  >
                    {typeOptions(selectedGroup === GROUPS.DOKUMEN ? 'dokumen' : 'identitas').map(
                      (d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      )
                    )}
                  </select>
                  <ChevronDown
                    size={14}
                    className="pointer-events-none absolute right-3 top-3.5 text-slate-400"
                  />
                </div>
              </div>

              {selectedGroup === GROUPS.DOKUMEN && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Ukuran Maksimal File
                  </label>
                  <div className="relative">
                    <select
                      value={newFieldData.maxFileSize}
                      onChange={(e) =>
                        setNewFieldData({ ...newFieldData, maxFileSize: e.target.value })
                      }
                      className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-8 text-xs outline-none focus:border-blue-500"
                    >
                      <option value="2 MB">2 MB</option>
                      <option value="5 MB">5 MB</option>
                      <option value="10 MB">10 MB</option>
                    </select>
                    <ChevronDown
                      size={14}
                      className="pointer-events-none absolute right-3 top-3.5 text-slate-400"
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Berlaku langsung untuk tipe data unggah file
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3.5">
                <div>
                  <span className="block text-xs font-bold text-slate-800">
                    Wajib Diisi (Default)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Berlaku jika tidak ada aturan kondisional yang menimpanya
                  </span>
                </div>
                <ToggleSwitch
                  checked={newFieldData.required}
                  onChange={(val) => setNewFieldData({ ...newFieldData, required: val })}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3.5">
                <div>
                  <span className="block text-xs font-bold text-slate-800">Tampilkan di Form</span>
                  <span className="text-[10px] text-slate-400">
                    Nonaktifkan untuk menyembunyikan tanpa menghapus field
                  </span>
                </div>
                <ToggleSwitch
                  checked={newFieldData.visible}
                  onChange={(val) => setNewFieldData({ ...newFieldData, visible: val })}
                />
              </div>

              <ConditionalRulesEditor
                rules={newFieldData.conditionalRules}
                prodiList={displayProdiList}
                onChange={(nextRules) =>
                  setNewFieldData({ ...newFieldData, conditionalRules: nextRules })
                }
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="shadow-2xs flex items-center gap-1.5 rounded-xl bg-[#0B3A68] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#072F57] disabled:opacity-60"
              >
                {saving && <Loader2 size={13} className="animate-spin" />} Tambah Field
              </button>
            </div>
          </form>
        </ModalWrapper>
      )}

      {activeReviewField && (
        <ModalWrapper
          title="Tinjau Field"
          onClose={() => setActiveReviewField(null)}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4">
            <div className="space-y-4 rounded-xl border border-slate-100 bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{activeReviewField.name}</h4>
                  <p className="text-[11px] text-slate-400">
                    Field dalam grup {activeReviewField.group}
                  </p>
                </div>
                <div className="flex rounded-lg bg-slate-100 p-1">
                  {['Lihat', 'Edit'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setReviewTab(tab)}
                      className={`rounded-md px-3.5 py-1 text-xs font-bold transition ${
                        reviewTab === tab ? 'shadow-2xs bg-white text-slate-800' : 'text-slate-500'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {reviewTab === 'Lihat' ? (
                <div className="space-y-3 pt-2 text-xs">
                  {[
                    ['Nama Field', activeReviewField.name],
                    ['Tipe Data', typeLabel(activeReviewField.type)],
                    ['Deskripsi', activeReviewField.description || '-'],
                    [
                      'Wajib Diisi',
                      activeRulesForView.length > 0
                        ? 'Tergantung aturan kondisional'
                        : activeReviewField.required
                          ? 'Ya'
                          : 'Tidak (Opsional)',
                    ],
                    ['Tampil di Form', activeReviewField.visible ? 'Ya' : 'Tidak'],
                    ...(isFileType(activeReviewField.type)
                      ? [['Ukuran Maks. File', activeReviewField.maxFileSize || '5 MB']]
                      : []),
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex justify-between gap-4 border-b border-slate-100 pb-2.5"
                    >
                      <span className="shrink-0 font-medium text-slate-400">{label}</span>
                      <span className="max-w-[360px] text-right font-bold text-slate-800">
                        {value}
                      </span>
                    </div>
                  ))}

                  {activeRulesForView.length > 0 && (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-amber-200/90 bg-[#FDF8EC] p-4">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#92400E]">
                        <Info size={14} className="shrink-0 text-[#B45309]" />
                        <span>Aturan Kondisional Aktif</span>
                      </div>
                      <div className="space-y-2 pt-0.5">
                        {activeRulesForView.map((rule, idx) => (
                          <div
                            key={idx}
                            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-600"
                          >
                            <span>Jika Program Studi</span>
                            <span className="font-semibold text-slate-700">
                              {rule.operator || '='}
                            </span>
                            <span className="font-bold text-slate-800">
                              {prodiFullName(rule.prodiId)}
                            </span>
                            <span>→ jadikan</span>
                            <span className="font-bold text-slate-800">
                              {rule.action || 'Wajib'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4 pt-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Nama Field</label>
                    <input
                      type="text"
                      value={activeReviewField.name}
                      onChange={(e) =>
                        setActiveReviewField({ ...activeReviewField, name: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Deskripsi / Petunjuk Pengisian
                    </label>
                    <textarea
                      value={activeReviewField.description}
                      onChange={(e) =>
                        setActiveReviewField({ ...activeReviewField, description: e.target.value })
                      }
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 p-3.5 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">Tipe Data</label>
                    <div className="relative">
                      <select
                        value={activeReviewField.type}
                        onChange={(e) =>
                          setActiveReviewField({ ...activeReviewField, type: e.target.value })
                        }
                        className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-8 text-xs outline-none focus:border-blue-500"
                      >
                        {typeOptions(
                          activeReviewField.group === GROUPS.DOKUMEN ? 'dokumen' : 'identitas'
                        ).map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={14}
                        className="pointer-events-none absolute right-3 top-3.5 text-slate-400"
                      />
                    </div>
                  </div>
                  {isFileType(activeReviewField.type) && (
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Ukuran Maksimal File
                      </label>
                      <div className="relative">
                        <select
                          value={activeReviewField.maxFileSize}
                          onChange={(e) =>
                            setActiveReviewField({
                              ...activeReviewField,
                              maxFileSize: e.target.value,
                            })
                          }
                          className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-8 text-xs outline-none focus:border-blue-500"
                        >
                          <option value="2 MB">2 MB</option>
                          <option value="5 MB">5 MB</option>
                          <option value="10 MB">10 MB</option>
                        </select>
                        <ChevronDown
                          size={14}
                          className="pointer-events-none absolute right-3 top-3.5 text-slate-400"
                        />
                      </div>
                      <p className="mt-1 text-[10px] text-slate-400">
                        Berlaku langsung untuk tipe data unggah file
                      </p>
                    </div>
                  )}
                  <div className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3.5">
                    <div>
                      <span className="block text-xs font-bold text-slate-800">
                        Wajib Diisi (Default)
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Berlaku jika tidak ada aturan kondisional yang menimpanya
                      </span>
                    </div>
                    <ToggleSwitch
                      checked={activeReviewField.required}
                      onChange={(val) =>
                        setActiveReviewField({ ...activeReviewField, required: val })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200/80 p-3.5">
                    <div>
                      <span className="block text-xs font-bold text-slate-800">
                        Tampilkan di Form
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Nonaktifkan untuk menyembunyikan tanpa menghapus field
                      </span>
                    </div>
                    <ToggleSwitch
                      checked={activeReviewField.visible}
                      onChange={(val) =>
                        setActiveReviewField({ ...activeReviewField, visible: val })
                      }
                    />
                  </div>

                  <ConditionalRulesEditor
                    rules={activeReviewField.conditionalRules || []}
                    prodiList={displayProdiList}
                    onChange={(nextRules) =>
                      setActiveReviewField({ ...activeReviewField, conditionalRules: nextRules })
                    }
                  />
                </div>
              )}
            </div>

            <div className="space-y-4 rounded-xl border border-slate-100 bg-white p-5">
              <div>
                <h5 className="text-xs font-bold text-rose-700">Zona Berbahaya</h5>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                  Menghapus field akan menyembunyikannya dari form baru. Data yang sudah disubmit
                  mahasiswa sebelumnya tidak akan terhapus.
                </p>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmField(activeReviewField)}
                  className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50"
                >
                  <Ban size={14} /> Hapus Field Ini
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveReviewField(null)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveFieldEdit}
                    className="shadow-2xs flex items-center gap-1.5 rounded-xl bg-[#0B3A68] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#072F57] disabled:opacity-60"
                  >
                    {saving && <Loader2 size={13} className="animate-spin" />} Simpan Perubahan
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalWrapper>
      )}

      {deleteConfirmField && (
        <ModalWrapper title="" onClose={() => setDeleteConfirmField(null)} maxWidth="max-w-md">
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <AlertTriangle size={24} />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-900">
                Hapus &quot;{deleteConfirmField.name}&quot;?
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Field ini akan hilang dari form pengajuan untuk pendaftar baru. Tindakan ini tidak
                memengaruhi data yang sudah disubmit mahasiswa sebelumnya.
              </p>
            </div>
            <div className="flex justify-center gap-2.5 pt-2">
              <button
                onClick={() => setDeleteConfirmField(null)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                disabled={saving}
                onClick={handleExecuteDelete}
                className="shadow-2xs rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                Ya, Hapus Field
              </button>
            </div>
          </div>
        </ModalWrapper>
      )}
    </div>
  )
}