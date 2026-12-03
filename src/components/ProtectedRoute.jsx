import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import {
  getRoleName,
  getToken,
  getUser,
  getUserRoles,
  hasRole,
  homePathFor,
  isSuperAdmin,
} from '../services/auth'

const SINGLE_ROLE_AREAS = ['mahasiswa', 'kaprodi', 'manit', 'kadep']
const LAST_VALID_PATH_KEY = 'siyudis_last_valid_path_v1'
const LAST_VALID_BY_AREA_KEY = 'siyudis_last_valid_path_by_area_v1'

function normalizeRole(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
}

function getAreaFromPath(pathname = '') {
  if (pathname.startsWith('/super-admin')) return 'super_admin'
  if (pathname.startsWith('/admin')) return 'staf'
  if (pathname.startsWith('/kaprodi')) return 'kaprodi'
  if (pathname.startsWith('/kadep')) return 'kadep'
  if (pathname.startsWith('/manit')) return 'manit'
  return 'mahasiswa'
}

function readStoredMap(key) {
  try {
    const raw = window.sessionStorage.getItem(key) || window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function saveLastValidPath(pathname, area) {
  if (!pathname || pathname === '/') return
  try {
    window.sessionStorage.setItem(LAST_VALID_PATH_KEY, pathname)
    window.localStorage.setItem(LAST_VALID_PATH_KEY, pathname)

    const map = readStoredMap(LAST_VALID_BY_AREA_KEY)
    map[area] = pathname
    window.sessionStorage.setItem(LAST_VALID_BY_AREA_KEY, JSON.stringify(map))
    window.localStorage.setItem(LAST_VALID_BY_AREA_KEY, JSON.stringify(map))
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

function getLastValidPath(user, currentPathname, targetArea) {
  const map = readStoredMap(LAST_VALID_BY_AREA_KEY)
  const globalLast =
    window.sessionStorage.getItem(LAST_VALID_PATH_KEY) ||
    window.localStorage.getItem(LAST_VALID_PATH_KEY) ||
    ''

  const currentArea = getAreaFromPath(currentPathname)

  if (currentArea === 'staf' && map.staf && map.staf !== currentPathname) {
    return map.staf
  }

  if (currentArea === 'super_admin' && map.super_admin && map.super_admin !== currentPathname) {
    return map.super_admin
  }

  const home = homePathFor ? homePathFor(user) : ''
  if (globalLast && globalLast !== currentPathname) {
    return globalLast
  }

  if (targetArea === 'staf') return '/admin/dashboard'
  if (targetArea === 'super_admin') return '/super-admin/dashboard'

  if (home && home !== currentPathname) return home
  return '/'
}

function isAuthorizedForArea(user, allowedRole) {
  const targetRole = normalizeRole(allowedRole)
  if (!targetRole) return true

  const roles = getUserRoles ? getUserRoles(user) : []
  const roleName = getRoleName ? getRoleName(user) : ''
  const hasAnyRole = Boolean(roleName) || (Array.isArray(roles) && roles.length > 0)

  if (!hasAnyRole) return false

  if (targetRole === 'approver') {
    return (
      hasRole(user, 'kaprodi') ||
      hasRole(user, 'ketua_prodi') ||
      hasRole(user, 'kadep') ||
      hasRole(user, 'ketua_departemen') ||
      hasRole(user, 'manit')
    )
  }

  if (SINGLE_ROLE_AREAS.includes(targetRole)) {
    return (
      hasRole(user, targetRole) ||
      (targetRole === 'kaprodi' && hasRole(user, 'ketua_prodi')) ||
      (targetRole === 'kadep' && hasRole(user, 'ketua_departemen'))
    )
  }

  if (targetRole === 'super_admin') {
    return Boolean(isSuperAdmin && isSuperAdmin(user))
  }

  if (targetRole === 'staf' || targetRole === 'staf_akademik') {
    return (
      hasRole(user, 'staf_akademik') ||
      hasRole(user, 'staf') ||
      hasRole(user, 'staff_akademik') ||
      Boolean(isSuperAdmin && isSuperAdmin(user))
    )
  }

  return hasRole(user, targetRole)
}

// allowedRole: 'staf' | 'staf_akademik' | 'super_admin' | 'mahasiswa' | 'kaprodi' | 'kadep' | 'manit' | 'approver'
function ProtectedRoute({ allowedRole }) {
  const location = useLocation()
  const user = getUser()
  const token = getToken()
  const redirectedRef = useRef(false)

  const isAuthenticated = Boolean(user && token)
  const isAllowed = isAuthenticated && isAuthorizedForArea(user, allowedRole)
  const currentFullPath = `${location.pathname}${location.search || ''}`

  useEffect(() => {
    redirectedRef.current = false
  }, [currentFullPath])

  useEffect(() => {
    if (!isAuthenticated) {
      if (!redirectedRef.current && window.location.pathname !== '/') {
        redirectedRef.current = true
        window.location.replace('/')
      }
      return
    }

    if (isAllowed) {
      const area = normalizeRole(allowedRole) || getAreaFromPath(location.pathname)
      saveLastValidPath(currentFullPath, area)
      return
    }

    const fallbackPath = getLastValidPath(user, location.pathname, normalizeRole(allowedRole))
    if (!redirectedRef.current && fallbackPath && fallbackPath !== location.pathname) {
      redirectedRef.current = true
      window.location.replace(fallbackPath)
    }
  }, [isAuthenticated, isAllowed, allowedRole, currentFullPath, location.pathname, user])

  if (!isAuthenticated || !isAllowed) {
    return null
  }

  return <Outlet />
}

export default ProtectedRoute