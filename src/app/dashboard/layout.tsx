import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getSession, getUser } from '@/lib/auth'
import { createSupabaseServerClient } from '@/lib/supabase-server'
import { WorkspaceProvider } from '@/lib/workspace-context'
import { Sidebar, type NavItem } from '@/components/dashboard/sidebar'
import { Topbar } from '@/components/dashboard/topbar'
import {
  type Role,
  type PermissionKey,
  type RolePermissionRow,
  resolveEffectivePermissions,
  SIDEBAR_NAV_ITEMS,
} from '@/lib/rbac/permissions'

const ACTIVE_WORKSPACE_KEY = 'torqueloop-active-workspace'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()
  const user = await getUser()

  if (!session || !user) {
    redirect('/login?next=/dashboard')
  }

  // Fetch workspaces on the server
  const supabase = await createSupabaseServerClient()
  const { data: workspaces } = await supabase
    .from('workspaces')
    .select(`
      *,
      team_members!inner(user_id)
    `)
    .eq('team_members.user_id', user.id)

  // Determine active workspace and fetch permissions for sidebar gating
  const cookieStore = await cookies()
  const activeWorkspaceId = cookieStore.get(ACTIVE_WORKSPACE_KEY)?.value
  const activeWorkspace = activeWorkspaceId
    ? workspaces?.find((w) => w.id === activeWorkspaceId) ?? workspaces?.[0]
    : workspaces?.[0]

  let visibleNavItems: NavItem[] | undefined

  if (activeWorkspace) {
    // Fetch user's role in active workspace
    const { data: member } = await supabase
      .from('team_members')
      .select('role')
      .eq('workspace_id', activeWorkspace.id)
      .eq('user_id', user.id)
      .single()

    if (member) {
      const role = member.role as Role

      // Fetch permission overrides
      const { data: permRows } = await supabase
        .from('role_permissions')
        .select('workspace_id, role, permission_key, enabled')
        .eq('workspace_id', activeWorkspace.id)
        .eq('role', role)

      const rows: RolePermissionRow[] = (permRows ?? []).map((r) => ({
        workspace_id: r.workspace_id,
        role: r.role as Role,
        permission_key: r.permission_key as PermissionKey,
        enabled: r.enabled,
      }))

      const effectivePerms = resolveEffectivePermissions(role, rows)

      // Build visible nav items based on permissions
      visibleNavItems = SIDEBAR_NAV_ITEMS.filter((item) => {
        if (!item.permission) return true
        return effectivePerms[item.permission]
      }).map((item) => ({
        href: item.href,
        label: item.label,
        icon: item.icon,
      }))
    }
  }

  return (
    <WorkspaceProvider userId={user.id} initialWorkspaces={workspaces ?? []}>
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar navItems={visibleNavItems} />
        <div className="flex flex-1 flex-col overflow-hidden">
          <Topbar
            userEmail={user.email}
            userAvatar={user.user_metadata?.avatar_url}
            navItems={visibleNavItems}
          />
          <main className="flex-1 overflow-y-auto p-4 lg:p-6">
            {children}
          </main>
        </div>
      </div>
    </WorkspaceProvider>
  )
}
