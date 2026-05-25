/**
 * RBAC Permission Registry
 *
 * Central source of truth for all permission keys, their descriptions,
 * which sidebar items they gate, and which roles get them by default.
 */

import type { TeamMember } from '@/types/database'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Role = 'owner' | 'admin' | 'member' | 'viewer'

export type PermissionKey =
  | 'manage_workspace'
  | 'manage_members'
  | 'manage_roles'
  | 'manage_campaigns'
  | 'manage_creatives'
  | 'manage_leads'
  | 'manage_proposals'
  | 'manage_approvals'
  | 'view_analytics'
  | 'manage_settings'

export interface PermissionDefinition {
  key: PermissionKey
  /** Human-readable label (Spanish, matching the app's language) */
  label: string
  /** Short description of what this permission controls */
  description: string
  /** Sidebar nav hrefs that this permission gates */
  gatedRoutes: string[]
  /** Sidebar nav hrefs visible to users with this permission */
  gatedSidebarItems: string[]
}

export interface RolePermissionRow {
  workspace_id: string
  role: Role
  permission_key: PermissionKey
  enabled: boolean
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export const PERMISSIONS: Record<PermissionKey, PermissionDefinition> = {
  manage_workspace: {
    key: 'manage_workspace',
    label: 'Administrar Workspace',
    description: 'Configuración general del workspace, nombre, logo, etc.',
    gatedRoutes: ['/dashboard/admin'],
    gatedSidebarItems: [],
  },
  manage_members: {
    key: 'manage_members',
    label: 'Administrar Miembros',
    description: 'Invitar, eliminar y cambiar roles de miembros del equipo.',
    gatedRoutes: ['/dashboard/admin'],
    gatedSidebarItems: [],
  },
  manage_roles: {
    key: 'manage_roles',
    label: 'Administrar Roles y Permisos',
    description: 'Configurar permisos por rol.',
    gatedRoutes: ['/dashboard/admin'],
    gatedSidebarItems: [],
  },
  manage_campaigns: {
    key: 'manage_campaigns',
    label: 'Administrar Campañas',
    description: 'Crear y editar campañas de marketing.',
    gatedRoutes: ['/dashboard/campaigns'],
    gatedSidebarItems: ['/dashboard/campaigns'],
  },
  manage_creatives: {
    key: 'manage_creatives',
    label: 'Administrar Creativos',
    description: 'Subir, editar y aprobar creativos.',
    gatedRoutes: ['/dashboard/creatives'],
    gatedSidebarItems: ['/dashboard/creatives'],
  },
  manage_leads: {
    key: 'manage_leads',
    label: 'Administrar Leads',
    description: 'Ver, editar y gestionar leads.',
    gatedRoutes: ['/dashboard/leads'],
    gatedSidebarItems: ['/dashboard/leads'],
  },
  manage_proposals: {
    key: 'manage_proposals',
    label: 'Administrar Propuestas',
    description: 'Crear y gestionar propuestas en Proposal Factory.',
    gatedRoutes: ['/dashboard/proposals'],
    gatedSidebarItems: ['/dashboard/proposals'],
  },
  manage_approvals: {
    key: 'manage_approvals',
    label: 'Administrar Aprobaciones',
    description: 'Aprobar o rechazar creativos y contenido.',
    gatedRoutes: ['/dashboard/approvals'],
    gatedSidebarItems: ['/dashboard/approvals'],
  },
  view_analytics: {
    key: 'view_analytics',
    label: 'Ver Analíticas',
    description: 'Acceso de lectura a métricas y reportes.',
    gatedRoutes: ['/dashboard/growth-loop'],
    gatedSidebarItems: ['/dashboard/growth-loop'],
  },
  manage_settings: {
    key: 'manage_settings',
    label: 'Administrar Configuración',
    description: 'Cambiar configuración de la cuenta y preferencias.',
    gatedRoutes: ['/dashboard/settings'],
    gatedSidebarItems: [],
  },
}

/** All permission keys in a stable order */
export const ALL_PERMISSION_KEYS: PermissionKey[] = Object.keys(PERMISSIONS) as PermissionKey[]

/** All roles in hierarchy order */
export const ALL_ROLES: Role[] = ['owner', 'admin', 'member', 'viewer']

// ---------------------------------------------------------------------------
// Default permissions by role
// ---------------------------------------------------------------------------

/** Which permissions each role gets by default (when no overrides exist) */
const DEFAULT_PERMISSIONS: Record<Role, PermissionKey[]> = {
  owner: [...ALL_PERMISSION_KEYS], // all
  admin: ALL_PERMISSION_KEYS.filter((k) => k !== 'manage_workspace'),
  member: ['manage_creatives', 'manage_leads', 'manage_proposals', 'view_analytics'],
  viewer: ['view_analytics'],
}

/**
 * Returns the default enabled state for a permission/role pair.
 * Used when no row exists in role_permissions for this combination.
 */
export function getDefaultPermission(role: Role, key: PermissionKey): boolean {
  return DEFAULT_PERMISSIONS[role].includes(key)
}

/**
 * Returns all defaults for a role as a map.
 */
export function getRoleDefaults(role: Role): Record<PermissionKey, boolean> {
  const result = {} as Record<PermissionKey, boolean>
  for (const key of ALL_PERMISSION_KEYS) {
    result[key] = getDefaultPermission(role, key)
  }
  return result
}

// ---------------------------------------------------------------------------
// Effective permission resolution
// ---------------------------------------------------------------------------

/**
 * Build an effective permission map from DB rows + role defaults.
 * DB rows override defaults. If no row exists for a permission, the default is used.
 */
export function resolveEffectivePermissions(
  role: Role,
  rows: RolePermissionRow[],
): Record<PermissionKey, boolean> {
  const defaults = getRoleDefaults(role)
  const result = { ...defaults }
  for (const row of rows) {
    if (row.role === role) {
      result[row.permission_key] = row.enabled
    }
  }
  return result
}

// ---------------------------------------------------------------------------
// Route gating
// ---------------------------------------------------------------------------

/**
 * Check if a pathname is gated for a user's effective permissions.
 * Returns true if the route is accessible.
 */
export function canAccessRoute(
  pathname: string,
  effectivePerms: Record<PermissionKey, boolean>,
): boolean {
  // Dashboard root is always accessible to authenticated members
  if (pathname === '/dashboard') return true

  for (const key of ALL_PERMISSION_KEYS) {
    for (const route of PERMISSIONS[key].gatedRoutes) {
      if (pathname === route || pathname.startsWith(route + '/')) {
        if (effectivePerms[key]) return true
      }
    }
  }

  // Fallback: if no permission gates this route, allow access
  // (catches future routes that haven't been gated yet)
  const isGated = ALL_PERMISSION_KEYS.some((key) =>
    PERMISSIONS[key].gatedRoutes.some(
      (route) => pathname === route || pathname.startsWith(route + '/'),
    ),
  )
  return !isGated
}

// ---------------------------------------------------------------------------
// Sidebar visibility
// ---------------------------------------------------------------------------

/** The nav items that appear in the sidebar and their permission requirements */
export const SIDEBAR_NAV_ITEMS = [
  { href: '/dashboard', label: 'Resumen', icon: 'LayoutDashboard', permission: null },
  { href: '/dashboard/creatives', label: 'Creativos', icon: 'Film', permission: 'manage_creatives' as PermissionKey },
  { href: '/dashboard/campaigns', label: 'Campañas', icon: 'Megaphone', permission: 'manage_campaigns' as PermissionKey },
  { href: '/dashboard/landing-pages', label: 'Landing Pages', icon: 'Globe', permission: null },
  { href: '/dashboard/leads', label: 'Leads', icon: 'Users', permission: 'manage_leads' as PermissionKey },
  { href: '/dashboard/approvals', label: 'Aprobaciones', icon: 'CheckCircle', permission: 'manage_approvals' as PermissionKey },
  { href: '/dashboard/proposals', label: 'Proposal Factory', icon: 'Briefcase', permission: 'manage_proposals' as PermissionKey },
  { href: '/dashboard/growth-loop', label: 'Growth Loop', icon: 'Target', permission: 'view_analytics' as PermissionKey },
  { href: '/dashboard/admin', label: 'Administrar', icon: 'Shield', permission: 'manage_members' as PermissionKey },
  { href: '/dashboard/settings', label: 'Configuración', icon: 'Settings', permission: null },
] as const

/**
 * Get the list of sidebar nav items visible to a user with given effective permissions.
 */
export function getVisibleSidebarItems(
  effectivePerms: Record<PermissionKey, boolean>,
): (typeof SIDEBAR_NAV_ITEMS)[number][] {
  return SIDEBAR_NAV_ITEMS.filter((item) => {
    if (!item.permission) return true // ungated items always visible
    return effectivePerms[item.permission]
  })
}

// ---------------------------------------------------------------------------
// Helpers for components / server actions
// ---------------------------------------------------------------------------

/** Shortcuts */
export const ALL_PERMISSIONS = ALL_PERMISSION_KEYS.map((k) => PERMISSIONS[k])

/**
 * Owner safety: owners always have all permissions.
 * This is enforced at DB level via trigger, but useful for UI validation.
 */
export function isOwnerLockout(role: Role, key: PermissionKey, enabled: boolean): boolean {
  return role === 'owner' && !enabled
}

/**
 * Check if a user has a specific permission.
 */
export function hasPermission(
  effectivePerms: Record<PermissionKey, boolean>,
  key: PermissionKey,
): boolean {
  return effectivePerms[key] === true
}

/**
 * Resolve role from team_members row.
 */
export function getRoleFromMember(member: Pick<TeamMember, 'role'>): Role {
  return member.role as Role
}
