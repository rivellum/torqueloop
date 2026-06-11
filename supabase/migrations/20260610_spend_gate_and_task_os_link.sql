-- Phase 0 Workstream G: hard spend gate + lead -> Task OS linkage (2026-06-10)
-- Campaign spend stays blocked until the lp-submit -> Task OS -> approval queue
-- chain is verified live (Mario decision 2026-06-10 #9). Additive only.

-- 1. Link captured leads to their Task OS task.
alter table public.leads
  add column if not exists task_os_task_id uuid,
  add column if not exists approval_queue_id uuid;

-- 2. Spend gate. Default state is blocked; nothing may spend while blocked.
create table if not exists public.spend_gate_status (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid,
  initiative_id uuid,
  gate_key text not null,
  status text not null default 'blocked',
  reason text,
  verified_at timestamptz,
  verified_by text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (workspace_id, initiative_id, gate_key)
);

-- Global gate row (workspace/initiative NULL = applies to everything).
insert into public.spend_gate_status (workspace_id, initiative_id, gate_key, status, reason)
values (null, null, 'lp_submit_chain', 'blocked',
        'Blocked until live verification: POST /api/lp-submit -> lead row -> Task OS task -> approval queue item')
on conflict (workspace_id, initiative_id, gate_key) do nothing;

-- 3. RLS: dashboard users may read gate state; only the service role writes.
alter table public.spend_gate_status enable row level security;

drop policy if exists spend_gate_authed_read on public.spend_gate_status;
create policy spend_gate_authed_read on public.spend_gate_status
  for select using (auth.role() = 'authenticated');
