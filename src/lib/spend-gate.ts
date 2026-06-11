import { supabaseAdmin } from '@/lib/supabase-admin'

// Hard spend gate (Phase 0 Workstream G3). Default is BLOCKED.
// Every campaign publish/spend path MUST call assertSpendGateVerified before
// spending money or auto-publishing. The gate only opens when the
// lp-submit -> Task OS -> approval queue chain has been verified live and the
// global gate row is flipped to 'verified'.

export const SPEND_GATE_KEY = 'lp_submit_chain'

export async function isSpendGateVerified(
  workspaceId?: string | null,
  initiativeId?: string | null,
): Promise<boolean> {
  const db = supabaseAdmin()

  // Most specific row wins: (workspace, initiative) > (workspace) > global.
  const { data, error } = await db
    .from('spend_gate_status')
    .select('workspace_id, initiative_id, status')
    .eq('gate_key', SPEND_GATE_KEY)
  if (error || !data) return false

  const rows = data as Array<{ workspace_id: string | null; initiative_id: string | null; status: string }>
  const match =
    rows.find(r => r.workspace_id === (workspaceId ?? null) && r.initiative_id === (initiativeId ?? null)) ??
    rows.find(r => r.workspace_id === (workspaceId ?? null) && r.initiative_id === null) ??
    rows.find(r => r.workspace_id === null && r.initiative_id === null)

  // No gate row at all = locked. Blocked unless explicitly verified.
  return match?.status === 'verified'
}

export async function assertSpendGateVerified(workspaceId?: string | null, initiativeId?: string | null) {
  if (!(await isSpendGateVerified(workspaceId, initiativeId))) {
    throw new Error('Campaign spend is blocked until lp-submit → Task OS → approval queue is verified live')
  }
}

export async function getSpendGateState() {
  const db = supabaseAdmin()
  const { data, error } = await db
    .from('spend_gate_status')
    .select('*')
    .eq('gate_key', SPEND_GATE_KEY)
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message)
  return data ?? []
}
