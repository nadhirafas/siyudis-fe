import { Component, useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FileCode,
  X,
  Check,
  Upload,
  ArrowLeft,
  ChevronRight,
  File,
  AlertCircle,
  FileCheck,
  Loader2,
  ChevronDown,
  UserRound,
  LogOut
} from 'lucide-react'

import Sidebar from '../../components/Sidebar'
import { getUser, clearUser, logout } from '../../services/auth'
import { errorMessage } from '../../services/api'
import { normalizeProdi } from '../../services/normalize'

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8001/api').replace(/\/+$/, '')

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
    localStorage.getItem('api_token'),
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
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  if (body !== null) {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(`${API_BASE}${cleanPath}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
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
        <div className="m-6 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-800 space-y-3">
          <p className="font-bold text-sm">Terjadi kesalahan saat menampilkan halaman template.</p>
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

// ==========================================
// PROFILE AVATAR & DROPDOWN
// ==========================================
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
        large ? 'h-20 w-20 text-2xl' : 'h-9 w-9 sm:h-10 sm:w-10 text-sm'
      }`}
    >
      {initial}
    </div>
  )
}

function ProfileDropdown({ user, displayName, navigate, handleLogout, setProfileOpen }) {
  return (
    <div className="absolute right-0 top-[56px] sm:top-[65px] z-50 w-[300px] sm:w-[340px] overflow-hidden rounded-2xl border border-[#E1E7EF] bg-white shadow-[0_18px_45px_rgba(0,0,0,0.15)]">
      <div className="flex flex-col items-center px-5 pt-6 pb-5">
        <ProfileAvatar photo={user?.avatar} name={displayName} size="large" />
        <p className="mt-4 max-w-[260px] sm:max-w-[290px] truncate text-center text-[17px] sm:text-[18px] font-extrabold text-[#111827]">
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
// PLACEHOLDER & KONSTANTA
// ==========================================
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

const SAMPLE_TEMPLATE = `<div style="font-family: serif;">
  <h2 style="text-align:center">BERITA ACARA YUDISIUM</h2>
  <h3 style="text-align:center">{{prodi}} - {{periode}}</h3>
  <p>Nomor: {{nomor_surat}}</p>
  <p>Tanggal: {{tanggal_surat}}</p>
  {{tabel_mahasiswa}}
  <table width="100%">
    <tr>
      <td>Kaprodi<br>{{ttd_kaprodi}}<br>{{nama_kaprodi}}</td>
      <td>Ketua Rapat Pleno<br>{{ttd_manit}}<br>{{nama_manit}}</td>
      <td>Kepala Departemen<br>{{ttd_kadep}}<br>{{nama_kadep}}</td>
    </tr>
  </table>
</div>`

const stripBraces = (p) => String(p).replace(/[{}\s]/g, '')

function isHtmlFile(file) {
  if (!file) return false
  const name = String(file.name || '').toLowerCase().trim()
  const hasHtmlExt = name.endsWith('.html')
  const mime = String(file.type || '').toLowerCase().trim()
  const validMime = mime === '' || mime === 'text/html'
  return hasHtmlExt && validMime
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
  const arr = Array.isArray(rawList)
    ? rawList
    : Array.isArray(rawList?.data)
      ? rawList.data
      : []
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

// ==========================================
// MAIN PAGE: TEMPLATE BERITA ACARA
// ==========================================
function TemplateBeritaAcaraContent() {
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

  const textareaRef = useRef(null)

  const [viewMode, setViewMode] = useState('list')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const [prodiTemplates, setProdiTemplates] = useState([])
  const [selectedId, setSelectedId] = useState(null)

  const [editItem, setEditItem] = useState(null)
  const [draft, setDraft] = useState('')
  const [editTab, setEditTab] = useState('Kode')
  const [previewHtml, setPreviewHtml] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [formError, setFormError] = useState('')

  const showToast = (type, text) => {
    setToast({ type, text })
    setTimeout(() => setToast(null), 5000)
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

      const items = await Promise.all(
        prodis.map(async (prodi) => {
          try {
            const res = await apiRequest('GET', `/admin/program-studi/${prodi.id}/berita-acara-template`)
            const payload = res?.data?.data ?? res?.data ?? {}
            const allowedRaw = payload?.allowed_placeholders ?? FALLBACK_PLACEHOLDERS
            const allowed =
              Array.isArray(allowedRaw) && allowedRaw.length > 0
                ? allowedRaw.map(stripBraces)
                : FALLBACK_PLACEHOLDERS

            return {
              prodi,
              template: payload?.template ?? payload?.berita_acara_template ?? null,
              statusTemplate: payload?.status_template ?? null,
              versi: payload?.versi ?? payload?.berita_acara_template_versi ?? null,
              allowed,
              error: ''
            }
          } catch (err) {
            return {
              prodi,
              template: null,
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
      [...selectedItem.template.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => m[1].toLowerCase())
    )
  }, [selectedItem])

  useEffect(() => {
    if (!editItem || editTab !== 'Pratinjau') return
    let active = true

    const fetchServerPreview = async () => {
      setPreviewLoading(true)
      try {
        const res = await apiRequest(
          'POST',
          `/admin/program-studi/${editItem.prodi.id}/berita-acara-template/preview`,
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
        if (active) {
          setPreviewHtml(renderPreviewLocal(draft, editItem.allowed))
        }
      } finally {
        if (active) {
          setPreviewLoading(false)
        }
      }
    }

    fetchServerPreview()
    return () => {
      active = false
    }
  }, [editItem, editTab, draft])

  const openEditor = (item, initialTab = 'Kode') => {
    setEditItem(item)
    const initialDraft = item.template || SAMPLE_TEMPLATE
    setDraft(initialDraft)
    setPreviewHtml(renderPreviewLocal(initialDraft, item.allowed))
    setEditTab(initialTab)
    setFormError('')
  }

  const closeEditor = () => {
    setEditItem(null)
    setDraft('')
    setPreviewHtml('')
    setFormError('')
  }

  const insertPlaceholder = (name) => {
    const token = `{{${name}}}`
    const el = textareaRef.current
    if (!el) return setDraft((d) => d + token)
    const start = el.selectionStart ?? draft.length
    const end = el.selectionEnd ?? draft.length
    const next = draft.slice(0, start) + token + draft.slice(end)
    setDraft(next)
    requestAnimationFrame(() => {
      el.focus()
      el.selectionStart = el.selectionEnd = start + token.length
    })
  }

  const handleFileLoad = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!isHtmlFile(file)) {
      const msg = `File "${file.name}" ditolak. Hanya file berekstensi .html yang diizinkan.`
      setFormError(msg)
      showToast('error', msg)
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      if (hasBinaryControlChars(text)) {
        const msg = `File "${file.name}" ditolak karena mengandung isi biner atau karakter tidak valid.`
        setFormError(msg)
        showToast('error', msg)
        return
      }
      setDraft(text)
      setFormError('')
    }
    reader.onerror = () => {
      const msg = `Gagal membaca file "${file.name}".`
      setFormError(msg)
      showToast('error', msg)
    }
    reader.readAsText(file)
  }

  const validateDraft = (allowed) => {
    if (!draft.trim()) return 'Template tidak boleh kosong.'
    if (hasBinaryControlChars(draft)) {
      return 'Template mengandung karakter biner/tidak valid dan tidak dapat disimpan.'
    }
    if (/<script/i.test(draft)) {
      return 'Template tidak boleh mengandung tag <script>.'
    }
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
      await apiRequest('PUT', `/admin/program-studi/${editItem.prodi.id}/berita-acara-template`, {
        template: draft
      })
      const targetProdiNama = editItem.prodi.nama
      await loadAll()
      closeEditor()
      showToast('success', `Template Berita Acara ${targetProdiNama} berhasil disimpan.`)
    } catch (err) {
      setFormError(errorMessage(err, 'Gagal menyimpan template'))
    } finally {
      setSaving(false)
    }
  }

  const headerBar = (
    <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-[#E2E8F0] bg-white px-4 lg:px-8 pl-14 lg:pl-8">
      <div>
        <h1 className="text-[20px] font-bold text-[#0F172A]">Template Berita Acara</h1>
        <p className="text-[10.5px] text-[#64748B]">
          Sistem Informasi Yudisium Terpadu DTEDI SV UGM
        </p>
      </div>

      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setProfileOpen((open) => !open)}
          className="flex items-center gap-2.5 rounded-full p-1 sm:rounded-xl sm:px-2 sm:py-1.5 transition hover:bg-gray-50"
        >
          <ProfileAvatar photo={currentUser?.avatar} name={displayName} size="normal" />
          <p className="hidden md:block max-w-[220px] truncate text-[14px] font-bold text-gray-900">
            {displayName}
          </p>
          <ChevronDown
            size={18}
            className={`hidden md:block text-gray-500 transition ${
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

  return (
    <div className="min-h-screen bg-[#F0F4F8] font-sans text-slate-800">
      <Sidebar admin />

      <div className="min-h-screen lg:pl-[295px]">
        {headerBar}

        <main className="p-6 space-y-5">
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
              <button type="button" onClick={() => setToast(null)}>
                <X size={14} />
              </button>
            </div>
          )}

          {loadError && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={loadAll}
                className="rounded-lg bg-white px-3 py-1.5 font-bold border border-rose-200"
              >
                Coba lagi
              </button>
            </div>
          )}

          {viewMode === 'list' && (
            <>
              <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
                <h2 className="text-lg font-bold text-slate-900">Template Berita Acara</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Atur format dokumen, variabel dinamis, dan struktur pengesahan berita acara kelulusan yudisium.
                </p>
              </div>

              <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Template per Program Studi</h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Setiap prodi memiliki format Berita Acara tersendiri. Kolom di template diisi otomatis dari data identitas mahasiswa, data penilaian staf akademik, serta nomor surat/tanggal/periode yang diisi manual saat generate.
                  </p>
                </div>

                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                    <Loader2 size={16} className="animate-spin" /> Memuat template...
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {prodiTemplates.map((item) => {
                      const active = hasTemplate(item)
                      return (
                        <div
                          key={item.prodi.id}
                          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 space-y-4 hover:border-slate-300 transition"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                                <FileCode size={20} />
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
                                {item.error
                                  ? 'Gagal Memuat'
                                  : active
                                    ? `Template Aktif${item.versi ? ` (v${item.versi})` : ''}`
                                    : 'Belum Diatur'}
                              </span>
                            </div>

                            <div>
                              <h4 className="text-sm font-bold text-slate-900">{item.prodi.nama}</h4>
                              {item.error ? (
                                <p className="mt-2 text-[11px] text-rose-600 font-medium">{item.error}</p>
                              ) : active ? (
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  {item.template.length.toLocaleString('id-ID')} karakter HTML
                                  {item.statusTemplate ? ` • Status: ${item.statusTemplate}` : ''}
                                </p>
                              ) : (
                                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-700 font-medium">
                                  <AlertCircle size={14} className="shrink-0" />
                                  <span>Staf akademik belum bisa generate Berita Acara untuk prodi ini</span>
                                </div>
                              )}
                            </div>

                            <div className="flex h-28 w-full items-center justify-center rounded-xl border border-slate-100 bg-[#F8FAFC]">
                              {active ? (
                                <File size={36} className="text-slate-300" />
                              ) : (
                                <FileCheck size={36} className="text-slate-300" />
                              )}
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
                                <ChevronRight size={16} /> Lihat Pemetaan Placeholder ({item.allowed.length})
                              </button>
                            )}
                            <div className={active && !item.error ? 'grid grid-cols-2 gap-2.5' : ''}>
                              {active && !item.error && (
                                <button
                                  type="button"
                                  onClick={() => openEditor(item, 'Pratinjau')}
                                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                                >
                                  Lihat Template
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={Boolean(item.error)}
                                onClick={() => openEditor(item, 'Kode')}
                                className="w-full rounded-xl bg-[#0B3A68] py-2.5 text-xs font-bold text-white hover:bg-[#072F57] transition shadow-2xs disabled:opacity-50"
                              >
                                {active ? 'Edit Template' : 'Atur Template'}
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

              <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 space-y-6">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Pemetaan Placeholder Template</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Placeholder yang diizinkan backend, dan apakah sudah dipakai di template prodi ini.
                  </p>
                  <span className="mt-3 inline-block rounded-lg bg-[#0B3A68] px-3.5 py-1.5 text-xs font-bold text-white">
                    {selectedItem.prodi.nama}
                  </span>
                </div>

                {SOURCE_GROUPS.map((group) => {
                  const names = selectedItem.allowed.filter(
                    (n) => (PLACEHOLDER_INFO[n]?.source || 'sistem') === group.key
                  )
                  if (names.length === 0) return null
                  return (
                    <div key={group.key} className="space-y-3 pt-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${group.dot}`} />
                          {group.title}
                        </span>
                        <span className="text-slate-400 font-normal">{names.length} placeholder</span>
                      </div>
                      <div className="rounded-xl border border-slate-100 overflow-hidden divide-y divide-slate-100">
                        {names.map((name) => {
                          const used = usedPlaceholders.has(name)
                          return (
                            <div key={name} className="grid grid-cols-12 items-center p-3.5 bg-white text-xs gap-4">
                              <div className="col-span-5 flex items-center">
                                <span className="font-mono text-slate-600 bg-slate-100 px-3 py-1 rounded-md text-[11px] inline-block">
                                  {`{{${name}}}`}
                                </span>
                              </div>
                              <div className="col-span-4 text-left">
                                <p className="font-semibold text-slate-800">{PLACEHOLDER_INFO[name]?.label || name}</p>
                              </div>
                              <div className="col-span-3 text-right">
                                {used ? (
                                  <span className="text-emerald-600 font-bold inline-flex items-center gap-1 text-[11px]">
                                    <Check size={14} /> Terpakai
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-medium text-[11px]">Belum dipakai</span>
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
                    className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditor(selectedItem, 'Kode')}
                    className="rounded-xl bg-[#0B3A68] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#072F57] transition shadow-2xs"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Template Berita Acara</h3>
                <p className="text-[11px] text-slate-400">{editItem.prodi.nama}</p>
              </div>
              <button type="button" onClick={closeEditor} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex rounded-lg bg-slate-100 p-1">
                {['Kode', 'Pratinjau'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setEditTab(tab)}
                    className={`rounded-md px-3 py-1 text-xs font-bold transition ${
                      editTab === tab ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-500'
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
                  <Upload size={13} /> Muat File .html
                  <input type="file" accept=".html,text/html" className="hidden" onChange={handleFileLoad} />
                </label>
              </div>
            </div>

            {editTab === 'Kode' ? (
              <>
                <textarea
                  ref={textareaRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={16}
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
              <div className="flex h-[420px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-400">
                <Loader2 size={16} className="animate-spin" /> Memuat pratinjau...
              </div>
            ) : (
              <iframe
                title="Pratinjau template"
                sandbox=""
                srcDoc={previewHtml}
                className="h-[420px] w-full rounded-xl border border-slate-200 bg-white"
              />
            )}

            {formError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <p className="text-[10px] text-slate-400">
              Hanya file berekstensi .html yang dapat dimuat, hanya placeholder dari daftar di atas yang diizinkan, dan tag {'<script>'} ditolak. Pratinjau memakai data contoh; hasil akhir mengikuti data berita acara sebenarnya.
            </p>

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={closeEditor}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="flex items-center gap-1.5 rounded-xl bg-[#0B3A68] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#072F57] transition shadow-2xs disabled:opacity-60"
              >
                {saving && <Loader2 size={13} className="animate-spin" />} Simpan &amp; Aktifkan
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