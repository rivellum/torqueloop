'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Loader2, Shield, Users, Trash2, UserPlus } from 'lucide-react'
import {
  type Role,
  type PermissionKey,
  type RolePermissionRow,
  ALL_ROLES,
  ALL_PERMISSION_KEYS,
  PERMISSIONS,
  resolveEffectivePermissions,
  isOwnerLockout,
} from '@/lib/rbac/permissions'
import {
  updateRolePermission,
  updateMemberRoleAction,
  removeMemberAction,
  inviteMemberAction,
} from './actions'

interface MemberRow {
  id: string
  user_id: string
  workspace_id: string
  role: string
  email: string
  name: string | null
  avatar_url: string | null
  invited_at: string
  joined_at: string | null
  created_at: string
}

interface AdminClientProps {
  workspaceId: string
  currentUserRole: Role
  members: MemberRow[]
  permissionRows: RolePermissionRow[]
}

export default function AdminClient({
  workspaceId,
  currentUserRole,
  members,
  permissionRows,
}: AdminClientProps) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<Role>('member')

  const canManageMembers = currentUserRole === 'owner' || currentUserRole === 'admin'
  const canManageRoles = currentUserRole === 'owner' || currentUserRole === 'admin'

  // ---- Permission toggle handler ----
  function handlePermissionToggle(role: Role, key: PermissionKey, currentEnabled: boolean) {
    if (isOwnerLockout(role, key, !currentEnabled)) {
      setError('No se pueden deshabilitar permisos del rol owner.')
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await updateRolePermission(workspaceId, role, key, !currentEnabled)
      if (!result.success) {
        setError(result.error ?? 'Error al actualizar permiso.')
      }
    })
  }

  // ---- Member role change handler ----
  function handleRoleChange(memberId: string, newRole: Role) {
    setError(null)
    startTransition(async () => {
      const result = await updateMemberRoleAction(workspaceId, memberId, newRole)
      if (!result.success) {
        setError(result.error ?? 'Error al cambiar rol.')
      }
    })
  }

  // ---- Remove member handler ----
  function handleRemoveMember(memberId: string) {
    setError(null)
    startTransition(async () => {
      const result = await removeMemberAction(workspaceId, memberId)
      if (!result.success) {
        setError(result.error ?? 'Error al eliminar miembro.')
      }
    })
  }

  // ---- Invite member handler ----
  function handleInvite() {
    if (!inviteEmail.trim()) return
    setError(null)
    startTransition(async () => {
      const result = await inviteMemberAction(workspaceId, inviteEmail.trim(), inviteRole)
      if (result.success) {
        setInviteEmail('')
        setInviteRole('member')
      } else {
        setError(result.error ?? 'Error al invitar miembro.')
      }
    })
  }

  // ---- Role badge colors ----
  const roleBadgeVariant: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
    owner: 'default',
    admin: 'secondary',
    member: 'outline',
    viewer: 'outline',
  }

  const roleLabels: Record<string, string> = {
    owner: 'Owner',
    admin: 'Admin',
    member: 'Miembro',
    viewer: 'Visor',
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Shield className="h-6 w-6" />
          Administrar
        </h1>
        <p className="text-muted-foreground">
          Gestiona miembros, roles y permisos del workspace.
        </p>
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <Tabs defaultValue="members" className="space-y-4">
        <TabsList>
          <TabsTrigger value="members" className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            Miembros
          </TabsTrigger>
          <TabsTrigger value="permissions" className="flex items-center gap-2">
            <Shield className="h-4 w-4" />
            Permisos por Rol
          </TabsTrigger>
        </TabsList>

        {/* ---- Members Tab ---- */}
        <TabsContent value="members" className="space-y-4">
          {/* Invite form */}
          {canManageMembers && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <UserPlus className="h-4 w-4" />
                  Invitar Miembro
                </CardTitle>
                <CardDescription>
                  Agrega un nuevo miembro al workspace.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex gap-3">
                  <div className="flex-1">
                    <Label htmlFor="invite-email" className="sr-only">Correo electrónico</Label>
                    <Input
                      id="invite-email"
                      type="email"
                      placeholder="correo@ejemplo.com"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      disabled={isPending}
                    />
                  </div>
                  <Select
                    value={inviteRole}
                    onValueChange={(v) => setInviteRole(v as Role)}
                    disabled={isPending}
                  >
                    <SelectTrigger className="w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="member">Miembro</SelectItem>
                      <SelectItem value="viewer">Visor</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button onClick={handleInvite} disabled={isPending || !inviteEmail.trim()}>
                    {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Invitar'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Members table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Miembros del Equipo</CardTitle>
              <CardDescription>
                {members.length} {members.length === 1 ? 'miembro' : 'miembros'} en este workspace.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Miembro</TableHead>
                    <TableHead>Rol</TableHead>
                    <TableHead>Estado</TableHead>
                    {canManageMembers && <TableHead className="text-right">Acciones</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((member) => {
                    const isOwner = member.role === 'owner'
                    return (
                      <TableRow key={member.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{member.name || member.email}</p>
                            {member.name && (
                              <p className="text-sm text-muted-foreground">{member.email}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {canManageMembers && !isOwner ? (
                            <Select
                              value={member.role}
                              onValueChange={(v) => handleRoleChange(member.id, v as Role)}
                              disabled={isPending}
                            >
                              <SelectTrigger className="w-28 h-8">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="admin">Admin</SelectItem>
                                <SelectItem value="member">Miembro</SelectItem>
                                <SelectItem value="viewer">Visor</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant={roleBadgeVariant[member.role] ?? 'outline'}>
                              {roleLabels[member.role] ?? member.role}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {member.joined_at ? (
                            <Badge variant="secondary">Activo</Badge>
                          ) : (
                            <Badge variant="outline">Pendiente</Badge>
                          )}
                        </TableCell>
                        {canManageMembers && (
                          <TableCell className="text-right">
                            {!isOwner && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveMember(member.id)}
                                disabled={isPending}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---- Permissions Tab ---- */}
        <TabsContent value="permissions" className="space-y-4">
          {canManageRoles ? (
            ALL_ROLES.map((role) => {
              const perms = resolveEffectivePermissions(role, permissionRows)
              return (
                <Card key={role}>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Badge variant={roleBadgeVariant[role] ?? 'outline'}>
                        {roleLabels[role]}
                      </Badge>
                      Permisos
                    </CardTitle>
                    {role === 'owner' && (
                      <CardDescription>
                        El owner tiene todos los permisos habilitados y no se pueden deshabilitar.
                      </CardDescription>
                    )}
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {ALL_PERMISSION_KEYS.map((key) => {
                        const perm = PERMISSIONS[key]
                        const enabled = perms[key]
                        const locked = isOwnerLockout(role, key, false)
                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between rounded-lg border p-3"
                          >
                            <div className="space-y-0.5">
                              <p className="text-sm font-medium">{perm.label}</p>
                              <p className="text-xs text-muted-foreground">
                                {perm.description}
                              </p>
                            </div>
                            <Switch
                              checked={enabled}
                              onCheckedChange={() => handlePermissionToggle(role, key, enabled)}
                              disabled={isPending || locked}
                            />
                          </div>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>
              )
            })
          ) : (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                Solo los owners y admins pueden gestionar permisos.
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
