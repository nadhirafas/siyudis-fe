import { Component, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FileText,
  X,
  Check,
  Upload,
  ArrowLeft,
  ChevronRight,
  File,
  AlertCircle,
  FileCheck,
  Loader2,
  UserRound,
  ChevronDown,
  LogOut
} from 'lucide-react'

import Sidebar from '../../components/Sidebar'
import { getUser, clearUser, logout } from '../../services/auth'
import { errorMessage } from '../../services/api'
import { normalizeProdi } from '../../services/normalize'

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8001/api').replace(/\/+$/, '')
const MAX_TEMPLATE_FILE_BYTES = 10 * 1024 * 1024
const TEMPLATE_META_STORAGE_KEY = 'siyudis_ba_template_meta_v1'
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const BA_TEMPLATE_ENDPOINTS = {
  show: (prodiId) => `/admin/program-studi/${prodiId}/berita-acara-template`,
  update: (prodiId) => `/admin/program-studi/${prodiId}/berita-acara-template`,
  preview: (prodiId) => `/admin/program-studi/${prodiId}/berita-acara-template/preview`
}

const FALLBACK_PLACEHOLDERS = [
  'prodi',
  'periode',
  'nomor_surat',
  'tanggal_surat',
  'tabel_mahasiswa',
  'ttd_kaprodi',
  'ttd_manit',
  'ttd_kadep',
  'nama_kaprodi',
  'nama_manit',
  'nama_kadep'
]

const PLACEHOLDER_INFO = {
  prodi: { label: 'Nama Program Studi', source: 'sistem', sample: 'Teknologi Rekayasa Perangkat Lunak' },
  periode: { label: 'Periode Yudisium', source: 'manual', sample: 'Genap 2025/2026' },
  nomor_surat: { label: 'Nomor Surat', source: 'manual', sample: 'BA/001/DTEDI/2026' },
  tanggal_surat: { label: 'Tanggal Surat', source: 'manual', sample: '15 Oktober 2026' },
  tabel_mahasiswa: {
    label: 'Tabel Mahasiswa (identitas + data penilaian)',
    source: 'sistem',
    sample:
      '<table border="1" cellpadding="4" style="border-collapse:collapse;width:100%"><tr><th>No</th><th>Nama</th><th>NIM</th><th>IPK</th></tr><tr><td>1</td><td>Contoh Mahasiswa</td><td>22/000000/SV/00000</td><td>3,75</td></tr></table>'
  },
  ttd_kaprodi: { label: 'Tanda Tangan Kaprodi', source: 'ttd', sample: '[TTD]' },
  ttd_manit: { label: 'Tanda Tangan Manit (Ketua Rapat Pleno)', source: 'ttd', sample: '[TTD]' },
  ttd_kadep: { label: 'Tanda Tangan Kadep', source: 'ttd', sample: '[TTD]' },
  nama_kaprodi: { label: 'Nama Kaprodi', source: 'ttd', sample: 'Nama Kaprodi' },
  nama_manit: { label: 'Nama Manit', source: 'ttd', sample: 'Nama Manit' },
  nama_kadep: { label: 'Nama Kadep', source: 'ttd', sample: 'Nama Kadep' }
}

const SOURCE_GROUPS = [
  { key: 'sistem', title: 'Diisi Otomatis dari Data Sistem', dot: 'bg-blue-600' },
  { key: 'manual', title: 'Diisi dari Metadata Berita Acara (Staf Akademik)', dot: 'bg-slate-400' },
  { key: 'ttd', title: 'Tanda Tangan & Nama Pejabat (E-Signature)', dot: 'bg-amber-500' }
]

const SAMPLE_TEMPLATE = `<div style="font-family: 'Times New Roman', Times, serif; color: #000000; font-size: 12pt; line-height: 1.5; max-width: 794px; margin: 0 auto; padding: 24px 36px; background-color: #ffffff;">
  <table style="width: 100%; border-collapse: collapse; border-bottom: 3px double #000000; margin-bottom: 20px; padding-bottom: 8px;">
    <tr>
      <td style="width: 86px; vertical-align: middle; text-align: center; padding-bottom: 10px;">
        <div style="width: 72px; height: 72px; border: 1px solid #94a3b8; border-radius: 50%; margin: 0 auto; line-height: 72px; font-size: 9pt; color: #475569; text-align: center;">
          LOGO UGM
        </div>
      </td>
      <td style="vertical-align: middle; text-align: center; padding-bottom: 10px;">
        <div style="font-size: 12pt; font-weight: bold; letter-spacing: 0.4px;">UNIVERSITAS GADJAH MADA</div>
        <div style="font-size: 12pt; font-weight: bold; letter-spacing: 0.4px;">SEKOLAH VOKASI</div>
        <div style="font-size: 11pt; font-weight: bold;">DEPARTEMEN TEKNIK ELEKTRO DAN INFORMATIKA</div>
        <div style="font-size: 9pt; line-height: 1.35; margin-top: 2px;">
          Gedung Sekip Unit III, Bulaksumur, Yogyakarta 55281<br>
          Telp./Fax. (0274) 561111 &bull; Laman: https://tedi.sv.ugm.ac.id &bull; Surel: tedi.sv@ugm.ac.id
        </div>
      </td>
    </tr>
  </table>

  <div style="text-align: center; margin-bottom: 18px;">
    <div style="font-size: 13pt; font-weight: bold; text-decoration: underline; letter-spacing: 0.5px;">
      BERITA ACARA YUDISIUM
    </div>
    <div style="font-size: 11pt; margin-top: 4px;">
      Program Studi {{prodi}} &mdash; Periode {{periode}}
    </div>
    <div style="font-size: 11pt; margin-top: 2px;">
      Nomor: {{nomor_surat}}
    </div>
  </div>

  <p style="text-align: justify; margin: 0 0 12px 0;">
    Pada hari ini, tanggal <strong>{{tanggal_surat}}</strong>, bertempat di Departemen Teknik Elektro dan Informatika, Sekolah Vokasi, Universitas Gadjah Mada, telah dilaksanakan Rapat Pleno Yudisium bagi mahasiswa Program Studi <strong>{{prodi}}</strong> Periode <strong>{{periode}}</strong>.
  </p>

  <div style="margin: 14px 0 18px 0;">
    {{tabel_mahasiswa}}
  </div>

  <table style="width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 11pt;">
    <tr>
      <td colspan="3" style="text-align: right; padding-bottom: 14px;">
        Yogyakarta, {{tanggal_surat}}
      </td>
    </tr>
    <tr>
      <td style="width: 33.3%; text-align: center; vertical-align: top; padding: 0 6px;">
        <div>Mengetahui,</div>
        <div style="font-weight: bold;">Ketua Departemen</div>
        <div style="height: 76px; line-height: 76px; margin: 4px 0;">{{ttd_kadep}}</div>
        <div style="font-weight: bold; text-decoration: underline;">{{nama_kadep}}</div>
      </td>
      <td style="width: 33.3%; text-align: center; vertical-align: top; padding: 0 6px;">
        <div>Menyetujui,</div>
        <div style="font-weight: bold;">Ketua Rapat Pleno (Manit)</div>
        <div style="height: 76px; line-height: 76px; margin: 4px 0;">{{ttd_manit}}</div>
        <div style="font-weight: bold; text-decoration: underline;">{{nama_manit}}</div>
      </td>
      <td style="width: 33.3%; text-align: center; vertical-align: top; padding: 0 6px;">
        <div>Mengajukan,</div>
        <div style="font-weight: bold;">Ketua Program Studi</div>
        <div style="height: 76px; line-height: 76px; margin: 4px 0;">{{ttd_kaprodi}}</div>
        <div style="font-weight: bold; text-decoration: underline;">{{nama_kaprodi}}</div>
      </td>
    </tr>
  </table>
</div>`

function readTemplateMetaMap() {
  try {
    const raw = localStorage.getItem(TEMPLATE_META_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeTemplateMeta(prodiId, meta) {
  try {
    const map = readTemplateMetaMap()
    const key = String(prodiId)
    if (!meta) {
      delete map[key]
    } else {
      map[key] = { ...map[key], ...meta }
    }
    localStorage.setItem(TEMPLATE_META_STORAGE_KEY, JSON.stringify(map))
  } catch {
  }
}

function extractFirstString(sources, keys) {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue
    for (const key of keys) {
      const val = src[key]
      if (typeof val === 'string' && val.trim()) return val.trim()
    }
  }
  return null
}

function getAuthToken() {
  const u = getUser()
  const directCandidates = [
    u?.token,
    u?.access_token,
    u?.api_token,
    u?.data?.token,
    u?.data?.access_token,
    sessionStorage.getItem('siyudis_token'),
    localStorage.getItem('siyudis_token'),
    sessionStorage.getItem('token'),
    sessionStorage.getItem('auth_token'),
    sessionStorage.getItem('access_token'),
    localStorage.getItem('token'),
    localStorage.getItem('auth_token'),
    localStorage.getItem('access_token'),
    localStorage.getItem('api_token')
  ]

  for (const raw of directCandidates) {
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim().replace(/^Bearer\s+/i, '')
    }
  }

  for (const store of [sessionStorage, localStorage]) {
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i) || ''
      const raw = store.getItem(k) || ''
      if (!raw) continue
      try {
        const parsed = JSON.parse(raw)
        const nested = parsed?.token || parsed?.access_token || parsed?.data?.token
        if (typeof nested === 'string' && nested.trim()) {
          return nested.trim().replace(/^Bearer\s+/i, '')
        }
      } catch {
        if (k.toLowerCase().includes('token') && raw.trim()) {
          return raw.trim().replace(/^Bearer\s+/i, '')
        }
      }
    }
  }

  return ''
}

async function apiRequest(method, path, body = null) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  const token = getAuthToken()
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== null) headers['Content-Type'] = 'application/json'

  const res = await fetch(`${API_BASE}${cleanPath}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.message || `HTTP ${res.status}`)
    err.response = { status: res.status, data }
    throw err
  }
  return { data }
}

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
          <p className="text-sm font-bold">Terjadi kesalahan saat menampilkan halaman template.</p>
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
      className={`flex shrink-0 items-center justify-center rounded-full bg-[#0E8388] font-bold text-white ${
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

const stripBraces = (p) => String(p).replace(/[{}\s]/g, '').toLowerCase()

function formatDisplayProdiName(rawName) {
  return String(rawName || '')
    .replace(/\s*\([A-Z]{2,6}\)\s*$/i, '')
    .trim()
}

function formatShortDateId(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

function slugifyProdi(name) {
  const cleaned = formatDisplayProdiName(name)
    .toLowerCase()
    .replace(/^teknologi rekayasa\s+/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'prodi'
}

function isDocxFile(file) {
  if (!file) return false
  const name = String(file.name || '').toLowerCase().trim()
  const mime = String(file.type || '').toLowerCase().trim()
  return name.endsWith('.docx') && (mime === '' || mime === DOCX_MIME || mime === 'application/octet-stream')
}

function hasBinaryControlChars(content) {
  return /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/.test(String(content || ''))
}

function renderPreviewLocal(html, allowed) {
  return allowed.reduce(
    (out, name) => out.split(`{{${name}}}`).join(PLACEHOLDER_INFO[name]?.sample ?? `[${name}]`),
    html
  )
}

function resolveProdiList(rawList) {
  const arr = Array.isArray(rawList) ? rawList : Array.isArray(rawList?.data) ? rawList.data : []
  return arr.map(normalizeProdi).filter((p) => p && (p.id || p.nama))
}

async function fetchProgramStudiList() {
  let lastErr = null
  for (const endpoint of ['/program-studi', '/super-admin/program-studi', '/admin/program-studi']) {
    try {
      const res = await apiRequest('GET', endpoint)
      const list = resolveProdiList(res?.data)
      if (list.length > 0) return { list, error: '' }
    } catch (err) {
      lastErr = err
    }
  }
  return {
    list: [],
    error: lastErr ? errorMessage(lastErr, 'Gagal memuat program studi') : 'Daftar program studi tidak ditemukan dari server.'
  }
}

function TemplateBeritaAcaraContent() {
  const navigate = useNavigate()
  const currentUser = getUser()
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef(null)
  const toastTimerRef = useRef(null)
  const textareaRef = useRef(null)

  const displayName = currentUser?.nama || currentUser?.name || 'Ningrum'

  useEffect(() => {
    const onDocClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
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

  const [viewMode, setViewMode] = useState('list')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const [prodiTemplates, setProdiTemplates] = useState([])
  const [selectedId, setSelectedId] = useState(null)

  const [editItem, setEditItem] = useState(null)
  const [modalMode, setModalMode] = useState('upload')
  const [draft, setDraft] = useState('')
  const [uploadedFileName, setUploadedFileName] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [editTab, setEditTab] = useState('Kode')
  const [previewHtml, setPreviewHtml] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [formError, setFormError] = useState('')

  const showToast = (type, text) => {
    setToast({ type, text })
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 5000)
  }

  const loadAll = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const { list: prodis, error: prodiErr } = await fetchProgramStudiList()
      if (prodis.length === 0) {
        setProdiTemplates([])
        setLoadError(prodiErr)
        return
      }

      const savedMetaMap = readTemplateMetaMap()
      const items = await Promise.all(
        prodis.map(async (prodi) => {
          try {
            const res = await apiRequest('GET', BA_TEMPLATE_ENDPOINTS.show(prodi.id))
            const root = res?.data ?? {}
            const payload = root?.data ?? root ?? {}
            const nestedTemplateObj =
              payload?.template && typeof payload.template === 'object' ? payload.template : null
            const sources = [
              payload,
              nestedTemplateObj,
              payload?.template_meta,
              payload?.meta,
              payload?.pivot,
              root,
              root?.meta
            ]

            const allowedRaw = payload?.allowed_placeholders ?? root?.allowed_placeholders ?? FALLBACK_PLACEHOLDERS
            const allowed =
              Array.isArray(allowedRaw) && allowedRaw.length > 0
                ? allowedRaw.map(stripBraces).filter(Boolean)
                : FALLBACK_PLACEHOLDERS

            const rawTemplate =
              typeof payload?.template === 'string'
                ? payload.template
                : typeof payload?.berita_acara_template === 'string'
                  ? payload.berita_acara_template
                  : typeof nestedTemplateObj?.content === 'string'
                    ? nestedTemplateObj.content
                    : null

            const serverFileName = extractFirstString(sources, [
              'file_name',
              'nama_file',
              'template_file_name',
              'original_name',
              'filename'
            ])
            const serverUpdatedAt = extractFirstString(sources, [
              'updated_at',
              'diunggah_pada',
              'uploaded_at',
              'template_updated_at',
              'last_uploaded_at',
              'tanggal_update',
              'created_at'
            ])

            const savedMeta = savedMetaMap[String(prodi.id)] || {}
            const hasActiveTemplate = Boolean(rawTemplate && rawTemplate.trim())

            if (hasActiveTemplate && (serverFileName || serverUpdatedAt)) {
              writeTemplateMeta(prodi.id, {
                fileName: serverFileName || savedMeta.fileName || null,
                updatedAt: serverUpdatedAt || savedMeta.updatedAt || null
              })
            } else if (!hasActiveTemplate) {
              writeTemplateMeta(prodi.id, null)
            }

            return {
              prodi,
              template: rawTemplate,
              fileName: hasActiveTemplate ? serverFileName || savedMeta.fileName || null : null,
              updatedAt: hasActiveTemplate ? serverUpdatedAt || savedMeta.updatedAt || null : null,
              statusTemplate: payload?.status_template ?? null,
              versi: payload?.versi ?? null,
              allowed,
              error: ''
            }
          } catch (err) {
            const status = err?.response?.status
            if (status === 404) {
              writeTemplateMeta(prodi.id, null)
              return {
                prodi,
                template: null,
                fileName: null,
                updatedAt: null,
                statusTemplate: null,
                versi: null,
                allowed: FALLBACK_PLACEHOLDERS,
                error: ''
              }
            }
            return {
              prodi,
              template: null,
              fileName: null,
              updatedAt: null,
              statusTemplate: null,
              versi: null,
              allowed: FALLBACK_PLACEHOLDERS,
              error: errorMessage(err, 'Gagal memuat template prodi')
            }
          }
        })
      )

      setProdiTemplates(items)
    } catch (err) {
      setProdiTemplates([])
      setLoadError(errorMessage(err, 'Gagal memuat daftar program studi'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const selectedItem = useMemo(
    () => prodiTemplates.find((i) => i.prodi.id === selectedId) || null,
    [prodiTemplates, selectedId]
  )

  const hasTemplate = (item) => Boolean(item.template && String(item.template).trim())

  const usedPlaceholders = useMemo(() => {
    if (!selectedItem?.template) return new Set()
    return new Set(
      [...String(selectedItem.template).matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => m[1].toLowerCase())
    )
  }, [selectedItem])

  useEffect(() => {
    if (!editItem || (modalMode === 'editor' && editTab !== 'Pratinjau')) return
    let active = true

    const fetchServerPreview = async () => {
      setPreviewLoading(true)
      try {
        const res = await apiRequest(
          'POST',
          BA_TEMPLATE_ENDPOINTS.preview(editItem.prodi.id),
          { template: draft }
        )
        const serverHtml = res?.data?.html ?? res?.data?.data?.html
        if (active) {
          setPreviewHtml(
            typeof serverHtml === 'string' && serverHtml.trim()
              ? serverHtml
              : renderPreviewLocal(draft, editItem.allowed)
          )
        }
      } catch {
        if (active) setPreviewHtml(renderPreviewLocal(draft, editItem.allowed))
      } finally {
        if (active) setPreviewLoading(false)
      }
    }

    fetchServerPreview()
    return () => {
      active = false
    }
  }, [editItem, modalMode, editTab, draft])

  const openModal = (item, mode = 'upload', initialTab = 'Kode') => {
    setEditItem(item)
    setModalMode(mode)
    const initialDraft = item.template || SAMPLE_TEMPLATE
    setDraft(initialDraft)
    setUploadedFileName(item.fileName || '')
    setIsDragging(false)
    setPreviewHtml(renderPreviewLocal(initialDraft, item.allowed))
    setEditTab(initialTab)
    setFormError('')
  }

  const closeModal = () => {
    setEditItem(null)
    setModalMode('upload')
    setDraft('')
    setUploadedFileName('')
    setIsDragging(false)
    setPreviewHtml('')
    setFormError('')
  }

  const insertPlaceholder = (name) => {
    const token = `{{${stripBraces(name)}}}`
    const el = textareaRef.current
    if (!el) return setDraft((d) => d + token)
    const start = el.selectionStart ?? draft.length
    const end = el.selectionEnd ?? draft.length
    setDraft(draft.slice(0, start) + token + draft.slice(end))
    requestAnimationFrame(() => {
      el.focus()
      el.selectionStart = el.selectionEnd = start + token.length
    })
  }

  const processUploadedFile = (file) => {
    if (!file) return
    if (!isDocxFile(file)) {
      const msg = `File "${file.name}" ditolak. Hanya file berekstensi .docx yang diizinkan.`
      setFormError(msg)
      showToast('error', msg)
      return
    }
    if (file.size > MAX_TEMPLATE_FILE_BYTES) {
      const msg = `Ukuran file "${file.name}" melebihi batas maksimal 10 MB.`
      setFormError(msg)
      showToast('error', msg)
      return
    }

    setUploadedFileName(file.name)
    setFormError('')
  }

  const handleFileLoad = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    processUploadedFile(file)
  }

  const validateDraft = (allowed) => {
    if (!draft.trim()) return 'Template tidak boleh kosong.'
    if (hasBinaryControlChars(draft)) return 'Template mengandung karakter biner/tidak valid dan tidak dapat disimpan.'
    if (/<script/i.test(draft)) return 'Template tidak boleh mengandung tag <script>.'
    const unknown = [...draft.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)]
      .map((m) => m[1].toLowerCase())
      .filter((name) => !allowed.includes(name))
    if (unknown.length) {
      return `Placeholder tidak dikenali: ${[...new Set(unknown)].map((n) => `{{${n}}}`).join(', ')}`
    }
    return ''
  }

  const handleSave = async () => {
    if (!editItem) return
    const problem = validateDraft(editItem.allowed)
    if (problem) return setFormError(problem)

    setSaving(true)
    setFormError('')
    try {
      const targetFileName =
        uploadedFileName || editItem.fileName || `ba-template-${slugifyProdi(editItem.prodi.nama)}.docx`
      const uploadedAtIso = new Date().toISOString()

      const res = await apiRequest(
        'PUT',
        BA_TEMPLATE_ENDPOINTS.update(editItem.prodi.id),
        { template: draft, file_name: targetFileName }
      )

      const resRoot = res?.data ?? {}
      const resPayload = resRoot?.data ?? resRoot ?? {}
      const nestedResTemplate =
        resPayload?.template && typeof resPayload.template === 'object' ? resPayload.template : null
      const resSources = [resPayload, nestedResTemplate, resPayload?.template_meta, resPayload?.meta, resRoot]

      const serverFileName = extractFirstString(resSources, [
        'file_name',
        'nama_file',
        'template_file_name',
        'original_name',
        'filename'
      ])
      const serverUpdatedAt = extractFirstString(resSources, [
        'updated_at',
        'diunggah_pada',
        'uploaded_at',
        'tanggal_update',
        'created_at'
      ])

      writeTemplateMeta(editItem.prodi.id, {
        fileName: serverFileName || targetFileName,
        updatedAt: serverUpdatedAt || uploadedAtIso
      })

      await loadAll()
      closeModal()
      showToast('success', `Template Berita Acara ${formatDisplayProdiName(editItem.prodi.nama)} berhasil disimpan.`)
    } catch (err) {
      setFormError(errorMessage(err, 'Gagal menyimpan template'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F0F4F8] font-sans text-slate-800">
      <Sidebar admin />

      <div className="min-h-screen lg:pl-[295px]">
        <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-[#E2E8F0] bg-white pl-14 pr-4 lg:pl-8 lg:pr-8">
          <div>
            <h1 className="text-[20px] font-bold text-[#0F172A]">Template Berita Acara</h1>
            <p className="text-[10.5px] text-[#64748B]">Sistem Informasi Yudisium Terpadu DTEDI SV UGM</p>
          </div>
          <div ref={profileRef} className="relative shrink-0">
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

        <main className="space-y-5 p-6">
          {toast && (
            <div
              className={`flex items-center justify-between rounded-xl border px-5 py-3.5 text-xs font-medium shadow-sm ${
                toast.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <div className="flex items-center gap-2">
                {toast.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
                <span>{toast.text}</span>
              </div>
              <button type="button" onClick={() => setToast(null)} aria-label="Tutup notifikasi">
                <X size={14} />
              </button>
            </div>
          )}

          {loadError && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              <span>{loadError}</span>
              <button type="button" onClick={loadAll} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-bold">
                Coba lagi
              </button>
            </div>
          )}

          {viewMode === 'list' && (
            <>
              <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">Template Berita Acara</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Atur format dokumen, variabel dinamis, dan struktur pengesahan berita acara kelulusan yudisium.
                </p>
              </div>

              <div className="space-y-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Template per Program Studi</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    Setiap prodi memiliki format Berita Acara tersendiri. Kolom di template diisi otomatis dari data identitas mahasiswa, data penilaian staf akademik, serta nomor surat/tanggal/periode yang diisi manual saat generate.
                  </p>
                </div>

                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                    <Loader2 size={16} className="animate-spin" /> Memuat template...
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {prodiTemplates.map((item) => {
                      const active = hasTemplate(item)
                      const prodiTitle = formatDisplayProdiName(item.prodi.nama)
                      const updatedLabel = formatShortDateId(item.updatedAt)
                      const resolvedFileName = item.fileName || `ba-template-${slugifyProdi(item.prodi.nama)}.docx`
                      const metaText = updatedLabel ? `${resolvedFileName} · diunggah ${updatedLabel}` : resolvedFileName

                      return (
                        <div
                          key={item.prodi.id}
                          className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                                <FileText size={16} />
                              </div>
                              <span
                                className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                                  item.error
                                    ? 'bg-rose-50 text-rose-700'
                                    : active
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {item.error ? 'Gagal Memuat' : active ? 'Template Aktif' : 'Belum Diunggah'}
                              </span>
                            </div>

                            <div>
                              <h4 className="text-sm font-bold text-slate-900">{prodiTitle}</h4>
                              {item.error ? (
                                <p className="mt-2 text-[11px] font-medium text-rose-600">{item.error}</p>
                              ) : active ? (
                                <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-slate-400">
                                  <FileText size={12} className="shrink-0 text-slate-400" />
                                  <span className="truncate">{metaText}</span>
                                </p>
                              ) : (
                                <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                                  <AlertCircle size={13} className="shrink-0" />
                                  <span>Staf akademik belum bisa generate Berita Acara untuk prodi ini</span>
                                </div>
                              )}
                            </div>

                            <div className="flex h-28 w-full items-center justify-center rounded-xl border border-slate-100 bg-[#F8FAFC]">
                              {active ? <File size={34} className="text-slate-300" /> : <FileCheck size={34} className="text-slate-300" />}
                            </div>
                          </div>

                          <div className="space-y-3 pt-2">
                            {active && !item.error && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedId(item.prodi.id)
                                  setViewMode('mapping')
                                }}
                                className="flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-slate-900"
                              >
                                <ChevronRight size={15} /> Lihat Pemetaan Kolom ({item.allowed.length})
                              </button>
                            )}
                            <div className={active && !item.error ? 'grid grid-cols-2 gap-2.5' : ''}>
                              {active && !item.error && (
                                <button
                                  type="button"
                                  onClick={() => openModal(item, 'editor', 'Pratinjau')}
                                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                                >
                                  Lihat Template
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={Boolean(item.error)}
                                onClick={() => openModal(item, active ? 'editor' : 'upload', 'Kode')}
                                className="w-full rounded-xl bg-[#0B3A68] py-2.5 text-xs font-bold text-white transition hover:bg-[#072F57] disabled:opacity-50"
                              >
                                {active ? 'Ganti File' : 'Unggah Template'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {viewMode === 'mapping' && selectedItem && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft size={16} /> Kembali ke Template Berita Acara
              </button>

              <div className="space-y-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Pemetaan Kolom Template</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Placeholder yang diizinkan backend, dan apakah sudah dipakai di template prodi ini.
                  </p>
                  <span className="mt-3 inline-block rounded-lg bg-[#0B3A68] px-3.5 py-1.5 text-xs font-bold text-white">
                    {formatDisplayProdiName(selectedItem.prodi.nama)}
                  </span>
                </div>

                {SOURCE_GROUPS.map((group) => {
                  const names = selectedItem.allowed.filter((n) => (PLACEHOLDER_INFO[n]?.source || 'sistem') === group.key)
                  if (names.length === 0) return null
                  return (
                    <div key={group.key} className="space-y-3 pt-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${group.dot}`} />
                          {group.title}
                        </span>
                        <span className="font-normal text-slate-400">{names.length} placeholder</span>
                      </div>
                      <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
                        {names.map((name) => {
                          const used = usedPlaceholders.has(name)
                          return (
                            <div key={name} className="grid grid-cols-12 items-center gap-4 bg-white p-3.5 text-xs">
                              <div className="col-span-5 flex items-center">
                                <span className="inline-block rounded-md bg-slate-100 px-3 py-1 font-mono text-[11px] text-slate-600">
                                  {`{{${name}}}`}
                                </span>
                              </div>
                              <div className="col-span-4 text-left">
                                <p className="font-semibold text-slate-800">{PLACEHOLDER_INFO[name]?.label || name}</p>
                              </div>
                              <div className="col-span-3 text-right">
                                {used ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                                    <Check size={14} /> Terpakai
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-medium text-slate-400">Belum dipakai</span>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}

                <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-5">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal(selectedItem, 'editor', 'Kode')}
                    className="rounded-xl bg-[#0B3A68] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#072F57]"
                  >
                    Edit Template
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {editItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]">
          <div
            className={`max-h-[92vh] w-full space-y-4 overflow-y-auto rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl ${
              modalMode === 'upload' ? 'max-w-lg' : 'max-w-3xl'
            }`}
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {modalMode === 'upload' ? 'Unggah Template Berita Acara' : 'Edit & Pratinjau Template'}
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {modalMode === 'upload'
                    ? 'Template akan digunakan untuk generate Berita Acara mahasiswa dari prodi ini. Format DOCX, maksimal 10 MB.'
                    : formatDisplayProdiName(editItem.prodi.nama)}
                </p>
              </div>
              <button type="button" onClick={closeModal} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>

            {modalMode === 'upload' ? (
              <>
                <label
                  onDragOver={(e) => {
                    e.preventDefault()
                    setIsDragging(true)
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setIsDragging(false)
                    processUploadedFile(e.dataTransfer.files?.[0])
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed px-4 py-7 text-center transition ${
                    isDragging ? 'border-[#0B3A68] bg-blue-50/60' : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#0B3A68]'
                  }`}
                >
                  <Upload size={22} className="text-[#0B3A68]" />
                  <p className="text-xs font-bold text-slate-800">
                    {uploadedFileName ? `File terpilih: ${uploadedFileName}` : 'Seret file ke sini atau klik untuk memilih'}
                  </p>
                  <p className="text-[11px] text-slate-400">DOCX (.docx), maksimal 10 MB</p>
                  <input type="file" accept=".docx" className="hidden" onChange={handleFileLoad} />
                </label>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-800">Program Studi</label>
                  <input
                    type="text"
                    readOnly
                    value={formatDisplayProdiName(editItem.prodi.nama)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 outline-none"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Atau buka editor HTML untuk menyusun placeholder.</span>
                  <button type="button" onClick={() => setModalMode('editor')} className="font-bold text-[#0B3A68] hover:underline">
                    Buka Editor HTML
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex rounded-lg bg-slate-100 p-1">
                    {['Kode', 'Pratinjau'].map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setEditTab(tab)}
                        className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                          editTab === tab ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDraft(SAMPLE_TEMPLATE)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                    >
                      Pakai Contoh
                    </button>
                    <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50">
                      <Upload size={13} /> Muat File .docx
                      <input type="file" accept=".docx" className="hidden" onChange={handleFileLoad} />
                    </label>
                  </div>
                </div>

                {editTab === 'Kode' ? (
                  <>
                    <textarea
                      ref={textareaRef}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      rows={14}
                      spellCheck={false}
                      placeholder="<div>...{{prodi}}...</div>"
                      className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 font-mono text-[11px] leading-5 outline-none focus:border-blue-500 focus:bg-white"
                    />
                    <div>
                      <p className="mb-1.5 text-[11px] font-bold text-slate-600">Sisipkan placeholder di posisi kursor:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {editItem.allowed.map((name) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => insertPlaceholder(name)}
                            title={PLACEHOLDER_INFO[name]?.label}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[10px] text-slate-600 hover:border-blue-300 hover:bg-blue-50"
                          >
                            {`{{${name}}}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : previewLoading ? (
                  <div className="flex h-[380px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-400">
                    <Loader2 size={16} className="animate-spin" /> Memuat pratinjau...
                  </div>
                ) : (
                  <iframe
                    title="Pratinjau template"
                    sandbox=""
                    srcDoc={previewHtml}
                    className="h-[380px] w-full rounded-xl border border-slate-200 bg-white"
                  />
                )}
              </>
            )}

            {formError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <p className="text-[10px] text-slate-400">
              Hanya file berekstensi .docx yang dapat dimuat, hanya placeholder dari daftar di atas yang diizinkan, dan tag &lt;script&gt; ditolak. Pratinjau memakai data contoh; hasil akhir mengikuti data berita acara sebenarnya.
            </p>

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="flex items-center gap-1.5 rounded-xl bg-[#0B3A68] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#072F57] disabled:opacity-60"
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                {modalMode === 'upload' ? 'Unggah & Aktifkan' : 'Simpan & Aktifkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function TemplateBeritaAcara() {
  return (
    <PageErrorBoundary>
      <TemplateBeritaAcaraContent />
    </PageErrorBoundary>
  )
}