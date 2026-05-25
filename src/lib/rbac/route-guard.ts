/**
 * Route guard helpers for Next.js server components.
 *
 * Call `requireWorkspaceAccess()` at the top of any dashboard page
 * to enforce RBAC. If the user lacks the required permission, they
 * get redirected to /dashboard.
 */

import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getUser } from '@/lib/auth'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import {
  type Role,
  type PermissionKey,
  type RolePermissionRow,
  resolveEffectivePermissions,
  canAccessRoute,
  hasPermission,
} from './permissions'

const ACTIVE_WORKSPACE_KEY = 'torqueloop-active-workspace'

export interface WorkspaceAccess {
  userId: string
  workspaceId: string
  role: Role
  effectivePermissions: Record<PermissionKey, boolean>
}

/**
 * Require the user to have access to a specific route path.
 * Redirects to /dashboard if unauthorized.
 */
export async function requireRouteAccess(pathname: string): Promise<WorkspaceAccess> {
  const user = await getUser()
  if (!user) redirect('/login?next=' + encodeURIComponent(pathname))

  const cookieStore = await cookies()
  const workspaceId = cookieStore.get(ACTIVE_WORKSPACE_KEY)?.value
  if (!workspaceId) redirect('/dashboard')

  const supabase = await createSupabaseServerClient()

  const { data: member } = await supabase
    .from('team_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', user.id)
    .single()

  if (!member) redirect('/dashboard')

  const role = member.role as Role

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

  if (!canAccessRoute(pathname, effectivePermissions)) {
    redirect('/dashboard')
  }

  return { userId: user.id, workspaceId, role, effectivePermissions }
}

/**
 * Require a specific permission. Redirects to /dashboard if lacking.
 */
export async function requirePermission(permission: PermissionKey): Promise<WorkspaceAccess> {
  const user = await getUser()
  if (!user) redirect('/login')

  const cookieStore = await cookies()
  const workspaceId = cookieStore.get(ACTIVE_WORKSPACE_KEY)?.value
  if (!workspaceId) redirect('/dashboard')

  const supabase = await createSupabaseServerClient()

  const { data: member } = await supabase
    .from('team_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', user.id)
    .single()

  if (!member) redirect('/dashboard')

  const role = member.role as Role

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

  if (!hasPermission(effectivePermissions, permission)) {
    redirect('/dashboard')
  }

  return { userId: user.id, workspaceId, role, effectivePermissions }
}
