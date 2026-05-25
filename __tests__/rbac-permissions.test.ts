import { describe, expect, it } from 'vitest'
import {
  type Role,
  type PermissionKey,
  type RolePermissionRow,
  ALL_PERMISSION_KEYS,
  ALL_ROLES,
  PERMISSIONS,
  getDefaultPermission,
  getRoleDefaults,
  resolveEffectivePermissions,
  canAccessRoute,
  hasPermission,
  isOwnerLockout,
  getVisibleSidebarItems,
  SIDEBAR_NAV_ITEMS,
} from '@/lib/rbac/permissions'

describe('RBAC Permission Registry', () => {
  // ---- Defaults ----
  describe('getDefaultPermission', () => {
    it('owner has all permissions by default', () => {
      for (const key of ALL_PERMISSION_KEYS) {
        expect(getDefaultPermission('owner', key)).toBe(true)
      }
    })

    it('admin has all except manage_workspace by default', () => {
      expect(getDefaultPermission('admin', 'manage_workspace')).toBe(false)
      expect(getDefaultPermission('admin', 'manage_members')).toBe(true)
      expect(getDefaultPermission('admin', 'manage_creatives')).toBe(true)
      expect(getDefaultPermission('admin', 'manage_settings')).toBe(true)
    })

    it('member has limited permissions by default', () => {
      expect(getDefaultPermission('member', 'manage_creatives')).toBe(true)
      expect(getDefaultPermission('member', 'manage_leads')).toBe(true)
      expect(getDefaultPermission('member', 'manage_proposals')).toBe(true)
      expect(getDefaultPermission('member', 'view_analytics')).toBe(true)
      expect(getDefaultPermission('member', 'manage_workspace')).toBe(false)
      expect(getDefaultPermission('member', 'manage_members')).toBe(false)
      expect(getDefaultPermission('member', 'manage_roles')).toBe(false)
      expect(getDefaultPermission('member', 'manage_campaigns')).toBe(false)
      expect(getDefaultPermission('member', 'manage_approvals')).toBe(false)
      expect(getDefaultPermission('member', 'manage_settings')).toBe(false)
    })

    it('viewer has only view_analytics by default', () => {
      expect(getDefaultPermission('viewer', 'view_analytics')).toBe(true)
      for (const key of ALL_PERMISSION_KEYS.filter((k) => k !== 'view_analytics')) {
        expect(getDefaultPermission('viewer', key)).toBe(false)
      }
    })
  })

  describe('getRoleDefaults', () => {
    it('returns all permission keys for each role', () => {
      for (const role of ALL_ROLES) {
        const defaults = getRoleDefaults(role)
        for (const key of ALL_PERMISSION_KEYS) {
          expect(defaults).toHaveProperty(key)
          expect(typeof defaults[key]).toBe('boolean')
        }
      }
    })
  })

  // ---- Effective permissions ----
  describe('resolveEffectivePermissions', () => {
    it('uses defaults when no DB rows exist', () => {
      const result = resolveEffectivePermissions('member', [])
      expect(result.manage_creatives).toBe(true)
      expect(result.manage_workspace).toBe(false)
    })

    it('DB rows override defaults', () => {
      const rows: RolePermissionRow[] = [
        { workspace_id: 'ws1', role: 'member', permission_key: 'manage_workspace', enabled: true },
      ]
      const result = resolveEffectivePermissions('member', rows)
      expect(result.manage_workspace).toBe(true) // overridden from default false
      expect(result.manage_creatives).toBe(true) // still default
    })

    it('ignores rows for other roles', () => {
      const rows: RolePermissionRow[] = [
        { workspace_id: 'ws1', role: 'admin', permission_key: 'manage_workspace', enabled: true },
      ]
      const result = resolveEffectivePermissions('member', rows)
      expect(result.manage_workspace).toBe(false) // default for member, admin row ignored
    })
  })

  // ---- Owner lockout protection ----
  describe('isOwnerLockout', () => {
    it('returns true when trying to disable an owner permission', () => {
      expect(isOwnerLockout('owner', 'manage_workspace', false)).toBe(true)
      expect(isOwnerLockout('owner', 'manage_creatives', false)).toBe(true)
    })

    it('returns false when enabling an owner permission', () => {
      expect(isOwnerLockout('owner', 'manage_workspace', true)).toBe(false)
    })

    it('returns false for non-owner roles', () => {
      expect(isOwnerLockout('admin', 'manage_workspace', false)).toBe(false)
      expect(isOwnerLockout('member', 'manage_creatives', false)).toBe(false)
      expect(isOwnerLockout('viewer', 'view_analytics', false)).toBe(false)
    })
  })

  // ---- Route gating ----
  describe('canAccessRoute', () => {
    it('always allows dashboard root', () => {
      const perms = getRoleDefaults('viewer')
      expect(canAccessRoute('/dashboard', perms)).toBe(true)
    })

    it('gates creatives route for viewer (no manage_creatives)', () => {
      const perms = getRoleDefaults('viewer')
      expect(canAccessRoute('/dashboard/creatives', perms)).toBe(false)
    })

    it('allows creatives route for member', () => {
      const perms = getRoleDefaults('member')
      expect(canAccessRoute('/dashboard/creatives', perms)).toBe(true)
    })

    it('gates sub-routes too', () => {
      const perms = getRoleDefaults('viewer')
      expect(canAccessRoute('/dashboard/creatives/123', perms)).toBe(false)
    })

    it('gates admin route for member', () => {
      const perms = getRoleDefaults('member')
      expect(canAccessRoute('/dashboard/admin', perms)).toBe(false)
    })

    it('allows admin route for admin', () => {
      const perms = getRoleDefaults('admin')
      expect(canAccessRoute('/dashboard/admin', perms)).toBe(true)
    })

    it('allows unknown routes (future-proofing)', () => {
      const perms = getRoleDefaults('viewer')
      expect(canAccessRoute('/dashboard/some-new-feature', perms)).toBe(true)
    })

    it('respects permission overrides', () => {
      const perms = getRoleDefaults('viewer')
      perms.manage_creatives = true // overridden
      expect(canAccessRoute('/dashboard/creatives', perms)).toBe(true)
    })
  })

  // ---- Sidebar visibility ----
  describe('getVisibleSidebarItems', () => {
    it('viewer sees only ungated + view_analytics items', () => {
      const perms = getRoleDefaults('viewer')
      const items = getVisibleSidebarItems(perms)
      const labels = items.map((i) => i.label)
      expect(labels).toContain('Resumen')
      expect(labels).toContain('Configuración')
      expect(labels).toContain('Growth Loop')
      expect(labels).not.toContain('Creativos')
      expect(labels).not.toContain('Administrar')
    })

    it('admin sees most items (except owner-only gated)', () => {
      const perms = getRoleDefaults('admin')
      const items = getVisibleSidebarItems(perms)
      const labels = items.map((i) => i.label)
      expect(labels).toContain('Creativos')
      expect(labels).toContain('Campañas')
      expect(labels).toContain('Leads')
      expect(labels).toContain('Aprobaciones')
      expect(labels).toContain('Proposal Factory')
      expect(labels).toContain('Growth Loop')
      expect(labels).toContain('Administrar')
    })

    it('member sees limited items', () => {
      const perms = getRoleDefaults('member')
      const items = getVisibleSidebarItems(perms)
      const hrefs = items.map((i) => i.href)
      expect(hrefs).toContain('/dashboard/creatives')
      expect(hrefs).toContain('/dashboard/leads')
      expect(hrefs).toContain('/dashboard/proposals')
      expect(hrefs).not.toContain('/dashboard/campaigns')
      expect(hrefs).not.toContain('/dashboard/admin')
    })
  })

  // ---- hasPermission ----
  describe('hasPermission', () => {
    it('returns true for enabled permissions', () => {
      const perms = getRoleDefaults('admin')
      expect(hasPermission(perms, 'manage_creatives')).toBe(true)
    })

    it('returns false for disabled permissions', () => {
      const perms = getRoleDefaults('admin')
      expect(hasPermission(perms, 'manage_workspace')).toBe(false)
    })
  })

  // ---- Registry completeness ----
  describe('PERMISSIONS registry', () => {
    it('has an entry for every permission key', () => {
      for (const key of ALL_PERMISSION_KEYS) {
        expect(PERMISSIONS[key]).toBeDefined()
        expect(PERMISSIONS[key].key).toBe(key)
        expect(PERMISSIONS[key].label).toBeTruthy()
        expect(PERMISSIONS[key].description).toBeTruthy()
      }
    })

    it('ALL_ROLES contains exactly 4 roles', () => {
      expect(ALL_ROLES).toEqual(['owner', 'admin', 'member', 'viewer'])
    })

    it('ALL_PERMISSION_KEYS contains exactly 10 permissions', () => {
      expect(ALL_PERMISSION_KEYS.length).toBe(10)
    })
  })
})
