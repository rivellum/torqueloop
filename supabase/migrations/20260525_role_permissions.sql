-- RBAC: role_permissions table + owner lockout protection
-- Workspace-scoped per-role permission toggles with safe defaults.

-- 1. Create role_permissions table
create table if not exists public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  permission_key text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, role, permission_key)
);

-- 2. Enable RLS
alter table public.role_permissions enable row level security;

-- 3. RLS policy: workspace-scoped read access
create policy "role_permissions_workspace_read" on public.role_permissions
  for select using (workspace_id in (select public.get_user_workspace_ids()));

-- 4. RLS policy: only owner/admin can modify
create policy "role_permissions_admin_write" on public.role_permissions
  for all using (
    workspace_id in (select public.get_user_workspace_ids())
    and exists (
      select 1 from public.team_members tm
      where tm.workspace_id = role_permissions.workspace_id
        and tm.user_id = auth.uid()
        and tm.role in ('owner', 'admin')
    )
  );

-- 5. Owner lockout protection trigger
-- Prevents disabling any permission for the 'owner' role
create or replace function public.prevent_owner_lockout()
returns trigger
language plpgsql
as $$
begin
  if new.role = 'owner' and new.enabled = false then
    raise exception 'Cannot disable permissions for the owner role. Owners must retain all permissions.';
  end if;
  return new;
end;
$$;

create trigger trg_prevent_owner_lockout
  before insert or update on public.role_permissions
  for each row
  execute function public.prevent_owner_lockout();

-- 6. Seed safe defaults for existing workspaces
-- Owner: all permissions (enforced by trigger — can never be disabled)
-- Admin: all except manage_workspace (workspace-level settings)
-- Member: create content, manage leads
-- Viewer: read-only (no write permissions by default)

-- Insert defaults for all existing workspaces
DO $$
DECLARE
  ws record;
  perms text[] := ARRAY[
    'manage_workspace',
    'manage_members',
    'manage_roles',
    'manage_campaigns',
    'manage_creatives',
    'manage_leads',
    'manage_proposals',
    'manage_approvals',
    'view_analytics',
    'manage_settings'
  ];
  p text;
  r text;
BEGIN
  FOR ws IN SELECT id FROM public.workspaces LOOP
    -- Owner gets all permissions (trigger prevents disabling)
    FOREACH p IN ARRAY perms LOOP
      INSERT INTO public.role_permissions (workspace_id, role, permission_key, enabled)
      VALUES (ws.id, 'owner', p, true)
      ON CONFLICT DO NOTHING;
    END LOOP;

    -- Admin: all except manage_workspace
    FOREACH p IN ARRAY perms LOOP
      INSERT INTO public.role_permissions (workspace_id, role, permission_key, enabled)
      VALUES (ws.id, 'admin', p, CASE WHEN p = 'manage_workspace' THEN false ELSE true END)
      ON CONFLICT DO NOTHING;
    END LOOP;

    -- Member: create content, manage leads, view analytics
    FOREACH p IN ARRAY perms LOOP
      INSERT INTO public.role_permissions (workspace_id, role, permission_key, enabled)
      VALUES (ws.id, 'member', p, p IN ('manage_creatives', 'manage_leads', 'manage_proposals', 'view_analytics'))
      ON CONFLICT DO NOTHING;
    END LOOP;

    -- Viewer: read-only — all disabled by default (view_analytics only)
    FOREACH p IN ARRAY perms LOOP
      INSERT INTO public.role_permissions (workspace_id, role, permission_key, enabled)
      VALUES (ws.id, 'viewer', p, p = 'view_analytics')
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;
END $$;

-- 7. Auto-seed defaults for new workspaces
create or replace function public.seed_role_permissions_for_workspace()
returns trigger
language plpgsql
as $$
declare
  perms text[] := ARRAY[
    'manage_workspace',
    'manage_members',
    'manage_roles',
    'manage_campaigns',
    'manage_creatives',
    'manage_leads',
    'manage_proposals',
    'manage_approvals',
    'view_analytics',
    'manage_settings'
  ];
  p text;
begin
  -- Owner: all enabled
  FOREACH p IN ARRAY perms LOOP
    INSERT INTO public.role_permissions (workspace_id, role, permission_key, enabled)
    VALUES (NEW.id, 'owner', p, true);
  END LOOP;

  -- Admin: all except manage_workspace
  FOREACH p IN ARRAY perms LOOP
    INSERT INTO public.role_permissions (workspace_id, role, permission_key, enabled)
    VALUES (NEW.id, 'admin', p, CASE WHEN p = 'manage_workspace' THEN false ELSE true END);
  END LOOP;

  -- Member
  FOREACH p IN ARRAY perms LOOP
    INSERT INTO public.role_permissions (workspace_id, role, permission_key, enabled)
    VALUES (NEW.id, 'member', p, p IN ('manage_creatives', 'manage_leads', 'manage_proposals', 'view_analytics'));
  END LOOP;

  -- Viewer
  FOREACH p IN ARRAY perms LOOP
    INSERT INTO public.role_permissions (workspace_id, role, permission_key, enabled)
    VALUES (NEW.id, 'viewer', p, p = 'view_analytics');
  END LOOP;

  RETURN NEW;
END;
$$;

create trigger trg_seed_role_permissions
  after insert on public.workspaces
  for each row
  execute function public.seed_role_permissions_for_workspace();

-- 8. Add index for fast lookups
create index if not exists idx_role_permissions_workspace_role
  on public.role_permissions (workspace_id, role);

-- 9. Update timestamp trigger
create or replace function public.update_role_permissions_timestamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_role_permissions_updated
  before update on public.role_permissions
  for each row
  execute function public.update_role_permissions_timestamp();
