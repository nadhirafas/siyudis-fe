import {
  Home,
  FileText,
  ShieldCheck,
  BookOpen,
  Settings,
  FileSpreadsheet,
  FileCode,
  History,
  Lock,
  Menu,
  X,
} from 'lucide-react'

import { useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { getUser, getUserRoles } from '../services/auth'
import ugmLogo from '../assets/ugm-logo.png'

export default function Sidebar({
  admin = false,
  superAdmin = false,
  isOpen,
  onClose,
  hideFloatingButton = false,
  onRequireMultiRole,
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const [internalOpen, setInternalOpen] = useState(false)
  const [localGateMenu, setLocalGateMenu] = useState(null)

  const controlled = typeof isOpen === 'boolean'
  const mobileOpen = controlled ? isOpen : internalOpen
  const openSidebar = () => (controlled ? onClose?.(true) : setInternalOpen(true))
  const closeSidebar = () => (controlled ? onClose?.(false) : setInternalOpen(false))

  const currentUser = getUser()
  const userRoles = getUserRoles(currentUser)
  const hasSuperRole = userRoles.includes('super_admin')
  const hasStafRole = userRoles.includes('staf_akademik')
  const hasMultiRole = hasSuperRole && hasStafRole
  const isSingleSuperAdmin = hasSuperRole && !hasStafRole

  const isInSuperPath = location.pathname.startsWith('/super-admin')
  const isInAdminPath = location.pathname.startsWith('/admin')

  const showSuperSection = hasSuperRole && (isInSuperPath || isInAdminPath || superAdmin)

  const isStafOrSuperContext =
    (hasStafRole || hasSuperRole) &&
    (isInAdminPath || isInSuperPath || admin || superAdmin || hasSuperRole)

  const buildMenus = (base) => [
    { label: 'Dashboard', icon: Home, path: `${base}/dashboard`, requiresMultiRole: true },
    {
      label: 'Pengajuan Yudisium',
      icon: FileText,
      path: `${base}/pengajuan-yudisium`,
      requiresMultiRole: true,
    },
    {
      label: 'Berita Acara',
      icon: ShieldCheck,
      path: `${base}/berita-acara`,
      requiresMultiRole: true,
    },
    { label: 'Panduan & Dokumen', icon: BookOpen, path: `${base}/panduan`, requiresMultiRole: false },
  ]

  const baseMenus = isStafOrSuperContext ? buildMenus('/admin') : buildMenus('')

  const menus = showSuperSection
    ? [
        ...baseMenus,
        {
          label: 'Manajemen Role',
          icon: Settings,
          path: '/super-admin/management-role',
          section: 'Super Admin',
          requiresMultiRole: false,
        },
        {
          label: 'Form Pengajuan',
          icon: FileSpreadsheet,
          path: '/super-admin/form-management',
          requiresMultiRole: false,
        },
        {
          label: 'Template Berita Acara',
          icon: FileCode,
          path: '/super-admin/template-berita-acara',
          requiresMultiRole: false,
        },
        {
          label: 'Riwayat Perubahan',
          icon: History,
          path: '/super-admin/riwayat-perubahan',
          requiresMultiRole: false,
        },
      ]
    : baseMenus

  const triggerMultiRoleGate = (menu) => {
    closeSidebar()
    if (typeof onRequireMultiRole === 'function') {
      onRequireMultiRole(menu)
    } else {
      setLocalGateMenu(menu)
    }
  }

  const handleMenuClick = (menu) => {
    const lockedForSingleSuper = isSingleSuperAdmin && menu.requiresMultiRole && !hasMultiRole
    if (lockedForSingleSuper) {
      triggerMultiRoleGate(menu)
      return
    }
    navigate(menu.path)
    closeSidebar()
  }

  return (
    <>
      {!controlled && !hideFloatingButton && (
        <button
          type="button"
          onClick={openSidebar}
          aria-label="Buka menu"
          className="fixed left-3.5 top-5 z-40 flex h-9 w-9 items-center justify-center rounded-lg bg-white/80 text-[#0F172A] shadow-xs backdrop-blur-xs transition hover:bg-white lg:hidden"
        >
          <Menu size={20} strokeWidth={2.2} />
        </button>
      )}

      {mobileOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={closeSidebar}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[295px] bg-[#063E73] shadow-xl transition-transform duration-300 lg:translate-x-0 lg:shadow-none ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="relative h-full w-full">
          <button
            type="button"
            onClick={closeSidebar}
            className="absolute right-4 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-lg text-white/80 transition hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Tutup menu"
          >
            <X size={22} />
          </button>

          <div className="absolute left-[20px] top-[22px] flex h-[52px] w-[230px] items-center gap-[10px]">
            <img
              src={ugmLogo}
              alt="UGM"
              className="h-[52px] w-[52px] shrink-0 object-contain"
            />

            <div className="flex flex-col justify-center">
              <p className="text-[18px] font-bold leading-[20px] tracking-[-0.2px] text-white">
                SIYUDIS
              </p>

              <p className="mt-[2px] whitespace-nowrap text-[9px] font-medium leading-[12px] text-white/70">
                Departemen Teknik Elektro dan Informatika
              </p>
            </div>
          </div>

          <div className="absolute left-[20px] top-[104px] h-px w-[255px] bg-white/40" />

          <nav className="absolute inset-x-0 bottom-[24px] top-[132px] flex w-[295px] flex-col gap-[8px] overflow-y-auto px-[16px]">
            {menus.map((menu) => {
              const Icon = menu.icon
              const isLocked = isSingleSuperAdmin && menu.requiresMultiRole && !hasMultiRole
              const legacySuperEquivalent = menu.path.startsWith('/admin/')
                ? menu.path.replace('/admin/', '/super-admin/')
                : null

              const active =
                !isLocked &&
                (location.pathname === menu.path ||
                  location.pathname.startsWith(`${menu.path}/`) ||
                  (legacySuperEquivalent &&
                    (location.pathname === legacySuperEquivalent ||
                      location.pathname.startsWith(`${legacySuperEquivalent}/`))))

              return (
                <div key={menu.path} className="flex flex-col gap-[8px]">
                  {menu.section && (
                    <p className="mt-3 border-t border-white/20 px-3 pt-4 text-[10px] font-bold uppercase tracking-wider text-white/50">
                      {menu.section}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => handleMenuClick(menu)}
                    title={
                      isLocked
                        ? 'Butuh multi-role Admin (Staf Akademik + Super Admin)'
                        : undefined
                    }
                    className={`flex h-[44px] w-full shrink-0 items-center justify-between rounded-[12px] px-[16px] text-left transition-all ${
                      active
                        ? 'bg-[#2D628F] font-semibold text-white'
                        : isLocked
                          ? 'text-white/45 hover:bg-white/5 hover:text-white/70'
                          : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-[16px]">
                      <Icon
                        size={21}
                        strokeWidth={active ? 2.2 : 1.9}
                        className={
                          active
                            ? 'shrink-0 text-[#FFBE3B]'
                            : 'shrink-0 text-white/80'
                        }
                      />

                      <span className="whitespace-nowrap text-[15px] leading-[20px]">
                        {menu.label}
                      </span>
                    </span>

                    {isLocked && <Lock size={14} className="shrink-0 text-[#FFBE3B]/85" />}
                  </button>
                </div>
              )
            })}
          </nav>
        </div>
      </aside>

      {localGateMenu && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <Lock size={20} />
              </div>
              <button
                type="button"
                onClick={() => setLocalGateMenu(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Tutup notifikasi"
              >
                <X size={18} />
              </button>
            </div>

            <h3 className="mt-4 text-base font-bold text-slate-900">
              Butuh Multi-Role Admin
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Akun Anda masih ber-role <b>Super Admin</b> saja. Untuk membuka{' '}
              <b>{localGateMenu.label}</b>, aktifkan atau tambahkan role <b>Staf Akademik</b>{' '}
              (multi-role admin) terlebih dahulu di Manajemen Role.
            </p>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setLocalGateMenu(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = localGateMenu
                  setLocalGateMenu(null)
                  navigate('/super-admin/management-role', {
                    state: { multiRoleNotice: true, featureName: target.label },
                  })
                }}
                className="rounded-xl bg-[#063E73] px-4 py-2 text-xs font-bold text-white hover:bg-[#05315B]"
              >
                Buka Manajemen Role
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}