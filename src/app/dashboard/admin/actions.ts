'use server'

import { revalidatePath } from 'next/cache'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { getUser } from '@/lib/auth'
import {
  type Role,
  type PermissionKey,
  isOwnerLockout,
  ALL_PERMISSION_KEYS,
} from '@/lib/rbac/permissions'
import { requirePermission } from '@/lib/rbac/route-guard'

/**
 * Update a role's permission. Enforces owner lockout at DB and app level.
 */
export async function updateRolePermission(
  workspaceId: string,
  role: Role,
  permissionKey: PermissionKey,
  enabled: boolean,
): Promise<{ success: boolean; error?: string }> {
  // Verify caller has manage_roles permission
  await requirePermission('manage_roles')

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

  revalidatePath('/dashboard/admin')
  return { success: true }
}

/**
 * Batch update all permissions for a role.
 */
export async function updateRolePermissionsBatch(
  workspaceId: string,
  role: Role,
  permissions: Record<PermissionKey, boolean>,
): Promise<{ success: boolean; error?: string }> {
  // Verify caller has manage_roles permission
  await requirePermission('manage_roles')

  if (role === 'owner') {
    // Owner must always have all permissions enabled
    for (const key of ALL_PERMISSION_KEYS) {
      if (!permissions[key]) {
        return { success: false, error: 'No se pueden deshabilitar permisos del rol owner.' }
      }
    }
  }

  const supabase = await createSupabaseServerClient()

  const rows = ALL_PERMISSION_KEYS.map((key) => ({
    workspace_id: workspaceId,
    role,
    permission_key: key,
    enabled: permissions[key],
  }))

  const { error } = await supabase
    .from('role_permissions')
    .upsert(rows, { onConflict: 'workspace_id,role,permission_key' })

  if (error) {
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard/admin')
  return { success: true }
}

/**
 * Update a team member's role.
 */
export async function updateMemberRoleAction(
  workspaceId: string,
  memberId: string,
  newRole: Role,
): Promise<{ success: boolean; error?: string }> {
  // Verify caller has manage_members permission
  await requirePermission('manage_members')

  const supabase = await createSupabaseServerClient()

  // Check current role to prevent changing owner
  const { data: member } = await supabase
    .from('team_members')
    .select('role')
    .eq('id', memberId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!member) {
    return { success: false, error: 'Miembro no encontrado.' }
  }

  if (member.role === 'owner') {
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

  revalidatePath('/dashboard/admin')
  return { success: true }
}

/**
 * Remove a team member.
 */
export async function removeMemberAction(
  workspaceId: string,
  memberId: string,
): Promise<{ success: boolean; error?: string }> {
  // Verify caller has manage_members permission
  await requirePermission('manage_members')

  const supabase = await createSupabaseServerClient()

  // Prevent removing the owner
  const { data: member } = await supabase
    .from('team_members')
    .select('role')
    .eq('id', memberId)
    .eq('workspace_id', workspaceId)
    .single()

  if (!member) {
    return { success: false, error: 'Miembro no encontrado.' }
  }

  if (member.role === 'owner') {
    return { success: false, error: 'No se puede eliminar al owner del workspace.' }
  }

  const { error } = await supabase
    .from('team_members')
    .delete()
    .eq('id', memberId)
    .eq('workspace_id', workspaceId)

  if (error) {
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard/admin')
  return { success: true }
}

/**
 * Invite a new member to the workspace.
 */
export async function inviteMemberAction(
  workspaceId: string,
  email: string,
  role: Role,
): Promise<{ success: boolean; error?: string }> {
  // Verify caller has manage_members permission
  await requirePermission('manage_members')

  if (role === 'owner') {
    return { success: false, error: 'No se puede invitar directamente como owner.' }
  }

  const user = await getUser()
  if (!user) {
    return { success: false, error: 'No autenticado.' }
  }

  const supabase = await createSupabaseServerClient()

  // Check if already a member
  const { data: existing } = await supabase
    .from('team_members')
    .select('id')
    .eq('workspace_id', workspaceId)
    .eq('email', email)
    .maybeSingle()

  if (existing) {
    return { success: false, error: 'Este correo ya es miembro del workspace.' }
  }

  const { error } = await supabase
    .from('team_members')
    .insert({
      workspace_id: workspaceId,
      email,
      role,
      invited_at: new Date().toISOString(),
      user_id: user.id, // placeholder — in production, this would be resolved on accept
    })

  if (error) {
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard/admin')
  return { success: true }
}
