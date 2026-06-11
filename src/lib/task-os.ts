// Server-only helper: create tasks in the canonical Task OS (CEO Dashboard API).
// Contract per Phase 0 handoff Workstream C1. Idempotent on
// (source_system, source_kind, source_id) — safe to retry.

export type TaskOsTaskInput = {
  title: string
  description?: string
  priority?: 'low' | 'normal' | 'high' | 'urgent'
  source_kind: string
  source_id: string
  source_url?: string
  role_scope?: string
  assigned_to?: string
  due_at?: string
  metadata?: Record<string, unknown>
}

export type TaskOsResult =
  | { ok: true; taskId: string; created: boolean }
  | { ok: false; error: string }

export async function createTaskOsTask(input: TaskOsTaskInput): Promise<TaskOsResult> {
  const baseUrl = process.env.TASK_OS_API_URL?.trim()
  const apiKey = process.env.TASK_OS_API_KEY?.trim()
  if (!baseUrl || !apiKey) {
    return { ok: false, error: 'TASK_OS_API_URL / TASK_OS_API_KEY not configured' }
  }

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'x-task-os-caller': 'torqueloop',
      },
      body: JSON.stringify({
        ...input,
        source_system: 'torqueloop',
        business_unit: 'torqueloop',
        product_area: 'torqueloop',
      }),
      signal: AbortSignal.timeout(10_000),
    })

    const json = await res.json().catch(() => null)
    if (!res.ok || !json?.task?.id) {
      return { ok: false, error: `Task OS responded ${res.status}: ${json?.error ?? 'no task id'}` }
    }
    return { ok: true, taskId: json.task.id as string, created: json.created === true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'task os request failed' }
  }
}
