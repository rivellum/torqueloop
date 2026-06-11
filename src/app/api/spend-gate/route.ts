import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { getSpendGateState, SPEND_GATE_KEY } from '@/lib/spend-gate'

export const dynamic = 'force-dynamic'

// GET  /api/spend-gate          -> gate rows (admin token required)
// POST /api/spend-gate/verify is intentionally NOT implemented: flipping the
// gate to 'verified' is a deliberate human action after the live checklist
// passes (handoff G3). Jarvis flips it with SQL:
//   update spend_gate_status set status='verified', verified_at=now(),
//     verified_by='<who>' where gate_key='lp_submit_chain' and workspace_id is null;

function authorized(req: NextRequest) {
  const expected = process.env.SPEND_GATE_ADMIN_TOKEN?.trim()
  if (!expected) return false
  const provided = (req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || req.headers.get('x-gate-token') || '').trim()
  if (!provided) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  try {
    const rows = await getSpendGateState()

    // Live chain health: most recent lead and whether its links exist.
    const db = supabaseAdmin()
    const { data: lastLead } = await db
      .from('leads')
      .select('id, created_at, task_os_task_id, approval_queue_id')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    return NextResponse.json({
      gate_key: SPEND_GATE_KEY,
      rows,
      last_lead: lastLead ?? null,
      chain_complete_on_last_lead: Boolean(lastLead?.task_os_task_id && lastLead?.approval_queue_id),
    })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'internal error' }, { status: 500 })
  }
}
