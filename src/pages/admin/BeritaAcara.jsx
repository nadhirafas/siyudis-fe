import { useMemo, useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronDown,
  UserRound,
  LogOut,
  Search,
  Send,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Check,
  History,
  Inbox,
  AlertTriangle,
  Loader2,
  Download,
  ListChecks,
  FileText,
  ExternalLink,
  Pencil,
  MailCheck,
  Info,
} from 'lucide-react'
import Sidebar from '../../components/Sidebar'
import { getUser, logout } from '../../services/auth'
import {
  errorMessage,
  fetchProtectedDocumentBlobUrl,
  openProtectedDocument,
} from '../../services/api'
import {
  listPengajuanStaf,
  getPengajuanStaf,
  listProgramStudi,
  listEvents,
  savePenilaian,
  checklistAkhir,
  kirimDraftBeritaAcara,
  ajukanBeritaAcara,
  updateBeritaAcaraMeta,
  skorsingBeritaAcara,
  previewBeritaAcara,
  exportBeritaAcara,
  resolveDocumentUrl,
} from '../../services/adminApi'
import {
  normalizePengajuan,
  normalizeProdi,
  normalizeBaStatus,
  isBaRevision,
  formatDate,
} from '../../services/normalize'

const PAGE_SIZE = 10
const CONFIG_STORAGE_KEY = 'ba_config_v1'
const DRAFTS_STORAGE_KEY = 'ba_student_drafts_v1'
const UNSAVED_MODAL_DRAFTS_KEY = 'ba_modal_unsaved_drafts_v1'
const SUBMITTED_BA_STORAGE_KEY = 'ba_submitted_records_v1'

/* =========================================================
   STORAGE HELPERS (PERSIST LINTAS REFRESH / F5)
========================================================= */
function readJsonStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

function writeJsonStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {

  }
}

function extractFieldErrors(err) {
  const fieldErrors = {}
  const rawErrors = err?.errors || err?.response?.data?.errors || err?.data?.errors

  if (rawErrors && typeof rawErrors === 'object') {
    const keyMap = {
      skor_bahasa_inggris: 'skorBahasaInggris',
      ipk: 'ipk',
      persen_nilai_d: 'jumlahNilaiD',
      jumlah_nilai_d: 'jumlahNilaiD',
      sks_ditempuh: 'sksDitempuh',
      status_judul_pa: 'judulPaStatus',
      judul_pa: 'judulPa',
      similarity_index: 'similarityIndex',
      sertifikat_level: 'sertifikatKegiatan',
      sertifikat_kegiatan: 'sertifikatKegiatan',
      sertifikat_kompetensi: 'sertifikatKompetensi',
      status_bebas_pelanggaran: 'statusEtik',
    }

    Object.entries(rawErrors).forEach(([apiKey, msgs]) => {
      const mappedKey = keyMap[apiKey] || apiKey
      const text = Array.isArray(msgs) ? msgs.join(', ') : String(msgs || '')
      if (text) fieldErrors[mappedKey] = text
    })
  }

  const summary =
    Object.values(fieldErrors)[0] ||
    errorMessage(err, 'Gagal menyimpan data penilaian')

  return { summary, fieldErrors }
}

/* =========================================================
   HELPER STATUS & ATRIBUT MAHASISWA
========================================================= */
// verified_akademik tidak termasuk: verifikasi cukup predikat, jadi kelengkapan atribut
// mahasiswa terverifikasi dinilai dari isian penilaian (isDraftComplete)
const ATRIBUT_LENGKAP_STATUSES = [
  'waiting_student_confirmation',
  'confirmed_by_student',
  'final_checked_akademik',
]

const SUBMITTED_BA_STATUSES = new Set([
  'submitted',
  'approved_kaprodi',
  'approved_manit',
  'approved_kadep',
  'completed',
])

const pick = (...vals) => {
  for (const v of vals) {
    if (v !== undefined && v !== null && String(v).trim() !== '') return v
  }
  return ''
}

function isStudentSuspendedOrRemovedFromDraft(p) {
  const raw = p?.raw || p || {}
  const st = String(p?.status || raw.status || '').trim().toLowerCase()
  return Boolean(
    st === 'skorsing' ||
      p?.isSkorsing === true ||
      raw.is_skorsing === true ||
      raw.skorsing === true
  )
}

function isInSelectedEvent(p, effectiveEventId) {
  if (!effectiveEventId) return true
  const evId = String(
    p?.eventId ??
      p?.baEventId ??
      p?.raw?.yudisium_event_id ??
      p?.raw?.event_id ??
      ''
  ).trim()
  if (!evId) return false
  return evId === String(effectiveEventId)
}

function collectPenilaianObjects(p) {
  const raw = p?.raw || p || {}
  const list = [
    raw.penilaian,
    raw.data_penilaian,
    raw.penilaian_yudisium,
    raw.penilaian_akademik,
    raw.berita_acara_detail,
    raw.detail_penilaian,
    raw.detail,
    raw.data,
    p?.penilaian,
    raw,
  ]
  return list.filter((x) => x && typeof x === 'object')
}

function findPenilaianField(p, keys = []) {
  const objs = collectPenilaianObjects(p)
  for (const key of keys) {
    for (const obj of objs) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const val = obj[key]
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          return val
        }
      }
    }
  }
  return ''
}

function normalizeJudulPaStatus(rawVal) {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return ''
  if (typeof rawVal === 'boolean') return rawVal ? 'disetujui' : 'tidak_disetujui'
  const s = String(rawVal).trim().toLowerCase().replace(/\s+/g, '_')
  if (['disetujui', 'approved', 'setuju', 'ya', 'yes', '1', 'true'].includes(s)) return 'disetujui'
  if (['tidak_disetujui', 'rejected', 'ditolak', 'tidak', 'no', '0', 'false'].includes(s)) {
    return 'tidak_disetujui'
  }
  return String(rawVal).trim()
}

function extractStudentDraft(p) {
  const raw = p?.raw || p || {}
  const bebasRaw = findPenilaianField(p, [
    'status_bebas_pelanggaran',
    'bebas_pelanggaran',
    'bebas_etik',
    'status_etik',
    'pelanggaran_etik',
  ])

  let statusEtikVal = pick(p?.statusEtik, raw.status_etik)
  if (typeof bebasRaw === 'boolean') {
    statusEtikVal = bebasRaw ? '-' : 'Ada pelanggaran'
  } else if (String(bebasRaw).trim() !== '') {
    const lower = String(bebasRaw).trim().toLowerCase()
    if (['true', '1', 'ya', 'yes', 'bebas'].includes(lower)) {
      statusEtikVal = '-'
    } else if (['false', '0', 'tidak', 'no'].includes(lower)) {
      statusEtikVal = 'Ada pelanggaran'
    } else {
      statusEtikVal = String(bebasRaw).trim()
    }
  }

  const judulPaStatusVal = normalizeJudulPaStatus(
    pick(
      p?.judulPaStatus,
      findPenilaianField(p, ['status_judul_pa', 'judul_pa_status', 'status_pa'])
    )
  )

  return {
    ipk: pick(p?.ipk, findPenilaianField(p, ['ipk', 'gpa'])),
    jumlahNilaiD: pick(
      p?.jumlahNilaiD,
      findPenilaianField(p, ['persen_nilai_d', 'jumlah_nilai_d', 'persentase_nilai_d', 'nilai_d'])
    ),
    sksDitempuh: pick(
      p?.sksDitempuh,
      findPenilaianField(p, ['sks_ditempuh', 'total_sks', 'sks'])
    ),
    skorBahasaInggris: pick(
      p?.skorBahasaInggris,
      findPenilaianField(p, [
        'skor_bahasa_inggris',
        'bahasa_inggris',
        'skor_inggris',
        'toefl',
        'tevocs',
      ])
    ),
    judulPaStatus: judulPaStatusVal,
    judulPa: pick(
      p?.judulPa,
      findPenilaianField(p, ['judul_pa', 'judul_ta', 'judul_tugas_akhir'])
    ),
    similarityIndex: pick(
      p?.similarityIndex,
      findPenilaianField(p, ['similarity_index', 'similarity', 'turnitin'])
    ),
    sertifikatKegiatan: pick(
      p?.sertifikatKegiatan,
      findPenilaianField(p, ['sertifikat_level', 'sertifikat_kegiatan', 'level_sertifikat'])
    ),
    sertifikatKompetensi: pick(
      p?.sertifikatKompetensi,
      findPenilaianField(p, ['sertifikat_kompetensi', 'kompetensi'])
    ),
    statusEtik: statusEtikVal,
  }
}

function hasAnyDraftValue(draft) {
  if (!draft || typeof draft !== 'object') return false
  return Object.entries(draft).some(([k, v]) => {
    if (k === 'statusEtik') return false
    return v !== undefined && v !== null && String(v).trim() !== ''
  })
}

function mergeDrafts(serverDraft, cachedDraft) {
  if (!cachedDraft || !hasAnyDraftValue(cachedDraft)) return serverDraft
  if (!hasAnyDraftValue(serverDraft)) return cachedDraft
  const merged = { ...serverDraft }
  Object.keys(cachedDraft).forEach((k) => {
    const sv = merged[k]
    const cv = cachedDraft[k]
    if (
      (sv === undefined || sv === null || String(sv).trim() === '') &&
      String(cv ?? '').trim() !== ''
    ) {
      merged[k] = cv
    }
  })
  return merged
}

const toNumberOrNull = (v) => {
  const t = String(v ?? '').trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isNaN(n) ? t : n
}

const isBebasPelanggaran = (text) =>
  /^(|-|bebas.*|tidak ada.*|nihil|tidak|aman|none|false|0)$/i.test(String(text ?? '').trim())

function toPenilaianPayload(f) {
  const skorInggrisRaw = String(f.skorBahasaInggris ?? '').trim()
  const skorInggrisNum = Number(skorInggrisRaw.replace(',', '.'))

  return {
    ipk: toNumberOrNull(f.ipk),
    persen_nilai_d: toNumberOrNull(f.jumlahNilaiD),
    sks_ditempuh: toNumberOrNull(f.sksDitempuh),
    similarity_index: toNumberOrNull(f.similarityIndex),
    skor_bahasa_inggris:
      skorInggrisRaw === ''
        ? null
        : !Number.isNaN(skorInggrisNum) && /^\d+([.,]\d+)?$/.test(skorInggrisRaw)
        ? skorInggrisNum
        : skorInggrisRaw,
    sertifikat_level: String(f.sertifikatKegiatan ?? '').trim() || null,
    status_judul_pa: String(f.judulPaStatus ?? '').trim() || null,
    sertifikat_kompetensi: String(f.sertifikatKompetensi ?? '').trim() || null,
    status_bebas_pelanggaran: isBebasPelanggaran(f.statusEtik),
  }
}

function isDraftComplete(draft) {
  if (!draft) return false
  return (
    String(draft.ipk ?? '').trim() !== '' &&
    String(draft.jumlahNilaiD ?? '').trim() !== '' &&
    String(draft.sksDitempuh ?? '').trim() !== '' &&
    String(draft.skorBahasaInggris ?? '').trim() !== '' &&
    String(draft.judulPaStatus ?? '').trim() !== '' &&
    String(draft.similarityIndex ?? '').trim() !== ''
  )
}

function getStudentDisplayIdentity(p) {
  const raw = p?.raw || p || {}
  const mhs = raw.mahasiswa || raw.user || raw.student || {}
  const nama = pick(
    p?.nama,
    raw.nama_mahasiswa,
    raw.nama_lengkap,
    raw.nama,
    mhs.nama_mahasiswa,
    mhs.nama_lengkap,
    mhs.nama,
    mhs.name
  )
  const nim = pick(
    p?.nim,
    raw.nim,
    raw.nomor_induk,
    raw.no_mahasiswa,
    mhs.nim,
    mhs.nomor_induk,
    mhs.username
  )
  return {
    nama: nama ? String(nama).trim() : 'Mahasiswa',
    nim: nim ? String(nim).trim() : '-',
  }
}

function getPredikatKelulusan(p, localDrafts) {
  const raw = p?.raw || p || {}
  const explicitPredikat = pick(
    p?.predikatKelulusan,
    raw.predikat_kelulusan,
    raw.predikat,
    findPenilaianField(p, ['predikat_kelulusan', 'predikat'])
  )
  if (explicitPredikat) return String(explicitPredikat).trim()

  const d = localDrafts?.[p.id] || extractStudentDraft(p)
  const ipkNum = parseFloat(String(d.ipk ?? '').replace(',', '.'))
  const nilaiDNum = parseFloat(String(d.jumlahNilaiD ?? '').replace(',', '.'))
  if (!Number.isNaN(ipkNum) && ipkNum > 0) {
    if (ipkNum >= 3.51 && (Number.isNaN(nilaiDNum) || nilaiDNum === 0)) return 'Cumlaude'
    return 'Tidak Cumlaude'
  }
  return '-'
}

const statusAtribut = (p, localDrafts) => {
  const draft = localDrafts?.[p.id] || extractStudentDraft(p)
  if (
    isDraftComplete(draft) ||
    ATRIBUT_LENGKAP_STATUSES.includes(p.status) ||
    Boolean(p.beritaAcaraGroupKey)
  ) {
    return 'LENGKAP'
  }
  return 'BELUM LENGKAP'
}

function statusKonfirmasi(p) {
  const st = String(p?.status || '').toLowerCase()
  if (st === 'student_revision_requested') return 'PERLU REVISI'
  if (st === 'waiting_student_confirmation') return 'MENUNGGU KONFIRMASI'
  if (
    ['confirmed_by_student', 'final_checked_akademik'].includes(st) ||
    Boolean(p?.beritaAcaraGroupKey)
  ) {
    return 'TERKONFIRMASI'
  }
  return '-'
}

function resolveBeritaAcaraInfo(p, submittedMap = {}) {
  const raw = p?.raw || p || {}
  const stored = submittedMap[String(p.id)] || null

  const rawBaStatus =
    p?.beritaAcaraRawStatus ??
    p?.beritaAcaraStatus ??
    raw.berita_acara_status ??
    raw.berita_acara?.status ??
    stored?.rawStatus ??
    stored?.status ??
    ''

  const normalizedBaStatus = rawBaStatus ? normalizeBaStatus(rawBaStatus) : ''

  const baId = pick(
    p?.beritaAcaraId,
    raw.berita_acara_id,
    raw.beritaAcaraId,
    raw.berita_acara?.id,
    stored?.baId
  )

  const isSentToKaprodi =
    Boolean(stored) ||
    Boolean(raw.submitted_to_kaprodi || raw.dikirim_ke_kaprodi || raw.is_submitted_ba) ||
    SUBMITTED_BA_STATUSES.has(normalizedBaStatus)

  const resolvedKey = isSentToKaprodi
    ? baId
      ? String(baId)
      : stored?.groupKey || `ba-${p.prodiId || 'prodi'}-${p.eventId || stored?.eventId || 'default'}`
    : ''

  return {
    baId: baId || stored?.baId || resolvedKey || '',
    groupKey: resolvedKey,
    baStatus: normalizedBaStatus || (isSentToKaprodi ? 'submitted' : ''),
    baRawStatus: rawBaStatus,
    nomorSurat: pick(
      p?.beritaAcaraNomorSurat,
      raw.nomor_surat,
      raw.nomor_dokumen,
      raw.berita_acara?.nomor_surat,
      stored?.nomorSurat
    ),
    tanggalSurat: pick(
      p?.beritaAcaraTanggalSurat,
      raw.tanggal_surat,
      raw.tanggal_dokumen,
      raw.berita_acara?.tanggal_surat,
      stored?.tanggalSurat
    ),
    periode: pick(
      p?.beritaAcaraPeriode,
      raw.periode_berita_acara,
      raw.berita_acara?.periode,
      stored?.periode
    ),
    eventId: pick(
      p?.beritaAcaraEventId,
      p?.eventId,
      raw.yudisium_event_id,
      raw.event_id,
      stored?.eventId
    ),
  }
}

function getRevisionNotes(p) {
  const raw = p?.raw || p || {}
  const notes =
    p?.catatanKoreksi ||
    p?.catatanInternal ||
    raw.catatan_koreksi_mahasiswa ||
    raw.catatan_revisi_internal ||
    p?.catatanRevisi ||
    raw.catatan_revisi_mahasiswa ||
    raw.revision_notes ||
    raw.catatan_mahasiswa ||
    raw.catatan
  if (Array.isArray(notes)) return notes
  if (typeof notes === 'string' && notes.trim()) {
    return notes
      .split('\n')
      .map((s) => s.replace(/^\d+\.\s*/, '').trim())
      .filter(Boolean)
  }
  return []
}

function normalizeDocUrl(val) {
  if (!val) return null
  const resolved = resolveDocumentUrl(val)
  return resolved || null
}

function findUrlInCollection(collection, matchPatterns = []) {
  if (!collection) return null

  if (Array.isArray(collection)) {
    for (const item of collection) {
      if (!item) continue
      if (typeof item === 'string') {
        const lower = item.toLowerCase()
        if (matchPatterns.some((rx) => rx.test(lower))) {
          const found = normalizeDocUrl(item)
          if (found) return found
        }
      } else if (typeof item === 'object') {
        const tagText = [
          item.jenis,
          item.tipe,
          item.type,
          item.nama,
          item.name,
          item.label,
          item.slug,
          item.key,
          item.kode,
          item.field_name,
          item.pertanyaan,
          item.form_field?.label,
          item.form_field?.nama,
          item.form_field?.key,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()

        if (matchPatterns.some((rx) => rx.test(tagText))) {
          const found = normalizeDocUrl(item)
          if (found) return found
        }
      }
    }
    return null
  }

  if (typeof collection === 'object') {
    for (const [key, val] of Object.entries(collection)) {
      if (matchPatterns.some((rx) => rx.test(key.toLowerCase()))) {
        const found = normalizeDocUrl(val)
        if (found) return found
      }
    }
  }

  return null
}

function getDocumentUrls(p) {
  const raw = p?.raw || p || {}
  const containers = [
    raw.dokumen,
    raw.documents,
    raw.berkas,
    raw.berkas_pengajuan,
    raw.dokumen_pengajuan,
    raw.lampiran,
    raw.files,
    raw.attachments,
    raw.field_values,
    raw.fieldValues,
    raw.answers,
    p?.dokumen,
    p?.berkas,
  ].filter(Boolean)

  const resolveDoc = (directKeys, patterns) => {
    for (const k of directKeys) {
      const u = normalizeDocUrl(raw[k] ?? p?.[k])
      if (u) return u
    }
    for (const c of containers) {
      const u = findUrlInCollection(c, patterns)
      if (u) return u
    }
    return null
  }

  return {
    bahasaInggris: resolveDoc(
      ['file_bahasa_inggris', 'url_bahasa_inggris', 'sertifikat_bahasa_inggris'],
      [/bahasa.*inggris/, /inggris/, /toefl/, /tevocs/, /ielts/, /english/]
    ),
    pa: resolveDoc(
      ['file_pa', 'url_pa', 'persetujuan_pa', 'judul_pa'],
      [/persetujuan.*pa/, /judul.*pa/, /tugas.*akhir/, /\bpa\b/, /\bta\b/]
    ),
    similarity: resolveDoc(
      ['file_similarity', 'url_similarity', 'turnitin_url', 'similarity_url', 'hasil_turnitin'],
      [/similarity/, /turnitin/, /plagiasi/, /cek.*kemiripan/]
    ),
    kegiatan: resolveDoc(
      ['file_kegiatan', 'url_kegiatan', 'sertifikat_kegiatan'],
      [/kegiatan/, /kepanitiaan/, /kompetisi/, /lomba/, /prestasi/]
    ),
    kompetensi: resolveDoc(
      ['file_kompetensi', 'url_kompetensi', 'sertifikat_kompetensi'],
      [/kompetensi/, /bnsp/, /sertifikasi/]
    ),
    etik: resolveDoc(
      ['file_etik', 'url_etik', 'bebas_etik'],
      [/etik/, /pelanggaran/, /disiplin/]
    ),
    fallback:
      normalizeDocUrl(
        raw.folder_berkas_url ||
          raw.berkas_url ||
          p?.folder_berkas_url ||
          p?.berkas_url ||
          null
      ) || findUrlInCollection(containers, [/./]),
  }
}

/* =========================================================
   AVATAR PROFIL & DROPDOWN
========================================================= */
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
          <UserRound size={16} className="text-[#0A477F]" />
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
          <LogOut size={16} className="text-[#DC2626]" />
        </div>
        <div>
          <p className="text-[12px] font-bold text-red-600">Keluar / Logout</p>
          <p className="text-[10px] text-red-400">Akhiri sesi akun di perangkat ini</p>
        </div>
      </button>
    </div>
  )
}

/* =========================================================
   BADGE STATUS
========================================================= */
function StatusBadgeAtribut({ status }) {
  if (status === 'LENGKAP') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[9.5px] font-bold text-[#137333]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#137333]" /> LENGKAP
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[9.5px] font-bold text-[#D97706]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" /> BELUM LENGKAP
    </span>
  )
}

function StatusBadgeKonfirmasi({ status }) {
  if (status === 'TERKONFIRMASI') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[9.5px] font-bold text-[#137333]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#137333]" /> TERKONFIRMASI
      </span>
    )
  }
  if (status === 'MENUNGGU KONFIRMASI') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[9.5px] font-bold text-[#D97706]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" /> MENUNGGU KONFIRMASI
      </span>
    )
  }
  if (status === 'PERLU REVISI') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[9.5px] font-bold text-[#DC2626]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" /> PERLU REVISI
      </span>
    )
  }
  return <span className="text-[11px] font-medium text-[#94A3B8]">-</span>
}

/* =========================================================
   EMPTY STATE
========================================================= */
function EmptyStateCard({ title, description, buttonLabel, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center sm:py-20">
      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F5F9] text-[#64748B]">
        <FileText size={26} />
        <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#FACC15] text-[11px] font-extrabold text-[#0F172A] shadow-xs">
          !
        </span>
      </div>
      <h4 className="mt-4 text-[14px] font-bold text-[#0F172A]">{title}</h4>
      <p className="mt-1.5 max-w-[400px] text-[11px] leading-relaxed text-[#64748B]">
        {description}
      </p>
      {buttonLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 rounded-xl bg-[#0F172A] px-5 py-2.5 text-[10.5px] font-bold text-white transition hover:bg-[#1E293B]"
        >
          {buttonLabel}
        </button>
      )}
    </div>
  )
}

/* =========================================================
   MODAL ISI / LIHAT BERITA ACARA MAHASISWA
========================================================= */
function StudentBeritaAcaraModal({
  student,
  initialDraft,
  onClose,
  onSave,
  onOpenDocument,
  fetchStudentDetail,
  saving,
}) {
  const [detailedStudent, setDetailedStudent] = useState(student)
  const [loadingDocs, setLoadingDocs] = useState(false)

  useEffect(() => {
    setDetailedStudent(student)
    let active = true

    const detailFetcher =
      typeof fetchStudentDetail === 'function'
        ? fetchStudentDetail
        : typeof getPengajuanStaf === 'function'
        ? getPengajuanStaf
        : null

    if (student?.id && detailFetcher) {
      setLoadingDocs(true)
      Promise.resolve(detailFetcher(student.id))
        .then((res) => {
          if (!active || !res) return
          const payload = res?.data?.data ?? res?.data ?? res
          if (payload && typeof payload === 'object') {
            setDetailedStudent((prev) => ({
              ...prev,
              ...payload,
              raw: {
                ...(prev?.raw || {}),
                ...(payload?.raw || {}),
                ...payload,
              },
            }))
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingDocs(false)
        })
    } else {
      setLoadingDocs(false)
    }

    return () => {
      active = false
    }
  }, [student, fetchStudentDetail])

  const activeStudent = detailedStudent || student
  const identity = getStudentDisplayIdentity(activeStudent)
  const konfStatus = statusKonfirmasi(activeStudent)
  const isConfirmed = konfStatus === 'TERKONFIRMASI'
  const isRevision = konfStatus === 'PERLU REVISI'
  const revisionNotes = getRevisionNotes(activeStudent)
  const docUrls = getDocumentUrls(activeStudent)

  const unsavedKey = student?.id ? String(student.id) : ''
  const [editUnlocked, setEditUnlocked] = useState(!isConfirmed)
  const [form, setForm] = useState(() => {
    const savedUnsaved = unsavedKey
      ? readJsonStorage(UNSAVED_MODAL_DRAFTS_KEY, {})[unsavedKey]
      : null
    return savedUnsaved && hasAnyDraftValue(savedUnsaved)
      ? { ...initialDraft, ...savedUnsaved }
      : initialDraft
  })
  const [hasUnsavedLocal, setHasUnsavedLocal] = useState(() => {
    if (!unsavedKey) return false
    const savedUnsaved = readJsonStorage(UNSAVED_MODAL_DRAFTS_KEY, {})[unsavedKey]
    return Boolean(savedUnsaved && hasAnyDraftValue(savedUnsaved))
  })
  const [submitError, setSubmitError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [docViewer, setDocViewer] = useState(null)

  const closeDocViewer = useCallback(() => {
    setDocViewer((prev) => {
      if (prev?.isBlob && prev?.url) {
        URL.revokeObjectURL(prev.url)
      }
      return null
    })
  }, [])

  useEffect(() => {
    const allUnsaved = readJsonStorage(UNSAVED_MODAL_DRAFTS_KEY, {})
    const savedUnsaved = unsavedKey ? allUnsaved[unsavedKey] : null
    if (savedUnsaved && hasAnyDraftValue(savedUnsaved)) {
      setForm({ ...initialDraft, ...savedUnsaved })
      setHasUnsavedLocal(true)
    } else {
      setForm(initialDraft)
      setHasUnsavedLocal(false)
    }
    setSubmitError('')
    setFieldErrors({})
    setEditUnlocked(!isConfirmed)
    closeDocViewer()
  }, [unsavedKey, initialDraft, isConfirmed, closeDocViewer])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      if (docViewer) {
        closeDocViewer()
      } else {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [docViewer, closeDocViewer, onClose])

  const updateField = (key, val) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
    setSubmitError('')

    setForm((prev) => {
      const nextForm = { ...prev, [key]: val }
      if (unsavedKey) {
        const allUnsaved = readJsonStorage(UNSAVED_MODAL_DRAFTS_KEY, {})
        allUnsaved[unsavedKey] = nextForm
        writeJsonStorage(UNSAVED_MODAL_DRAFTS_KEY, allUnsaved)
        setHasUnsavedLocal(hasAnyDraftValue(nextForm))
      }
      return nextForm
    })
  }

  const initials =
    identity.nama
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'MH'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError('')
    setFieldErrors({})
    try {
      await onSave(activeStudent, form)
      if (unsavedKey) {
        const allUnsaved = readJsonStorage(UNSAVED_MODAL_DRAFTS_KEY, {})
        if (allUnsaved[unsavedKey]) {
          delete allUnsaved[unsavedKey]
          writeJsonStorage(UNSAVED_MODAL_DRAFTS_KEY, allUnsaved)
        }
      }
      setHasUnsavedLocal(false)
    } catch (err) {
      const { summary, fieldErrors: parsedFieldErrors } = extractFieldErrors(err)
      setFieldErrors(parsedFieldErrors)
      setSubmitError(summary)
    }
  }

  const keyByLabel = (label = '') => {
    const l = label.toLowerCase()
    if (l.includes('bahasa') || l.includes('inggris')) return 'bahasaInggris'
    if (l.includes('pa')) return 'pa'
    if (l.includes('similarity')) return 'similarity'
    if (l.includes('kegiatan')) return 'kegiatan'
    if (l.includes('kompetensi')) return 'kompetensi'
    if (l.includes('etik')) return 'etik'
    return ''
  }

  const handleBerkasClick = async (url, label) => {
    const freshUrls = getDocumentUrls(activeStudent)
    const resolvedUrl = url || freshUrls[keyByLabel(label)] || freshUrls.fallback || ''

    if (!resolvedUrl) {
      if (typeof onOpenDocument === 'function') {
        onOpenDocument('', label, activeStudent)
      }
      setDocViewer({
        label,
        url: '',
        isBlob: false,
        loading: false,
        error: loadingDocs
          ? `Sedang memuat data berkas "${label}" untuk ${identity.nama}... Coba klik kembali beberapa saat lagi.`
          : `Tautan berkas "${label}" belum tersedia pada data pengajuan ${identity.nama}.`,
      })
      return
    }

    closeDocViewer()
    setDocViewer({ label, url: '', isBlob: false, loading: true, error: '' })
    try {
      const blobUrl = await fetchProtectedDocumentBlobUrl(null, resolvedUrl)
      setDocViewer({
        label,
        url: blobUrl,
        isBlob: Boolean(blobUrl && blobUrl.startsWith('blob:')),
        loading: false,
        error: '',
      })
    } catch (err) {
      setDocViewer({
        label,
        url: '',
        isBlob: false,
        loading: false,
        error: errorMessage(err, `Gagal memuat berkas "${label}".`),
      })
    }
  }

  const inputBase =
    'h-[36px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-[11px] text-[#0F172A] outline-none transition placeholder:text-[#94A3B8] focus:border-[#0A477F] disabled:bg-[#F8FAFC] disabled:text-[#475569]'

  const errInputCls = 'border-rose-400 focus:border-rose-500'

  const BerkasLink = ({ url, label }) => (
    <button
      type="button"
      onClick={() => handleBerkasClick(url, label)}
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#CBD5E1] bg-white px-2 py-0.5 text-[9.5px] font-semibold text-[#334155] transition hover:bg-[#F8FAFC]"
    >
      <Eye size={10} /> Lihat Berkas <ExternalLink size={9.5} />
    </button>
  )

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-[115] flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs sm:p-5"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-[800px] flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-[16px] font-bold text-[#0F172A]">Isi Berita Acara</h3>
            <p className="mt-0.5 text-[10.5px] text-[#64748B]">Pengisian Draft Berita Acara</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg p-1 text-[#94A3B8] transition hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {isConfirmed && (
            <div className="mb-4 flex flex-col justify-between gap-3 rounded-xl border border-[#86EFAC] bg-[#F0FDF4] p-3.5 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#15803D]" />
                <div>
                  <p className="text-[11.5px] font-bold text-[#14532D]">
                    Data Telah Dikonfirmasi Mahasiswa
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#166534]">
                    Mahasiswa telah memeriksa dan menyetujui seluruh atribut kelulusan pada berita
                    acara ini.
                  </p>
                </div>
              </div>
              {!editUnlocked && (
                <button
                  type="button"
                  onClick={() => setEditUnlocked(true)}
                  className="inline-flex h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0A477F] px-3.5 text-[10.5px] font-bold text-white transition hover:bg-[#083866]"
                >
                  Ubah Data Berita Acara <Pencil size={12} />
                </button>
              )}
            </div>
          )}

          {isRevision && (
            <div className="mb-4 rounded-xl border border-[#FDE047] bg-[#FEFCE8] p-4">
              <div className="flex items-start gap-2.5">
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-[#CA8A04]" />
                <div className="w-full">
                  <p className="text-[11.5px] font-bold text-[#854D0E]">
                    Permintaan Koreksi Data dari Mahasiswa
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#A16207]">
                    Mahasiswa menemukan data yang tidak sesuai pada draft Berita Acara. Periksa
                    catatan di bawah, lalu perbarui data melalui form ini.
                  </p>
                  {revisionNotes.length > 0 ? (
                    <ol className="mt-2.5 list-decimal space-y-1 pl-4 text-[10.5px] font-medium text-[#713F12]">
                      {revisionNotes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-2 text-[10.5px] italic text-[#854D0E]">
                      Mahasiswa mengajukan permintaan revisi atribut kelulusan.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8EEF9] text-[12px] font-bold text-[#0A477F]">
                {initials}
              </div>
              <div className="min-w-0">
                <h4 className="truncate text-[13.5px] font-bold text-[#0F172A]">
                  {identity.nama}
                </h4>
                <p className="truncate text-[10.5px] text-[#64748B]">{identity.nim}</p>
              </div>
            </div>

            <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-[10.5px] text-[#1E40AF]">
              <Info size={15} className="mt-0.5 shrink-0 text-[#2563EB]" />
              <p className="leading-relaxed">
                Pastikan data isian sesuai dengan berkas persyaratan yudisium yang telah
                diverifikasi. Klik tombol{' '}
                <strong className="font-semibold">Lihat Berkas</strong> di samping label untuk
                mengecek dokumen asli.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[10px] font-bold text-[#1E293B]">IPK</label>
                <input
                  type="text"
                  disabled={!editUnlocked}
                  value={form.ipk}
                  onChange={(e) => updateField('ipk', e.target.value)}
                  placeholder="Contoh: 3,70"
                  className={`${inputBase} ${fieldErrors.ipk ? errInputCls : ''}`}
                />
                {fieldErrors.ipk && (
                  <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.ipk}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold text-[#1E293B]">
                  Jumlah Nilai D
                </label>
                <div className="relative">
                  <input
                    type="text"
                    disabled={!editUnlocked}
                    value={form.jumlahNilaiD}
                    onChange={(e) => updateField('jumlahNilaiD', e.target.value)}
                    placeholder="Contoh: 10"
                    className={`${inputBase} pr-8 ${
                      fieldErrors.jumlahNilaiD ? errInputCls : ''
                    }`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10.5px] font-semibold text-[#64748B]">
                    %
                  </span>
                </div>
                {fieldErrors.jumlahNilaiD && (
                  <p className="mt-1 text-[10px] font-semibold text-rose-600">
                    {fieldErrors.jumlahNilaiD}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-bold text-[#1E293B]">
                  SKS yang Ditempuh
                </label>
                <input
                  type="text"
                  disabled={!editUnlocked}
                  value={form.sksDitempuh}
                  onChange={(e) => updateField('sksDitempuh', e.target.value)}
                  placeholder="Contoh: 144"
                  className={`${inputBase} ${fieldErrors.sksDitempuh ? errInputCls : ''}`}
                />
                {fieldErrors.sksDitempuh && (
                  <p className="mt-1 text-[10px] font-semibold text-rose-600">
                    {fieldErrors.sksDitempuh}
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-1.5">
                  <label className="truncate text-[10px] font-bold text-[#1E293B]">
                    Skor Kemampuan Bahasa Inggris
                  </label>
                  <BerkasLink url={docUrls.bahasaInggris} label="Sertifikat Bahasa Inggris" />
                </div>
                <input
                  type="text"
                  disabled={!editUnlocked}
                  value={form.skorBahasaInggris}
                  onChange={(e) => updateField('skorBahasaInggris', e.target.value)}
                  placeholder="Contoh: 70"
                  className={`${inputBase} ${
                    fieldErrors.skorBahasaInggris ? errInputCls : ''
                  }`}
                />
                {fieldErrors.skorBahasaInggris && (
                  <p className="mt-1 text-[10px] font-semibold text-rose-600">
                    {fieldErrors.skorBahasaInggris}
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-1.5">
                  <label className="truncate text-[10px] font-bold text-[#1E293B]">
                    Judul PA Disetujui/Tidak
                  </label>
                  <BerkasLink url={docUrls.pa} label="Lembar Persetujuan PA" />
                </div>
                <select
                  disabled={!editUnlocked}
                  value={form.judulPaStatus}
                  onChange={(e) => updateField('judulPaStatus', e.target.value)}
                  className={`${inputBase} ${fieldErrors.judulPaStatus ? errInputCls : ''}`}
                >
                  <option value="">Contoh: Disetujui</option>
                  <option value="disetujui">Disetujui</option>
                  <option value="tidak_disetujui">Tidak disetujui</option>
                </select>
                {fieldErrors.judulPaStatus && (
                  <p className="mt-1 text-[10px] font-semibold text-rose-600">
                    {fieldErrors.judulPaStatus}
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-1.5">
                  <label className="truncate text-[10px] font-bold text-[#1E293B]">
                    Jumlah Similarity Index
                  </label>
                  <BerkasLink url={docUrls.similarity} label="Hasil Cek Similarity" />
                </div>
                <div className="relative">
                  <input
                    type="text"
                    disabled={!editUnlocked}
                    value={form.similarityIndex}
                    onChange={(e) => updateField('similarityIndex', e.target.value)}
                    placeholder="Contoh: 14"
                    className={`${inputBase} pr-8 ${
                      fieldErrors.similarityIndex ? errInputCls : ''
                    }`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10.5px] font-semibold text-[#64748B]">
                    %
                  </span>
                </div>
                {fieldErrors.similarityIndex && (
                  <p className="mt-1 text-[10px] font-semibold text-rose-600">
                    {fieldErrors.similarityIndex}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-3.5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-[10px] font-bold text-[#1E293B]">
                  Sertifikat Kegiatan/Kepanitiaan/Kompetisi Level
                  (Internasional/Nasional/Regional/Lokal)
                </label>
                <BerkasLink url={docUrls.kegiatan} label="Sertifikat Kegiatan" />
              </div>
              <input
                type="text"
                disabled={!editUnlocked}
                value={form.sertifikatKegiatan}
                onChange={(e) => updateField('sertifikatKegiatan', e.target.value)}
                placeholder="Contoh: Kepanitiaan Universitas PORSENIGAMA 2023"
                className={`${inputBase} ${
                  fieldErrors.sertifikatKegiatan ? errInputCls : ''
                }`}
              />
              {fieldErrors.sertifikatKegiatan && (
                <p className="mt-1 text-[10px] font-semibold text-rose-600">
                  {fieldErrors.sertifikatKegiatan}
                </p>
              )}
            </div>

            <div className="mt-3.5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-[10px] font-bold text-[#1E293B]">
                  Sertifikat Kompetensi
                </label>
                <BerkasLink url={docUrls.kompetensi} label="Sertifikat Kompetensi" />
              </div>
              <input
                type="text"
                disabled={!editUnlocked}
                value={form.sertifikatKompetensi}
                onChange={(e) => updateField('sertifikatKompetensi', e.target.value)}
                placeholder="Contoh: BNSP Associate Data Scientist 2025"
                className={`${inputBase} ${
                  fieldErrors.sertifikatKompetensi ? errInputCls : ''
                }`}
              />
              {fieldErrors.sertifikatKompetensi && (
                <p className="mt-1 text-[10px] font-semibold text-rose-600">
                  {fieldErrors.sertifikatKompetensi}
                </p>
              )}
            </div>

            <div className="mt-3.5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-[10px] font-bold text-[#1E293B]">
                  Status Pemeriksaan/Hukuman/Pelanggaran Etika
                </label>
                <BerkasLink url={docUrls.etik} label="Surat Keterangan Bebas Etik" />
              </div>
              <input
                type="text"
                disabled={!editUnlocked}
                value={form.statusEtik}
                onChange={(e) => updateField('statusEtik', e.target.value)}
                placeholder="Contoh: -"
                className={`${inputBase} ${fieldErrors.statusEtik ? errInputCls : ''}`}
              />
              {fieldErrors.statusEtik && (
                <p className="mt-1 text-[10px] font-semibold text-rose-600">
                  {fieldErrors.statusEtik}
                </p>
              )}
            </div>
          </div>

          {hasUnsavedLocal && editUnlocked && !submitError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-[10.5px] text-amber-800">
              <Info size={14} className="shrink-0 text-amber-600" />
              <span>
                Perubahan isian tersimpan otomatis di browser (draf lokal). Klik{' '}
                <strong>Simpan Data</strong> untuk mengirim ke server.
              </span>
            </div>
          )}

          {submitError && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[11px] text-rose-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">Gagal Menyimpan Data ke Server</p>
                <p className="mt-0.5">{submitError}</p>
              </div>
            </div>
          )}

          {editUnlocked && (
            <div className="mt-5 flex flex-col-reverse justify-end gap-2.5 border-t border-[#F1F5F9] pt-4 sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                className="h-[36px] rounded-xl border border-[#E2E8F0] bg-white px-5 text-[10.5px] font-bold text-[#334155] transition hover:bg-[#F8FAFC]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#0A477F] px-5 text-[10.5px] font-bold text-white transition hover:bg-[#083866] disabled:opacity-60"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                Simpan Data
              </button>
            </div>
          )}
        </form>
      </div>

      {docViewer && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDocViewer()
          }}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[88vh] w-full max-w-[760px] flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3.5">
              <div className="min-w-0">
                <h4 className="truncate text-[13.5px] font-bold text-[#0F172A]">
                  {docViewer.label}
                </h4>
                <p className="truncate text-[10px] text-[#64748B]">
                  {identity.nama} ({identity.nim})
                </p>
              </div>
              <div className="flex items-center gap-2">
                {docViewer.url && (
                  <button
                    type="button"
                    onClick={() => window.open(docViewer.url, '_blank', 'noopener,noreferrer')}
                    className="inline-flex h-[30px] items-center gap-1 rounded-lg bg-[#0A477F] px-3 text-[10px] font-bold text-white hover:bg-[#083866]"
                  >
                    Buka Tab Baru <ExternalLink size={11} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeDocViewer}
                  className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[#F8FAFC] p-4">
              {docViewer.loading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-[11px] text-[#64748B]">
                  <Loader2 size={15} className="animate-spin" /> Memuat berkas terproteksi...
                </div>
              ) : docViewer.error ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] text-amber-800">
                  <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                  <span>{docViewer.error}</span>
                </div>
              ) : (
                <iframe
                  title={docViewer.label}
                  src={docViewer.url}
                  className="h-[65vh] w-full rounded-xl border border-[#CBD5E1] bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* =========================================================
   MODAL KONFIRMASI KIRIM DRAF KE MAHASISWA & AKSI MASSAL
========================================================= */
function SendDraftModal({ prodiKode, periodeLabel, rows, busy, onClose, onConfirm }) {
  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-[440px] rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 text-[#94A3B8] hover:text-[#0F172A]"
        >
          <X size={18} />
        </button>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#D97706]">
          <Send size={22} />
        </div>
        <h3 className="mt-4 text-center text-[15px] font-bold text-[#0F172A]">
          Kirim Draf Berita Acara ke Mahasiswa?
        </h3>
        <p className="mt-1.5 text-center text-[10.5px] leading-relaxed text-[#64748B]">
          Sistem akan mengirim draf Berita Acara Yudisium untuk seluruh mahasiswa terverifikasi
          pada program studi ini agar dapat diperiksa dan dikonfirmasi.
        </p>

        <div className="mt-4 space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[10.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#64748B]">Program Studi</span>
            <span className="font-bold text-[#0F172A]">{prodiKode || '-'}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#64748B]">Periode Yudisium</span>
            <span className="font-bold text-[#0F172A]">{periodeLabel || '-'}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#64748B]">Total Penerima</span>
            <span className="font-bold text-[#0F172A]">{rows.length} Mahasiswa</span>
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] flex-1 rounded-xl border border-[#CBD5E1] bg-white text-[10.5px] font-bold text-[#475569] hover:bg-[#F1F5F9]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="flex h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0A477F] text-[10.5px] font-bold text-white hover:bg-[#083866] disabled:opacity-60"
          >
            {busy ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
            Ya, Kirim Sekarang
          </button>
        </div>
      </div>
    </div>
  )
}

function ConfirmActionModal({
  icon: Icon,
  tone = 'blue',
  title,
  description,
  rows,
  confirmLabel,
  busy,
  onClose,
  onConfirm,
}) {
  const tones = {
    blue: 'bg-[#E0ECFB] text-[#0A477F]',
    amber: 'bg-[#FEF3C7] text-[#D97706]',
    green: 'bg-[#E6F4EA] text-[#137333]',
  }
  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-[460px] rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 text-[#94A3B8] hover:text-[#0F172A]"
        >
          <X size={18} />
        </button>
        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${tones[tone]}`}
        >
          <Icon size={22} />
        </div>
        <h3 className="mt-4 text-center text-[15px] font-bold text-[#0F172A]">{title}</h3>
        <p className="mt-1.5 text-center text-[11px] leading-relaxed text-[#64748B]">
          {description}
        </p>
        <div className="mt-4 max-h-[160px] space-y-1 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px]">
          {rows.map((r, idx) => {
            const idInfo = getStudentDisplayIdentity(r)
            return (
              <div key={r.id} className="flex justify-between gap-3 text-[#334155]">
                <span className="truncate">
                  {idx + 1}. {idInfo.nama}
                </span>
                <span className="shrink-0 text-[#64748B]">{idInfo.nim}</span>
              </div>
            )
          })}
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] flex-1 rounded-xl border border-[#CBD5E1] bg-white text-[10.5px] font-bold text-[#475569] hover:bg-[#F1F5F9]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="flex h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0A477F] text-[10.5px] font-bold text-white hover:bg-[#083866] disabled:opacity-60"
          >
            {busy && <Loader2 size={12} className="animate-spin" />} {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

/* =========================================================
   MODAL HASIL PENGIRIMAN / AKSI MASSAL
========================================================= */
function ResultModal({ title, subtitle, results, footnote, ctaLabel = 'Selesai', onClose }) {
  const okCount = results.filter((r) => r.ok).length
  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-[460px] rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 text-[#94A3B8] hover:text-[#0F172A]"
        >
          <X size={18} />
        </button>

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4EA] text-[#137333]">
          <MailCheck size={22} />
        </div>

        <h3 className="mt-3.5 text-center text-[15px] font-bold text-[#0F172A]">{title}</h3>
        <p className="mt-1 text-center text-[10.5px] leading-relaxed text-[#64748B]">
          {subtitle || `${okCount} dari ${results.length} berhasil diproses.`}
        </p>

        <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <div className="mb-2 flex items-center justify-between border-b border-[#E2E8F0] pb-2">
            <span className="text-[8.5px] font-bold uppercase tracking-wider text-[#64748B]">
              RINCIAN PENGIRIMAN / PROSES
            </span>
            <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[8.5px] font-bold text-[#137333]">
              {okCount}/{results.length} TERKIRIM
            </span>
          </div>
          <div className="max-h-[190px] space-y-1.5 overflow-y-auto text-[10.5px]">
            {results.map((r, idx) => (
              <div key={r.id} className="flex items-start justify-between gap-3 text-[#334155]">
                <span className="truncate">
                  {idx + 1}. {r.nama}
                </span>
                {r.ok ? (
                  <span className="flex shrink-0 items-center gap-1 text-[9.5px] font-bold text-[#137333]">
                    <Check size={11} /> Terkirim
                  </span>
                ) : (
                  <span className="max-w-[200px] text-right text-[9.5px] font-semibold text-[#DC2626]">
                    {r.message}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {footnote && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#0A477F]/20 bg-[#F0F7FF] p-3 text-[10px] leading-4 text-[#0A477F]">
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{footnote}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 h-[38px] w-full rounded-xl bg-[#0A477F] text-[10.5px] font-bold text-white transition hover:bg-[#083866]"
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  )
}

/* =========================================================
   MODAL DOKUMEN DRAFT / SAH BERITA ACARA YUDISIUM
========================================================= */
function injectMetaIntoHtml(html, { nomorSurat, tanggalFormatted }) {
  if (!html || typeof html !== 'string') return html
  let out = html
  if (nomorSurat) {
    out = out.replace(
      /(Nomor(?:\s+Surat|\s+Dokumen)?\s*:\s*(?:<[^>]+>)*)([-–—\s]*)(<|\n|$)/i,
      `$1<strong>${nomorSurat}</strong>$3`
    )
  }
  if (tanggalFormatted) {
    out = out.replace(
      /(Tanggal(?:\s+Surat|\s+Dokumen)?\s*:\s*(?:<[^>]+>)*)([-–—\s]*)(<|\n|$)/i,
      `$1<strong>${tanggalFormatted}</strong>$3`
    )
  }
  return out
}

function DraftPreviewModal({
  title,
  html,
  loading,
  error,
  draftDocData,
  onClose,
  onDownload,
  downloading,
}) {
  const handlePrintPdf = () => {
    if (onDownload) {
      onDownload()
      return
    }
    window.print()
  }

  const displayHtml = html
    ? injectMetaIntoHtml(html, {
        nomorSurat: draftDocData?.nomorSurat,
        tanggalFormatted: draftDocData?.tanggalFormatted,
      })
    : ''

  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs sm:p-5">
      <div className="relative flex max-h-[92vh] w-full max-w-[920px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-4">
          <div>
            <h3 className="text-[15px] font-bold text-[#0F172A]">
              {title || 'Dokumen Draft Berita Acara Yudisium'}
            </h3>
            <p className="text-[10px] text-[#64748B]">Pratinjau penuh surat Berita Acara</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={downloading}
              className="flex h-[34px] items-center gap-1.5 rounded-xl bg-[#0A477F] px-3.5 text-[10.5px] font-bold text-white transition hover:bg-[#083866] disabled:opacity-60"
            >
              {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
              Unduh Draft Berita Acara (PDF)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-4 sm:p-6">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-16 text-[11px] text-[#64748B]">
              <Loader2 size={15} className="animate-spin" /> Memuat pratinjau dokumen...
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-[11px] text-rose-700">
              {error}
            </div>
          )}

          {displayHtml ? (
            <iframe
              title="Pratinjau Berita Acara"
              sandbox=""
              srcDoc={displayHtml}
              className="h-[68vh] w-full rounded-xl border border-[#CBD5E1] bg-white"
            />
          ) : (
            !loading &&
            !error &&
            draftDocData && (
              <div className="mx-auto max-w-[780px] rounded-xl border border-[#CBD5E1] bg-white p-6 text-[#0F172A] shadow-xs sm:p-10">
                <div className="border-b-2 border-[#0F172A] pb-3 text-center">
                  <p className="text-[11px] font-bold tracking-wide">
                    UNIVERSITAS GADJAH MADA • SEKOLAH VOKASI
                  </p>
                  <p className="text-[12px] font-extrabold tracking-wide">
                    DEPARTEMEN TEKNIK ELEKTRO DAN INFORMATIKA
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#475569]">
                    Program Studi Sarjana Terapan {draftDocData.prodiNama}
                  </p>
                </div>

                <div className="mt-5 text-center">
                  <h4 className="text-[13px] font-extrabold uppercase tracking-wide">
                    BERITA ACARA YUDISIUM
                  </h4>
                  <p className="mt-0.5 text-[10.5px] text-[#334155]">
                    Nomor: <strong>{draftDocData.nomorSurat || '-'}</strong>
                  </p>
                  <p className="mt-0.5 text-[10px] text-[#475569]">
                    Tanggal: <strong>{draftDocData.tanggalFormatted || '-'}</strong>
                  </p>
                </div>

                <p className="mt-5 text-justify text-[10.5px] leading-relaxed text-[#1E293B]">
                  Pada hari ini, <strong>{draftDocData.tanggalFormatted}</strong>, Program Studi
                  Sarjana Terapan <strong>{draftDocData.prodiNama}</strong>, Departemen Teknik
                  Elektro dan Informatika, Sekolah Vokasi, Universitas Gadjah Mada telah
                  melaksanakan rapat pleno evaluasi kelulusan yudisium untuk{' '}
                  <strong>{draftDocData.periodeLabel}</strong> dengan rincian data kelulusan
                  mahasiswa sebagai berikut:
                </p>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse border border-[#CBD5E1] text-[9.5px]">
                    <thead>
                      <tr className="bg-[#F1F5F9] text-left font-bold text-[#0F172A]">
                        <th className="border border-[#CBD5E1] px-2.5 py-2 text-center">No</th>
                        <th className="border border-[#CBD5E1] px-2.5 py-2">Nama &amp; NIM</th>
                        <th className="border border-[#CBD5E1] px-2.5 py-2 text-center">
                          IPK / SKS / D
                        </th>
                        <th className="border border-[#CBD5E1] px-2.5 py-2 text-center">
                          Predikat
                        </th>
                        <th className="border border-[#CBD5E1] px-2.5 py-2">
                          Similarity &amp; Skor Inggris
                        </th>
                        <th className="border border-[#CBD5E1] px-2.5 py-2">
                          Judul PA, Sertifikat Kompetensi &amp; Kegiatan
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {draftDocData.rows.map((r, i) => (
                        <tr key={r.id} className="align-top">
                          <td className="border border-[#CBD5E1] px-2.5 py-2 text-center">
                            {i + 1}
                          </td>
                          <td className="border border-[#CBD5E1] px-2.5 py-2">
                            <p className="font-bold">{r.nama}</p>
                            <p className="text-[#475569]">{r.nim}</p>
                          </td>
                          <td className="border border-[#CBD5E1] px-2.5 py-2 text-center">
                            {r.draft.ipk || '-'} / {r.draft.sksDitempuh || '-'} /{' '}
                            {r.draft.jumlahNilaiD || '0'}
                          </td>
                          <td className="border border-[#CBD5E1] px-2.5 py-2 text-center font-semibold">
                            {r.predikat}
                          </td>
                          <td className="border border-[#CBD5E1] px-2.5 py-2">
                            <p>
                              Similarity:{' '}
                              {r.draft.similarityIndex ? `${r.draft.similarityIndex}%` : '-'}
                            </p>
                            <p>{r.draft.skorBahasaInggris || '-'}</p>
                          </td>
                          <td className="space-y-0.5 border border-[#CBD5E1] px-2.5 py-2">
                            <p>
                              <strong>PA ({r.draft.judulPaStatus || '-'}):</strong>{' '}
                              {r.draft.judulPa || '-'}
                            </p>
                            <p>
                              <strong>Kompetensi:</strong> {r.draft.sertifikatKompetensi || '-'}
                            </p>
                            <p>
                              <strong>Kegiatan:</strong> {r.draft.sertifikatKegiatan || '-'}
                            </p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="mt-5 text-[10.5px] text-[#1E293B]">
                  Demikian Berita Acara Yudisium ini dibuat dengan sesungguhnya untuk dapat
                  dipergunakan sebagaimana mestinya.
                </p>

                <div className="mt-7 grid grid-cols-2 gap-6 text-center text-[10px]">
                  <div>
                    <p>Mengetahui,</p>
                    <p className="font-semibold">Ketua Departemen TEDI</p>
                    <div className="mt-12 text-[9px] italic text-[#94A3B8]">
                      (Menunggu Persetujuan Kadep)
                    </div>
                  </div>
                  <div>
                    <p>Yogyakarta, {draftDocData.tanggalFormatted}</p>
                    <p className="font-semibold">
                      Ketua Program Studi {draftDocData.prodiKode}
                    </p>
                    <div className="mx-auto mt-10 inline-block rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-[9px] font-semibold text-[#B45309]">
                      Menunggu Tanda Tangan Elektronik Kaprodi
                    </div>
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}

/* =========================================================
   KOMPONEN UTAMA BERITA ACARA
========================================================= */
function toInputDateBa(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// Tanggal dokumen BA + durasi; bulan tidak meluap (31 Januari + 1 bulan = 28 Februari), sama dengan server
function hitungAkhirSkorsing(tanggalDokumen, durasi, satuan) {
  const base = tanggalDokumen ? new Date(`${String(tanggalDokumen).slice(0, 10)}T00:00:00`) : new Date()
  if (Number.isNaN(base.getTime())) return ''
  const num = Math.max(1, Number(durasi) || 1)
  const next = new Date(base.getTime())
  if (satuan === 'hari') {
    next.setDate(next.getDate() + num)
  } else if (satuan === 'minggu') {
    next.setDate(next.getDate() + num * 7)
  } else {
    const months = satuan === 'tahun' ? num * 12 : num
    const day = next.getDate()
    next.setDate(1)
    next.setMonth(next.getMonth() + months)
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
    next.setDate(Math.min(day, lastDay))
  }
  return toInputDateBa(next)
}

function SkorsingDraftModal({ rows, tanggalDokumen, busy, onClose, onConfirm }) {
  const [durasi, setDurasi] = useState(4)
  const [satuan, setSatuan] = useState('bulan')
  const [tanggalBerakhir, setTanggalBerakhir] = useState(() => hitungAkhirSkorsing(tanggalDokumen, 4, 'bulan'))
  const [manual, setManual] = useState(false)
  const [alasan, setAlasan] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const minTanggal = tanggalDokumen ? String(tanggalDokumen).slice(0, 10) : undefined

  const ubahDurasi = (val, unit) => {
    const parsed = Math.max(1, Number(val) || 1)
    setDurasi(parsed)
    setSatuan(unit)
    if (!manual) setTanggalBerakhir(hitungAkhirSkorsing(tanggalDokumen, parsed, unit))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!alasan.trim()) return setErrorMsg('Keterangan / alasan skorsing wajib diisi.')
    if (minTanggal && tanggalBerakhir && tanggalBerakhir < minTanggal) {
      return setErrorMsg('Tanggal berakhir skorsing tidak boleh lebih awal dari tanggal dokumen.')
    }
    setErrorMsg('')
    try {
      await onConfirm({
        durasi: Number(durasi) || 1,
        satuan,
        tanggal_berakhir: manual ? tanggalBerakhir || null : null,
        alasan: alasan.trim(),
      })
    } catch (err) {
      setErrorMsg(errorMessage(err, 'Gagal menyimpan skorsing'))
    }
  }

  const fieldCls =
    'h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-[10.5px] text-[#1E293B] outline-none transition placeholder:text-[#94A3B8] focus:border-[#0A477F]'

  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-[460px] rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 text-[#94A3B8] hover:text-[#0F172A]"
        >
          <X size={18} />
        </button>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#DC2626]">
          <AlertTriangle size={22} />
        </div>
        <h3 className="mt-4 text-center text-[15px] font-bold text-[#0F172A]">
          Tandai Skorsing &amp; Keluarkan dari Draf
        </h3>
        <p className="mt-1.5 text-center text-[10.5px] leading-relaxed text-[#64748B]">
          Mahasiswa yang diskors dikeluarkan dari draf Berita Acara periode ini. Data pengajuannya
          tetap tersimpan.
        </p>

        <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[10.5px]">
          <p className="text-[9px] font-bold uppercase tracking-wider text-[#64748B]">
            Mahasiswa Terpilih ({rows.length})
          </p>
          <ul className="mt-1.5 max-h-28 space-y-1 overflow-y-auto">
            {rows.map((st) => {
              const idInfo = getStudentDisplayIdentity(st)
              return (
                <li key={st.id} className="font-bold text-[#0F172A]">
                  {idInfo.nama} <span className="font-normal text-[#64748B]">({idInfo.nim})</span>
                </li>
              )
            })}
          </ul>
        </div>

        <label className="mt-4 block text-[10.5px] font-bold text-[#334155]">
          Durasi Skorsing <span className="text-[#DC2626]">*</span>
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            type="number"
            min={1}
            value={durasi}
            onChange={(e) => ubahDurasi(e.target.value, satuan)}
            className={fieldCls}
          />
          <select
            value={satuan}
            onChange={(e) => ubahDurasi(durasi, e.target.value)}
            className={fieldCls}
          >
            <option value="hari">Hari</option>
            <option value="minggu">Minggu</option>
            <option value="bulan">Bulan</option>
            <option value="tahun">Tahun</option>
          </select>
        </div>

        <label className="mt-4 block text-[10.5px] font-bold text-[#334155]">
          Tanggal Berakhir Skorsing (Otomatis / Opsional Edit)
        </label>
        <input
          type="date"
          min={minTanggal}
          value={tanggalBerakhir}
          onChange={(e) => {
            setTanggalBerakhir(e.target.value)
            setManual(true)
          }}
          className={`mt-1.5 ${fieldCls}`}
        />
        <p className="mt-1 text-[9.5px] text-[#64748B]">Dihitung dari tanggal dokumen Berita Acara + durasi.</p>

        <label className="mt-4 block text-[10.5px] font-bold text-[#334155]">
          Keterangan / Alasan Skorsing <span className="text-[#DC2626]">*</span>
        </label>
        <textarea
          rows={3}
          value={alasan}
          onChange={(e) => setAlasan(e.target.value)}
          placeholder="Tuliskan alasan atau catatan skorsing..."
          className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-[10.5px] text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#0A477F]"
        />

        {errorMsg && (
          <p className="mt-3 flex items-start gap-1.5 text-[10.5px] font-medium text-[#B91C1C]">
            <AlertCircle size={13} className="mt-0.5 shrink-0" /> {errorMsg}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            className="h-[36px] flex-1 rounded-xl border border-[#CBD5E1] bg-white text-[10.5px] font-bold text-[#475569] hover:bg-[#F1F5F9]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={busy}
            className="flex h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] text-[10.5px] font-bold text-white hover:bg-[#B91C1C] disabled:opacity-60"
          >
            {busy ? <Loader2 size={12} className="animate-spin" /> : null}
            Simpan &amp; Keluarkan dari Draf
          </button>
        </div>
      </form>
    </div>
  )
}

export default function BeritaAcara() {
  const navigate = useNavigate()
  const profileRef = useRef(null)
  const noticeTimerRef = useRef(null)

  const [user] = useState(() => getUser())
  const [profileOpen, setProfileOpen] = useState(false)
  const displayName = user?.nama || user?.name || 'Staf Akademik'

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [pengajuan, setPengajuan] = useState([])
  const [prodis, setProdis] = useState([])
  const [events, setEvents] = useState([])
  const [notice, setNotice] = useState(null)

  const [savedConfigs, setSavedConfigs] = useState(() => readJsonStorage(CONFIG_STORAGE_KEY, {}))
  const [nomorSurat, setNomorSurat] = useState('')
  const [tanggalSurat, setTanggalSurat] = useState('')
  const [pickedEventId, setPickedEventId] = useState('')
  const [isConfigSaved, setIsConfigSaved] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [skorsingPilihan, setSkorsingPilihan] = useState(() => new Set())
  const [skorsingOpen, setSkorsingOpen] = useState(false)
  const [skorsingBusy, setSkorsingBusy] = useState(false)

  const [localDrafts, setLocalDrafts] = useState(() => readJsonStorage(DRAFTS_STORAGE_KEY, {}))
  const [submittedBaMap, setSubmittedBaMap] = useState(() =>
    readJsonStorage(SUBMITTED_BA_STORAGE_KEY, {})
  )

  const [editingStudent, setEditingStudent] = useState(null)
  const [savingStudent, setSavingStudent] = useState(false)

  const [activeTab, setActiveTab] = useState('active')
  const [pickedProdiId, setPickedProdiId] = useState('')
  const [selectedBaKey, setSelectedBaKey] = useState(null)

  const [search, setSearch] = useState('')
  const [filterAtribut, setFilterAtribut] = useState('')
  const [filterKonfirmasi, setFilterKonfirmasi] = useState('')
  const [page, setPage] = useState(1)

  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState(null)
  const [preview, setPreview] = useState(null)
  const [downloading, setDownloading] = useState(false)

  const selectedProdiId = pickedProdiId || (prodis[0] ? String(prodis[0].id) : '')
  const selectedProdi = prodis.find((p) => String(p.id) === selectedProdiId) || null

  const effectiveEvent =
    events.find((e) => String(e.id) === String(pickedEventId)) ||
    events.find((e) => e.is_active) ||
    events[0] ||
    null
  const effectiveEventId = effectiveEvent ? String(effectiveEvent.id) : ''

  const configScopeKey = `${selectedProdiId || 'default'}__${effectiveEventId || 'default'}`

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

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    }
  }, [])

  const enrichedPengajuan = useMemo(
    () =>
      pengajuan.map((p) => {
        const baInfo = resolveBeritaAcaraInfo(p, submittedBaMap)
        const idInfo = getStudentDisplayIdentity(p)
        return {
          ...p,
          nama: idInfo.nama,
          nim: idInfo.nim,
          beritaAcaraId: baInfo.baId || p.beritaAcaraId || '',
          beritaAcaraGroupKey: baInfo.groupKey || '',
          beritaAcaraStatus: baInfo.baStatus || p.beritaAcaraStatus || '',
          baNomorSurat: baInfo.nomorSurat || '',
          baTanggalSurat: baInfo.tanggalSurat || '',
          baPeriode: baInfo.periode || '',
          baEventId: baInfo.eventId || p.eventId,
        }
      }),
    [pengajuan, submittedBaMap]
  )

  const prodiStudents = useMemo(
    () =>
      enrichedPengajuan.filter(
        (p) =>
          String(p.prodiId) === selectedProdiId &&
          isInSelectedEvent(p, effectiveEventId) &&
          !p.beritaAcaraGroupKey &&
          !isStudentSuspendedOrRemovedFromDraft(p)
      ),
    [enrichedPengajuan, selectedProdiId, effectiveEventId]
  )

  const activeBaId = useMemo(() => {
    const found = enrichedPengajuan.find(
      (p) =>
        String(p.prodiId) === selectedProdiId &&
        isInSelectedEvent(p, effectiveEventId) &&
        p.beritaAcaraId &&
        !String(p.beritaAcaraId).startsWith('ba-')
    )
    return found?.beritaAcaraId || ''
  }, [enrichedPengajuan, selectedProdiId, effectiveEventId])

  useEffect(() => {
    const serverRow = enrichedPengajuan.find(
      (p) =>
        String(p.prodiId) === selectedProdiId &&
        isInSelectedEvent(p, effectiveEventId) &&
        (p.baNomorSurat || p.baTanggalSurat)
    )
    const stored = savedConfigs[configScopeKey] || null
    const resolvedNomor = serverRow?.baNomorSurat || stored?.nomorSurat || ''
    const resolvedTanggal = serverRow?.baTanggalSurat || stored?.tanggalSurat || ''

    setNomorSurat(resolvedNomor)
    setTanggalSurat(resolvedTanggal)
    if (!pickedEventId && stored?.eventId) {
      setPickedEventId(String(stored.eventId))
    }
    setIsConfigSaved(Boolean(resolvedNomor || resolvedTanggal))
  }, [configScopeKey, savedConfigs, enrichedPengajuan, selectedProdiId, effectiveEventId, pickedEventId])

  const loadAll = useCallback(
    () =>
      Promise.all([
        listPengajuanStaf(),
        listProgramStudi().catch(() => []),
        listEvents().catch(() => []),
      ])
        .then(([pengajuanRes, prodiRes, eventRes]) => {
          const normalized = pengajuanRes.map(normalizePengajuan)
          setPengajuan(normalized)
          setProdis(prodiRes.map(normalizeProdi))
          setEvents(eventRes)

          setLocalDrafts((prev) => {
            const cached = readJsonStorage(DRAFTS_STORAGE_KEY, {})
            const base = { ...cached, ...prev }
            const next = { ...base }
            normalized.forEach((item) => {
              const serverDraft = extractStudentDraft(item)
              next[item.id] = mergeDrafts(serverDraft, base[item.id])
            })
            writeJsonStorage(DRAFTS_STORAGE_KEY, next)
            return next
          })

          setSubmittedBaMap((prev) => {
            const next = { ...prev }
            let changed = false
            normalized.forEach((item) => {
              const baStatus = item?.beritaAcaraStatus
              if (baStatus && SUBMITTED_BA_STATUSES.has(baStatus) && next[String(item.id)]) {
                delete next[String(item.id)]
                changed = true
              }
            })
            if (changed) writeJsonStorage(SUBMITTED_BA_STORAGE_KEY, next)
            return next
          })

          setLoadError('')
        })
        .catch((err) => setLoadError(errorMessage(err, 'Gagal memuat data berita acara')))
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

  const flash = useCallback((type, text) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    setNotice({ type, text })
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null)
    }, 7000)
  }, [])

  const periodeLabel = effectiveEvent
    ? `${effectiveEvent.nama_event}${effectiveEvent.periode ? ` (${effectiveEvent.periode})` : ''}`
    : ''

  const handleSaveConfig = async () => {
    const cleanNomor = nomorSurat.trim()
    const evId = effectiveEvent ? String(effectiveEvent.id) : ''
    const payload = {}
    if (cleanNomor) {
      payload.nomor_surat = cleanNomor
      payload.nomor_dokumen = cleanNomor
    }
    if (tanggalSurat) {
      payload.tanggal_surat = tanggalSurat
      payload.tanggal_dokumen = tanggalSurat
    }
    if (effectiveEvent?.periode) {
      payload.periode = effectiveEvent.periode
    }

    setSavingConfig(true)
    try {
      if (activeBaId && Object.keys(payload).length > 0) {
        await updateBeritaAcaraMeta(activeBaId, payload)
      }

      const entry = {
        nomorSurat: cleanNomor,
        tanggalSurat,
        eventId: evId,
        periode: periodeLabel,
      }
      setSavedConfigs((prev) => {
        const next = {
          ...prev,
          [configScopeKey]: entry,
        }
        writeJsonStorage(CONFIG_STORAGE_KEY, next)
        return next
      })
      setIsConfigSaved(true)
      flash(
        'success',
        activeBaId
          ? 'Konfigurasi dokumen Berita Acara berhasil disimpan ke server.'
          : 'Konfigurasi disimpan sementara. Nomor surat akan dikirim ke server saat Berita Acara dibuat/diajukan.'
      )
      if (activeBaId) {
        await loadAll()
      }
    } catch (err) {
      setIsConfigSaved(false)
      flash(
        'error',
        errorMessage(err, 'Gagal menyimpan konfigurasi dokumen Berita Acara ke server.')
      )
    } finally {
      setSavingConfig(false)
    }
  }

  const countLengkap = prodiStudents.filter(
    (st) => statusAtribut(st, localDrafts) === 'LENGKAP'
  ).length
  const allAtributLengkap = prodiStudents.length > 0 && countLengkap === prodiStudents.length

  const countTerkonfirmasi = prodiStudents.filter(
    (st) => statusKonfirmasi(st) === 'TERKONFIRMASI'
  ).length
  const allConfirmed = prodiStudents.length > 0 && countTerkonfirmasi === prodiStudents.length

  const targets = useMemo(
    () => ({
      send: prodiStudents.filter(
        (p) =>
          [
            'checking_akademik',
            'verified_akademik',
            'student_revision_requested',
            'waiting_student_confirmation',
          ].includes(p.status) && statusAtribut(p, localDrafts) === 'LENGKAP'
      ),
      checklist: prodiStudents.filter(
        (p) =>
          p.status === 'confirmed_by_student' &&
          statusAtribut(p, localDrafts) === 'LENGKAP' &&
          statusKonfirmasi(p) === 'TERKONFIRMASI'
      ),
      ajukan: prodiStudents.filter(
        (p) =>
          ['final_checked_akademik', 'confirmed_by_student'].includes(p.status) &&
          statusAtribut(p, localDrafts) === 'LENGKAP' &&
          statusKonfirmasi(p) === 'TERKONFIRMASI'
      ),
    }),
    [prodiStudents, localDrafts]
  )

  const canAjukanKaprodi =
    prodiStudents.length > 0 &&
    targets.ajukan.length === prodiStudents.length &&
    allAtributLengkap &&
    allConfirmed

  const needRevision = prodiStudents.filter((p) => p.status === 'student_revision_requested')

  const returnedBaList = useMemo(
    () =>
      enrichedPengajuan.filter(
        (p) =>
          String(p.prodiId) === selectedProdiId &&
          isInSelectedEvent(p, effectiveEventId) &&
          isBaRevision(p.beritaAcaraStatus) &&
          !isStudentSuspendedOrRemovedFromDraft(p)
      ),
    [enrichedPengajuan, selectedProdiId, effectiveEventId]
  )

  // Skorsing hanya bisa dipilih saat BA prodi ini dikembalikan Kaprodi, Manit, atau Kadep
  const isBaDikembalikan = returnedBaList.length > 0
  const skorsingRows = isBaDikembalikan
    ? prodiStudents.filter((p) => skorsingPilihan.has(String(p.id)))
    : []

  const toggleSkorsing = (id) => {
    setSkorsingPilihan((prev) => {
      const next = new Set(prev)
      if (next.has(String(id))) next.delete(String(id))
      else next.add(String(id))
      return next
    })
  }

  const handleSkorsing = async (body) => {
    setSkorsingBusy(true)
    try {
      const res = await skorsingBeritaAcara(activeBaId, {
        ...body,
        pengajuan_ids: skorsingRows.map((p) => Number(p.id)),
      })
      setSkorsingOpen(false)
      setSkorsingPilihan(new Set())
      await loadAll()
      flash('success', res?.message || 'Mahasiswa dikeluarkan dari draf Berita Acara karena skorsing.')
    } finally {
      setSkorsingBusy(false)
    }
  }

  const baGroups = useMemo(() => {
    const map = new Map()
    enrichedPengajuan
      .filter((p) => Boolean(p.beritaAcaraGroupKey))
      .forEach((p) => {
        const key = String(p.beritaAcaraGroupKey)
        if (!map.has(key)) {
          const ev = events.find((e) => String(e.id) === String(p.baEventId || p.eventId))
          const scopeKey = `${p.prodiId || 'default'}__${ev?.id || p.eventId || 'default'}`
          const cfg = savedConfigs[scopeKey] || {}

          const resolvedNomor = pick(p.baNomorSurat, cfg.nomorSurat)
          const resolvedTanggalRaw = pick(p.baTanggalSurat, cfg.tanggalSurat, ev?.tgl_yudisium)
          const resolvedTanggal = resolvedTanggalRaw ? formatDate(resolvedTanggalRaw) : '-'
          const resolvedEventNama = pick(
            p.baPeriode,
            cfg.periode,
            ev?.nama_event,
            p.eventName,
            'Periode Yudisium'
          )

          map.set(key, {
            key,
            id: p.beritaAcaraId || key,
            prodiId: p.prodiId,
            prodiNama: p.prodiNama,
            eventNama: resolvedEventNama,
            eventPeriode: ev
              ? `Pendaftaran: ${ev.tgl_mulai ? formatDate(ev.tgl_mulai) : '-'} - ${
                  ev.tgl_selesai ? formatDate(ev.tgl_selesai) : '-'
                }`
              : '',
            tanggalYudisium: resolvedTanggal,
            tanggalRaw: resolvedTanggalRaw,
            nomorSurat: resolvedNomor || '-',
            status: p.beritaAcaraStatus || 'submitted',
            students: [],
          })
        }
        map.get(key).students.push(p)
      })
    return [...map.values()]
  }, [enrichedPengajuan, events, savedConfigs])

  const selectedBa = baGroups.find((g) => g.key === selectedBaKey) || null

  const filteredBaGroups = useMemo(() => {
    const q = search.toLowerCase().trim()
    if (!q) return baGroups
    return baGroups.filter(
      (g) =>
        g.eventNama.toLowerCase().includes(q) ||
        g.prodiNama.toLowerCase().includes(q) ||
        String(g.nomorSurat || '').toLowerCase().includes(q) ||
        g.students.some((s) => {
          const idInfo = getStudentDisplayIdentity(s)
          return (
            idInfo.nama.toLowerCase().includes(q) ||
            String(idInfo.nim).toLowerCase().includes(q)
          )
        })
    )
  }, [baGroups, search])

  const filteredStudents = useMemo(() => {
    const list = activeTab === 'history' ? selectedBa?.students || [] : prodiStudents
    const keyword = search.toLowerCase().trim()
    return list.filter((st) => {
      const idInfo = getStudentDisplayIdentity(st)
      const matchSearch =
        !keyword ||
        idInfo.nama.toLowerCase().includes(keyword) ||
        String(idInfo.nim).toLowerCase().includes(keyword)
      const matchAtribut = !filterAtribut || statusAtribut(st, localDrafts) === filterAtribut
      const matchKonfirmasi = !filterKonfirmasi || statusKonfirmasi(st) === filterKonfirmasi
      return matchSearch && matchAtribut && matchKonfirmasi
    })
  }, [activeTab, selectedBa, prodiStudents, search, filterAtribut, filterKonfirmasi, localDrafts])

  const showingGroups = activeTab === 'history' && !selectedBa
  const totalRows = showingGroups ? filteredBaGroups.length : filteredStudents.length
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const slice = (list) => list.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const handleSaveStudentDraft = async (student, formValues) => {
    setSavingStudent(true)
    try {
      const res = await savePenilaian(student.id, toPenilaianPayload(formValues))
      const fromServer = res ? extractStudentDraft(res) : {}
      const finalDraft = mergeDrafts(fromServer, formValues)

      setLocalDrafts((prev) => {
        const next = { ...prev, [student.id]: finalDraft }
        writeJsonStorage(DRAFTS_STORAGE_KEY, next)
        return next
      })

      setEditingStudent(null)
      flash(
        'success',
        `Data atribut Berita Acara untuk ${getStudentDisplayIdentity(student).nama} berhasil disimpan.`
      )
      await loadAll()
    } catch (err) {
      const { summary } = extractFieldErrors(err)
      flash(
        'error',
        `Gagal menyimpan data ${getStudentDisplayIdentity(student).nama}: ${summary}`
      )
      throw err
    } finally {
      setSavingStudent(false)
    }
  }

  const handleOpenDocument = async (url, label, student) => {
    if (!url) {
      flash(
        'error',
        `Tautan file ${label} untuk ${getStudentDisplayIdentity(student).nama} belum dilampirkan dari server. Silakan cek detail berkas di menu Pengajuan Yudisium.`
      )
      return
    }
    try {
      await openProtectedDocument(null, url)
    } catch (err) {
      flash('error', errorMessage(err, `Gagal membuka berkas ${label}.`))
    }
  }

  const runBulk = async (list, action) => {
    const out = []
    for (const st of list) {
      const idInfo = getStudentDisplayIdentity(st)
      try {
        await action(st)
        out.push({ id: st.id, nama: idInfo.nama, ok: true })
      } catch (err) {
        out.push({
          id: st.id,
          nama: idInfo.nama,
          ok: false,
          message: errorMessage(err, 'Gagal diproses'),
        })
      }
    }
    return out
  }

  const handleBulkSend = async () => {
    setBusy(true)
    const out = await runBulk(targets.send, async (st) => {
      const baId = st.beritaAcaraId || st.raw?.berita_acara_id || st.raw?.berita_acara?.id || null
      await kirimDraftBeritaAcara(baId, {
        pengajuan_id: Number(st.id),
        yudisium_event_id: effectiveEvent ? Number(effectiveEvent.id) : undefined,
        program_studi_id: selectedProdiId ? Number(selectedProdiId) : undefined,
      })
    })
    setBusy(false)
    setConfirm(null)
    setResults({
      title: 'Draft Berita Acara Berhasil Diproses!',
      subtitle: `Proses draft Berita Acara telah berhasil dijalankan untuk ${
        out.filter((x) => x.ok).length
      } mahasiswa Prodi ${selectedProdi?.kode || ''}.`,
      results: out,
      footnote:
        'Periksa status terbaru mahasiswa pada tabel setelah proses pengiriman draf selesai.',
      ctaLabel: 'Selesai',
    })
    loadAll()
  }

  const handleBulkChecklist = async () => {
    setBusy(true)
    const out = await runBulk(targets.checklist, (st) => checklistAkhir(st.id))
    setBusy(false)
    setConfirm(null)
    setResults({
      title: 'Hasil Checklist Akhir',
      subtitle: 'Mahasiswa yang lolos checklist akhir siap diajukan ke Kaprodi.',
      results: out,
      footnote: 'Mahasiswa yang lolos checklist akhir siap diajukan ke Kaprodi melalui Berita Acara.',
      ctaLabel: 'Selesai',
    })
    loadAll()
  }

  const handleAjukan = async () => {
    if (!canAjukanKaprodi) {
      setConfirm(null)
      return flash(
        'error',
        'Berita Acara belum dapat dikirim ke Kaprodi karena masih ada mahasiswa yang belum lengkap atau belum terkonfirmasi.'
      )
    }

    if (!effectiveEvent) {
      setConfirm(null)
      return flash(
        'error',
        'Belum ada periode yudisium. Buat periode terlebih dahulu di halaman Pengajuan Yudisium.'
      )
    }

    setBusy(true)
    try {
      const needChecklistFirst = targets.ajukan.filter((p) => p.status === 'confirmed_by_student')
      for (const st of needChecklistFirst) {
        await checklistAkhir(st.id)
      }

      const existingBaId =
        targets.ajukan.find((p) => p.beritaAcaraId)?.beritaAcaraId ||
        submittedBaMap[String(targets.ajukan[0]?.id)]?.baId

      const created = await ajukanBeritaAcara(existingBaId, {
        yudisium_event_id: Number(effectiveEvent.id),
        program_studi_id: Number(selectedProdiId),
        pengajuan_ids: targets.ajukan.map((p) => Number(p.id)),
      })

      const baId =
        created?.id ?? created?.berita_acara_id ?? created?.berita_acara?.id ?? existingBaId

      const meta = {}
      if (nomorSurat.trim()) {
        meta.nomor_surat = nomorSurat.trim()
        meta.nomor_dokumen = nomorSurat.trim()
      }
      if (tanggalSurat) {
        meta.tanggal_surat = tanggalSurat
        meta.tanggal_dokumen = tanggalSurat
      }
      if (effectiveEvent?.periode) meta.periode = effectiveEvent.periode

      let metaFailed = ''
      if (baId && !String(baId).startsWith('ba-') && Object.keys(meta).length > 0) {
        try {
          await updateBeritaAcaraMeta(baId, meta)
        } catch (err) {
          metaFailed = errorMessage(err, 'Gagal menyimpan nomor/tanggal surat')
        }
      }

      const groupKey = baId ? String(baId) : `ba-${selectedProdiId}-${effectiveEvent.id}`
      const configEntry = {
        nomorSurat: nomorSurat.trim(),
        tanggalSurat,
        eventId: String(effectiveEvent.id),
        periode: periodeLabel,
      }
      setSavedConfigs((prev) => {
        const next = {
          ...prev,
          [configScopeKey]: configEntry,
        }
        writeJsonStorage(CONFIG_STORAGE_KEY, next)
        return next
      })

      setSubmittedBaMap((prev) => {
        const next = { ...prev }
        targets.ajukan.forEach((st) => {
          next[String(st.id)] = {
            baId: baId || groupKey,
            groupKey,
            status: 'submitted',
            rawStatus: 'submitted',
            nomorSurat: nomorSurat.trim(),
            tanggalSurat,
            periode: periodeLabel,
            eventId: String(effectiveEvent.id),
          }
        })
        writeJsonStorage(SUBMITTED_BA_STORAGE_KEY, next)
        return next
      })

      setConfirm(null)
      await loadAll()
      flash(
        metaFailed ? 'error' : 'success',
        metaFailed
          ? `Berita Acara berhasil diajukan, tetapi metadata gagal disimpan: ${metaFailed}`
          : `Berita Acara ${selectedProdi?.kode || ''} berhasil dikirim ke Kaprodi.`
      )
    } catch (err) {
      setConfirm(null)
      flash('error', errorMessage(err, 'Gagal mengirim Berita Acara ke Kaprodi'))
    } finally {
      setBusy(false)
    }
  }

  const openHistoryPreview = async (baGroup) => {
    const baId = baGroup.id
    setPreview({
      baId,
      title: `Dokumen Berita Acara Yudisium • ${baGroup.eventNama || ''}`,
      html: '',
      loading: true,
      error: '',
      draftDocData: {
        prodiNama: baGroup.prodiNama || selectedProdi?.nama || '-',
        prodiKode: selectedProdi?.kode || '-',
        nomorSurat:
          baGroup.nomorSurat && baGroup.nomorSurat !== '-' ? baGroup.nomorSurat : nomorSurat.trim(),
        tanggalFormatted:
          baGroup.tanggalYudisium && baGroup.tanggalYudisium !== '-'
            ? baGroup.tanggalYudisium
            : tanggalSurat
            ? formatDate(tanggalSurat)
            : '-',
        periodeLabel: baGroup.eventNama || periodeLabel,
        rows: (baGroup.students || []).map((st) => {
          const idInfo = getStudentDisplayIdentity(st)
          return {
            id: st.id,
            nama: idInfo.nama,
            nim: idInfo.nim,
            predikat: getPredikatKelulusan(st, localDrafts),
            draft: localDrafts[st.id] || extractStudentDraft(st),
          }
        }),
      },
    })

    try {
      const data = await previewBeritaAcara(baId)
      const apiNomor = pick(
        data?.nomor_surat,
        data?.nomor_dokumen,
        data?.berita_acara?.nomor_surat,
        baGroup.nomorSurat !== '-' ? baGroup.nomorSurat : ''
      )
      const apiTanggalRaw = pick(
        data?.tanggal_surat,
        data?.tanggal_dokumen,
        data?.berita_acara?.tanggal_surat,
        baGroup.tanggalRaw
      )

      setPreview((prev) => ({
        ...prev,
        html: data?.html || '',
        loading: false,
        error: '',
        draftDocData: {
          ...prev.draftDocData,
          nomorSurat: apiNomor || prev.draftDocData?.nomorSurat || '-',
          tanggalFormatted: apiTanggalRaw
            ? formatDate(apiTanggalRaw)
            : prev.draftDocData?.tanggalFormatted || '-',
        },
      }))
    } catch (err) {
      setPreview((prev) => ({
        ...prev,
        html: '',
        loading: false,
        error: prev.draftDocData?.rows?.length ? '' : errorMessage(err, 'Gagal memuat pratinjau'),
      }))
    }
  }

  const openActiveDraftPreview = async () => {
    const formattedDate = tanggalSurat
      ? formatDate(tanggalSurat)
      : formatDate(new Date().toISOString().slice(0, 10))

    setPreview({
      baId: activeBaId || null,
      title: `Dokumen Draft Berita Acara Yudisium • ${effectiveEvent?.nama_event || 'Periode Aktif'}`,
      html: '',
      loading: Boolean(activeBaId),
      error: '',
      draftDocData: {
        prodiNama: selectedProdi?.nama || '-',
        prodiKode: selectedProdi?.kode || '-',
        nomorSurat: nomorSurat.trim() || '-',
        tanggalFormatted: formattedDate,
        periodeLabel: periodeLabel || 'Periode Yudisium Aktif',
        rows: prodiStudents.map((st) => {
          const idInfo = getStudentDisplayIdentity(st)
          return {
            id: st.id,
            nama: idInfo.nama,
            nim: idInfo.nim,
            predikat: getPredikatKelulusan(st, localDrafts),
            draft: localDrafts[st.id] || extractStudentDraft(st),
          }
        }),
      },
    })

    // Dokumen resmi dari server (template BA prodi); data tabel di atas hanya cadangan kalau gagal dimuat
    if (!activeBaId) return
    try {
      const data = await previewBeritaAcara(activeBaId)
      setPreview((prev) => ({ ...prev, html: data?.html || '', loading: false }))
    } catch {
      setPreview((prev) => ({ ...prev, html: '', loading: false }))
    }
  }

  const handleDownload = async (baId) => {
    if (!baId || String(baId).startsWith('ba-')) {
      window.print()
      return
    }
    setDownloading(true)
    try {
      const blob = await exportBeritaAcara(baId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = blob.name || `berita-acara-${baId}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      flash(
        'error',
        errorMessage(err, 'Gagal mengunduh PDF (PDF baru tersedia setelah disetujui pejabat pengesah)')
      )
    } finally {
      setDownloading(false)
    }
  }

  const switchTab = (tab) => {
    setActiveTab(tab)
    setSelectedBaKey(null)
    setSearch('')
    setFilterAtribut('')
    setFilterKonfirmasi('')
    setPage(1)
  }

  const fieldCls =
    'h-[38px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-[10.5px] text-[#1E293B] outline-none transition placeholder:text-[#94A3B8] focus:border-[#0A477F]'
  const thCls =
    'whitespace-nowrap px-4 py-3 text-left text-[8.5px] font-bold uppercase tracking-wider text-[#64748B] sm:px-5'
  const outlineBtn =
    'flex h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-[10.5px] font-bold text-[#334155] transition hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-45 sm:px-4'

  return (
    <div className="min-h-screen bg-[#F1F5F9] font-sans text-[#1E293B]">
      <Sidebar admin />

      <main className="min-h-screen lg:ml-[280px]">
        <header className="relative z-30 flex h-[64px] items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 pl-14 sm:h-[72px] sm:px-6 sm:pl-14 lg:px-8 lg:pl-8">
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-bold text-[#0F172A] sm:text-[20px]">
              Berita Acara Staff Administrasi
            </h1>
            <p className="hidden truncate text-[10.5px] text-[#64748B] sm:block">
              Sistem Informasi Yudisium Terpadu DTEDI SV UGM
            </p>
          </div>

          <div ref={profileRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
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
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-6">
            <h2 className="text-[16px] font-bold text-[#0F172A] sm:text-[18px]">
              Pengelolaan Berita Acara Yudisium
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
              Penyusunan dan validasi data kelulusan mahasiswa terverifikasi per program studi untuk
              penyusunan dokumen Berita Acara.
            </p>
          </section>

          {notice && (
            <div
              className={`mt-5 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-[11px] font-medium ${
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

          <section className="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5">
            <h3 className="text-[13.5px] font-bold text-[#0F172A]">
              Konfigurasi Dokumen Berita Acara
            </h3>
            <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-3 sm:gap-4">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[9.5px] font-bold text-[#334155]">
                    Nomor Dokumen Berita Acara
                  </label>
                  <span className="text-[10px] font-bold text-rose-500">*</span>
                </div>
                <input
                  type="text"
                  value={nomorSurat}
                  onChange={(e) => {
                    setNomorSurat(e.target.value)
                    setIsConfigSaved(false)
                  }}
                  maxLength={100}
                  placeholder="Contoh: 104/UN1/SV.DTEDI/BA-YUD/XII/2026"
                  className={fieldCls}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[9.5px] font-bold text-[#334155]">Tanggal Dokumen</label>
                  <span className="text-[10px] font-bold text-rose-500">*</span>
                </div>
                <input
                  type="date"
                  value={tanggalSurat}
                  onChange={(e) => {
                    setTanggalSurat(e.target.value)
                    setIsConfigSaved(false)
                  }}
                  className={fieldCls}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[9.5px] font-bold text-[#334155]">Periode Yudisium</label>
                  <span className="text-[10px] font-bold text-rose-500">*</span>
                </div>
                <div className="relative">
                  <select
                    value={effectiveEventId}
                    onChange={(e) => {
                      setPickedEventId(e.target.value)
                      setIsConfigSaved(false)
                      setPage(1)
                    }}
                    className={`${fieldCls} appearance-none pr-8`}
                  >
                    {events.length === 0 && <option value="">Belum ada periode</option>}
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.nama_event} {ev.periode ? `(${ev.periode})` : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={14}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={savingConfig}
                onClick={handleSaveConfig}
                className={`flex h-[34px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-[10.5px] font-bold text-white transition disabled:opacity-60 sm:w-auto ${
                  isConfigSaved ? 'bg-[#16A34A]' : 'bg-[#64748B] hover:bg-[#0A477F]'
                }`}
              >
                {savingConfig ? (
                  <>
                    Menyimpan... <Loader2 size={14} className="animate-spin" />
                  </>
                ) : isConfigSaved ? (
                  <>
                    Data Tersimpan <Check size={14} />
                  </>
                ) : (
                  <>
                    Simpan Perubahan <Save size={14} />
                  </>
                )}
              </button>
            </div>
          </section>

          <section className="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5">
            <h3 className="text-[13.5px] font-bold text-[#0F172A]">
              Pilih Program Studi Berita Acara
            </h3>
            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {prodis.map((p) => {
                const list = enrichedPengajuan.filter(
                  (s) =>
                    String(s.prodiId) === String(p.id) &&
                    isInSelectedEvent(s, effectiveEventId) &&
                    !s.beritaAcaraGroupKey &&
                    !isStudentSuspendedOrRemovedFromDraft(s)
                )
                const lengkap = list.filter(
                  (s) => statusAtribut(s, localDrafts) === 'LENGKAP'
                ).length
                const active = selectedProdiId === String(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPickedProdiId(String(p.id))
                      setSearch('')
                      setPage(1)
                      if (activeTab === 'history') switchTab('active')
                    }}
                    className={`flex flex-col justify-between rounded-xl p-3.5 text-left transition ${
                      active
                        ? 'border-2 border-[#0A477F] bg-[#EEF4FF]/70'
                        : 'border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-[#0A477F] px-2.5 py-0.5 text-[9.5px] font-bold text-white">
                          {p.kode}
                        </span>
                        <span className="text-[10px] font-medium text-[#475569]">
                          {list.length} Mahasiswa
                        </span>
                      </div>
                      {active && (
                        <span className="mt-2 inline-block rounded-md bg-[#DBEAFE] px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-[#0A477F]">
                          PRODI AKTIF
                        </span>
                      )}
                      <h4 className="mt-2 text-[11px] font-bold leading-4 text-[#0F172A]">
                        {p.nama}
                      </h4>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-[9.5px] font-bold text-[#0A477F]">
                      <span>
                        {list.length > 0
                          ? `${lengkap}/${list.length} Atribut Lengkap`
                          : '0 Atribut Lengkap'}
                      </span>
                      <ArrowRight size={12} />
                    </div>
                  </button>
                )
              })}
              {!loading && prodis.length === 0 && (
                <p className="col-span-full text-[11px] text-[#94A3B8]">Belum ada program studi.</p>
              )}
            </div>
          </section>

          {(returnedBaList.length > 0 || needRevision.length > 0) && (
            <section className="mt-5 rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] p-4 text-[#92400E]">
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#92400E] text-white">
                  <AlertTriangle size={16} />
                </div>
                <div className="text-[11px]">
                  <h4 className="font-bold text-[#78350F]">
                    {returnedBaList.length > 0
                      ? `Berita Acara Prodi ${selectedProdi?.kode || ''} Dikembalikan oleh Pejabat Pengesah`
                      : `Terdapat Permintaan Perbaikan Data Mahasiswa Prodi ${selectedProdi?.kode || ''}`}
                  </h4>
                  <p className="mt-0.5 leading-4 text-[#92400E]">
                    Terdapat catatan perbaikan pada data atribut kelulusan mahasiswa berikut:
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[10.5px] font-medium text-[#78350F]">
                    {(returnedBaList.length > 0 ? returnedBaList : needRevision).map((s, i) => {
                      const notes = getRevisionNotes(s)
                      const idInfo = getStudentDisplayIdentity(s)
                      return (
                        <li key={s.id}>
                          ({i + 1}) <strong>{idInfo.nama}</strong>
                          {notes.length > 0
                            ? ` — ${notes.join('; ')}`
                            : ' — Periksa kembali kesesuaian atribut dengan berkas asli.'}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            </section>
          )}

          <div className="mt-5 flex w-full flex-col rounded-xl bg-[#E2E8F0] p-1 sm:inline-flex sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={() => switchTab('active')}
              className={`flex h-[34px] items-center justify-center gap-2 rounded-lg px-3.5 text-[10.5px] font-bold transition sm:h-[32px] sm:justify-start ${
                activeTab === 'active' ? 'bg-white text-[#0A477F] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              <Inbox size={13} className="shrink-0" />
              <span className="truncate">Penyusunan Berita Acara Aktif</span>
              <span className="rounded-full bg-[#E0ECFB] px-2 py-0.5 text-[8.5px] text-[#0A477F]">
                {prodiStudents.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => switchTab('history')}
              className={`flex h-[34px] items-center justify-center gap-2 rounded-lg px-3.5 text-[10.5px] font-bold transition sm:h-[32px] sm:justify-start ${
                activeTab === 'history' ? 'bg-white text-[#0A477F] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              <History size={13} className="shrink-0" />
              <span className="truncate">Histori Berita Acara</span>
              <span className="rounded-full bg-[#E0ECFB] px-2 py-0.5 text-[8.5px] text-[#0A477F]">
                {baGroups.length}
              </span>
            </button>
          </div>

          <section className="mt-3.5 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
            <div className="p-4 pb-0 sm:p-5 sm:pb-0">
              {activeTab === 'history' && selectedBa && (
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBaKey(null)
                      setPage(1)
                    }}
                    className="flex h-[32px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-[10px] font-bold text-[#334155] hover:bg-[#F8FAFC]"
                  >
                    <ChevronLeft size={13} /> Kembali
                  </button>
                  <button
                    type="button"
                    onClick={() => openHistoryPreview(selectedBa)}
                    className="flex h-[32px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-[10px] font-bold text-[#334155] hover:bg-[#F8FAFC]"
                  >
                    <Eye size={13} /> Lihat Draft
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-start justify-between gap-3">
              <h3 className="text-[13.5px] font-bold text-[#0F172A]">
                {activeTab === 'active' ? (
                  <>
                    Daftar Mahasiswa {selectedProdi?.kode || ''} •{' '}
                    {prodiStudents.length === 0 ? (
                      <span className="font-normal text-[#94A3B8]">Belum Aktif</span>
                    ) : (
                      <span>{effectiveEvent?.nama_event || 'Periode Aktif'}</span>
                    )}
                  </>
                ) : selectedBa ? (
                  `Histori Berita Acara Yudisium - ${selectedBa.eventNama}`
                ) : (
                  'Histori Berita Acara Yudisium'
                )}
              </h3>
              {activeTab === 'active' && isBaDikembalikan && (
                <button
                  type="button"
                  disabled={!isConfigSaved || skorsingRows.length === 0 || !activeBaId}
                  onClick={() => setSkorsingOpen(true)}
                  className="flex h-[34px] items-center justify-center rounded-xl bg-[#DC2626] px-4 text-[10.5px] font-bold text-white transition hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Tandai Skorsing &amp; Keluarkan dari Draf ( {skorsingRows.length} )
                </button>
              )}
              </div>
              {activeTab === 'active' && isBaDikembalikan && (
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#64748B]">
                  Centang kotak di sebelah nomor apabila mahasiswa perlu dikeluarkan dari draf karena
                  status skorsing.
                </p>
              )}
              {activeTab === 'history' && (
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#64748B]">
                  Berita acara yudisium yang sudah dikirim ke Kaprodi tampil di sini. Mahasiswa di
                  dalam histori ini tidak dapat diajukan kembali.
                </p>
              )}

              <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative w-full sm:w-[270px] md:w-[310px]">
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
                    placeholder={
                      showingGroups
                        ? 'Cari Nama Periode, Nama Mahasiswa, / NIM...'
                        : 'Cari Nama / NIM...'
                    }
                    className="h-[36px] w-full rounded-xl border border-[#CBD5E1] bg-white pl-8 pr-3 text-[10.5px] text-[#1E293B] outline-none placeholder:text-[#94A3B8] focus:border-[#0A477F]"
                  />
                </div>

                {!showingGroups && (
                  <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                    <div className="relative w-full sm:w-[160px]">
                      <select
                        value={filterAtribut}
                        onChange={(e) => {
                          setFilterAtribut(e.target.value)
                          setPage(1)
                        }}
                        className="h-[36px] w-full appearance-none rounded-xl border border-[#CBD5E1] bg-white px-3 pr-8 text-[10.5px] text-[#475569] outline-none focus:border-[#0A477F]"
                      >
                        <option value="">Status Atribut</option>
                        <option value="LENGKAP">LENGKAP</option>
                        <option value="BELUM LENGKAP">BELUM LENGKAP</option>
                      </select>
                      <ChevronDown
                        size={14}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                      />
                    </div>
                    <div className="relative w-full sm:w-[190px]">
                      <select
                        value={filterKonfirmasi}
                        onChange={(e) => {
                          setFilterKonfirmasi(e.target.value)
                          setPage(1)
                        }}
                        className="h-[36px] w-full appearance-none rounded-xl border border-[#CBD5E1] bg-white px-3 pr-8 text-[10.5px] text-[#475569] outline-none focus:border-[#0A477F]"
                      >
                        <option value="">Status Konfirmasi</option>
                        <option value="TERKONFIRMASI">TERKONFIRMASI</option>
                        <option value="MENUNGGU KONFIRMASI">MENUNGGU KONFIRMASI</option>
                        <option value="PERLU REVISI">PERLU REVISI</option>
                      </select>
                      <ChevronDown
                        size={14}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-[11px] text-[#64748B]">
                  <Loader2 size={15} className="animate-spin" /> Memuat data...
                </div>
              ) : activeTab === 'active' && prodiStudents.length === 0 ? (
                <EmptyStateCard
                  title="Belum Ada Mahasiswa Siap Diproses"
                  description="Pengajuan mahasiswa harus diperiksa dan diverifikasi terlebih dahulu. Data akan muncul otomatis setelah Staf Akademik menyelesaikan pemeriksaan."
                  buttonLabel="Ke Halaman Pengajuan Yudisium"
                  onAction={() => navigate('/admin/pengajuan-yudisium')}
                />
              ) : showingGroups && baGroups.length === 0 ? (
                <EmptyStateCard
                  title="Belum Ada Histori Berita Acara"
                  description="Belum ada dokumen Berita Acara yang selesai disahkan dan dikirimkan ke Kaprodi pada periode sebelumnya."
                />
              ) : showingGroups ? (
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
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {slice(filteredBaGroups).map((g, idx) => (
                      <tr key={g.key} className="hover:bg-[#F8FAFC]">
                        <td className="whitespace-nowrap px-4 py-3.5 text-[10.5px] text-[#64748B] sm:px-5">
                          {String((safePage - 1) * PAGE_SIZE + idx + 1).padStart(2, '0')}
                        </td>
                        <td className="px-4 py-3.5 sm:px-5">
                          <p className="text-[11.5px] font-bold text-[#0F172A]">{g.eventNama}</p>
                          <p className="mt-0.5 text-[9px] text-[#64748B]">
                            No: {g.nomorSurat} • {g.eventPeriode || g.prodiNama}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-[10.5px] text-[#0F172A] sm:px-5">
                          {g.tanggalYudisium}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-[10.5px] text-[#0F172A] sm:px-5">
                          {g.students.length} Mahasiswa
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-center sm:px-5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBaKey(g.key)
                              setPage(1)
                            }}
                            className="inline-flex h-[28px] items-center gap-1.5 rounded-lg bg-[#0A477F] px-3.5 text-[9.5px] font-bold text-white hover:bg-[#083866]"
                          >
                            <Eye size={11} /> Lihat
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredBaGroups.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-10 text-center text-[11px] text-[#94A3B8]">
                          Tidak ada periode berita acara yang cocok dengan pencarian.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full min-w-[700px] border-collapse">
                  <thead>
                    <tr className="border-y border-[#E2E8F0] bg-[#F8FAFC]">
                      {activeTab === 'active' && isBaDikembalikan && <th className={thCls}>PILIH</th>}
                      <th className={thCls}>NO</th>
                      <th className={thCls}>MAHASISWA</th>
                      <th className={thCls}>PREDIKAT KELULUSAN</th>
                      <th className={thCls}>STATUS ATRIBUT</th>
                      <th className={thCls}>STATUS KONFIRMASI</th>
                      <th className={thCls}>AKSI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {slice(filteredStudents).map((st, idx) => {
                      const idInfo = getStudentDisplayIdentity(st)
                      const attrStatus = statusAtribut(st, localDrafts)
                      const konfStatus = statusKonfirmasi(st)
                      const predikat = getPredikatKelulusan(st, localDrafts)
                      const isRev = konfStatus === 'PERLU REVISI'
                      const isIncomplete = attrStatus === 'BELUM LENGKAP'
                      const initials =
                        idInfo.nama
                          .split(' ')
                          .filter(Boolean)
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase() || 'MH'

                      return (
                        <tr key={st.id} className="hover:bg-[#F8FAFC]">
                          {activeTab === 'active' && isBaDikembalikan && (
                            <td className="whitespace-nowrap px-4 py-3 sm:px-5">
                              <input
                                type="checkbox"
                                checked={skorsingPilihan.has(String(st.id))}
                                onChange={() => toggleSkorsing(st.id)}
                                aria-label={`Pilih ${idInfo.nama} untuk skorsing`}
                                className="h-3.5 w-3.5 cursor-pointer accent-[#DC2626]"
                              />
                            </td>
                          )}
                          <td className="whitespace-nowrap px-4 py-3 text-[10.5px] text-[#64748B] sm:px-5">
                            {String((safePage - 1) * PAGE_SIZE + idx + 1).padStart(2, '0')}
                          </td>
                          <td className="px-4 py-3 sm:px-5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E0ECFB] text-[9.5px] font-bold text-[#0A477F]">
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-[11px] font-bold text-[#0F172A]">
                                  {idInfo.nama}
                                </p>
                                <p className="text-[8.5px] text-[#64748B]">{idInfo.nim}</p>
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[10.5px] font-medium text-[#334155] sm:px-5">
                            {predikat}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[10.5px] sm:px-5">
                            <StatusBadgeAtribut status={attrStatus} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[10.5px] sm:px-5">
                            <StatusBadgeKonfirmasi status={konfStatus} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-[10.5px] sm:px-5">
                            <button
                              type="button"
                              onClick={() => setEditingStudent(st)}
                              className="inline-flex h-[30px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-[9.5px] font-bold text-[#334155] transition hover:bg-[#F1F5F9]"
                            >
                              <FileText size={11} className="text-[#0A477F]" />
                              {isRev
                                ? 'Perbaiki Berita Acara'
                                : isIncomplete
                                ? 'Isi Berita Acara'
                                : 'Lihat Berita Acara'}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                    {filteredStudents.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-5 py-10 text-center text-[11px] text-[#94A3B8]">
                          Tidak ada mahasiswa yang cocok dengan filter pencarian.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>

            {(showingGroups
              ? baGroups.length > 0
              : prodiStudents.length > 0 || activeTab === 'history') && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-3.5 sm:px-5">
                <p className="text-[10.5px] text-[#64748B]">
                  {showingGroups
                    ? `Menampilkan ${filteredBaGroups.length} periode`
                    : `Menampilkan ${filteredStudents.length} mahasiswa`}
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
                  <span className="flex h-7 min-w-7 items-center justify-center rounded-lg border border-[#0A477F] bg-[#E0ECFB] px-1.5 text-[10.5px] font-bold text-[#0A477F]">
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
            )}
          </section>

          {activeTab === 'active' && prodiStudents.length > 0 && (
            <section className="mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs lg:flex-row lg:items-center">
              <div className="flex items-start gap-2.5 text-[10.5px] leading-relaxed text-[#475569] lg:max-w-[380px]">
                <CheckCircle2
                  size={16}
                  className={`mt-0.5 shrink-0 ${
                    canAjukanKaprodi ? 'text-[#137333]' : 'text-[#94A3B8]'
                  }`}
                />
                <span>
                  {canAjukanKaprodi
                    ? `Seluruh mahasiswa ${selectedProdi?.kode || ''} telah lengkap dan terkonfirmasi. Siap diteruskan ke Kaprodi!`
                    : !allAtributLengkap
                    ? `Lengkapi seluruh atribut mahasiswa (${countLengkap}/${prodiStudents.length} lengkap) agar draft Berita Acara dapat dikirim dan diajukan.`
                    : `Menunggu konfirmasi seluruh mahasiswa (${countTerkonfirmasi}/${prodiStudents.length} terkonfirmasi) sebelum dikirim ke Kaprodi.`}
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
                <button
                  type="button"
                  disabled={!allAtributLengkap}
                  onClick={openActiveDraftPreview}
                  className={outlineBtn}
                >
                  Lihat Draft <Eye size={13} />
                </button>

                <button
                  type="button"
                  disabled={targets.send.length === 0 || !allAtributLengkap}
                  onClick={() => setConfirm('send')}
                  className={outlineBtn}
                >
                  Kirim Draft ke Mahasiswa <Send size={13} />
                </button>

                <button
                  type="button"
                  disabled={!canAjukanKaprodi}
                  onClick={() => setConfirm('ajukan')}
                  className="flex h-[36px] items-center justify-center gap-2 rounded-xl bg-[#0A477F] px-5 text-[10.5px] font-bold text-white transition hover:bg-[#083866] disabled:cursor-not-allowed disabled:bg-[#94A3B8] disabled:opacity-70"
                >
                  Kirim ke Kaprodi <ArrowRight size={13} />
                </button>
              </div>
            </section>
          )}
        </div>
      </main>

      {editingStudent && (
        <StudentBeritaAcaraModal
          student={editingStudent}
          initialDraft={localDrafts[editingStudent.id] || extractStudentDraft(editingStudent)}
          saving={savingStudent}
          fetchStudentDetail={getPengajuanStaf}
          onClose={() => setEditingStudent(null)}
          onSave={handleSaveStudentDraft}
          onOpenDocument={handleOpenDocument}
        />
      )}

      {skorsingOpen && (
        <SkorsingDraftModal
          rows={skorsingRows}
          tanggalDokumen={tanggalSurat}
          busy={skorsingBusy}
          onClose={() => setSkorsingOpen(false)}
          onConfirm={handleSkorsing}
        />
      )}

      {confirm === 'send' && (
        <SendDraftModal
          prodiKode={selectedProdi?.kode}
          periodeLabel={effectiveEvent?.nama_event || '-'}
          rows={targets.send}
          busy={busy}
          onClose={() => setConfirm(null)}
          onConfirm={handleBulkSend}
        />
      )}

      {confirm === 'checklist' && (
        <ConfirmActionModal
          icon={ListChecks}
          tone="blue"
          title="Lakukan Checklist Akhir?"
          description="Mahasiswa berikut sudah mengonfirmasi data. Setelah checklist akhir, mereka siap diajukan ke Berita Acara."
          rows={targets.checklist}
          confirmLabel="Ya, Checklist Sekarang"
          busy={busy}
          onClose={() => setConfirm(null)}
          onConfirm={handleBulkChecklist}
        />
      )}

      {confirm === 'ajukan' && (
        <ConfirmActionModal
          icon={ArrowRight}
          tone="green"
          title={`Kirim Berita Acara ${selectedProdi?.kode || ''} ke Kaprodi?`}
          description={`Berita Acara dibuat untuk ${effectiveEvent?.nama_event || '-'}${
            nomorSurat ? ` dengan nomor ${nomorSurat}` : ''
          }. Mahasiswa di bawah ini akan dimasukkan ke dokumen resmi dan dipindahkan ke tab Histori.`}
          rows={targets.ajukan}
          confirmLabel="Ya, Kirim ke Kaprodi"
          busy={busy}
          onClose={() => setConfirm(null)}
          onConfirm={handleAjukan}
        />
      )}

      {results && <ResultModal {...results} onClose={() => setResults(null)} />}

      {preview && (
        <DraftPreviewModal
          title={preview.title}
          html={preview.html}
          loading={preview.loading}
          error={preview.error}
          draftDocData={preview.draftDocData}
          downloading={downloading}
          onDownload={preview.baId ? () => handleDownload(preview.baId) : null}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}