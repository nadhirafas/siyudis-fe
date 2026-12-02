import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, errorMessage, fileUrl } from '../services/api'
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
  cleanNim,
  isDuplicateIdentityField,
  isEventOpen,
  isFileType,
  isSelectLikeField,
  isWhatsappField,
  normalizeActiveForm,
  normalizeMyPengajuan,
  resolveDocumentBadges,
  resolveFieldOptions,
  uploadRule,
} from '../services/mahasiswaStatus'

const UPLOAD_FAILED = new Error('upload-failed')
const DRAFT_STORAGE_PREFIX = 'siyudis_yudisium_draft_'
const IDB_NAME = 'siyudis_yudisium_files_db'
const IDB_STORE = 'draft_files'

const stripPhone = (v) => String(v || '').replace(/^\+?62/, '').replace(/^0/, '').replace(/\D/g, '')
const isWhatsappValid = (v) => /^8\d{8,12}$/.test(v || '')
const stripProdiCode = (v) =>
  String(v || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .trim()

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
    // abaikan jika storage penuh
  }
}

function clearDraft(key) {
  if (!key) return
  try {
    localStorage.removeItem(key)
  } catch {
    // abaikan
  }
}

/* ---------------- IndexedDB helper untuk berkas draft ---------------- */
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
  try {
    const db = await openFileDb()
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
    // abaikan jika IndexedDB gagal diakses
  }
}

async function loadDraftFiles(draftKey) {
  if (!draftKey) return {}
  try {
    const db = await openFileDb()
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
  }
}

async function clearDraftFiles(draftKey) {
  if (!draftKey) return
  try {
    const db = await openFileDb()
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
        resolve()
      }
      req.onerror = () => reject(tx.error)
    })
  } catch {
    // abaikan
  }
}

// Bila form aktif sudah ditutup, definisi field diambil dari data pengajuan itu sendiri
function formFromPengajuan(p) {
  const fields = p.fieldValues
    .filter((fv) => fv.fieldId !== undefined && fv.name)
    .map((fv) => ({
      id: fv.fieldId,
      name: fv.name,
      description: fv.description,
      type: fv.type || 'text',
      options: null,
      required: fv.required === undefined ? true : Boolean(fv.required),
      visible: true,
      order: fv.order,
      prodiId: null,
      badges: [],
    }))
    .sort((a, b) => a.order - b.order)
  return { event: p.event, eventId: p.eventId, formName: '', fields }
}

/**
- Logika bersama Form Pengajuan (mode 'create') dan Form Edit/Perbaikan (mode 'edit').
- Data dari API: GET /me, /program-studi, /pengajuan/active-form, /pengajuan/me;
- submit lewat POST /uploads lalu POST (baru) atau PUT (revisi) /pengajuan.
 */
export default function useYudisiumForm(mode = 'create') {
  const isEdit = mode === 'edit'
  const navigate = useNavigate()

  const [user, setUser] = useState(() => getUser())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [activeForm, setActiveForm] = useState(null)
  const [pengajuan, setPengajuan] = useState(null)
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

  const draftKey = useMemo(() => {
    const uid = user?.id ?? user?.nim ?? user?.nomor_induk ?? user?.email ?? 'anon'
    const eid = activeForm?.eventId ?? activeForm?.event?.id ?? 'default'
    return getDraftKey(mode, eid, uid)
  }, [mode, activeForm, user])

  /* ---------------- load awal ---------------- */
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
        setProdiList(prodis)

        const p = normalizeMyPengajuan(pengajuanRaw)
        setPengajuan(p)

        if (!isEdit && p) {
          navigate('/pelacakan-yudisium', { replace: true })
          return
        }
        if (isEdit && !p) {
          navigate('/pengajuan-yudisium', { replace: true })
          return
        }

        let form = normalizeActiveForm(formRaw)
        if (formRaw && form && form.fields.length === 0) {
          console.warn('[SIYUDIS] active-form tidak berisi field yang terbaca. Response mentah:', formRaw)
        }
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
        const savedDraft = readDraft(activeDraftKey)
        const savedDraftFiles = await loadDraftFiles(activeDraftKey)
        if (cancelled) return

        if (isEdit && p && form) {
          const nextValues = {}
          const nextFiles = {}
          form.fields.forEach((f) => {
            const fv = p.fieldValues.find((v) => String(v.fieldId) === String(f.id))
            if (!fv || fv.value === '' || fv.value === null) return
            if (isFileType(f.type)) {
              const rawUrl = String(fv.value)
              nextFiles[f.id] = {
                existing: true,
                value: rawUrl,
                url: fileUrl(rawUrl),
                name: fv.fileName || decodeURIComponent(rawUrl.split('/').pop() || 'berkas'),
                size: fv.size,
              }
            } else {
              nextValues[f.id] = isWhatsappField(f) ? stripPhone(fv.value) : String(fv.value)
            }
          })
          setProfile(baseProfile)
          setValues(
            savedDraft?.values && typeof savedDraft.values === 'object'
              ? { ...nextValues, ...savedDraft.values }
              : nextValues
          )
          setFiles({ ...nextFiles, ...savedDraftFiles })
          if (typeof savedDraft?.integrityChecked === 'boolean') {
            setIntegrityChecked(savedDraft.integrityChecked)
          }
        } else {
          setProfile({
            name: savedDraft?.profile?.name || baseProfile.name,
            nim: savedDraft?.profile?.nim || baseProfile.nim,
            prodiId: savedDraft?.profile?.prodiId || baseProfile.prodiId,
          })
          if (savedDraft?.values && typeof savedDraft.values === 'object') {
            setValues(savedDraft.values)
          }
          if (Object.keys(savedDraftFiles).length > 0) {
            setFiles(savedDraftFiles)
          }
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

  /* ---------------- simpan draft lokal agar tahan refresh ---------------- */
  useEffect(() => {
    if (!draftReady || !draftKey) return
    writeDraft(draftKey, {
      profile,
      values,
      integrityChecked,
    })
  }, [draftReady, draftKey, profile, values, integrityChecked])

  /* ---------------- turunan ---------------- */
  const fields = useMemo(() => activeForm?.fields ?? [], [activeForm])

  const prodiListSorted = useMemo(
    () =>
      prodiList.map((p) => {
        const rawLabel = String(p.nama ?? p.nama_prodi ?? p.nama_program_studi ?? '').trim()
        return {
          id: String(p.id),
          kode: String(p.kode ?? p.kode_prodi ?? '').trim(),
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

  // Pisahkan field identitas duplikat (Nama, NIM, Prodi) agar tidak muncul dua kali di Identitas Diri
  const textFields = useMemo(
    () => fields.filter((f) => !isFileType(f.type) && !isDuplicateIdentityField(f)),
    [fields]
  )

  const fileFields = useMemo(() => fields.filter((f) => isFileType(f.type)), [fields])

  // Bentuk yang dipakai <DocumentCard /> beserta badge sesuai desain & aturan prodi
  const documents = useMemo(
    () =>
      fileFields.map((f, idx) => {
        const rule = uploadRule(f.type)
        const badges = resolveDocumentBadges({
          title: f.name,
          description: f.description,
          required: f.required,
          badges: f.badges,
          badge: f.required ? undefined : 'Opsional',
        })
        return {
          id: f.id,
          no: idx + 1,
          title: f.name,
          description: f.description,
          accept: rule.accept,
          type: rule.label,
          badge: badges[0],
          optionalBadge: badges[1],
          badges,
        }
      }),
    [fileFields]
  )

  const event = activeForm?.event ?? null
  const isClosed = isEdit ? false : !activeForm || !event || !isEventOpen(event, now)
  const editBlocked = isEdit && pengajuan ? pengajuan.status !== 'submitted' : false

  const prodiOptions = useMemo(
    () => prodiListSorted.map((p) => ({ value: p.id, label: p.label })),
    [prodiListSorted]
  )

  /* ---------------- validasi ---------------- */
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
      } else if (v && ['url', 'link'].includes(String(f.type).toLowerCase()) && !/^https?:\/\/\S+$/i.test(v)) {
        errs[key] = 'Tautan harus diawali http:// atau https://.'
      } else if (v && String(f.type).toLowerCase() === 'number' && Number.isNaN(Number(v))) {
        errs[key] = 'Isian harus berupa angka.'
      } else if (v && isSelectLikeField(f)) {
        const opts = resolveFieldOptions(f)
        if (opts.length > 0) {
          const normalized = stripProdiCode(v).toLowerCase()
          const exists = opts.some(
            (o) =>
              stripProdiCode(o.value ?? '').toLowerCase() === normalized ||
              stripProdiCode(o.label ?? '').toLowerCase() === normalized
          )
          if (!exists) {
            errs[key] = `${f.name} tidak sesuai pilihan yang tersedia.`
          }
        }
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

  /* ---------------- aksi ---------------- */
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
    if (draftKey) {
      saveDraftFile(draftKey, fieldId, file instanceof File ? file : null)
    }
  }
  const setFileError = (fieldId, message) => setFileErrors((prev) => ({ ...prev, [fieldId]: message }))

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
      setActiveForm(normalizeActiveForm(raw))
    } catch (err) {
      setSubmitError(errorMessage(err, 'Gagal mengganti program studi'))
    } finally {
      setChangingProdi(false)
    }
  }

  const submit = async () => {
    setSubmitAttempted(true)
    if (!canSubmit) return

    setSubmitting(true)
    setSubmitError('')
    setServerErrors({})

    const sentIds = []

    try {
      // 1) simpan perubahan identitas ke PATCH /me
      const changed = {}
      if (profile.name.trim() !== (user?.nama || '')) changed.nama = profile.name.trim()
      if (profile.nim.trim() !== (user?.nomor_induk || user?.nim || '')) changed.nomor_induk = profile.nim.trim()
      if (String(profile.prodiId) !== String(user?.program_studi_id ?? user?.program_studi?.id ?? '')) {
        changed.program_studi_id = Number(profile.prodiId)
      }
      if (Object.keys(changed).length > 0) {
        const updated = await updateProfile(changed)
        const merged = { ...getUser(), ...(updated && typeof updated === 'object' ? updated : {}), ...changed }
        saveUser(merged)
        setUser(merged)
      }

      // 2) unggah berkas baru -> file_url
      const urls = {}
      for (const f of fileFields) {
        const file = files[f.id]
        if (!file) continue
        if (file instanceof File) {
          try {
            const up = await uploadDokumen(file)
            const url = up?.file_url ?? up?.url ?? up?.path ?? ''
            if (!url) throw new Error('Server tidak mengembalikan file_url')
            urls[f.id] = url
          } catch (err) {
            setFileErrors((prev) => ({ ...prev, [f.id]: errorMessage(err, 'Gagal mengunggah berkas') }))
            throw UPLOAD_FAILED
          }
        } else {
          urls[f.id] = file.value
        }
      }

      // 3) susun field_values
      const field_values = []
      fields.forEach((f) => {
        let value
        if (isFileType(f.type)) {
          value = urls[f.id]
        } else if (isDuplicateIdentityField(f)) {
          const lowerName = String(f.name || '').toLowerCase()
          if (lowerName.includes('nama')) value = profile.name.trim()
          else if (lowerName.includes('nim') || lowerName.includes('induk')) value = profile.nim.trim()
          else if (lowerName.includes('prodi') || lowerName.includes('studi')) {
            const cleanLabel = stripProdiCode(selectedProdi?.label || profile.prodiId || '')
            value = cleanLabel || String(profile.prodiId || '').trim()
          }
        } else {
          const raw = String(values[f.id] ?? '').trim()
          value = isWhatsappField(f) && raw ? `+62${raw}` : raw
        }
        if (value === undefined || value === '') return
        field_values.push({ form_field_id: Number(f.id), value })
        sentIds.push(f.id)
      })

      // 4) kirim
      if (isEdit) {
        await revisiPengajuan({ field_values })
      } else {
        await submitPengajuan({
          yudisium_event_id: Number(activeForm?.eventId ?? event?.id),
          field_values,
        })
      }

      clearDraft(draftKey)
      await clearDraftFiles(draftKey)
      navigate('/pelacakan-yudisium')
    } catch (err) {
      if (err === UPLOAD_FAILED) {
        setSubmitError('Sebagian berkas gagal diunggah. Periksa pesan di kartu berkas yang bertanda merah.')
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
            if (mIndex && sentIds[Number(mIndex[1])] !== undefined) {
              next[`f_${sentIds[Number(mIndex[1])]}`] = joinedMsg
            }
            const mField = key.match(/^field_(\d+)/)
            if (mField) {
              next[`f_${mField[1]}`] = joinedMsg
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
        if (err.status === 409 && !isEdit) {
          clearDraft(draftKey)
          await clearDraftFiles(draftKey)
          setTimeout(() => navigate('/pelacakan-yudisium'), 1800)
        }
      } else {
        setSubmitError(errorMessage(err, 'Pengajuan gagal dikirim'))
      }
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
    submit,
  }
}