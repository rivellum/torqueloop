import { describe, it, expect } from 'vitest'
import { extractLead } from '@/lib/lp-lead'

describe('extractLead', () => {
  it('maps a full LP payload into a leads row', () => {
    const lead = extractLead({
      _form_id: 'f1',
      _campaign_id: 'c1',
      _slug: 'veseguro-gnp',
      _page_url: 'https://torqueloop.com/lp/veseguro-gnp',
      nombre_completo: 'Juan Pérez',
      telefono: '5512345678',
      email: 'juan@example.com',
      ciudad: 'CDMX',
      utm_source: 'facebook',
      utm_campaign: 'agentes-q2',
    })

    expect(lead.valid).toBe(true)
    expect(lead.name).toBe('Juan Pérez')
    expect(lead.row).toMatchObject({
      name: 'Juan Pérez',
      phone: '5512345678',
      email: 'juan@example.com',
      source_channel: 'facebook',
      status: 'new',
    })
    const metadata = lead.row.metadata as Record<string, any>
    expect(metadata.lp_slug).toBe('veseguro-gnp')
    expect(metadata.utm.campaign).toBe('agentes-q2')
    expect(lead.lpSlug).toBe('veseguro-gnp')
  })

  it('requires a name plus phone or email', () => {
    expect(extractLead({ nombre: 'Ana', telefono: '5511112222' }).valid).toBe(true)
    expect(extractLead({ nombre: 'Ana', email: 'a@b.c' }).valid).toBe(true)
    expect(extractLead({ nombre: 'Ana' }).valid).toBe(false)
    expect(extractLead({ telefono: '5511112222' }).valid).toBe(false)
    expect(extractLead({}).valid).toBe(false)
  })

  it('falls back: nombre for name, whatsapp for phone, slug for source', () => {
    const lead = extractLead({ nombre: 'Luis', whatsapp: '5599998888', _slug: 'lp-x' })
    expect(lead.valid).toBe(true)
    expect(lead.row).toMatchObject({ phone: '5599998888', whatsapp: '5599998888', source_channel: 'lp-x' })
  })
})
