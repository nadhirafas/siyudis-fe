import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ApiError,
  errorMessage,
  fetchProtectedDocumentBlobUrl,
  fileUrl,
  getUploadedFileName,
  openProtectedDocument,
  saveUploadedFileName,
} from '../services/api'
import { getUser, saveUser } from '../services/auth'
import {
  getActiveForm,
  getMyPengajuan,
  getProfile,
  listProgramStudi,
  revisiPengajuan,
  submitPengajuan,
  updateProfile,
  uploadDokumen,
} from '../services/mahasiswaApi'
import {
  buildFieldStatusBadgesForStudent,
  cleanNim,
  evaluateFieldRequiredForProdi,
  getSuspensionInfo,
  isDuplicateIdentityField,
  isEventOpen,
  isFileType,
  isLegacyTtlField,
  isSelectLikeField,
  isWhatsappField,
  normalizeActiveForm,
  normalizeMyPengajuan,
  resolveDocumentBadges,
  resolveFieldOptions,
  uploadRule,
} from '../services/mahasiswaStatus'

const UPLOAD_FAILED = new Error('upload-failed')
const DRAFT_STORAGE_PREFIX = 'siyudis_yudisium_draft_design_v3_'
const ADMIN_FORM_SNAPSHOT_KEY = 'siyudis_admin_active_form_snapshot_v1'
const IDB_NAME = 'siyudis_yudisium_files_db'
const IDB_STORE = 'draft_files'

const stripPhone = (v) => {
  const digits = String(v || '').replace(/\D/g, '')
  return digits.replace(/^62/, '').replace(/^0/, '')
}

const isWhatsappValid = (v) => /^8\d{8,12}$/.test(v || '')

const stripProdiCode = (v) =>
  String(v || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .trim()

function buildDynamicFieldPlaceholder(field, cleanName) {
  if (field?.description && String(field.description).trim()) {
    return String(field.description).trim()
  }
  if (isWhatsappField(field)) {
    return 'Contoh: 81234567890'
  }
  if (isSelectLikeField(field)) {
    return `Pilih ${cleanName}`
  }
  return `Masukkan ${cleanName}`
}

function resolveExactOptionText(field, rawValue) {
  const val = String(rawValue ?? '').trim()
  if (!val) return ''
  const opts = resolveFieldOptions(field)
  if (opts.length === 0) return val

  const lowerVal = val.toLowerCase()
  const exactMatch = opts.find(
    (o) =>
      String(o.label ?? '').trim().toLowerCase() === lowerVal ||
      String(o.value ?? '').trim().toLowerCase() === lowerVal
  )
  if (exactMatch) {
    return String(exactMatch.label ?? exactMatch.value).trim()
  }

  const strippedVal = stripProdiCode(val).toLowerCase()
  const looseMatch = opts.find(
    (o) =>
      stripProdiCode(o.label ?? '').toLowerCase() === strippedVal ||
      stripProdiCode(o.value ?? '').toLowerCase() === strippedVal
  )
  if (looseMatch) {
    return String(looseMatch.label ?? looseMatch.value).trim()
  }

  return val
}

function extractUploadedUrl(up) {
  if (!up) return ''
  if (typeof up === 'string') return up.trim()
  const data = up?.data && typeof up.data === 'object' ? up.data : up
  return String(
    data?.file_path ??
      data?.dokumen_url ??
      data?.file_url ??
      data?.url ??
      data?.path ??
      ''
  ).trim()
}

function getDraftKey(mode, eventId, userId) {
  return `${DRAFT_STORAGE_PREFIX}${mode}_${eventId ?? 'default'}_${userId ?? 'anon'}`
}

function readDraft(key) {
  if (!key) return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function writeDraft(key, payload) {
  if (!key) return
  try {
    localStorage.setItem(key, JSON.stringify(payload))
  } catch {
  }
}

function clearDraft(key) {
  if (!key) return
  try {
    localStorage.removeItem(key)
  } catch {
  }
}

function openFileDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia'))
      return
    }
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'storageKey' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function saveDraftFile(draftKey, fieldId, file) {
  if (!draftKey || fieldId === undefined || fieldId === null) return
  const storageKey = `${draftKey}__field_${fieldId}`
  let db
  try {
    db = await openFileDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      const store = tx.objectStore(IDB_STORE)
      if (file instanceof File) {
        store.put({
          storageKey,
          draftKey,
          fieldId: String(fieldId),
          name: file.name,
          type: file.type || 'application/octet-stream',
          lastModified: file.lastModified || Date.now(),
          blob: file,
        })
      } else {
        store.delete(storageKey)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
  } finally {
    if (db) db.close()
  }
}

async function loadDraftFiles(draftKey) {
  if (!draftKey) return {}
  let db
  try {
    db = await openFileDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly')
      const store = tx.objectStore(IDB_STORE)
      const req = store.getAll()
      req.onsuccess = () => {
        const result = {}
        const rows = Array.isArray(req.result) ? req.result : []
        rows.forEach((row) => {
          if (row?.draftKey === draftKey && row?.blob instanceof Blob) {
            result[row.fieldId] = new File([row.blob], row.name || 'berkas', {
              type: row.type || row.blob.type || 'application/octet-stream',
              lastModified: row.lastModified || Date.now(),
            })
          }
        })
        resolve(result)
      }
      req.onerror = () => reject(req.error)
    })
  } catch {
    return {}
  } finally {
    if (db) db.close()
  }
}

async function clearDraftFiles(draftKey) {
  if (!draftKey) return
  let db
  try {
    db = await openFileDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      const store = tx.objectStore(IDB_STORE)
      const req = store.getAllKeys()
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result : []
        keys.forEach((k) => {
          if (String(k).startsWith(`${draftKey}__field_`)) {
            store.delete(k)
          }
        })
      }
      req.onerror = () => reject(req.error)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
  } finally {
    if (db) db.close()
  }
}

function restoreDraftValues(savedDraft, formFields = []) {
  if (!savedDraft || typeof savedDraft !== 'object') return {}
  const rawValues =
    savedDraft.values && typeof savedDraft.values === 'object' ? savedDraft.values : {}
  const savedMeta =
    savedDraft.fieldMeta && typeof savedDraft.fieldMeta === 'object' ? savedDraft.fieldMeta : {}

  const byName = new Map()
  Object.entries(savedMeta).forEach(([oldId, meta]) => {
    const val = rawValues[oldId]
    if (val === undefined || val === '') return
    const normName = String(meta?.name || '').trim().toLowerCase()
    if (normName) byName.set(normName, val)
  })

  const restored = {}
  formFields.forEach((f) => {
    if (isFileType(f.type) || isDuplicateIdentityField(f) || isLegacyTtlField(f)) return

    let val
    if (rawValues[f.id] !== undefined && rawValues[f.id] !== '') {
      val = rawValues[f.id]
    } else {
      const normName = String(f.name || '').trim().toLowerCase()
      if (byName.has(normName)) {
        val = byName.get(normName)
      }
    }

    if (val === undefined || val === '') return

    if (isWhatsappField(f)) {
      restored[f.id] = stripPhone(val)
    } else if (isSelectLikeField(f)) {
      restored[f.id] = resolveExactOptionText(f, val)
    } else {
      restored[f.id] = String(val)
    }
  })

  return restored
}

function formFromPengajuan(p) {
  const fields = (p?.fieldValues || [])
    .filter((fv) => fv.fieldId !== undefined && fv.name)
    .map((fv) => ({
      id: fv.fieldId,
      name: fv.name,
      description: fv.description,
      type: fv.type || 'text',
      options: null,
      required: fv.required === undefined ? true : Boolean(fv.required),
      visible: true,
      order: fv.order ?? 0,
      prodiId: null,
      badges: [],
    }))
    .sort((a, b) => a.order - b.order)
  return { event: p?.event ?? null, eventId: p?.eventId ?? null, formName: '', fields }
}

function resolveTargetFieldId(field, selectedProdi) {
  const members =
    Array.isArray(field?.memberFields) && field.memberFields.length > 0
      ? field.memberFields
      : [field]

  if (selectedProdi) {
    const exactProdiMember = members.find(
      (m) =>
        m?.prodiId !== null &&
        m?.prodiId !== undefined &&
        String(m.prodiId) === String(selectedProdi.id)
    )
    if (exactProdiMember?.id !== undefined) {
      return Number(exactProdiMember.id)
    }
  }

  const generalMember = members.find((m) => m?.prodiId === null || m?.prodiId === undefined)
  if (generalMember?.id !== undefined) {
    return Number(generalMember.id)
  }

  return Number(field.id)
}

export default function useYudisiumForm(mode = 'create') {
  const isEdit = mode === 'edit'
  const navigate = useNavigate()

  const [user, setUser] = useState(() => getUser())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [activeForm, setActiveForm] = useState(null)
  const [pengajuan, setPengajuan] = useState(null)
  const [canMengajukan, setCanMengajukan] = useState(false)
  const [prodiList, setProdiList] = useState([])
  const [profile, setProfile] = useState({ name: '', nim: '', prodiId: '' })
  const [values, setValues] = useState({})
  const [files, setFiles] = useState({})
  const [fileErrors, setFileErrors] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [integrityChecked, setIntegrityChecked] = useState(false)
  const [touched, setTouched] = useState({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [changingProdi, setChangingProdi] = useState(false)
  const [draftReady, setDraftReady] = useState(false)
  const [now] = useState(() => Date.now())

  const activeFormRef = useRef(null)
  const valuesRef = useRef({})
  activeFormRef.current = activeForm
  valuesRef.current = values

  const draftKey = useMemo(() => {
    const uid = user?.id ?? user?.nim ?? user?.nomor_induk ?? user?.email ?? 'anon'
    const eid = activeForm?.eventId ?? activeForm?.event?.id ?? 'default'
    return getDraftKey(mode, eid, uid)
  }, [mode, activeForm, user])

  useEffect(() => {
    let cancelled = false

    Promise.all([
      getProfile().catch(() => null),
      listProgramStudi().catch(() => []),
      getActiveForm().catch(() => null),
      getMyPengajuan().catch(() => null),
    ])
      .then(async ([profileRaw, prodis, formRaw, pengajuanRaw]) => {
        if (cancelled) return

        const merged =
          profileRaw && typeof profileRaw === 'object' ? { ...getUser(), ...profileRaw } : getUser()
        if (profileRaw && typeof profileRaw === 'object') saveUser(merged)
        setUser(merged)

        const resolvedProdis =
          Array.isArray(prodis) && prodis.length > 0
            ? prodis
            : merged?.program_studi && typeof merged.program_studi === 'object'
              ? [merged.program_studi]
              : []
        setProdiList(resolvedProdis)

        const p = normalizeMyPengajuan(pengajuanRaw)
        setPengajuan(p)

        const susp = getSuspensionInfo(merged, p)
        const allowNewOrReapply = Boolean(
          pengajuanRaw?.bisa_mengajukan === true ||
            p?.bisaMengajukan === true ||
            susp.canReapply
        )
        setCanMengajukan(allowNewOrReapply)

        if (!isEdit && p && !allowNewOrReapply) {
          navigate('/pelacakan-yudisium', { replace: true })
          return
        }
        if (isEdit && !p) {
          navigate('/pengajuan-yudisium', { replace: true })
          return
        }

        let form = normalizeActiveForm(formRaw)
        if (isEdit && p && (!form || form.fields.length === 0)) form = formFromPengajuan(p)
        setActiveForm(form)

        const baseProfile = {
          name: merged?.nama || merged?.name || '',
          nim: cleanNim(merged?.nomor_induk || merged?.nim),
          prodiId: String(merged?.program_studi_id ?? merged?.program_studi?.id ?? ''),
        }

        const uid = merged?.id ?? merged?.nim ?? merged?.nomor_induk ?? merged?.email ?? 'anon'
        const eid = form?.eventId ?? form?.event?.id ?? 'default'
        const activeDraftKey = getDraftKey(mode, eid, uid)
        const savedDraft = allowNewOrReapply ? null : readDraft(activeDraftKey)
        const savedDraftFiles = allowNewOrReapply ? {} : await loadDraftFiles(activeDraftKey)
        if (cancelled) return

        if ((isEdit || allowNewOrReapply) && p && form) {
          let adminSnapshotByName = new Map()
          let adminSnapshotById = new Map()
          try {
            const rawSnap = localStorage.getItem(ADMIN_FORM_SNAPSHOT_KEY)
            const parsedSnap = rawSnap ? JSON.parse(rawSnap) : null
            if (Array.isArray(parsedSnap?.fields)) {
              parsedSnap.fields.forEach((sf) => {
                if (sf?.id !== undefined && sf?.field_desc) {
                  adminSnapshotById.set(String(sf.id), String(sf.field_desc))
                }
                const key = String(sf?.field_name || '').trim().toLowerCase()
                if (key && sf?.field_desc) {
                  adminSnapshotByName.set(key, String(sf.field_desc))
                }
              })
            }
          } catch {
            adminSnapshotByName = new Map()
            adminSnapshotById = new Map()
          }

          form = {
            ...form,
            fields: form.fields.map((f) => {
              const memberIds = (f.memberFields?.length ? f.memberFields : [f]).map((m) =>
                String(m.id)
              )
              const matchedById = memberIds.map((id) => adminSnapshotById.get(id)).find(Boolean)
              const matchedByName = adminSnapshotByName.get(
                String(f.name || '').trim().toLowerCase()
              )
              return {
                ...f,
                description: f.description || matchedById || matchedByName || '',
              }
            }),
          }
          setActiveForm(form)

          const nextValues = {}
          const nextFiles = {}
          form.fields.forEach((f) => {
            const memberIds = new Set(
              (f.memberFields?.length ? f.memberFields : [f]).map((m) => String(m.id))
            )
            // Tiap periode memakai salinan form dengan ID isian baru; saat daftar ulang di periode
            // berikutnya, jawaban lama dicocokkan lewat nama isian kalau ID-nya tidak cocok
            const fieldNameKey = String(f.name || '').trim().toLowerCase()
            const fv =
              p.fieldValues.find((v) => memberIds.has(String(v.fieldId))) ||
              (fieldNameKey
                ? p.fieldValues.find(
                    (v) => String(v.name || '').trim().toLowerCase() === fieldNameKey
                  )
                : undefined)
            if (!fv || fv.value === '' || fv.value === null) return
            if (isFileType(f.type)) {
              const fieldValueId = fv.id ?? fv.fieldValueId
              const docUrl = fv.dokumen_url || ''
              const rawCandidate =
                docUrl ||
                fv.url ||
                fv.fileUrl ||
                fv.file_url ||
                fv.downloadUrl ||
                String(fv.value)
              const rawUrl = String(rawCandidate)
              const resolvedUrl = /^(https?:\/\/|blob:|data:)/i.test(rawUrl)
                ? rawUrl
                : fileUrl(rawUrl)
              const storedOriginalName =
                getUploadedFileName(fv.value) || getUploadedFileName(rawUrl)
              nextFiles[f.id] = {
                existing: true,
                fieldValueId,
                value: String(fv.value),
                url: resolvedUrl,
                openDocument: () => openProtectedDocument(fieldValueId, rawCandidate),
                fetchBlobUrl: () => fetchProtectedDocumentBlobUrl(fieldValueId, rawCandidate),
                name:
                  storedOriginalName ||
                  fv.fileName ||
                  fv.file_name ||
                  decodeURIComponent(rawUrl.split('/').pop() || 'berkas'),
                size: fv.size,
              }
            } else if (!isDuplicateIdentityField(f) && !isLegacyTtlField(f)) {
              if (isWhatsappField(f)) {
                nextValues[f.id] = stripPhone(fv.value)
              } else if (isSelectLikeField(f)) {
                nextValues[f.id] = resolveExactOptionText(f, fv.value)
              } else {
                nextValues[f.id] = String(fv.value)
              }
            }
          })
          const restoredDraft = restoreDraftValues(savedDraft, form.fields)
          setProfile(baseProfile)
          setValues({ ...nextValues, ...restoredDraft })
          setFiles({ ...nextFiles, ...savedDraftFiles })
          if (!allowNewOrReapply && typeof savedDraft?.integrityChecked === 'boolean') {
            setIntegrityChecked(savedDraft.integrityChecked)
          }
        } else {
          setProfile({
            name: baseProfile.name,
            nim: savedDraft?.profile?.nim || baseProfile.nim,
            prodiId: savedDraft?.profile?.prodiId || baseProfile.prodiId,
          })
          const restoredDraft = restoreDraftValues(savedDraft, form?.fields ?? [])
          setValues(restoredDraft)
          setFiles(savedDraftFiles)
          if (typeof savedDraft?.integrityChecked === 'boolean') {
            setIntegrityChecked(savedDraft.integrityChecked)
          }
        }
        setDraftReady(true)
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err, 'Gagal memuat formulir pengajuan'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isEdit, mode, navigate])

  useEffect(() => {
    const syncOnUpdate = () => {
      getActiveForm()
        .then((raw) => {
          const normalized = normalizeActiveForm(raw)
          if (normalized && normalized.fields.length > 0) {
            setActiveForm((prev) => {
              if (!prev) return normalized
              return {
                ...prev,
                event: normalized.event ?? prev.event,
                eventId: normalized.eventId ?? prev.eventId,
                formName: normalized.formName || prev.formName,
                fields: prev.fields.length > 0 ? prev.fields : normalized.fields,
              }
            })
          }
        })
        .catch(() => {})
    }
    window.addEventListener('siyudis-form-updated', syncOnUpdate)
    window.addEventListener('focus', syncOnUpdate)
    return () => {
      window.removeEventListener('siyudis-form-updated', syncOnUpdate)
      window.removeEventListener('focus', syncOnUpdate)
    }
  }, [])

  const fields = useMemo(() => activeForm?.fields ?? [], [activeForm])

  useEffect(() => {
    if (!draftReady || !draftKey) return
    const fieldMeta = {}
    fields.forEach((f) => {
      fieldMeta[f.id] = { name: f.name, type: f.type }
    })
    writeDraft(draftKey, {
      profile: { nim: profile.nim, prodiId: profile.prodiId },
      values,
      fieldMeta,
      integrityChecked,
    })
  }, [draftReady, draftKey, profile.nim, profile.prodiId, values, fields, integrityChecked])

  const prodiListSorted = useMemo(
    () =>
      prodiList.map((p) => {
        const rawLabel = String(p.nama ?? p.nama_prodi ?? p.nama_program_studi ?? '').trim()
        return {
          id: String(p.id),
          kode: String(p.kode ?? p.kode_prodi ?? '').trim(),
          rawLabel,
          label: stripProdiCode(rawLabel) || rawLabel,
        }
      }),
    [prodiList]
  )

  const selectedProdi = useMemo(() => {
    const target = stripProdiCode(profile.prodiId).toLowerCase()
    return (
      prodiListSorted.find(
        (p) =>
          p.id.toLowerCase() === target ||
          p.kode.toLowerCase() === target ||
          stripProdiCode(p.label).toLowerCase() === target
      ) || null
    )
  }, [prodiListSorted, profile.prodiId])

  const textFields = useMemo(() => {
    const customIdentityFields = fields.filter(
      (f) => !isFileType(f.type) && !isDuplicateIdentityField(f) && !isLegacyTtlField(f)
    )

    return customIdentityFields.map((f, idx) => {
      const displayNumber = idx + 4
      const cleanName = String(f.name || `Data ${displayNumber}`)
        .replace(/^\d+\.\s*/, '')
        .trim()
      const effectiveRequired = evaluateFieldRequiredForProdi(f, selectedProdi, prodiListSorted)

      return {
        ...f,
        required: effectiveRequired,
        _designPriority: idx + 1,
        _designLabel: `${displayNumber}. ${cleanName}`,
        _designPlaceholder: buildDynamicFieldPlaceholder(f, cleanName),
      }
    })
  }, [fields, selectedProdi, prodiListSorted])

  const fileFields = useMemo(
    () =>
      fields
        .filter((f) => isFileType(f.type))
        .map((f) => ({
          ...f,
          required: evaluateFieldRequiredForProdi(f, selectedProdi, prodiListSorted),
        })),
    [fields, selectedProdi, prodiListSorted]
  )

  const documents = useMemo(
    () =>
      fileFields.map((f, idx) => {
        const rule = uploadRule(f.type, f)
        const ruleBadges = buildFieldStatusBadgesForStudent(f, prodiListSorted)
        const badges = resolveDocumentBadges({
          title: f.name,
          description: f.description,
          required: f.required,
          khususAlihProgram: f.khususAlihProgram,
          angkatan: f.angkatan,
          badges: ruleBadges.length > 0 ? ruleBadges : f.badges,
          badge: f.required ? undefined : 'Opsional',
        })
        return {
          id: f.id,
          no: idx + 1,
          title: f.name,
          description: f.description,
          accept: rule.accept,
          type: rule.label,
          maxFileSize: f.maxFileSize || '5 MB',
          required: f.required,
          disabled: Boolean(f.disabled),
          khususAlihProgram: f.khususAlihProgram,
          badge: badges[0],
          optionalBadge: badges[1],
          badges,
        }
      }),
    [fileFields, prodiListSorted]
  )

  const event = activeForm?.event ?? null
  const isClosed = isEdit ? false : !activeForm || !event || !isEventOpen(event, now)

  const normalizedStatus = String(pengajuan?.status || pengajuan?.raw?.status || '')
    .trim()
    .toLowerCase()
  const isEditableStatus =
    [
      'submitted',
      'student_revision_requested',
      'revision_requested',
      'returned',
      'dikembalikan',
    ].includes(normalizedStatus) ||
    normalizedStatus.includes('revision') ||
    normalizedStatus.includes('revisi') ||
    normalizedStatus.includes('kembalikan')

  const editBlocked = isEdit && pengajuan ? !isEditableStatus : false

  const prodiOptions = useMemo(
    () => prodiListSorted.map((p) => ({ value: p.id, label: p.label })),
    [prodiListSorted]
  )

  const rawFieldErrors = useMemo(() => {
    const errs = {}
    if (!profile.name.trim()) errs.name = 'Kolom ini wajib diisi.'
    if (!profile.nim.trim()) errs.nim = 'Kolom ini wajib diisi.'
    if (!String(profile.prodiId || '').trim()) errs.prodi = 'Pilih salah satu program studi.'

    textFields.forEach((f) => {
      const raw = values[f.id]
      const v = String(raw ?? '').trim()
      const key = `f_${f.id}`
      if (isWhatsappField(f)) {
        if ((f.required || v) && !isWhatsappValid(v)) {
          errs[key] = 'Kolom ini wajib diisi dengan nomor WhatsApp aktif yang valid.'
        }
        return
      }
      if (f.required && !v) {
        errs[key] = 'Kolom ini wajib diisi.'
      } else if (
        v &&
        ['url', 'link'].includes(String(f.type).toLowerCase()) &&
        !/^https?:\/\/\S+$/i.test(v)
      ) {
        errs[key] = 'Tautan harus diawali http:// atau https://.'
      } else if (v && String(f.type).toLowerCase() === 'number' && Number.isNaN(Number(v))) {
        errs[key] = 'Isian harus berupa angka.'
      }
    })
    return errs
  }, [profile, textFields, values])

  const hasDocumentError = Object.values(fileErrors).some(Boolean)
  const requiredFiles = fileFields.filter((f) => f.required)
  const allDocumentsUploaded = requiredFiles.every((f) => Boolean(files[f.id]))
  const uploadedCount = requiredFiles.filter((f) => Boolean(files[f.id])).length

  const fieldError = useMemo(() => {
    const out = {}
    Object.entries(rawFieldErrors).forEach(([key, msg]) => {
      if (touched[key] || submitAttempted) out[key] = msg
    })
    Object.entries(serverErrors).forEach(([key, msg]) => {
      if (msg) out[key] = msg
    })
    return out
  }, [rawFieldErrors, serverErrors, touched, submitAttempted])

  const canSubmit =
    !isClosed &&
    !editBlocked &&
    !loading &&
    !submitting &&
    !changingProdi &&
    Object.keys(rawFieldErrors).length === 0 &&
    allDocumentsUploaded &&
    !hasDocumentError &&
    integrityChecked

  const hasError = hasDocumentError || Object.values(fieldError).some(Boolean)
  const footerState = canSubmit ? 'valid' : hasError ? 'error' : 'empty'

  const markTouched = (key) => setTouched((prev) => ({ ...prev, [key]: true }))
  const setProfileField = (key, value) => setProfile((prev) => ({ ...prev, [key]: value }))
  const setValue = (fieldId, value) => {
    setValues((prev) => ({ ...prev, [fieldId]: value }))
    setServerErrors((prev) => ({ ...prev, [`f_${fieldId}`]: '' }))
  }
  const setFile = (fieldId, file) => {
    setFiles((prev) => {
      const next = { ...prev }
      if (file) next[fieldId] = file
      else delete next[fieldId]
      return next
    })
    setFileErrors((prev) => ({ ...prev, [fieldId]: '' }))
    if (draftKey) {
      void saveDraftFile(draftKey, fieldId, file instanceof File ? file : null)
    }
  }
  const setFileError = (fieldId, message) =>
    setFileErrors((prev) => ({ ...prev, [fieldId]: message }))

  const changeProdi = async (prodiId) => {
    setProfile((prev) => ({ ...prev, prodiId }))
    setServerErrors((prev) => ({ ...prev, prodi: '' }))
    if (!prodiId) return
    setChangingProdi(true)
    setSubmitError('')
    try {
      const updated = await updateProfile({ program_studi_id: Number(prodiId) })
      const merged = {
        ...getUser(),
        ...(updated && typeof updated === 'object' ? updated : {}),
        program_studi_id: Number(prodiId),
      }
      saveUser(merged)
      setUser(merged)

      const raw = await getActiveForm()
      const nextForm = normalizeActiveForm(raw)
      if (nextForm) {
        const currentForm = activeFormRef.current
        const currentValues = valuesRef.current
        const oldFieldsById = new Map((currentForm?.fields ?? []).map((f) => [String(f.id), f]))
        const valuesByName = new Map()
        Object.entries(currentValues).forEach(([oldId, val]) => {
          const oldField = oldFieldsById.get(String(oldId))
          if (oldField?.name && val !== undefined && val !== '') {
            valuesByName.set(String(oldField.name).trim().toLowerCase(), val)
          }
        })

        const migratedValues = {}
        nextForm.fields.forEach((nf) => {
          if (currentValues[nf.id] !== undefined) {
            migratedValues[nf.id] = currentValues[nf.id]
          } else {
            const matchedVal = valuesByName.get(String(nf.name || '').trim().toLowerCase())
            if (matchedVal !== undefined) {
              migratedValues[nf.id] = matchedVal
            }
          }
        })

        setValues(migratedValues)
        setActiveForm(nextForm)
      }
    } catch (err) {
      setSubmitError(errorMessage(err, 'Gagal mengganti program studi'))
    } finally {
      setChangingProdi(false)
    }
  }

  const submit = async () => {
    if (submitting) return false
    setSubmitAttempted(true)
    if (!integrityChecked) {
      setSubmitError(
        'Centang persetujuan Pakta Integritas terlebih dahulu sebelum mengirim pengajuan.'
      )
      return false
    }
    if (!canSubmit) return false

    setSubmitting(true)
    setSubmitError('')
    setServerErrors({})

    const sentIds = []
    const targetIdToPrimaryId = new Map()

    try {
      const changed = {}
      if (profile.nim.trim() !== (user?.nomor_induk || user?.nim || '')) {
        changed.nomor_induk = profile.nim.trim()
      }
      if (
        String(profile.prodiId) !==
        String(user?.program_studi_id ?? user?.program_studi?.id ?? '')
      ) {
        changed.program_studi_id = Number(profile.prodiId)
      }
      if (Object.keys(changed).length > 0) {
        const updated = await updateProfile(changed)
        const currentUser = getUser()
        const merged = {
          ...currentUser,
          ...(updated && typeof updated === 'object' ? updated : {}),
          ...changed,
          nama: currentUser?.nama ?? updated?.nama ?? '',
        }
        saveUser(merged)
        setUser(merged)
      }

      const urls = {}
      for (const f of fileFields) {
        const file = files[f.id]
        if (!file) continue
        if (file instanceof File) {
          try {
            const up = await uploadDokumen(file)
            const url = extractUploadedUrl(up)
            if (!url) throw new Error('Server tidak mengembalikan file_url')
            saveUploadedFileName(url, file.name)
            urls[f.id] = url
          } catch (err) {
            setFileErrors((prev) => ({
              ...prev,
              [f.id]: errorMessage(err, 'Gagal mengunggah berkas'),
            }))
            throw UPLOAD_FAILED
          }
        } else {
          urls[f.id] = file.value
        }
      }

      const field_values = []
      const seenFieldIds = new Set()

      fields.forEach((f) => {
        let value

        if (isLegacyTtlField(f)) {
          const explicitTtl = String(values[f.id] ?? '').trim()
          const userTtl = String(
            user?.tempat_tanggal_lahir ?? user?.ttl ?? user?.tempat_lahir ?? ''
          ).trim()
          value = explicitTtl || userTtl || (f.required ? 'Yogyakarta, 01-01-2000' : '')
        } else if (isFileType(f.type)) {
          value = urls[f.id]
        } else if (isDuplicateIdentityField(f)) {
          const lowerName = String(f.name || '').toLowerCase()
          if (lowerName.includes('nama')) {
            value = (user?.nama || profile.name || '').trim()
          } else if (lowerName.includes('nim') || lowerName.includes('induk')) {
            value = profile.nim.trim()
          } else if (lowerName.includes('prodi') || lowerName.includes('studi')) {
            const candidateText =
              selectedProdi?.rawLabel ||
              selectedProdi?.label ||
              String(profile.prodiId || '').trim()
            const opts = resolveFieldOptions(f)
            if (opts.length > 0) {
              const targetStripped = stripProdiCode(candidateText).toLowerCase()
              const targetCode = String(selectedProdi?.kode || '').toLowerCase()
              const matchedOpt = opts.find((o) => {
                const optText = String(o.label ?? o.value ?? '').trim()
                return (
                  optText.toLowerCase() === candidateText.toLowerCase() ||
                  stripProdiCode(optText).toLowerCase() === targetStripped ||
                  (targetCode && optText.toLowerCase().includes(`(${targetCode})`))
                )
              })
              value = matchedOpt
                ? String(matchedOpt.label ?? matchedOpt.value).trim()
                : candidateText
            } else {
              value = candidateText
            }
          }
        } else {
          const raw = String(values[f.id] ?? '').trim()
          if (isWhatsappField(f)) {
            value = raw ? `+62${raw}` : ''
          } else if (isSelectLikeField(f)) {
            value = resolveExactOptionText(f, raw)
          } else {
            value = raw
          }
        }

        if (value === undefined || value === '') return

        const targetFieldId = resolveTargetFieldId(f, selectedProdi)
        if (!Number.isFinite(targetFieldId) || seenFieldIds.has(targetFieldId)) return

        seenFieldIds.add(targetFieldId)
        targetIdToPrimaryId.set(String(targetFieldId), f.id)
        field_values.push({ form_field_id: targetFieldId, value })
        sentIds.push(f.id)
      })

      if (isEdit) {
        await revisiPengajuan({
          pakta_integritas: true,
          field_values,
        })
      } else {
        const eventId = Number(activeForm?.eventId ?? event?.id)
        if (!Number.isFinite(eventId) || eventId <= 0) {
          setSubmitError('Periode yudisium aktif tidak valid. Silakan muat ulang halaman.')
          return false
        }
        const isResubmitAfterSkorsing =
          canMengajukan && String(pengajuan?.status || '').toLowerCase() === 'skorsing'
        await submitPengajuan({
          yudisium_event_id: eventId,
          pakta_integritas: true,
          field_values,
          ...(isResubmitAfterSkorsing ? { is_resubmit: true } : {}),
        })
      }

      clearDraft(draftKey)
      await clearDraftFiles(draftKey)
      navigate('/pelacakan-yudisium', {
        state: {
          submissionSuccess: true,
          isRevision: isEdit,
        },
      })
      return true
    } catch (err) {
      if (err === UPLOAD_FAILED) {
        setSubmitError(
          'Sebagian berkas gagal diunggah. Periksa pesan di kartu berkas yang bertanda merah.'
        )
      } else if (err instanceof ApiError) {
        if (err.status === 422 && err.errors) {
          const next = {}
          const collectedMessages = []
          Object.entries(err.errors).forEach(([key, msgs]) => {
            const joinedMsg = [].concat(msgs).join(' ').trim()
            if (joinedMsg && !collectedMessages.includes(joinedMsg)) {
              collectedMessages.push(joinedMsg)
            }
            const mIndex = key.match(/^field_values\.(\d+)/)
            if (mIndex) {
              const primaryId = sentIds[Number(mIndex[1])]
              if (primaryId !== undefined) next[`f_${primaryId}`] = joinedMsg
            }
            const mField = key.match(/^field_(\d+)/)
            if (mField) {
              const rawId = mField[1]
              const primaryId = targetIdToPrimaryId.get(rawId) ?? rawId
              next[`f_${primaryId}`] = joinedMsg
            }
            if (key === 'pakta_integritas') {
              next.pakta_integritas = joinedMsg
            }
          })
          setServerErrors(next)
          setSubmitError(
            collectedMessages.length > 0
              ? collectedMessages.join(' · ')
              : errorMessage(err, 'Pengajuan gagal dikirim')
          )
        } else {
          setSubmitError(errorMessage(err, 'Pengajuan gagal dikirim'))
        }
        if (err.status === 409) {
          const msg = String(err.message || '')
          const isSkorsingConflict = /skorsing|periode berikutnya/i.test(msg)
          if (isSkorsingConflict) {
            setSubmitError(msg || 'Pengajuan tidak dapat diproses karena masa skorsing.')
          } else if (!isEdit) {
            clearDraft(draftKey)
            await clearDraftFiles(draftKey)
            setTimeout(() => navigate('/pelacakan-yudisium'), 1800)
          }
        }
      } else {
        setSubmitError(errorMessage(err, 'Pengajuan gagal dikirim'))
      }
      return false
    } finally {
      setSubmitting(false)
    }
  }

  return {
    user,
    loading,
    loadError,
    activeForm,
    pengajuan,
    canMengajukan,
    dashboard: null,
    event,
    isClosed,
    editBlocked,
    profile,
    setProfileField,
    changeProdi,
    changingProdi,
    prodiOptions,
    textFields,
    documents,
    values,
    setValue,
    files,
    setFile,
    fileErrors,
    setFileError,
    integrityChecked,
    setIntegrityChecked,
    touched,
    markTouched,
    fieldError,
    hasDocumentError,
    uploadedCount,
    requiredCount: requiredFiles.length,
    canSubmit,
    footerState,
    submitAttempted,
    submitting,
    submitError,
    openDocument: openProtectedDocument,
    submit,
  }
}