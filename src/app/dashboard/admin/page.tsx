import { redirect } from 'next/navigation'
import { requirePermission } from '@/lib/rbac/route-guard'
import { getWorkspacePermissions, getWorkspaceMembers } from '@/lib/rbac/server'
import AdminClient from './AdminClient'

export default async function AdminPage() {
  const access = await requirePermission('manage_members')

  const [permissionRows, members] = await Promise.all([
    getWorkspacePermissions(access.workspaceId),
    getWorkspaceMembers(access.workspaceId),
  ])

  return (
    <AdminClient
      workspaceId={access.workspaceId}
      currentUserRole={access.role}
      members={members}
      permissionRows={permissionRows}
    />
  )
}
