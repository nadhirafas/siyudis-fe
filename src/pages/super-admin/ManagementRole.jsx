import { useState, useMemo, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShieldCheck,
  X,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Shield,
  GraduationCap,
  Users,
  Building,
  AlertCircle,
  FileEdit,
  Loader2,
  Check,
  Power,
  UserRound,
  ChevronDown,
  LogOut,
} from 'lucide-react'

import Sidebar from '../../components/Sidebar'
import { getUser, clearUser, logout, updateUser as updateSessionUser } from '../../services/auth'
import { errorMessage } from '../../services/api'
import { normalizeUser, roleKey, ROLE_LABEL, formatDate } from '../../services/normalize'
import {
  listRoles,
  listUsers,
  listProgramStudi,
  createUser,
  updateUser,
  updateUserStatus,
  listRiwayat,
} from '../../services/adminApi'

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

// ==========================================
// METADATA ROLE (6 ROLE PATEN)
// ==========================================
const ROLE_META = {
  mahasiswa: {
    icon: GraduationCap,
    desc: 'Role default akun baru: form pengajuan, pantau progres, konfirmasi data',
    tags: ['Form Pengajuan', 'Pantau Progres', 'Konfirmasi Data'],
    note: 'Otomatis diberikan saat login pertama dengan email @mail.ugm.ac.id. Berubah hanya jika Super Admin mengubahnya.'
  },
  staf_akademik: {
    icon: Users,
    desc: 'Verifikasi berkas, input penilaian, kelola Berita Acara',
    tags: ['Verifikasi Berkas', 'Input Penilaian', 'Kelola Berita Acara']
  },
  kaprodi: {
    icon: Shield,
    desc: 'Approval per mahasiswa, e-signature',
    tags: ['Approval Berita Acara', 'E-Signature']
  },
  manit: {
    icon: FileEdit,
    desc: 'Approval paralel, preview tabel Berita Acara',
    tags: ['Approval Paralel', 'Preview Tabel BA', 'E-Signature']
  },
  kadep: {
    icon: Building,
    desc: 'Approval paralel, preview tabel Berita Acara',
    tags: ['Approval Paralel', 'Preview Tabel BA', 'E-Signature']
  },
  super_admin: {
    icon: ShieldCheck,
    desc: 'Semua akses Staf Akademik, ditambah Pengaturan Sistem',
    tags: ['Semua Akses Staf Akademik', 'Pengaturan Sistem']
  }
}

const ROLE_ORDER = ['mahasiswa', 'staf_akademik', 'kaprodi', 'manit', 'kadep', 'super_admin']
const MULTI_ROLE_ALLOWED = new Set(['super_admin', 'staf_akademik'])
const MULTI_ROLE_WARNING = 'Multi-role hanya diizinkan untuk kombinasi Super Admin dan Staf Akademik.'

const inputCls =
  'w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-blue-500 bg-white'

function ProdiSelect({ value, onChange, prodiList }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      <option value="">Semua Prodi / Tidak terikat prodi</option>
      {prodiList.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nama ?? p.nama_program_studi}
        </option>
      ))}
    </select>
  )
}

const TAB_TO_KEY = {
  Mahasiswa: 'mahasiswa',
  'Staf Akademik': 'staf_akademik',
  Kaprodi: 'kaprodi',
  Manit: 'manit',
  Kadep: 'kadep'
}

const PAGE_SIZE = 15
const EMPTY_FORM = { nama: '', email: '', nip: '', role_id: '', role_ids: [], program_studi_id: '' }

// NIP dicetak di Berita Acara, jadi wajib untuk pejabat yang mengesahkan
const NIP_REQUIRED_ROLES = new Set(['kaprodi', 'manit', 'kadep'])
const isValidNip = (value) => /^\d{18}$/.test(value)
const cleanNip = (value) => String(value ?? '').replace(/\D/g, '').slice(0, 18)

function nipError(nip, roleKeys) {
  if (!nip) {
    return roleKeys.some((k) => NIP_REQUIRED_ROLES.has(k)) ? 'NIP wajib diisi untuk Kaprodi, Manit, dan Kadep.' : ''
  }
  return isValidNip(nip) ? '' : 'NIP harus terdiri dari 18 angka.'
}

function getRoleKeysForUser(user, allRoles = []) {
  const keys = new Set()

  if (Array.isArray(user.roles)) {
    user.roles.forEach((r) => {
      const raw = typeof r === 'string' ? r : r?.name ?? r?.nama ?? r?.nama_role ?? ''
      const k = roleKey(raw)
      if (k) keys.add(k)
    })
  }

  if (Array.isArray(user.roleIds)) {
    user.roleIds.forEach((id) => {
      const found = allRoles.find((r) => String(r.id) === String(id))
      const raw = found?.name ?? found?.nama ?? found?.nama_role ?? ''
      const k = roleKey(raw)
      if (k) keys.add(k)
    })
  }

  const singleKey = roleKey(user.roleName)
  if (singleKey) keys.add(singleKey)

  return Array.from(keys)
}

function getInitialRoleIdsForUser(user, allRoles = []) {
  const ids = new Set()
  const source = user.raw || user

  const candidateArrays = [
    user.roleIds,
    user.roles,
    source.role_ids,
    source.roles,
    source.user_roles,
    source.role_names,
  ]

  candidateArrays.forEach((arr) => {
    if (!Array.isArray(arr)) return
    arr.forEach((item) => {
      if (item === undefined || item === null || item === '') return
      if (typeof item === 'object') {
        const objId = item.id ?? item.role_id
        if (objId !== undefined && objId !== null) {
          ids.add(String(objId))
        }
        const rawName = item.name || item.nama || item.nama_role || item.slug || ''
        const matched = allRoles.find(
          (ar) => roleKey(ar.name ?? ar.nama ?? ar.nama_role ?? '') === roleKey(rawName)
        )
        if (matched) ids.add(String(matched.id))
      } else {
        const byId = allRoles.find((ar) => String(ar.id) === String(item))
        if (byId) {
          ids.add(String(byId.id))
          return
        }
        const byName = allRoles.find(
          (ar) => roleKey(ar.name ?? ar.nama ?? ar.nama_role ?? '') === roleKey(String(item))
        )
        if (byName) ids.add(String(byName.id))
      }
    })
  })

  if (ids.size === 0) {
    const singleId = user.roleId ?? source.role_id
    if (singleId !== undefined && singleId !== null && String(singleId) !== '') {
      ids.add(String(singleId))
    } else {
      const singleKey = roleKey(user.roleName || source.role_name || '')
      if (singleKey) {
        const matched = allRoles.find(
          (ar) => roleKey(ar.name ?? ar.nama ?? ar.nama_role ?? '') === singleKey
        )
        if (matched) ids.add(String(matched.id))
      }
    }
  }

  const arr = Array.from(ids)
  const keys = arr
    .map((id) => {
      const found = allRoles.find((r) => String(r.id) === String(id))
      return roleKey(found?.name ?? found?.nama ?? found?.nama_role ?? '')
    })
    .filter(Boolean)

  if (keys.length > 1 && keys.some((k) => !MULTI_ROLE_ALLOWED.has(k))) {
    return arr.slice(0, 1)
  }

  return arr
}

function RoleOptionItem({ r, checked, onToggle }) {
  const name = r.name ?? r.nama ?? r.nama_role ?? ''
  const key = roleKey(name)
  const meta = ROLE_META[key] || { icon: ShieldCheck, desc: r.deskripsi || '' }
  const RoleIcon = meta.icon

  return (
    <label
      className={`flex items-center gap-3.5 rounded-xl border px-4 py-3 cursor-pointer transition ${
        checked
          ? 'border-[#0B3A68]/50 bg-[#F8FAFC] shadow-2xs'
          : 'border-slate-200/90 bg-white hover:border-slate-300'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked)}
        className="h-4 w-4 shrink-0 cursor-pointer rounded accent-[#0B3A68]"
      />
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600">
        <RoleIcon size={15} />
      </div>
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-bold text-slate-900">{ROLE_LABEL[key] || name}</span>
        <span className="block text-[11px] text-slate-500 leading-snug mt-0.5">{meta.desc}</span>
      </div>
    </label>
  )
}

function matchesTargetUser(item, user) {
  if (!item || !user) return false
  const targetId = String(user.id ?? '')
  const targetEmail = String(user.email ?? '').toLowerCase().trim()
  const targetName = String(user.nama ?? '').toLowerCase().trim()

  const candidateIds = [
    item.user_id,
    item.target_user_id,
    item.actor_id,
    item.created_by,
    item.user?.id,
    item.actor?.id,
  ]
    .filter((v) => v !== undefined && v !== null)
    .map(String)

  if (targetId && candidateIds.includes(targetId)) return true

  const candidateEmails = [
    item.email,
    item.user_email,
    item.user?.email,
    item.actor?.email,
  ]
    .filter(Boolean)
    .map((v) => String(v).toLowerCase().trim())

  if (targetEmail && candidateEmails.includes(targetEmail)) return true

  const textBlob = [
    item.deskripsi,
    item.description,
    item.keterangan,
    item.pesan,
    item.message,
    item.user?.nama,
    item.user?.name,
    item.actor?.nama,
    item.actor?.name,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  return Boolean(targetName && textBlob.includes(targetName))
}

function normalizeActivityItem(item) {
  const title =
    item.deskripsi ||
    item.description ||
    item.keterangan ||
    item.aktivitas ||
    item.action ||
    item.jenis ||
    item.modul ||
    'Aktivitas akun'

  const rawDate =
    item.created_at ||
    item.timestamp ||
    item.waktu ||
    item.tanggal ||
    item.updated_at ||
    null

  return {
    id: item.id ?? `${title}-${rawDate ?? Math.random()}`,
    title,
    timeLabel: rawDate ? formatDate(rawDate, true) : '-',
  }
}

export default function ManajemenRole() {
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

  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [prodiList, setProdiList] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState(null)
  const [saving, setSaving] = useState(false)

  // Filters, search & pagination
  const [activeTabFilter, setActiveTabFilter] = useState('Semua')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)

  // Modals
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false)
  const [createUserForm, setCreateUserForm] = useState(EMPTY_FORM)

  const [selectedUserModal, setSelectedUserModal] = useState(null)
  const [editForm, setEditForm] = useState(EMPTY_FORM)
  const [roleSelectionError, setRoleSelectionError] = useState('')
  const [multiRoleNoticeVisible, setMultiRoleNoticeVisible] = useState(false)
  const [confirmDeactivate, setConfirmDeactivate] = useState(false)

  // Riwayat aktivitas per pengguna terpilih
  const [activityList, setActivityList] = useState([])
  const [activityLoading, setActivityLoading] = useState(false)

  const flash = (type, text) => {
    setNotice({ type, text })
    setTimeout(() => setNotice(null), 5000)
  }

  const loadAll = useCallback(
    () =>
      Promise.all([listRoles(), listUsers(), listProgramStudi().catch(() => [])])
        .then(([roleRes, userRes, prodiRes]) => {
          setRoles(roleRes)
          setUsers(userRes.map(normalizeUser))
          setProdiList(prodiRes)
          setLoadError('')
        })
        .catch((err) => setLoadError(errorMessage(err, 'Gagal memuat data pengguna')))
        .finally(() => setLoading(false)),
    []
  )

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useEffect(() => {
    if (!selectedUserModal) {
      setActivityList([])
      setActivityLoading(false)
      return
    }

    let cancelled = false
    setActivityLoading(true)

    listRiwayat({ limit: 100 })
      .then((rows) => {
        if (cancelled) return
        const list = Array.isArray(rows) ? rows : []
        const matched = list
          .filter((row) => matchesTargetUser(row, selectedUserModal))
          .slice(0, 5)
          .map(normalizeActivityItem)

        if (matched.length > 0) {
          setActivityList(matched)
          return
        }

        const createdAt = selectedUserModal.raw?.created_at
        if (createdAt) {
          setActivityList([
            {
              id: `created-${selectedUserModal.id}`,
              title: 'Akun terdaftar di sistem',
              timeLabel: formatDate(createdAt, true),
            },
          ])
        } else {
          setActivityList([])
        }
      })
      .catch(() => {
        if (cancelled) return
        const createdAt = selectedUserModal.raw?.created_at
        setActivityList(
          createdAt
            ? [
                {
                  id: `created-${selectedUserModal.id}`,
                  title: 'Akun terdaftar di sistem',
                  timeLabel: formatDate(createdAt, true),
                },
              ]
            : []
        )
      })
      .finally(() => {
        if (!cancelled) setActivityLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [selectedUserModal])

  const initials = (name = '') =>
    name
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()

  const prodiLabel = (u) => u.prodiKode || u.prodiNama || 'Semua Prodi'

  const sortedRoles = useMemo(() => {
    return [...roles].sort((a, b) => {
      const ka = roleKey(a.name ?? a.nama ?? a.nama_role ?? '')
      const kb = roleKey(b.name ?? b.nama ?? b.nama_role ?? '')
      const ia = ROLE_ORDER.indexOf(ka)
      const ib = ROLE_ORDER.indexOf(kb)
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
    })
  }, [roles])

  const { mahasiswaRoles, staffRoles } = useMemo(() => {
    const mhs = []
    const staff = []
    sortedRoles.forEach((r) => {
      const name = r.name ?? r.nama ?? r.nama_role ?? ''
      if (roleKey(name) === 'mahasiswa') mhs.push(r)
      else staff.push(r)
    })
    return { mahasiswaRoles: mhs, staffRoles: staff }
  }, [sortedRoles])

  const roleCards = useMemo(() => {
    return sortedRoles.map((r) => {
      const name = r.name ?? r.nama ?? r.nama_role ?? ''
      const key = roleKey(name)
      const meta = ROLE_META[key] || {
        icon: Shield,
        desc: r.deskripsi || '',
        tags: r.permissions || []
      }
      const count = users.filter((u) => {
        const uKeys = getRoleKeysForUser(u, roles)
        const initialIds = getInitialRoleIdsForUser(u, roles)
        return uKeys.includes(key) || initialIds.includes(String(r.id))
      }).length

      return {
        id: r.id,
        key,
        name: ROLE_LABEL[key] || name,
        count,
        ...meta
      }
    })
  }, [sortedRoles, users, roles])

  const filterCounts = useMemo(() => {
    const counts = { Semua: users.length, Mahasiswa: 0, 'Staf Akademik': 0, Kaprodi: 0, Manit: 0, Kadep: 0 }
    users.forEach((u) => {
      const uKeys = getRoleKeysForUser(u, roles)
      if (uKeys.includes('mahasiswa')) counts.Mahasiswa++
      if (uKeys.includes('staf_akademik')) counts['Staf Akademik']++
      if (uKeys.includes('kaprodi')) counts.Kaprodi++
      if (uKeys.includes('manit')) counts.Manit++
      if (uKeys.includes('kadep')) counts.Kadep++
    })
    return counts
  }, [users, roles])

  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return users.filter((u) => {
      const uKeys = getRoleKeysForUser(u, roles)
      const matchesTab = activeTabFilter === 'Semua' || uKeys.includes(TAB_TO_KEY[activeTabFilter])
      const matchesSearch =
        !q || u.nama.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.nim?.toLowerCase().includes(q)
      return matchesTab && matchesSearch
    })
  }, [users, roles, activeTabFilter, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedUsers = filteredUsers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const handleOpenUserModal = (user) => {
    const initialIds = getInitialRoleIdsForUser(user, roles)
    setRoleSelectionError('')
    setMultiRoleNoticeVisible(false)
    setSelectedUserModal(user)
    setEditForm({
      nama: user.nama,
      email: user.email,
      nip: isValidNip(user.nim) ? user.nim : '',
      role_id: initialIds[0] || '',
      role_ids: initialIds,
      program_studi_id: user.prodiId ?? '',
      is_active: user.is_active !== false
    })
  }

  const handleToggleUserRole = (roleId, isChecked) => {
    const strId = String(roleId)
    const targetRole = roles.find((r) => String(r.id) === strId)
    const targetKey = roleKey(targetRole?.name ?? targetRole?.nama ?? targetRole?.nama_role ?? '')

    const currentIds = Array.isArray(editForm.role_ids)
      ? editForm.role_ids.map(String)
      : editForm.role_id
      ? [String(editForm.role_id)]
      : []

    let nextIds
    let blockedAttempt = false

    if (!isChecked) {
      nextIds = currentIds.filter((id) => id !== strId)
    } else if (targetKey && !MULTI_ROLE_ALLOWED.has(targetKey)) {
      if (currentIds.length > 0 && !(currentIds.length === 1 && currentIds[0] === strId)) {
        blockedAttempt = true
      }
      nextIds = [strId]
    } else {
      const hadNonAllowed = currentIds.some((id) => {
        const found = roles.find((r) => String(r.id) === id)
        const k = roleKey(found?.name ?? found?.nama ?? found?.nama_role ?? '')
        return k && !MULTI_ROLE_ALLOWED.has(k)
      })
      if (hadNonAllowed) {
        blockedAttempt = true
      }
      const keptAllowedIds = currentIds.filter((id) => {
        const found = roles.find((r) => String(r.id) === id)
        const k = roleKey(found?.name ?? found?.nama ?? found?.nama_role ?? '')
        return MULTI_ROLE_ALLOWED.has(k)
      })
      nextIds = Array.from(new Set([...keptAllowedIds, strId]))
    }

    setRoleSelectionError('')
    setMultiRoleNoticeVisible(blockedAttempt)
    setEditForm((prev) => ({
      ...prev,
      role_id: nextIds[0] || '',
      role_ids: nextIds
    }))
  }

  const selectedRoleKeys = useMemo(() => {
    const ids =
      Array.isArray(editForm.role_ids) && editForm.role_ids.length > 0
        ? editForm.role_ids
        : editForm.role_id
        ? [editForm.role_id]
        : []

    return ids
      .map((id) => {
        const found = roles.find((r) => String(r.id) === String(id))
        const raw = found?.name ?? found?.nama ?? found?.nama_role ?? ''
        return roleKey(raw)
      })
      .filter(Boolean)
  }, [editForm.role_ids, editForm.role_id, roles])

  const hasSuperAdminSelected = selectedRoleKeys.includes('super_admin')
  const showEditNip = selectedRoleKeys.length > 0 && !selectedRoleKeys.includes('mahasiswa')
  const hasInvalidMultiRole =
    selectedRoleKeys.length > 1 && selectedRoleKeys.some((k) => !MULTI_ROLE_ALLOWED.has(k))

  const handleSaveUser = async () => {
    if (!selectedUserModal) return
    if (!editForm.nama.trim()) {
      setRoleSelectionError('Nama wajib diisi.')
      return
    }

    const finalIds = (
      Array.isArray(editForm.role_ids) && editForm.role_ids.length > 0
        ? editForm.role_ids
        : editForm.role_id
        ? [editForm.role_id]
        : []
    ).map((id) => Number(id))

    if (finalIds.length === 0) {
      setRoleSelectionError('Pilih minimal satu role pengguna.')
      return
    }

    if (hasInvalidMultiRole) {
      setRoleSelectionError(MULTI_ROLE_WARNING)
      return
    }

    const editNipError = showEditNip ? nipError(editForm.nip, selectedRoleKeys) : ''
    if (editNipError) {
      setRoleSelectionError(editNipError)
      return
    }

    const initialKeys = getRoleKeysForUser(selectedUserModal, roles)
    const wasSuperAdmin = initialKeys.includes('super_admin')
    const superAdminCount = users.filter((u) => getRoleKeysForUser(u, roles).includes('super_admin')).length
    if (wasSuperAdmin && !hasSuperAdminSelected && superAdminCount <= 1) {
      setRoleSelectionError(
        'Super admin terakhir tidak dapat melepas role super admin. Tunjuk staf lain menjadi super admin terlebih dahulu.'
      )
      return
    }

    setRoleSelectionError('')
    setMultiRoleNoticeVisible(false)
    setSaving(true)
    try {
      await updateUser(selectedUserModal.id, {
        nama: editForm.nama.trim(),
        role_ids: finalIds,
        program_studi_id: editForm.program_studi_id ? Number(editForm.program_studi_id) : null,
        ...(showEditNip && editForm.nip ? { nomor_induk: editForm.nip } : {})
      })

      if (String(selectedUserModal.id) === String(currentUser?.id)) {
        updateSessionUser({
          nama: editForm.nama.trim(),
          role_id: finalIds[0],
          role_ids: finalIds,
          roles: selectedRoleKeys,
        })
      }

      setSelectedUserModal(null)
      setRoleSelectionError('')
      setMultiRoleNoticeVisible(false)
      flash('success', `Perubahan role untuk ${editForm.nama} berhasil disimpan.`)
      await loadAll()
    } catch (err) {
      setRoleSelectionError(errorMessage(err, 'Gagal menyimpan perubahan pengguna'))
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async () => {
    const nextActive = !editForm.is_active
    setSaving(true)
    try {
      await updateUserStatus(selectedUserModal.id, nextActive)
      setSelectedUserModal(null)
      setRoleSelectionError('')
      setMultiRoleNoticeVisible(false)
      flash('success', `Akun ${selectedUserModal.nama} berhasil ${nextActive ? 'diaktifkan kembali' : 'dinonaktifkan'}.`)
      await loadAll()
    } catch (err) {
      setRoleSelectionError(errorMessage(err, 'Gagal mengubah status akun'))
    } finally {
      setConfirmDeactivate(false)
      setSaving(false)
    }
  }

  const assignableRoles = sortedRoles.filter((r) => roleKey(r.name ?? r.nama ?? r.nama_role ?? '') !== 'mahasiswa')

  const handleCreateUser = async () => {
    if (!createUserForm.nama.trim() || !createUserForm.email.trim() || !createUserForm.role_id) {
      return flash('error', 'Nama, email, dan role wajib diisi.')
    }
    const createRole = roles.find((r) => String(r.id) === String(createUserForm.role_id))
    const createNipError = nipError(createUserForm.nip, [
      roleKey(createRole?.name ?? createRole?.nama ?? createRole?.nama_role ?? '')
    ])
    if (createNipError) {
      return flash('error', createNipError)
    }
    setSaving(true)
    try {
      await createUser({
        nama: createUserForm.nama.trim(),
        email: createUserForm.email.trim(),
        role_ids: [Number(createUserForm.role_id)],
        program_studi_id: createUserForm.program_studi_id ? Number(createUserForm.program_studi_id) : null,
        ...(createUserForm.nip ? { nomor_induk: createUserForm.nip } : {})
      })
      setIsCreateUserOpen(false)
      setCreateUserForm(EMPTY_FORM)
      flash('success', 'Pengguna baru berhasil ditambahkan.')
      await loadAll()
    } catch (err) {
      flash('error', errorMessage(err, 'Gagal menambahkan pengguna'))
    } finally {
      setSaving(false)
    }
  }

  const headerBar = (
    <header className="sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-[#E2E8F0] bg-white px-4 lg:px-8 pl-14 lg:pl-8">
      <div>
        <h1 className="text-[20px] font-bold text-[#0F172A]">Manajemen Role</h1>
        <p className="text-[10.5px] text-[#64748B]">Sistem Informasi Yudisium Terpadu DTEDI SV UGM</p>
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
          {notice && (
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium shadow-sm ${
                notice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
                <span>{notice.text}</span>
              </div>
              <button onClick={() => setNotice(null)}>
                <X size={14} />
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100">
            <h2 className="text-lg font-bold text-slate-900">Pengaturan Sistem</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kelola role pengguna, form pengajuan, dan template Berita Acara. Hanya dapat diakses oleh akun dengan hak Super Admin.
            </p>
          </div>

          {loadError && (
            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              <span>{loadError}</span>
              <button
                onClick={() => {
                  setLoading(true)
                  loadAll()
                }}
                className="rounded-lg bg-white px-3 py-1.5 font-bold text-rose-700 border border-rose-200"
              >
                Coba lagi
              </button>
            </div>
          )}

          {/* ROLE PENGGUNA SECTION (6 ROLE PATEN) */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 space-y-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Role Pengguna</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                6 role bawaan aktif di sistem. Role bawaan tidak dapat ditambah atau dihapus.
              </p>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                <Loader2 size={16} className="animate-spin" /> Memuat role...
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {roleCards.map((r) => {
                  const IconComp = r.icon || Shield
                  return (
                    <div
                      key={r.id}
                      className="flex min-h-[135px] flex-col justify-between rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 hover:border-slate-300 transition"
                    >
                      <div>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100/70 text-[#0B3A68] shrink-0">
                            <IconComp size={18} />
                          </div>
                          <div>
                            <h4 className="text-xs font-bold text-slate-900">{r.name}</h4>
                            <span className="text-[10px] text-slate-400">{r.count} pengguna</span>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {(r.tags || []).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-white border border-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                      {r.note && (
                        <p className="mt-3 text-[10px] text-slate-400 leading-relaxed border-t border-slate-200/60 pt-2">
                          {r.note}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* PENGGUNA & ROLE */}
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Pengguna &amp; Role</h3>
                <p className="text-xs text-slate-400 mt-0.5">Daftar seluruh akun internal dan role yang dimiliki.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreateUserForm(EMPTY_FORM)
                  setIsCreateUserOpen(true)
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B3A68] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#072F57] transition shadow-2xs"
              >
                <Plus size={16} /> Tambah Pengguna
              </button>
            </div>

            {/* TAB FILTERS */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {['Semua', 'Mahasiswa', 'Staf Akademik', 'Kaprodi', 'Manit', 'Kadep'].map((tab) => {
                const active = activeTabFilter === tab
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setActiveTabFilter(tab)
                      setPage(1)
                    }}
                    className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      active ? 'bg-[#0B3A68] text-white shadow-2xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    <span>{tab}</span>
                    <span
                      className={`rounded-full px-1.5 text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {filterCounts[tab] || 0}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* SEARCH */}
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="Cari Nama / NIM..."
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2.5 pl-10 pr-4 text-xs outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>

            {/* TABLE */}
            <div className="rounded-xl border border-slate-100 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <th className="px-4 py-3">Pengguna</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Prodi</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        <Loader2 size={16} className="mx-auto animate-spin" />
                      </td>
                    </tr>
                  )}
                  {!loading && pagedUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                        Tidak ada pengguna yang cocok.
                      </td>
                    </tr>
                  )}
                  {pagedUsers.map((u) => {
                    const uKeys = getRoleKeysForUser(u, roles)
                    const rawKeys = uKeys.length ? uKeys : [roleKey(u.roleName)].filter(Boolean)
                    const nonMhsKeys = rawKeys.filter((k) => k !== 'mahasiswa')
                    const displayKeys = nonMhsKeys.length > 0 ? nonMhsKeys : rawKeys
                    const isActive = u.is_active !== false

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/60 transition">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-600">
                              {initials(u.nama)}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">{u.nama}</p>
                              <p className="text-[10px] text-slate-400">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {displayKeys.length > 0 ? (
                              displayKeys.map((k) => (
                                <span
                                  key={k}
                                  className={`rounded-md px-2.5 py-1 text-[10px] font-bold ${
                                    k === 'mahasiswa' || k === 'super_admin'
                                      ? 'bg-amber-100/80 text-amber-800'
                                      : 'bg-blue-100/80 text-blue-900'
                                  }`}
                                >
                                  {ROLE_LABEL[k] || u.roleName || k}
                                </span>
                              ))
                            ) : (
                              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-500">
                                {u.roleName || '-'}
                              </span>
                            )}
                            {displayKeys.includes('mahasiswa') && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                Default
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 font-medium">{prodiLabel(u)}</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`}
                            />
                            {isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleOpenUserModal(u)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs"
                          >
                            Kelola
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* PAGINATION */}
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400 pt-2">
              <span>{filteredUsers.length} pengguna</span>
              <div className="flex items-center gap-2">
                <button
                  disabled={safePage <= 1}
                  onClick={() => setPage(safePage - 1)}
                  className="p-1 text-slate-500 disabled:text-slate-300 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-[#0B3A68] px-1.5 text-xs font-bold text-white">
                  {safePage}
                </span>
                <span>/ {totalPages}</span>
                <button
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(safePage + 1)}
                  className="p-1 text-slate-500 disabled:text-slate-300 disabled:cursor-not-allowed"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* MODAL: KELOLA PENGGUNA (CHECKLIST) */}
      {selectedUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Kelola Pengguna</h3>
              <button
                onClick={() => {
                  setSelectedUserModal(null)
                  setRoleSelectionError('')
                  setMultiRoleNoticeVisible(false)
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-[#F8FAFC] p-4 border border-slate-100">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200 text-xs font-bold text-slate-700">
                  {initials(selectedUserModal.nama)}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{selectedUserModal.nama}</h4>
                  <p className="text-xs text-slate-400">{selectedUserModal.email}</p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  editForm.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${editForm.is_active ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                {editForm.is_active ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </div>

            {/* ROLE YANG DIMILIKI (CHECKLIST) */}
            <div className="space-y-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900">Role yang Dimiliki</h4>
                <p className="text-[11px] text-slate-400">
                  Centang role yang dimiliki. Role tunggal otomatis menggantikan pilihan sebelumnya.
                </p>
              </div>

              {roleSelectionError ? (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-700">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span className="text-[11px] font-medium">{roleSelectionError}</span>
                </div>
              ) : (
                <div
                  className={`flex items-start gap-2 rounded-xl border p-3 ${
                    hasInvalidMultiRole || multiRoleNoticeVisible
                      ? 'border-rose-200 bg-rose-50/90 text-rose-700'
                      : 'border-amber-200 bg-amber-50/80 text-amber-900'
                  }`}
                >
                  <AlertCircle
                    size={15}
                    className={`shrink-0 mt-0.5 ${
                      hasInvalidMultiRole || multiRoleNoticeVisible ? 'text-rose-600' : 'text-amber-700'
                    }`}
                  />
                  <span className="text-[11px] font-medium">{MULTI_ROLE_WARNING}</span>
                </div>
              )}

              {mahasiswaRoles.length > 0 && (
                <div className="space-y-2">
                  {mahasiswaRoles.map((r) => {
                    const checked = (editForm.role_ids || []).map(String).includes(String(r.id))
                    return (
                      <RoleOptionItem
                        key={r.id}
                        r={r}
                        checked={checked}
                        onToggle={(isChecked) => handleToggleUserRole(r.id, isChecked)}
                      />
                    )
                  })}
                </div>
              )}

              {staffRoles.length > 0 && (
                <div className="space-y-2 pt-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    ROLE STAF &amp; PEJABAT
                  </p>
                  {staffRoles.map((r) => {
                    const checked = (editForm.role_ids || []).map(String).includes(String(r.id))
                    return (
                      <RoleOptionItem
                        key={r.id}
                        r={r}
                        checked={checked}
                        onToggle={(isChecked) => handleToggleUserRole(r.id, isChecked)}
                      />
                    )
                  })}
                </div>
              )}
            </div>

            {showEditNip && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">NIP</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={editForm.nip}
                  onChange={(e) => setEditForm({ ...editForm, nip: cleanNip(e.target.value) })}
                  placeholder="18 angka, wajib untuk Kaprodi, Manit, dan Kadep"
                  className={inputCls}
                />
              </div>
            )}

            {hasSuperAdminSelected && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-900">
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-700" />
                <span className="text-[11px] leading-relaxed">
                  Memberi hak <strong className="font-semibold">Super Admin</strong> akan memberi akses penuh ke Pengaturan Sistem (Manajemen Role, Form Pengajuan, Template Berita Acara) kepada pengguna ini.
                </span>
              </div>
            )}

            {/* RIWAYAT AKTIVITAS AKUN */}
            <div className="space-y-2 pt-1">
              <div>
                <h4 className="text-xs font-bold text-slate-900">Riwayat Aktivitas Akun</h4>
                <p className="text-[11px] text-slate-400">Aktivitas terakhir pengguna ini di sistem.</p>
              </div>

              {activityLoading ? (
                <div className="flex items-center gap-2 py-3 text-[11px] text-slate-400">
                  <Loader2 size={14} className="animate-spin" /> Memuat riwayat aktivitas...
                </div>
              ) : activityList.length === 0 ? (
                <p className="py-2.5 text-[11px] text-slate-400">
                  Belum ada riwayat aktivitas tercatat untuk pengguna ini.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-[11px] text-slate-600">
                  {activityList.map((act) => (
                    <div key={act.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span>{act.title}</span>
                      <span className="shrink-0 text-slate-400">{act.timeLabel}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <p className="text-[10px] text-slate-400">
              Menonaktifkan akun akan mencabut akses login. Riwayat approval yang pernah dilakukan tetap tersimpan.
            </p>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmDeactivate(true)}
                disabled={String(selectedUserModal.id) === String(currentUser?.id)}
                className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/50 px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-100 transition disabled:opacity-40"
              >
                <Power size={14} /> {editForm.is_active ? 'Nonaktifkan Akun' : 'Aktifkan Kembali Akun'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUserModal(null)
                    setRoleSelectionError('')
                    setMultiRoleNoticeVisible(false)
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveUser}
                  className="flex items-center gap-1.5 rounded-xl bg-[#0B3A68] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#072F57] transition shadow-2xs disabled:opacity-60"
                >
                  {saving && <Loader2 size={13} className="animate-spin" />} Simpan Perubahan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KONFIRMASI NONAKTIFKAN AKUN */}
      {confirmDeactivate && selectedUserModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
              <AlertCircle size={24} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                {editForm.is_active ? `Nonaktifkan "${selectedUserModal.nama}"?` : `Aktifkan Kembali "${selectedUserModal.nama}"?`}
              </h4>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                {editForm.is_active
                  ? 'Pengguna ini tidak akan bisa login ke SIYUDIS sampai diaktifkan kembali. Riwayat verifikasi yang pernah dilakukan tetap tersimpan.'
                  : 'Akun akan bisa login kembali ke SIYUDIS dan melanjutkan tugas sesuai role yang dimiliki.'}
              </p>
            </div>
            <div className="flex justify-center gap-2 pt-2">
              <button
                onClick={() => setConfirmDeactivate(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                onClick={handleToggleActive}
                disabled={saving}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition disabled:opacity-60"
              >
                {editForm.is_active ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan Kembali'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TAMBAH PENGGUNA */}
      {isCreateUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Tambah Pengguna</h3>
                <p className="text-[11px] text-slate-400">
                  Untuk staf dan pejabat. Akun mahasiswa dibuat otomatis saat login Google pertama.
                </p>
              </div>
              <button onClick={() => setIsCreateUserOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nama</label>
                <input
                  value={createUserForm.nama}
                  onChange={(e) => setCreateUserForm({ ...createUserForm, nama: e.target.value })}
                  placeholder="Nama lengkap"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={createUserForm.email}
                  onChange={(e) => setCreateUserForm({ ...createUserForm, email: e.target.value })}
                  placeholder="nama@ugm.ac.id"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Role</label>
                <select
                  value={createUserForm.role_id}
                  onChange={(e) => setCreateUserForm({ ...createUserForm, role_id: e.target.value })}
                  className={inputCls}
                >
                  <option value="">Pilih role</option>
                  {assignableRoles.map((r) => {
                    const name = r.name ?? r.nama ?? r.nama_role ?? ''
                    return (
                      <option key={r.id} value={r.id}>
                        {ROLE_LABEL[roleKey(name)] || name}
                      </option>
                    )
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">NIP</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={createUserForm.nip}
                  onChange={(e) => setCreateUserForm({ ...createUserForm, nip: cleanNip(e.target.value) })}
                  placeholder="18 angka, wajib untuk Kaprodi, Manit, dan Kadep"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Program Studi</label>
                <ProdiSelect
                  prodiList={prodiList}
                  value={createUserForm.program_studi_id}
                  onChange={(v) => setCreateUserForm({ ...createUserForm, program_studi_id: v })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setIsCreateUserOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleCreateUser}
                className="flex items-center gap-1.5 rounded-xl bg-[#0B3A68] px-5 py-2 text-xs font-bold text-white hover:bg-[#072F57] transition disabled:opacity-60"
              >
                {saving && <Loader2 size={13} className="animate-spin" />} Simpan Pengguna
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}