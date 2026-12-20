/* =========================================================
   Normalizer
========================================================= */

export function abbreviate(name = '') {
  return String(name || '')
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .filter((w) => w && !['dan', '&', 'of'].includes(w.toLowerCase()))
    .map((w) => w[0].toUpperCase())
    .join('')
}

export function normalizeProdi(p = {}) {
  if (!p || typeof p !== 'object') {
    return { id: null, nama: '', kode: '' }
  }
  const nama = p.nama ?? p.nama_prodi ?? p.nama_program_studi ?? p.name ?? ''
  return {
    id: p.id ?? p.program_studi_id ?? null,
    nama,
    kode: p.kode ?? p.kode_prodi ?? p.singkatan ?? abbreviate(nama),
  }
}

export function normalizeBaStatus(status) {
  const raw = String(status ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')

  if (!raw) return 'draft'
  if (raw === 'completed' || /selesai|final_ba/.test(raw)) {
    return 'completed'
  }
  if (raw === 'approved_kadep' || /disahkan.*kadep|disetujui.*kadep/.test(raw)) {
    return 'approved_kadep'
  }
  if (raw === 'approved_manit' || /disetujui.*manit|menunggu_kadep/.test(raw)) {
    return 'approved_manit'
  }
  if (raw === 'approved_kaprodi' || /disetujui.*kaprodi|menunggu_manit/.test(raw)) {
    return 'approved_kaprodi'
  }
  if (
    ['rejected', 'revisi', 'revision_requested', 'returned', 'dikembalikan', 'ditolak'].includes(raw) ||
    /revis|reject|tolak|kembali/.test(raw)
  ) {
    return 'revision_requested'
  }
  if (['diajukan', 'submitted', 'menunggu_kaprodi', 'pending_kaprodi'].includes(raw)) {
    return 'submitted'
  }
  return raw
}

export const BA_STATUS_META = {
  draft: { label: 'DRAFT', tone: 'neutral' },
  submitted: { label: 'DIAJUKAN KE KAPRODI', tone: 'warning' },
  approved_kaprodi: { label: 'DISETUJUI KAPRODI · MENUNGGU MANIT', tone: 'info' },
  approved_manit: { label: 'DISETUJUI MANIT · MENUNGGU KADEP', tone: 'info' },
  approved_kadep: { label: 'DISETUJUI KADEP', tone: 'success' },
  completed: { label: 'SELESAI (DISAHKAN KADEP)', tone: 'success' },
  revision_requested: { label: 'PERLU REVISI', tone: 'danger' },
}

export function baStatusMeta(status) {
  const key = normalizeBaStatus(status)
  return (
    BA_STATUS_META[key] || {
      label: String(status || '-').replace(/_/g, ' ').toUpperCase(),
      tone: 'neutral',
    }
  )
}

export function isBaRevision(status) {
  return normalizeBaStatus(status) === 'revision_requested'
}

export function baApprovalStage(status) {
  const key = normalizeBaStatus(status)
  if (key === 'submitted') return 'kaprodi'
  if (key === 'approved_kaprodi') return 'manit'
  if (key === 'approved_manit') return 'kadep'
  if (key === 'approved_kadep' || key === 'completed') return 'done'
  return 'draft'
}

export function normalizePengajuan(p = {}) {
  const src = p && typeof p === 'object' ? p : {}
  const user = src.user || src.mahasiswa || src.student || {}
  const prodi = normalizeProdi(
    src.program_studi || src.programStudi || user.program_studi || {}
  )
  const prodiNama = prodi.nama || (typeof src.prodi === 'string' ? src.prodi : '') || '-'

  const baRaw = src.berita_acara || src.beritaAcara || null
  const ba = Array.isArray(baRaw) ? baRaw[baRaw.length - 1] ?? null : baRaw

  const rawBaStatus =
    src.berita_acara_status ??
    src.beritaAcaraStatus ??
    ba?.status ??
    ba?.approval_status ??
    null

  const beritaAcaraId =
    src.berita_acara_id ?? src.beritaAcaraId ?? ba?.id ?? ba?.berita_acara_id ?? null

  const catatanKoreksi =
    src.catatan_koreksi_mahasiswa ??
    src.catatan_revisi_mahasiswa ??
    ba?.catatan_revisi ??
    ba?.catatan ??
    ''

  return {
    raw: src,
    id: src.id ?? src.pengajuan_id,
    nama: src.nama ?? src.nama_mahasiswa ?? user.nama ?? user.name ?? '-',
    nim: src.nomor_induk ?? src.nim ?? user.nomor_induk ?? user.nim ?? '-',
    email: src.email ?? user.email ?? '',
    prodiId: src.program_studi_id ?? prodi.id ?? user.program_studi_id ?? null,
    prodiKode: prodi.kode || abbreviate(prodiNama) || '-',
    prodiNama,
    status: src.status ?? '',
    eventId:
      src.yudisium_event_id ??
      src.event_id ??
      src.yudisium_event?.id ??
      src.event?.id ??
      null,
    eventName: src.yudisium_event?.nama_event ?? src.event?.nama_event ?? '',
    submittedAt: src.submitted_at ?? src.tanggal_pengajuan ?? src.created_at ?? null,
    beritaAcaraId,
    beritaAcaraStatus: rawBaStatus ? normalizeBaStatus(rawBaStatus) : null,
    beritaAcaraRawStatus: rawBaStatus,
    beritaAcaraNomorSurat:
      ba?.nomor_surat ?? ba?.nomor_dokumen ?? src.nomor_surat ?? src.nomor_dokumen ?? '',
    beritaAcaraTanggalSurat:
      ba?.tanggal_surat ?? ba?.tanggal_dokumen ?? src.tanggal_surat ?? src.tanggal_dokumen ?? '',
    beritaAcaraPeriode:
      ba?.periode ?? ba?.nama_event ?? src.periode_berita_acara ?? '',
    beritaAcaraEventId:
      ba?.yudisium_event_id ??
      ba?.event_id ??
      src.yudisium_event_id ??
      src.event_id ??
      null,
    catatanKoreksi,
    catatanRevisi: catatanKoreksi,
    catatanInternal: src.catatan_revisi_internal ?? '',
  }
}

export function normalizeUser(u = {}) {
  const src = u && typeof u === 'object' ? u : {}
  const role = src.role
  const roleName =
    typeof role === 'string'
      ? role
      : role?.name ?? role?.nama ?? role?.nama_role ?? src.role_name ?? ''
  const prodi = normalizeProdi(src.program_studi || src.programStudi || {})

  const rawRoles = Array.isArray(src.roles)
    ? src.roles
    : Array.isArray(src.user_roles)
    ? src.user_roles
    : role
    ? [role]
    : roleName
    ? [roleName]
    : []

  const roleIds = Array.isArray(src.role_ids)
    ? src.role_ids.map(String)
    : rawRoles
        .map((r) => (r && typeof r === 'object' ? r.id ?? r.role_id : null))
        .filter((id) => id !== null && id !== undefined)
        .map(String)

  return {
    raw: src,
    id: src.id,
    nama: src.nama ?? src.name ?? '-',
    email: src.email ?? '',
    nim: src.nomor_induk ?? src.nim ?? '',
    is_active: src.is_active === undefined ? true : Boolean(src.is_active),
    roleId: src.role_id ?? role?.id ?? roleIds[0] ?? null,
    roleName,
    roles: rawRoles,
    roleIds,
    prodiId: src.program_studi_id ?? prodi.id ?? null,
    prodiKode: prodi.kode || '',
    prodiNama: prodi.nama || '',
  }
}

/* ---------------- Role ---------------- */
export function roleKey(name = '') {
  const r = String(name || '').toLowerCase().replace(/[_-]/g, ' ').trim()
  if (r.includes('super')) return 'super_admin'
  if (r.includes('staf') || r.includes('staff')) return 'staf_akademik'
  if (r.includes('kaprodi') || r.includes('program studi') || r.includes('prodi')) return 'kaprodi'
  if (r.includes('manit')) return 'manit'
  if (r.includes('kadep') || r.includes('departemen')) return 'kadep'
  if (r.includes('mahasiswa')) return 'mahasiswa'
  return r || 'lainnya'
}

export const ROLE_LABEL = {
  mahasiswa: 'Mahasiswa',
  staf_akademik: 'Staf Akademik',
  kaprodi: 'Kepala Program Studi',
  manit: 'Manit',
  kadep: 'Kepala Departemen',
  super_admin: 'Super Admin',
}

/* ---------------- Status pengajuan ---------------- */
export const STATUS_META = {
  draft: { label: 'DRAFT', tone: 'neutral' },
  submitted: { label: 'SUBMITTED', tone: 'neutral' },
  checking_akademik: { label: 'DIPERIKSA', tone: 'info' },
  student_revision_requested: { label: 'PERBAIKAN MASUK', tone: 'warning' },
  waiting_student_confirmation: { label: 'MENUNGGU KONFIRMASI', tone: 'warning' },
  confirmed_by_student: { label: 'DIKONFIRMASI', tone: 'success' },
  final_checked_akademik: { label: 'TERVERIFIKASI', tone: 'success' },
  approved: { label: 'DISETUJUI', tone: 'success' },
  completed: { label: 'SELESAI', tone: 'success' },
  rejected: { label: 'DITOLAK', tone: 'danger' },
  returned: { label: 'DIKEMBALIKAN', tone: 'warning' },
}

export function statusMeta(status) {
  const key = String(status || '').trim().toLowerCase()
  return (
    STATUS_META[key] || {
      label: String(status || '-').replace(/_/g, ' ').toUpperCase(),
      tone: 'neutral',
    }
  )
}

export const ACTIVE_STATUSES = [
  'submitted',
  'checking_akademik',
  'student_revision_requested',
  'waiting_student_confirmation',
  'confirmed_by_student',
]

export const isActiveStatus = (s) => ACTIVE_STATUSES.includes(String(s || '').trim().toLowerCase())

/* ---------------- Tanggal ---------------- */
export function formatDate(value, withTime = false) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

export function toLocalInput(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null)