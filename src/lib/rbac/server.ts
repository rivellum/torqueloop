/**
 * RBAC Server Helpers
 *
 * Server-side utilities for fetching role/permissions and checking access.
 * Uses the Supabase server client to bypass client-side auth limitations.
 */

import { createSupabaseServerClient } from '@/lib/supabase-server'
import {
  type Role,
  type PermissionKey,
  type RolePermissionRow,
  ALL_PERMISSION_KEYS,
  resolveEffectivePermissions,
  getDefaultPermission,
  canAccessRoute,
  hasPermission,
  isOwnerLockout,
} from './permissions'

export interface UserWorkspaceRole {
  workspaceId: string
  role: Role
  effectivePermissions: Record<PermissionKey, boolean>
}

/**
 * Fetch the current user's role and effective permissions for a workspace.
 */
export async function getUserWorkspaceRole(
  workspaceId: string,
): Promise<UserWorkspaceRole | null> {
  const supabase = await createSupabaseServerClient()

  // Get the user's role in this workspace
  const { data: member } = await supabase
    .from('team_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .single()

  if (!member) return null

  const role = member.role as Role

  // Get permission overrides for this workspace/role
  const { data: permRows } = await supabase
    .from('role_permissions')
    .select('workspace_id, role, permission_key, enabled')
    .eq('workspace_id', workspaceId)
    .eq('role', role)

  const rows: RolePermissionRow[] = (permRows ?? []).map((r) => ({
    workspace_id: r.workspace_id,
    role: r.role as Role,
    permission_key: r.permission_key as PermissionKey,
    enabled: r.enabled,
  }))

  const effectivePermissions = resolveEffectivePermissions(role, rows)

  return { workspaceId, role, effectivePermissions }
}

/**
 * Fetch ALL role permission rows for a workspace (for the admin panel).
 */
export async function getWorkspacePermissions(
  workspaceId: string,
): Promise<RolePermissionRow[]> {
  const supabase = await createSupabaseServerClient()

  const { data } = await supabase
    .from('role_permissions')
    .select('workspace_id, role, permission_key, enabled')
    .eq('workspace_id', workspaceId)

  return (data ?? []).map((r) => ({
    workspace_id: r.workspace_id,
    role: r.role as Role,
    permission_key: r.permission_key as PermissionKey,
    enabled: r.enabled,
  }))
}

/**
 * Fetch team members for a workspace.
 */
export async function getWorkspaceMembers(workspaceId: string) {
  const supabase = await createSupabaseServerClient()

  const { data } = await supabase
    .from('team_members')
    .select('id, user_id, workspace_id, role, email, name, avatar_url, invited_at, joined_at, created_at')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true })

  return data ?? []
}

/**
 * Server-side route access check.
 * Returns null if allowed, or a redirect path if denied.
 */
export async function checkRouteAccess(
  pathname: string,
  workspaceId: string,
): Promise<{ allowed: boolean; role?: Role; effectivePermissions?: Record<PermissionKey, boolean> }> {
  const info = await getUserWorkspaceRole(workspaceId)
  if (!info) return { allowed: false }

  const allowed = canAccessRoute(pathname, info.effectivePermissions)
  return {
    allowed,
    role: info.role,
    effectivePermissions: info.effectivePermissions,
  }
}

/**
 * Server-side permission check for a specific permission.
 */
export async function checkPermission(
  workspaceId: string,
  permission: PermissionKey,
): Promise<boolean> {
  const info = await getUserWorkspaceRole(workspaceId)
  if (!info) return false
  return hasPermission(info.effectivePermissions, permission)
}

/**
 * Upsert a role permission. Enforces owner lockout protection.
 * Returns true if successful.
 */
export async function upsertRolePermission(
  workspaceId: string,
  role: Role,
  permissionKey: PermissionKey,
  enabled: boolean,
): Promise<{ success: boolean; error?: string }> {
  // Client-side owner lockout check (DB trigger also enforces this)
  if (isOwnerLockout(role, permissionKey, enabled)) {
    return { success: false, error: 'No se pueden deshabilitar permisos del rol owner.' }
  }

  const supabase = await createSupabaseServerClient()

  const { error } = await supabase
    .from('role_permissions')
    .upsert(
      { workspace_id: workspaceId, role, permission_key: permissionKey, enabled },
      { onConflict: 'workspace_id,role,permission_key' },
    )

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

/**
 * Update a team member's role.
 * Prevents changing the owner's role.
 */
export async function updateMemberRole(
  workspaceId: string,
  memberId: string,
  newRole: Role,
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createSupabaseServerClient()

  // Check current role
  const { data: member } = await supabase
    .from('team_members')
    .select('role')
    .eq('id', memberId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!member) {
    return { success: false, error: 'Miembro no encontrado.' }
  }

  if (member.role === 'owner' && newRole !== 'owner') {
    return { success: false, error: 'No se puede cambiar el rol del owner.' }
  }

  const { error } = await supabase
    .from('team_members')
    .update({ role: newRole })
    .eq('id', memberId)
    .eq('workspace_id', workspaceId)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

// Re-export helpers for convenience
export { canAccessRoute, hasPermission, isOwnerLockout, getDefaultPermission, ALL_PERMISSION_KEYS }
export type { Role, PermissionKey, RolePermissionRow }
