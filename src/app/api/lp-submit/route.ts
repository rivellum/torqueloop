import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { createTaskOsTask } from '@/lib/task-os'
import { extractLead } from '@/lib/lp-lead'

/**
 * LP Form Submission API (Phase 0 Workstream G2)
 *
 * Chain: validate -> insert lead -> create Task OS task -> save task id on lead
 * -> create approval queue item. Campaign spend stays blocked until this chain
 * is verified live (see src/lib/spend-gate.ts).
 *
 * Failure policy: if the lead can't be persisted we return 500 (the LP can
 * retry). If Task OS / approval queue steps fail after the lead is saved we
 * still return 201 — the lead is safe — and report which steps are pending so
 * a sweep can pick them up.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
    }

    const lead = extractLead(body as Record<string, unknown>)
    if (!lead.valid) {
      return NextResponse.json(
        { success: false, message: 'Missing required fields: name and phone or email' },
        { status: 400 },
      )
    }

    const db = supabaseAdmin()

    // 1. Persist the lead. This is the step that must never silently fail.
    const { data: inserted, error: insertError } = await db
      .from('leads')
      .insert(lead.row)
      .select('id')
      .single()
    if (insertError || !inserted?.id) {
      console.error('[LP Submit] lead insert failed:', insertError?.message)
      return NextResponse.json(
        { success: false, message: 'Could not save submission, please retry' },
        { status: 500 },
      )
    }
    const leadId = inserted.id as string

    // 2. Create the Task OS task (idempotent on torqueloop/lead/<leadId>).
    const task = await createTaskOsTask({
      title: `Lead: ${lead.name}${lead.lpSlug ? ` (${lead.lpSlug})` : ''}`,
      description: [
        lead.phone ? `Tel: ${lead.phone}` : null,
        lead.email ? `Email: ${lead.email}` : null,
        lead.pageUrl ? `LP: ${lead.pageUrl}` : null,
      ].filter(Boolean).join('\n') || undefined,
      priority: 'high',
      source_kind: 'lead',
      source_id: leadId,
      source_url: lead.pageUrl,
      metadata: { lp_slug: lead.lpSlug ?? null, requires_approval: false },
    })
    if (!task.ok) console.error('[LP Submit] Task OS task creation failed:', task.error)

    // 3. Approval queue item for lead triage.
    let approvalQueueId: string | null = null
    const { data: approval, error: approvalError } = await db
      .from('approval_queue')
      .insert({ item_type: 'lead', item_id: leadId, status: 'pending' })
      .select('id')
      .single()
    if (approvalError) console.error('[LP Submit] approval queue insert failed:', approvalError.message)
    else approvalQueueId = (approval?.id as string) ?? null

    // 4. Save linkage on the lead.
    const linkage: Record<string, unknown> = {}
    if (task.ok) linkage.task_os_task_id = task.taskId
    if (approvalQueueId) linkage.approval_queue_id = approvalQueueId
    if (Object.keys(linkage).length > 0) {
      const { error: linkError } = await db.from('leads').update(linkage).eq('id', leadId)
      if (linkError) console.error('[LP Submit] lead linkage update failed:', linkError.message)
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Lead captured',
        id: leadId,
        task_os: task.ok ? { task_id: task.taskId, created: task.created } : { pending: true },
        approval_queue: approvalQueueId ? { id: approvalQueueId } : { pending: true },
      },
      { status: 201 },
    )
  } catch (err) {
    console.error('[LP Submit] Error:', err)
    return NextResponse.json({ success: false, message: 'Internal error' }, { status: 500 })
  }
}
