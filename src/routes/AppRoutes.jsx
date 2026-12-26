import { Routes, Route, Navigate, useLocation } from 'react-router-dom'

import ProtectedRoute from '../components/ProtectedRoute'
import { canAccessAdminArea, getUser, isSuperAdmin } from '../services/auth'

import LoginPage from '../pages/auth/LoginPage'
import AuthCallback from '../pages/auth/AuthCallback'

import StudentDashboard from '../pages/dashboard/StudentDashboard'
import ProfilePage from '../pages/profile/ProfilePage'

import FormPengajuanPage from '../pages/yudisium/FormPengajuanPage'
import PanduanDokumenPage from '../pages/panduan/PanduanDokumenPage'
import TrackingPengajuanPage from '../pages/yudisium/TrackingPengajuanPage'
import FormEditPengajuanPage from '../pages/yudisium/FormEditPengajuanPage'
import BeritaAcaraPage from '../pages/yudisium/BeritaAcaraPage'

import AdminDashboard from '../pages/admin/AdminDashboard'
import AdminPengajuanYudisium from '../pages/admin/AdminPengajuanYudisium'
import BeritaAcara from '../pages/admin/BeritaAcara'
import AdminPanduan from '../pages/admin/AdminPanduan'

import ManagementRole from '../pages/super-admin/ManagementRole'
import FormManagement from '../pages/super-admin/FormManagement'
import RiwayatPerubahan from '../pages/super-admin/RiwayatPerubahan'
import TemplateBeritaAcara from '../pages/super-admin/TemplateBeritaAcara'

import ApproverDashboardPage from '../pages/approver/ApproverDashboardPage'
import ApproverPanduanPage from '../pages/approver/ApproverPanduanPage'
import ApproverProfilePage from '../pages/approver/ApproverProfilePage'

import KaprodiBeritaAcaraPage from '../pages/kaprodi/KaprodiBeritaAcaraPage'
import KadepBeritaAcaraPage from '../pages/kadep/KadepBeritaAcaraPage'
import ManitBeritaAcaraPage from '../pages/manit/ManitBeritaAcaraPage'

const BYPASS_AUTH_FOR_PREVIEW = false

function MultiRoleGate({ featureName, children }) {
  const location = useLocation()
  const user = getUser()

  if (canAccessAdminArea(user)) {
    return children
  }

  if (isSuperAdmin(user)) {
    return (
      <Navigate
        to="/super-admin/management-role"
        replace
        state={{
          multiRoleNotice: true,
          featureName,
          blockedPath: location.pathname,
        }}
      />
    )
  }

  return <Navigate to="/dashboard" replace />
}

function AppRoutes() {
  return (
    <Routes>
      {/* Auth & Public Routes */}
      <Route path="/" element={<LoginPage />} />
      <Route path="/auth/callback" element={<AuthCallback />} />

      {/* Shared Authenticated Route (bisa diakses semua role yang sudah login) */}
      <Route element={BYPASS_AUTH_FOR_PREVIEW ? undefined : <ProtectedRoute />}>
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      {/* Mahasiswa Routes */}
      <Route element={BYPASS_AUTH_FOR_PREVIEW ? undefined : <ProtectedRoute allowedRole="mahasiswa" />}>
        <Route path="/dashboard" element={<StudentDashboard />} />
        <Route path="/pengajuan-yudisium" element={<FormPengajuanPage />} />
        <Route path="/pengajuan-yudisium/edit" element={<FormEditPengajuanPage />} />
        <Route path="/pengajuan-yudisium/view" element={<FormEditPengajuanPage />} />
        <Route path="/pengajuan-yudisium/tracking" element={<TrackingPengajuanPage />} />
        <Route path="/pelacakan-yudisium" element={<TrackingPengajuanPage />} />
        <Route path="/panduan" element={<PanduanDokumenPage />} />
        <Route path="/berita-acara" element={<BeritaAcaraPage />} />
      </Route>

      {/* Kaprodi Routes */}
      <Route element={BYPASS_AUTH_FOR_PREVIEW ? undefined : <ProtectedRoute allowedRole="kaprodi" />}>
        <Route path="/kaprodi/dashboard" element={<ApproverDashboardPage />} />
        <Route path="/kaprodi/berita-acara" element={<KaprodiBeritaAcaraPage />} />
        <Route path="/kaprodi/panduan" element={<ApproverPanduanPage />} />
        <Route path="/kaprodi/profile" element={<ApproverProfilePage />} />
      </Route>

      {/* Manit Routes */}
      <Route element={BYPASS_AUTH_FOR_PREVIEW ? undefined : <ProtectedRoute allowedRole="manit" />}>
        <Route path="/manit/dashboard" element={<ApproverDashboardPage />} />
        <Route path="/manit/berita-acara" element={<ManitBeritaAcaraPage />} />
        <Route path="/manit/panduan" element={<ApproverPanduanPage />} />
        <Route path="/manit/profile" element={<ApproverProfilePage />} />
      </Route>

      {/* Kadep Routes */}
      <Route element={BYPASS_AUTH_FOR_PREVIEW ? undefined : <ProtectedRoute allowedRole="kadep" />}>
        <Route path="/kadep/dashboard" element={<ApproverDashboardPage />} />
        <Route path="/kadep/berita-acara" element={<KadepBeritaAcaraPage />} />
        <Route path="/kadep/panduan" element={<ApproverPanduanPage />} />
        <Route path="/kadep/profile" element={<ApproverProfilePage />} />
      </Route>

      {/* Shared Approver Generic Routes */}
      <Route element={BYPASS_AUTH_FOR_PREVIEW ? undefined : <ProtectedRoute allowedRole="approver" />}>
        <Route path="/approver/panduan" element={<ApproverPanduanPage />} />
        <Route path="/approver/profile" element={<ApproverProfilePage />} />
      </Route>

      {/* Staf Admin Routes */}
      <Route element={BYPASS_AUTH_FOR_PREVIEW ? undefined : <ProtectedRoute allowedRole="staf_akademik" />}>
        <Route
          path="/admin/dashboard"
          element={
            <MultiRoleGate featureName="Dashboard">
              <AdminDashboard />
            </MultiRoleGate>
          }
        />
        <Route path="/admin/profile" element={<ProfilePage />} />
        <Route
          path="/admin/pengajuan-yudisium"
          element={
            <MultiRoleGate featureName="Pengajuan Yudisium">
              <AdminPengajuanYudisium />
            </MultiRoleGate>
          }
        />
        <Route
          path="/admin/berita-acara"
          element={
            <MultiRoleGate featureName="Berita Acara">
              <BeritaAcara />
            </MultiRoleGate>
          }
        />
        <Route
          path="/admin/panduan"
          element={
            <MultiRoleGate featureName="Panduan & Dokumen">
              <AdminPanduan />
            </MultiRoleGate>
          }
        />
      </Route>

      {/* Super Admin Routes */}
      <Route element={BYPASS_AUTH_FOR_PREVIEW ? undefined : <ProtectedRoute allowedRole="super_admin" />}>
        <Route
          path="/super-admin/dashboard"
          element={
            <MultiRoleGate featureName="Dashboard">
              <AdminDashboard />
            </MultiRoleGate>
          }
        />
        <Route path="/super-admin/profile" element={<ProfilePage />} />
        <Route
          path="/super-admin/pengajuan-yudisium"
          element={
            <MultiRoleGate featureName="Pengajuan Yudisium">
              <AdminPengajuanYudisium />
            </MultiRoleGate>
          }
        />
        <Route
          path="/super-admin/berita-acara"
          element={
            <MultiRoleGate featureName="Berita Acara">
              <BeritaAcara />
            </MultiRoleGate>
          }
        />
        <Route
          path="/super-admin/panduan"
          element={
            <MultiRoleGate featureName="Panduan & Dokumen">
              <AdminPanduan />
            </MultiRoleGate>
          }
        />
        <Route path="/super-admin/management-role" element={<ManagementRole />} />
        <Route path="/super-admin/form-management" element={<FormManagement />} />
        <Route path="/super-admin/template-berita-acara" element={<TemplateBeritaAcara />} />
        <Route path="/super-admin/riwayat-perubahan" element={<RiwayatPerubahan />} />
      </Route>
    </Routes>
  )
}

export default AppRoutes