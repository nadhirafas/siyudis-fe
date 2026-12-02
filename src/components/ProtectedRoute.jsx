import { Navigate, Outlet } from 'react-router-dom'
import {
  getRoleName,
  getToken,
  getUser,
  getUserRoles,
  hasRole,
  homePathFor,
  isSuperAdmin,
} from '../services/auth'

// allowedRole: 'staf' | 'staf_akademik' | 'super_admin' | 'mahasiswa' | 'kaprodi' | 'kadep' | 'manit' | 'approver'
function ProtectedRoute({ allowedRole }) {
  const user = getUser()

  if (!user || !getToken()) {
    return <Navigate to="/" replace />
  }

  const roles = getUserRoles(user)

  // Nama/daftar role belum bisa dibaca -> jangan kunci pengguna
  if (!getRoleName(user) && roles.length === 0) {
    return <Outlet />
  }

  if (!allowedRole) {
    return <Outlet />
  }

  if (allowedRole === 'super_admin' && !isSuperAdmin(user)) {
    return <Navigate to={homePathFor(user)} replace />
  }

  if (allowedRole === 'staf' || allowedRole === 'staf_akademik') {
    const canAccessStafArea = hasRole(user, 'staf_akademik') || isSuperAdmin(user)
    if (!canAccessStafArea) {
      return <Navigate to={homePathFor(user)} replace />
    }
    return <Outlet />
  }

  if (allowedRole === 'approver') {
    const canAccessApprover =
      hasRole(user, 'kaprodi') || hasRole(user, 'kadep') || hasRole(user, 'manit')
    if (!canAccessApprover) {
      return <Navigate to={homePathFor(user)} replace />
    }
    return <Outlet />
  }

  if (['mahasiswa', 'kaprodi', 'manit', 'kadep'].includes(allowedRole)) {
    if (!hasRole(user, allowedRole)) {
      return <Navigate to={homePathFor(user)} replace />
    }
    return <Outlet />
  }

  return <Outlet />
}

export default ProtectedRoute