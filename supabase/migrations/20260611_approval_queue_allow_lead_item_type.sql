-- Phase 0 G2: lp-submit creates approval_queue items with item_type='lead',
-- but the original check constraint only allowed campaign item types. Widen it.
-- (Applied to crkjuupvcwbwazohcsvz on 2026-06-11 via Supabase MCP.)
alter table public.approval_queue drop constraint if exists approval_queue_item_type_check;
alter table public.approval_queue add constraint approval_queue_item_type_check
  check (item_type::text = any (array['creative','budget_change','channel_change','optimization','lead']::text[]));
