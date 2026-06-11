// LP form payload -> leads row mapping (Phase 0 Workstream G2).
// Kept out of the route file so it can be unit tested and so the route only
// exports HTTP handlers (Next.js requirement).

export type ExtractedLead = {
  name: string | null
  phone: string | null
  email: string | null
  valid: boolean
  row: Record<string, unknown>
  pageUrl?: string
  lpSlug?: string
}

export function extractLead(body: Record<string, unknown>): ExtractedLead {
  const {
    _form_id,
    _campaign_id,
    _slug,
    _submitted_at,
    _page_url,
    nombre_completo,
    nombre,
    telefono,
    whatsapp,
    email,
    ciudad,
    ocupacion_actual,
    motivacion,
    experiencia,
    utm_source,
    utm_medium,
    utm_campaign,
    utm_content,
    utm_term,
    ...extraFields
  } = body as Record<string, any>

  const name = String(nombre_completo || nombre || '').trim() || null
  const phone = String(telefono || whatsapp || '').trim() || null
  const mail = String(email || '').trim() || null

  return {
    name,
    phone,
    email: mail,
    valid: Boolean(name && (phone || mail)),
    row: {
      name,
      email: mail,
      phone,
      whatsapp: String(whatsapp || telefono || '').trim() || null,
      source_channel: utm_source || _slug || 'landing_page',
      status: 'new',
      metadata: {
        form_id: _form_id,
        campaign_id: _campaign_id,
        lp_slug: _slug,
        submitted_at: _submitted_at,
        page_url: _page_url,
        ciudad,
        ocupacion_actual,
        motivacion,
        experiencia,
        utm: {
          source: utm_source,
          medium: utm_medium,
          campaign: utm_campaign,
          content: utm_content,
          term: utm_term,
        },
        ...extraFields,
      },
    },
    pageUrl: typeof _page_url === 'string' ? _page_url : undefined,
    lpSlug: typeof _slug === 'string' ? _slug : undefined,
  }
}
