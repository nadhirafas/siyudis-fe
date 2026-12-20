const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const MULTI_ROLE_ALLOWED = new Set(['super_admin', 'staf_akademik'])

const USER_STORAGE_KEY = 'siyudis_user'
const TOKEN_STORAGE_KEY = 'siyudis_token'

export const DASHBOARD_BY_CATEGORY = {
  mahasiswa: '/dashboard',
  staf_akademik: '/admin/dashboard',
  super_admin: '/super-admin/dashboard',
  kaprodi: '/kaprodi/dashboard',
  manit: '/manit/dashboard',
  kadep: '/kadep/dashboard',
}

function safeSetItem(key, value) {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // Abaikan jika storage penuh atau diblokir
  }
}

function safeGetItem(key) {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function safeRemoveItem(key) {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Abaikan jika storage diblokir
  }
}

// =========================================================
// GOOGLE LOGIN
// =========================================================
export async function loginWithGoogle() {
  const response = await fetch(`${API_URL}/auth/google/redirect`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Gagal menghubungkan ke Google')
  }

  const data = await response.json()

  if (!data?.url) {
    throw new Error('URL Google tidak ditemukan')
  }

  window.location.href = data.url
}

// =========================================================
// USER & TOKEN (sessionStorage)
// =========================================================
export function saveUser(user) {
  if (!user || typeof user !== 'object') return
  safeSetItem(USER_STORAGE_KEY, JSON.stringify(user))
}

export function getUser() {
  const user = safeGetItem(USER_STORAGE_KEY)
  if (!user) return null

  try {
    return JSON.parse(user)
  } catch {
    return null
  }
}

export function clearUser() {
  safeRemoveItem(USER_STORAGE_KEY)
}

export function saveToken(token) {
  if (!token) return
  safeSetItem(TOKEN_STORAGE_KEY, String(token))
}

export function getToken() {
  return safeGetItem(TOKEN_STORAGE_KEY)
}

export function clearToken() {
  safeRemoveItem(TOKEN_STORAGE_KEY)
}

export function clearSession() {
  clearToken()
  clearUser()
}

export function updateUser(updatedUserData) {
  const currentUser = getUser() || {}
  const newUser = { ...currentUser, ...updatedUserData }
  saveUser(newUser)
  return newUser
}

// Memuat ulang profil & roles terbaru dari GET /api/me (dipakai saat role akun sendiri berubah)
export async function refreshMe() {
  const token = getToken()
  if (!token) return null

  const response = await fetch(`${API_URL}/me`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })

  if (response.status === 401) {
    clearSession()
    throw new Error('Sesi berakhir, silakan login kembali.')
  }

  if (!response.ok) {
    throw new Error('Gagal memuat ulang data pengguna')
  }

  const data = await response.json()
  const freshUser = data?.user ?? data?.data ?? data
  if (freshUser && typeof freshUser === 'object') {
    saveUser(freshUser)
    return freshUser
  }
  return getUser()
}

// =========================================================
// ROLE HELPERS (MULTI-ROLE: SUPER ADMIN + STAF AKADEMIK)
// =========================================================
export function roleCategory(name = '') {
  const r = String(name).toLowerCase().replace(/[_-]+/g, ' ').trim()
  if (!r) return null
  if (r.includes('super')) return 'super_admin'
  if (r.includes('staf') || r.includes('staff') || r === 'admin') return 'staf_akademik'
  if (r.includes('kaprodi') || r.includes('kepala program studi') || r.includes('kepala prodi')) {
    return 'kaprodi'
  }
  if (r.includes('manit')) return 'manit'
  if (r.includes('kadep') || r.includes('kepala departemen')) return 'kadep'
  if (r.includes('mahasiswa')) return 'mahasiswa'
  return null
}

// Mengambil semua role milik user berdasarkan array `roles` dari BE (fallback ke `role` jika belum ada `roles`)
export function getUserRoles(user) {
  if (!user) return []
  const rawList = []

  if (Array.isArray(user.roles) && user.roles.length > 0) {
    rawList.push(...user.roles)
  } else if (user.roles && typeof user.roles === 'object' && !Array.isArray(user.roles)) {
    rawList.push(user.roles)
  } else {
    if (Array.isArray(user.role_names) && user.role_names.length > 0) {
      rawList.push(...user.role_names)
    }
    if (user.role) {
      rawList.push(user.role)
    }
    if (user.role_name) {
      rawList.push(user.role_name)
    }
  }

  const categories = rawList
    .map((item) => {
      if (typeof item === 'string') return roleCategory(item)
      if (item && typeof item === 'object') {
        return roleCategory(item.name || item.nama || item.nama_role || item.slug || '')
      }
      return null
    })
    .filter(Boolean)

  const unique = [...new Set(categories)]

  // Pengaman: multi-role hanya diizinkan untuk kombinasi super_admin dan staf_akademik
  if (unique.length > 1 && unique.some((c) => !MULTI_ROLE_ALLOWED.has(c))) {
    return unique.slice(0, 1)
  }

  return unique
}

export function getRoleName(user) {
  if (!user) return ''
  const categories = getUserRoles(user)
  if (categories.length > 0) {
    if (categories.includes('super_admin')) return 'super_admin'
    return categories[0]
  }
  const r = user.role
  if (typeof r === 'string') return r
  return r?.name || r?.nama || r?.nama_role || user.role_name || ''
}

export function getUserCategory(user) {
  return roleCategory(getRoleName(user))
}

export function hasRole(user, targetCategory) {
  return getUserRoles(user).includes(targetCategory)
}

export function isSuperAdmin(user) {
  return hasRole(user, 'super_admin')
}

export function isStafAkademik(user) {
  return hasRole(user, 'staf_akademik') || hasRole(user, 'super_admin')
}

export function isKaprodi(user) {
  return hasRole(user, 'kaprodi')
}

export function isKadep(user) {
  return hasRole(user, 'kadep')
}

export function isManit(user) {
  return hasRole(user, 'manit')
}

// Halaman awal setelah login, sesuai area kerja role
export function homePathFor(user) {
  const roles = getUserRoles(user)
  if (roles.includes('super_admin')) return DASHBOARD_BY_CATEGORY.super_admin
  if (roles.includes('staf_akademik')) return DASHBOARD_BY_CATEGORY.staf_akademik
  if (roles.length > 0 && DASHBOARD_BY_CATEGORY[roles[0]]) {
    return DASHBOARD_BY_CATEGORY[roles[0]]
  }
  return DASHBOARD_BY_CATEGORY[roleCategory(getRoleName(user))] || '/dashboard'
}

// =========================================================
// LOGOUT
// =========================================================
export async function logout() {
  const token = getToken()
  try {
    if (token) {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      })
    }
  } catch {
    // tetap lanjut bersihkan session lokal
  } finally {
    clearSession()
  }
}