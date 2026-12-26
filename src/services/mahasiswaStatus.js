import { formatDate, normalizeBaStatus } from './normalize'

export const FILE_TYPES = ['pdf', 'image', 'file', 'png', 'jpg', 'jpeg', 'upload', 'document']
export const isFileType = (t) => FILE_TYPES.includes(String(t || '').toLowerCase())

export const DUPLICATE_IDENTITY_PATTERN =
  /^(nama\s*lengkap|nim|nomor\s*induk\s*mahasiswa|program\s*studi|prodi)\b/i

export const isDuplicateIdentityField = (field) =>
  DUPLICATE_IDENTITY_PATTERN.test(String(field?.name ?? field?.field_name ?? '').trim())

export const isLegacyTtlField = (field) => {
  const name = String(field?.name ?? field?.field_name ?? '').trim().toLowerCase()
  return (
    name === 'tempat/tanggal lahir' ||
    name === 'tempat tanggal lahir' ||
    name === 'tempat, tanggal lahir' ||
    name === 'ttl'
  )
}

export function uploadRule(type, field = {}) {
  const t = String(type || '').toLowerCase()
  const desc = String(field?.description ?? field?.field_desc ?? '').toLowerCase()
  const name = String(field?.name ?? field?.field_name ?? '').toLowerCase()

  if (t === 'pdf') {
    const onlyPdf =
      (desc.includes('pdf') && !desc.includes('png') && !desc.includes('jpg')) ||
      name.includes('form pengajuan yudisium') ||
      name.includes('transkrip nilai sementara')
    return onlyPdf
      ? { accept: '.pdf', label: 'PDF' }
      : { accept: '.pdf,.png', label: 'PDF/PNG' }
  }
  if (t === 'image' || t === 'png' || t === 'jpg' || t === 'jpeg') {
    return { accept: '.jpg,.jpeg,.png', label: 'JPG/PNG' }
  }
  return { accept: '.pdf,.jpg,.jpeg,.png', label: 'PDF/JPG/PNG' }
}

export const isWhatsappField = (f) => /whatsapp|\bwa\b|no\.?\s*hp/i.test(f?.name || '')

export const DEFAULT_DOSEN_PEMBIMBING_OPTIONS = [
  'Dr. Ir. Budi Santoso, M.T.',
]

export function parseFieldOptions(rawOptions) {
  if (!rawOptions) return []
  if (Array.isArray(rawOptions)) {
    return rawOptions
      .map((opt) => {
        if (typeof opt === 'string' || typeof opt === 'number') {
          const s = String(opt).trim()
          return s ? { value: s, label: s } : null
        }
        if (opt && typeof opt === 'object') {
          const textCandidate =
            opt.label ?? opt.nama ?? opt.name ?? opt.title ?? opt.text ?? opt.value ?? opt.id ?? ''
          const text = String(textCandidate).trim()
          return text ? { value: text, label: text } : null
        }
        return null
      })
      .filter(Boolean)
  }
  if (typeof rawOptions === 'string') {
    const trimmed = rawOptions.trim()
    if (!trimmed) return []
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed) || (parsed && typeof parsed === 'object')) {
          return parseFieldOptions(parsed)
        }
      } catch {
      }
    }
    return trimmed
      .split(/[\n,|]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => ({ value: s, label: s }))
  }
  if (typeof rawOptions === 'object') {
    return parseFieldOptions(Object.values(rawOptions))
  }
  return []
}

export function isSelectLikeField(field) {
  const type = String(field?.type ?? field?.data_type ?? '').toLowerCase()
  const name = String(field?.name ?? field?.field_name ?? '').toLowerCase()
  return (
    ['single_option', 'select', 'dropdown', 'radio', 'option'].includes(type) ||
    /dosen\s*pembimbing|program\s*studi/i.test(name)
  )
}

export function resolveFieldOptions(field) {
  const fromApi = parseFieldOptions(field?.options)
  if (fromApi.length > 0) return fromApi

  const name = String(field?.name ?? field?.field_name ?? '').toLowerCase()
  if (/dosen\s*pembimbing/i.test(name)) {
    return DEFAULT_DOSEN_PEMBIMBING_OPTIONS.map((d) => ({ value: d, label: d }))
  }
  return []
}

export function normalizeEvent(e) {
  if (!e || typeof e !== 'object') return null
  return {
    id: e.id ?? null,
    nama: e.nama_event ?? e.nama ?? '',
    periode: e.periode ?? '',
    tglBuka: e.tgl_buka ?? null,
    tglTutup: e.tgl_tutup ?? null,
    tglYudisium: e.tgl_yudisium ?? null,
    isActive: e.is_active === undefined ? true : Boolean(e.is_active),
  }
}

export function isEventOpen(event, now = Date.now()) {
  if (!event || !event.isActive) return false
  if (event.tglBuka && new Date(event.tglBuka).getTime() > now) return false
  if (event.tglTutup && new Date(event.tglTutup).getTime() < now) return false
  return true
}

const looksLikeField = (x) =>
  Boolean(x && typeof x === 'object' && ('field_name' in x || 'data_type' in x))

export function findFieldArray(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 7) return null
  if (Array.isArray(node)) {
    if (node.length > 0 && node.every(looksLikeField)) return node
    for (const item of node) {
      const found = findFieldArray(item, depth + 1)
      if (found) return found
    }
    return null
  }
  for (const value of Object.values(node)) {
    const found = findFieldArray(value, depth + 1)
    if (found) return found
  }
  return null
}

export function findEventObject(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 7) return null
  if (!Array.isArray(node) && 'nama_event' in node) return node
  for (const value of Object.values(node)) {
    const found = findEventObject(value, depth + 1)
    if (found) return found
  }
  return null
}

export const cleanNim = (v) => (/\d/.test(String(v ?? '')) ? String(v).trim() : '')

export function parseAngkatanColumn(rawAngkatan) {
  if (!rawAngkatan) return []
  if (Array.isArray(rawAngkatan)) {
    return rawAngkatan.map((item) => String(item).trim()).filter(Boolean)
  }
  if (typeof rawAngkatan === 'string') {
    try {
      const parsed = JSON.parse(rawAngkatan)
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean)
      }
    } catch {
      return rawAngkatan
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }
  }
  if (typeof rawAngkatan === 'object') {
    return Object.keys(rawAngkatan).map((k) => k.trim()).filter(Boolean)
  }
  return []
}

function isGenericOptionalText(text) {
  const s = String(text || '').trim().toLowerCase()
  return (
    s === 'opsional' ||
    s === 'optional' ||
    s === 'wajib' ||
    s === 'required' ||
    s === 'tergantung aturan kondisional'
  )
}

function extractRawFieldBadges(f = {}) {
  const candidates = [
    f.badges,
    f.extra_badges,
    f.badge,
    f.prodi_badge,
    f.requirement_badge,
    f.note,
    f.keterangan,
  ]
  const list = []

  const pushItem = (val) => {
    if (!val) return
    if (Array.isArray(val)) {
      val.forEach(pushItem)
      return
    }
    if (typeof val === 'object') {
      const label = val.label ?? val.text ?? val.name ?? ''
      if (label) pushItem(label)
      return
    }
    const text = String(val).trim()
    if (!text) return
    if (text.includes('|')) {
      text.split('|').forEach((part) => pushItem(part))
      return
    }
    if (!list.some((item) => item.toLowerCase() === text.toLowerCase())) {
      list.push(text)
    }
  }

  candidates.forEach(pushItem)
  return list
}

const CONDITIONAL_STORAGE_KEY = 'siyudis_admin_conditional_rules_v3'
export const ADMIN_FORM_SNAPSHOT_KEY = 'siyudis_admin_active_form_snapshot_v1'

function readSavedConditionalMap() {
  try {
    const raw = localStorage.getItem(CONDITIONAL_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function matchProdiKey(p = {}) {
  const text = `${p.kode || p.kode_prodi || ''} ${p.nama || p.nama_prodi || p.label || ''}`.toLowerCase()
  if (text.includes('trik') || text.includes('instrumentasi') || text.includes('kontrol')) return 'trik'
  if (text.includes('trpl') || text.includes('perangkat lunak')) return 'trpl'
  if (text.includes('tre') || text.includes('elektro')) return 'tre'
  if (text.includes('tri') || text.includes('internet')) return 'tri'
  return null
}

function getProdiBadgeCode(rawId, prodiList = []) {
  const str = String(rawId ?? '').trim()
  if (!str) return ''
  const matched = prodiList.find(
    (p) => String(p.id) === str || matchProdiKey(p) === str.toLowerCase()
  )
  if (matched) {
    const key = matchProdiKey(matched)
    if (key) return key.toUpperCase()
    if (matched.kode) return String(matched.kode).toUpperCase()
  }
  const keyFromRaw = matchProdiKey({ nama: str })
  if (keyFromRaw) return keyFromRaw.toUpperCase()
  return str.toUpperCase()
}

export function resolveEffectiveConditionalRulesForStudent(field, prodiList = []) {
  const savedMap = readSavedConditionalMap()
  const type = String(field?.type ?? field?.data_type ?? 'text').toLowerCase()
  const group = isFileType(type) ? 'Dokumen Persyaratan' : 'Identitas Diri'
  const fieldName = String(field?.name ?? field?.field_name ?? '').trim()
  const storageKey = `${group}::${fieldName.toLowerCase()}`
  const idKey = String(field?.id ?? '')

  const hasSavedKey =
    (fieldName && Object.prototype.hasOwnProperty.call(savedMap, storageKey)) ||
    (idKey && Object.prototype.hasOwnProperty.call(savedMap, idKey))

  if (hasSavedKey) {
    const rawSaved =
      fieldName && Object.prototype.hasOwnProperty.call(savedMap, storageKey)
        ? savedMap[storageKey]
        : savedMap[idKey]
    return Array.isArray(rawSaved)
      ? rawSaved.map((r) => ({
          operator: r.operator === '!=' || r.operator === '≠' ? '≠' : '=',
          prodiId: String(r.prodiId ?? r.prodi_id ?? r.program_studi_id ?? r.prodi ?? ''),
          action: r.action || (r.is_required === false ? 'Opsional' : 'Wajib'),
        }))
      : []
  }

  if (Array.isArray(field?.conditionalRules) && field.conditionalRules.length > 0) {
    return field.conditionalRules.map((r) => {
      const rawId = String(r.prodiId ?? r.prodi_id ?? r.program_studi_id ?? r.prodi ?? '')
      const matched = prodiList.find(
        (p) => String(p.id) === rawId || matchProdiKey(p) === rawId.toLowerCase()
      )
      return {
        operator: r.operator === '!=' || r.operator === '≠' ? '≠' : '=',
        prodiId: matched ? String(matched.id) : rawId,
        action: r.action || (r.is_required === false ? 'Opsional' : 'Wajib'),
      }
    })
  }

  const membersWithProdi = (field?.memberFields || []).filter(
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

  const lowerName = fieldName.toLowerCase()
  const triProdi = prodiList.find((p) => matchProdiKey(p) === 'tri')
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

export function evaluateFieldRequiredForProdi(field, selectedProdi, prodiList = []) {
  const rules = resolveEffectiveConditionalRulesForStudent(field, prodiList).filter(
    (r) => r && r.prodiId
  )
  if (!rules.length || !selectedProdi) return Boolean(field?.required)

  const prodiObj =
    typeof selectedProdi === 'object' ? selectedProdi : { nama: String(selectedProdi) }
  const pId = prodiObj.id !== undefined ? String(prodiObj.id) : ''
  const pKey = matchProdiKey(prodiObj)

  const matchesProdi = (ruleProdiId) => {
    const rStr = String(ruleProdiId || '').trim()
    if (!rStr) return false
    if (pId && rStr === pId) return true
    if (pKey && rStr.toLowerCase() === pKey) return true
    const matchedRuleProdi = prodiList.find((p) => String(p.id) === rStr)
    if (matchedRuleProdi && pKey && matchProdiKey(matchedRuleProdi) === pKey) return true
    return false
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

  return Boolean(field?.required)
}

export function buildFieldStatusBadgesForStudent(field, prodiList = []) {
  const rules = resolveEffectiveConditionalRulesForStudent(field, prodiList).filter(
    (r) => r && r.prodiId
  )

  const pushUniqueBadge = (target, label, variant) => {
    const cleanLabel = String(label || '').trim()
    if (!cleanLabel) return
    if (!target.some((item) => item.label.toLowerCase() === cleanLabel.toLowerCase())) {
      target.push({ label: cleanLabel, variant })
    }
  }

  if (rules.length > 0) {
    const badges = []
    const eqRules = rules.filter((r) => (r.operator || '=') === '=')

    if (eqRules.length >= 3 && eqRules.length === rules.length) {
      const wajibRules = eqRules.filter((r) => (r.action || 'Wajib') === 'Wajib')
      const opsionalRules = eqRules.filter((r) => (r.action || 'Wajib') === 'Opsional')

      if (wajibRules.length === eqRules.length) {
        return [{ label: 'Wajib Semua Prodi', variant: 'amber' }]
      }
      if (opsionalRules.length === eqRules.length) {
        return [{ label: 'Opsional Semua Prodi', variant: 'slate' }]
      }

      if (wajibRules.length > 0 && opsionalRules.length >= 2) {
        wajibRules.forEach((r) => {
          pushUniqueBadge(badges, `Wajib ${getProdiBadgeCode(r.prodiId, prodiList)}`, 'amber')
        })
        pushUniqueBadge(badges, 'Prodi Lain Opsional', 'slate')
        return badges
      }

      if (opsionalRules.length > 0 && wajibRules.length >= 2) {
        opsionalRules.forEach((r) => {
          pushUniqueBadge(badges, `Opsional ${getProdiBadgeCode(r.prodiId, prodiList)}`, 'slate')
        })
        pushUniqueBadge(badges, 'Prodi Lain Wajib', 'amber')
        return badges
      }
    }

    rules.forEach((r) => {
      const kode = getProdiBadgeCode(r.prodiId, prodiList)
      const isNotEqual = r.operator === '!=' || r.operator === '≠'
      const action = r.action || 'Wajib'
      const isOptionalAction = action.toLowerCase() === 'opsional'
      const text = isNotEqual
        ? `Prodi Lain ${action}`
        : isOptionalAction
          ? `Opsional ${kode}`
          : `Wajib ${kode}`

      pushUniqueBadge(badges, text, isOptionalAction ? 'slate' : 'amber')
    })

    return badges
  }

  const lowerName = String(field?.name ?? field?.field_name ?? '').toLowerCase()
  if (lowerName.includes('alih program') || lowerName.includes('d3')) {
    return [{ label: 'Khusus Mahasiswa Alih Program', variant: 'amber' }]
  }

  const rawBadges = extractRawFieldBadges(field).filter((text) => !isGenericOptionalText(text))
  const finalBadges = []
  rawBadges.forEach((text) => {
    const isOptional = /opsional|optional/i.test(text)
    pushUniqueBadge(finalBadges, text, isOptional ? 'slate' : 'amber')
  })

  return finalBadges
}

export function resolveDocumentBadges(doc = {}, prodiList = []) {
  const dynamicBadges = buildFieldStatusBadgesForStudent(doc, prodiList)
  if (dynamicBadges.length > 0) {
    return dynamicBadges.map((b) => (typeof b === 'string' ? b : b.label))
  }

  if (doc.khususAlihProgram || doc.khusus_alih_program) {
    return ['Khusus mahasiswa Alih Program']
  }

  const badges = []
  const explicitBadges = extractRawFieldBadges(doc).filter((b) => !isGenericOptionalText(b))

  if (explicitBadges.length > 0) {
    badges.push(...explicitBadges)
  }

  const angkatanList = parseAngkatanColumn(doc.angkatan)
  if (angkatanList.length > 0 && !badges.some((b) => /angkatan/i.test(b))) {
    badges.push('Syarat berbeda per angkatan')
  }

  return badges
}

function isDocumentSection(f = {}) {
  const sec = String(f.section ?? '').toLowerCase()
  if (sec.includes('dokumen') || sec.includes('document') || sec.includes('berkas')) return true
  if (sec.includes('identitas') || sec.includes('identity') || sec.includes('biodata')) return false
  return isFileType(f.data_type ?? f.type)
}

export function normalizeFormField(f = {}) {
  const type = f.data_type ?? f.type ?? 'text'
  return {
    id: f.id ?? f.form_field_id,
    name: f.field_name ?? f.name ?? '',
    description: f.field_desc ?? f.description ?? '',
    type,
    section: f.section ?? '',
    isDocument: isDocumentSection(f),
    options: f.options ?? f.select_options ?? f.choices ?? null,
    sumberOpsi: f.sumber_opsi ?? null,
    required: f.is_required === undefined ? true : Boolean(f.is_required),
    visible: f.is_visible === undefined || f.is_visible === null ? true : Boolean(f.is_visible),
    order: Number(f.order_position ?? 0),
    prodiId: f.program_studi_id ?? null,
    maxFileSize: f.max_file_size ?? f.maxFileSize ?? '5 MB',
    conditionalRules: Array.isArray(f.conditional_rules) ? f.conditional_rules : [],
    angkatan: parseAngkatanColumn(f.angkatan),
    khususAlihProgram:
      Boolean(f.khusus_alih_program) ||
      /alih program/i.test(`${f.field_name ?? ''} ${f.field_desc ?? ''}`),
    badges: extractRawFieldBadges(f).filter((b) => !isGenericOptionalText(b)),
  }
}

function groupLogicalFormFields(normalizedFields = []) {
  const map = new Map()

  normalizedFields.forEach((f) => {
    const legacyTtl = isLegacyTtlField(f)
    const groupKey = isFileType(f.type) ? 'dokumen' : 'identitas'
    const key = `${groupKey}::${String(f.name || '').trim().toLowerCase()}`

    if (!map.has(key)) {
      map.set(key, {
        ...f,
        isHiddenLegacyTtl: legacyTtl,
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
      if (!existing.description && f.description) {
        existing.description = f.description
      }
    }
  })

  return Array.from(map.values())
    .filter((f) => f.id !== undefined && f.visible)
    .sort((a, b) => {
      const diff = (a.order ?? 0) - (b.order ?? 0)
      return diff !== 0 ? diff : Number(a.id) - Number(b.id)
    })
}

export function normalizeActiveForm(data) {
  if (!data || typeof data !== 'object') return null
  const eventRaw = findEventObject(data)
  const rawFields = findFieldArray(data) ?? []
  const form = data.form ?? data.data?.form ?? eventRaw?.form ?? null

  const effectiveNormalized = rawFields.map(normalizeFormField)
  const fields = groupLogicalFormFields(effectiveNormalized)
  const event = normalizeEvent(eventRaw)

  return {
    event,
    eventId: eventRaw?.id ?? data.yudisium_event_id ?? data.event_id ?? null,
    formName: form?.nama_form || '',
    fields,
  }
}

function extractRevisionNote(d = {}) {
  if (!d || typeof d !== 'object') return ''

  const directCandidates = [
    d.catatan_koreksi_mahasiswa,
    d.catatan_revisi,
    d.catatan_revisi_mahasiswa,
    d.catatan_pengembalian,
    d.catatan_admin,
    d.catatan_staf,
    d.catatan_verifikasi,
    d.catatan_penolakan,
    d.alasan_revisi,
    d.alasan_pengembalian,
    d.alasan_penolakan,
    d.keterangan_revisi,
    d.keterangan_pengembalian,
    d.catatan,
    d.revision_note,
    d.revision_notes,
    d.return_note,
    d.reject_reason,
    d.reason,
    d.note,
    d.notes,
    d.komentar,
    d.message,
  ]

  for (const val of directCandidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim()
    }
  }

  const nestedSources = [
    d.verifikasi,
    d.latest_verifikasi,
    d.last_log,
    ...(Array.isArray(d.riwayat_status) ? [...d.riwayat_status].reverse() : []),
    ...(Array.isArray(d.logs) ? [...d.logs].reverse() : []),
    ...(Array.isArray(d.histories) ? [...d.histories].reverse() : []),
    ...(Array.isArray(d.verifikasi_logs) ? [...d.verifikasi_logs].reverse() : []),
  ]

  for (const item of nestedSources) {
    if (!item || typeof item !== 'object') continue
    const nestedNote =
      item.catatan_koreksi_mahasiswa ??
      item.catatan_revisi ??
      item.catatan_pengembalian ??
      item.catatan ??
      item.alasan ??
      item.keterangan ??
      item.note ??
      item.notes ??
      item.komentar ??
      ''
    if (typeof nestedNote === 'string' && nestedNote.trim()) {
      return nestedNote.trim()
    }
  }

  return ''
}

function parseBoolOrNull(val) {
  if (val === undefined || val === null) return null
  if (typeof val === 'boolean') return val
  if (typeof val === 'number') return val !== 0
  const s = String(val).trim().toLowerCase()
  if (s === 'true' || s === '1' || s === 'ya') return true
  if (s === 'false' || s === '0' || s === 'tidak') return false
  return null
}

export function normalizeMyPengajuan(data) {
  const root = data && typeof data === 'object' ? data : null
  const d = root && typeof root.pengajuan === 'object' ? root.pengajuan : root
  if (!d || (d.id === undefined && d.pengajuan_id === undefined && !d.status && root?.bisa_mengajukan === undefined)) {
    return null
  }

  const rawValues = d.field_values ?? []
  const list = Array.isArray(rawValues)
    ? rawValues
    : Object.entries(rawValues || {}).map(([k, v]) => ({ form_field_id: k, value: v }))

  const fieldValues = list.map((it, idx) => {
    const field = it.field ?? it.form_field ?? {}
    const upload = it.upload ?? {}
    const rawVal = it.value ?? ''
    const rawFileUrl =
      it.file_url ??
      it.url ??
      upload.file_url ??
      upload.url ??
      (typeof rawVal === 'string' ? rawVal : '')
    const recordId = it.id ?? it.field_value_id ?? null

    return {
      id: recordId,
      fieldValueId: recordId,
      key: recordId ?? idx,
      fieldId: it.form_field_id ?? it.field_id ?? field.id,
      name: field.field_name ?? it.field_name ?? it.name ?? '',
      description: field.field_desc ?? it.field_desc ?? it.description ?? '',
      type: field.data_type ?? it.data_type ?? it.type ?? '',
      required: field.is_required,
      order: field.order_position ?? it.order_position ?? idx,
      value: rawVal,
      url: rawFileUrl,
      fileName:
        it.original_name ??
        it.file_name ??
        upload.original_name ??
        upload.file_name ??
        '',
      size: it.size ?? it.file_size ?? upload.size ?? null,
      uploadedAt: it.updated_at ?? it.created_at ?? upload.created_at ?? null,
    }
  })

  const baRaw = d.berita_acara ?? null
  const ba = Array.isArray(baRaw) ? baRaw[baRaw.length - 1] ?? null : baRaw
  const rawBaStatus = ba?.status ?? d.berita_acara_status ?? null

  const rawTracker = d.tracker && typeof d.tracker === 'object' ? d.tracker : null
  const trackerStep = Number(rawTracker?.tahap_aktif ?? rawTracker?.current_step ?? 0)

  const bisaMengajukan = parseBoolOrNull(root?.bisa_mengajukan ?? d.bisa_mengajukan)
  const isSkorsingFlag = parseBoolOrNull(
    root?.is_skorsing ?? d.is_skorsing ?? d.is_suspended ?? d.data_berita_acara?.is_skorsing
  )

  return {
    raw: d,
    id: d.pengajuan_id ?? d.id ?? null,
    status: d.status ?? '',
    bisaMengajukan,
    isSkorsing: isSkorsingFlag,
    eventId: d.yudisium_event_id ?? d.event_id ?? d.yudisium_event?.id ?? null,
    event: normalizeEvent(d.yudisium_event ?? d.event),
    submittedAt: d.submitted_at ?? d.created_at ?? null,
    updatedAt: d.updated_at ?? null,
    catatan: extractRevisionNote(d),
    fieldValues,
    dataBeritaAcara: d.data_berita_acara ?? null,
    beritaAcaraId: d.berita_acara_id ?? ba?.id ?? null,
    beritaAcaraStatus: rawBaStatus ? normalizeBaStatus(rawBaStatus) : null,
    tracker: rawTracker,
    trackerStep: Number.isFinite(trackerStep) && trackerStep > 0 ? trackerStep : null,
  }
}

export function formatSuspensionDate(date) {
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(date))
  } catch {
    return String(date)
  }
}

export function getSuspensionInfo(user = null, pengajuan = null) {
  const raw = pengajuan?.raw ?? pengajuan ?? {}
  const u = user ?? {}
  const baData = raw?.data_berita_acara ?? pengajuan?.dataBeritaAcara ?? {}
  const statusStr = String(pengajuan?.status ?? raw?.status ?? '').toLowerCase()

  const explicitSkorsing = parseBoolOrNull(
    pengajuan?.isSkorsing ??
      raw?.is_skorsing ??
      raw?.is_suspended ??
      baData?.is_skorsing
  )
  const isPostSuspension = Boolean(
    raw?.is_post_suspension === true ||
      raw?.ex_suspended === true ||
      statusStr === 'ready_resubmit' ||
      pengajuan?.bisaMengajukan === true
  )

  const endDate = raw?.skorsing_selesai_at ?? u?.skorsing_selesai_at ?? null
  const endDateMs = endDate ? new Date(endDate).getTime() : null
  const suspensionExpired =
    Number.isFinite(endDateMs) && endDateMs > 0 ? endDateMs < Date.now() : false

  const isSuspended =
    explicitSkorsing !== null
      ? explicitSkorsing && !isPostSuspension
      : (statusStr === 'skorsing' ||
          statusStr === 'suspended' ||
          statusStr === 'ditangguhkan' ||
          u?.is_active === false ||
          u?.is_active === 0) &&
        !isPostSuspension &&
        !suspensionExpired

  const hasSubmission = Boolean(pengajuan && (pengajuan.id || raw.id || pengajuan.status))
  const canReapply = Boolean(
    !isSuspended && (pengajuan?.bisaMengajukan === true || isPostSuspension || suspensionExpired)
  )

  return {
    isSuspended,
    canReapply,
    isPostSuspension,
    hasSubmission,
    endDate,
    endDateFormatted: formatSuspensionDate(endDate),
    durasi: raw?.durasi_skorsing ?? '',
    periode: pengajuan?.event?.periode ?? pengajuan?.event?.nama ?? '',
    alasan: raw?.catatan_revisi_internal ?? raw?.alasan_skorsing ?? '',
  }
}

const AFTER_STAFF = [
  'verified_akademik',
  'student_revision_requested',
  'waiting_student_confirmation',
  'confirmed_by_student',
  'final_checked_akademik',
  'submitted_to_kaprodi',
  'waiting_kaprodi',
  'waiting_kaprodi_approval',
  'approved_kaprodi',
  'signed_manit',
  'approved_manit',
  'signed_kadep',
  'approved_kadep',
  'completed',
]

const AFTER_STUDENT = [
  'confirmed_by_student',
  'submitted_to_kaprodi',
  'waiting_kaprodi',
  'waiting_kaprodi_approval',
  'approved_kaprodi',
  'signed_manit',
  'approved_manit',
  'signed_kadep',
  'approved_kadep',
  'completed',
]

const LOCKED_PENGAJUAN_STATUSES = [
  'confirmed_by_student',
  'submitted_to_kaprodi',
  'waiting_kaprodi',
  'waiting_kaprodi_approval',
  'approved_kaprodi',
  'signed_manit',
  'approved_manit',
  'signed_kadep',
  'approved_kadep',
]

const LOCKED_BA_STATUSES = [
  'submitted',
  'diajukan',
  'waiting_kaprodi',
  'waiting_kaprodi_approval',
  'approved_kaprodi',
  'approved_manit',
  'signed_manit',
  'approved_kadep',
  'signed_kadep',
]

function flags(p) {
  const raw = p?.raw && typeof p.raw === 'object' ? p.raw : p || {}
  const baObj = Array.isArray(raw?.berita_acara)
    ? raw.berita_acara[raw.berita_acara.length - 1] ?? {}
    : raw?.berita_acara && typeof raw.berita_acara === 'object'
      ? raw.berita_acara
      : {}
  const s = String(p?.status ?? raw?.status ?? '').toLowerCase()
  const ba = String(
    p?.beritaAcaraStatus ?? raw?.berita_acara_status ?? baObj?.status ?? ''
  ).toLowerCase()

  const completed = s === 'completed' || ba === 'completed' || ba === 'published'
  const approvedKadep =
    completed ||
    Boolean(raw?.kadep_signed_at ?? baObj?.kadep_signed_at) ||
    s === 'signed_kadep' ||
    s === 'approved_kadep' ||
    ba === 'approved_kadep' ||
    ba === 'signed_kadep'
  const approvedManit =
    approvedKadep ||
    Boolean(raw?.manit_signed_at ?? baObj?.manit_signed_at) ||
    s === 'signed_manit' ||
    s === 'approved_manit' ||
    ba === 'approved_manit' ||
    ba === 'signed_manit'
  const approvedKaprodi =
    approvedManit ||
    Boolean(raw?.kaprodi_approved_at ?? baObj?.kaprodi_approved_at) ||
    s === 'approved_kaprodi' ||
    ba === 'approved_kaprodi'
  const inBA =
    Boolean(p?.beritaAcaraId ?? raw?.berita_acara_id ?? baObj?.id) ||
    LOCKED_BA_STATUSES.includes(ba) ||
    LOCKED_PENGAJUAN_STATUSES.includes(s)
  const staffVerified = AFTER_STAFF.includes(s) || approvedKaprodi || inBA
  const studentConfirmed =
    Boolean(
      raw?.student_confirmed_at ??
        raw?.confirmed_at ??
        baObj?.student_confirmed_at ??
        baObj?.confirmed_at
    ) ||
    AFTER_STUDENT.includes(s) ||
    LOCKED_BA_STATUSES.includes(ba) ||
    approvedKaprodi
  const draftAvailable =
    s === 'waiting_student_confirmation' ||
    s === 'final_checked_akademik' ||
    studentConfirmed ||
    Boolean(p?.dataBeritaAcara) ||
    inBA

  return {
    completed,
    approvedKadep,
    approvedManit,
    approvedKaprodi,
    inBA,
    staffVerified,
    studentConfirmed,
    draftAvailable,
  }
}

export function buildYudisiumStatus(p) {
  if (!p) {
    return {
      tahap1: { status: 'not_started', submittedAt: null },
      tahap2: { status: 'waiting', draftBAAvailable: false, studentConfirmed: false, completedAt: null },
      tahap3: { status: 'waiting', validatedAt: null },
      tahap4: { status: 'waiting', approvedAt: null },
      tahap5: { status: 'waiting', issuedAt: null },
    }
  }
  const f = flags(p)
  return {
    tahap1: { status: f.staffVerified ? 'completed' : 'processing', submittedAt: p.submittedAt },
    tahap2: {
      status: f.studentConfirmed ? 'completed' : f.staffVerified ? 'processing' : 'waiting',
      draftBAAvailable: f.draftAvailable,
      studentConfirmed: f.studentConfirmed,
      completedAt: null,
    },
    tahap3: { status: f.approvedKaprodi ? 'completed' : f.inBA ? 'review' : 'waiting', validatedAt: null },
    tahap4: { status: f.approvedKadep ? 'completed' : f.approvedKaprodi ? 'processing' : 'waiting', approvedAt: null },
    tahap5: { status: f.completed ? 'completed' : 'waiting', issuedAt: null },
  }
}

export function trackingState(p, user = null) {
  const susp = getSuspensionInfo(user, p)
  if (susp.isSuspended) {
    return { step: 0, mode: 'skorsing', canEdit: false }
  }
  if (!p) return { step: 0, mode: 'normal', canEdit: false }

  const f = flags(p)
  const raw = p?.raw && typeof p.raw === 'object' ? p.raw : p || {}
  const s = String(p.status ?? raw?.status ?? '').toLowerCase()
  const ba = p?.beritaAcaraStatus ? String(p.beritaAcaraStatus).toLowerCase() : ''

  const rawTrackerStep = Number(
    p?.trackerStep ?? raw?.tracker?.tahap_aktif ?? raw?.tracker?.current_step ?? 0
  )
  const hasTrackerStep = Number.isFinite(rawTrackerStep) && rawTrackerStep >= 1 && rawTrackerStep <= 7

  if (f.completed) return { step: 7, mode: 'disetujui', canEdit: false }
  if (f.approvedKadep) return { step: 7, mode: 'normal', canEdit: false }
  if (f.approvedManit) return { step: 6, mode: 'normal', canEdit: false }
  if (f.approvedKaprodi) return { step: 5, mode: 'normal', canEdit: false }
  if (s === 'student_revision_requested' || ba === 'revision_requested') {
    return { step: 3, mode: 'revisi', canEdit: false }
  }
  if (hasTrackerStep && rawTrackerStep >= 4) {
    return { step: rawTrackerStep, mode: 'normal', canEdit: false }
  }
  if (f.studentConfirmed || f.inBA) {
    return { step: 4, mode: 'normal', canEdit: false }
  }
  if (s === 'waiting_student_confirmation' || s === 'final_checked_akademik') {
    return { step: 3, mode: 'normal', canEdit: false }
  }
  return { step: 2, mode: 'normal', canEdit: s === 'submitted' }
}

// Tanggal selesai tiap tahap dari GET /pengajuan/me; tahap 7 (BA terbit) sama dengan pengesahan Kadep
export function trackingDates(p) {
  const raw = p?.raw && typeof p.raw === 'object' ? p.raw : p || {}
  const fmt = (v) => (v ? formatDate(v) : '')
  return {
    1: fmt(p?.submittedAt ?? raw.submitted_at),
    2: fmt(raw.verified_at),
    3: fmt(raw.student_confirmed_at),
    4: fmt(raw.kaprodi_approved_at),
    5: fmt(raw.manit_signed_at),
    6: fmt(raw.kadep_signed_at),
    7: fmt(raw.kadep_signed_at),
  }
}

export function beritaAcaraViewState(p, user = null) {
  const susp = getSuspensionInfo(user, p)
  if (susp.isSuspended) {
    return susp.hasSubmission ? 'SUSPENDED_SUBMITTED' : 'SUSPENDED_EMPTY'
  }
  if (!p) return '1'

  const f = flags(p)
  const raw = p?.raw && typeof p.raw === 'object' ? p.raw : p || {}
  const baObj = Array.isArray(raw?.berita_acara)
    ? raw.berita_acara[raw.berita_acara.length - 1] ?? {}
    : raw?.berita_acara && typeof raw.berita_acara === 'object'
      ? raw.berita_acara
      : {}
  const s = String(p.status ?? raw?.status ?? '').toLowerCase()
  const ba = String(
    p?.beritaAcaraStatus ?? raw?.berita_acara_status ?? baObj?.status ?? ''
  ).toLowerCase()
  const trackerStep = Number(
    p?.trackerStep ?? raw?.tracker?.tahap_aktif ?? raw?.tracker?.current_step ?? 0
  )

  if (f.completed || trackerStep >= 7) return '5'

  if (s === 'student_revision_requested' || ba === 'revision_requested') {
    return '4B'
  }

  if (
    f.studentConfirmed ||
    f.inBA ||
    f.approvedKaprodi ||
    f.approvedManit ||
    f.approvedKadep ||
    LOCKED_PENGAJUAN_STATUSES.includes(s) ||
    LOCKED_BA_STATUSES.includes(ba) ||
    (Number.isFinite(trackerStep) && trackerStep >= 4)
  ) {
    return '4A'
  }

  if (s === 'waiting_student_confirmation' || s === 'final_checked_akademik') {
    return '2'
  }

  return '1'
}

export const REKAP_FIELDS = [
  ['ipk', 'IPK'],
  ['persen_nilai_d', 'Persentase Nilai D (%)'],
  ['sks_ditempuh', 'SKS Ditempuh'],
  ['similarity_index', 'Similarity Index (%)'],
  ['skor_bahasa_inggris', 'Skor Bahasa Inggris'],
  ['sertifikat_level', 'Level Sertifikat'],
  ['status_judul_pa', 'Status Judul PA'],
  ['sertifikat_kompetensi', 'Sertifikat Kompetensi'],
  ['status_bebas_pelanggaran', 'Bebas Pelanggaran Etik'],
]

const esc = (v) =>
  String(v ?? '-')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export function buildRekapHtml(rekap, identity = {}) {
  const payload = rekap?.data && typeof rekap.data === 'object' ? rekap.data : rekap || {}
  const mhs = Array.isArray(payload?.mahasiswa)
    ? payload.mahasiswa.find(
        (m) =>
          (identity.nim && String(m?.nomor_induk || '').trim() === String(identity.nim).trim()) ||
          (identity.nama &&
            String(m?.nama || '').trim().toLowerCase() === String(identity.nama).trim().toLowerCase())
      ) || payload.mahasiswa[0]
    : null

  const src =
    mhs?.penilaian ??
    payload?.penilaian ??
    payload?.data_penilaian ??
    payload?.data_berita_acara ??
    payload ??
    {}

  const resolvedNama = mhs?.nama ?? payload?.nama ?? identity.nama ?? '-'
  const resolvedNim = mhs?.nomor_induk ?? payload?.nomor_induk ?? identity.nim ?? '-'
  const resolvedProdi =
    payload?.program_studi?.nama_prodi ??
    payload?.program_studi?.nama ??
    mhs?.program_studi?.nama_prodi ??
    identity.prodi ??
    '-'

  const rows = REKAP_FIELDS.map(([key, label]) => {
    let v = src[key]
    if (typeof v === 'boolean') v = v ? 'Ya' : 'Tidak'
    return `<tr><td>${esc(label)}</td><td>${v === undefined || v === null || v === '' ? '-' : esc(v)}</td></tr>`
  }).join('')

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:Georgia,serif;margin:32px;color:#111}
    h2{text-align:center;margin:0 0 4px} p.sub{text-align:center;margin:0 0 24px;color:#555;font-size:13px}
    table{width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px}
    td{border:1px solid #cbd5e1;padding:8px 12px} td:first-child{width:45%;background:#f8fafc;font-weight:bold}
  </style></head><body>
    <h2>REKAP DATA PENILAIAN YUDISIUM</h2><p class="sub">Draft untuk dikonfirmasi mahasiswa</p>
    <table>
      <tr><td>Nama</td><td>${esc(resolvedNama)}</td></tr>
      <tr><td>NIM</td><td>${esc(resolvedNim)}</td></tr>
      <tr><td>Program Studi</td><td>${esc(resolvedProdi)}</td></tr>
    </table>
    <table>${rows}</table>
  </body></html>`
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(Number(bytes))) return ''
  const n = Number(bytes)
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}