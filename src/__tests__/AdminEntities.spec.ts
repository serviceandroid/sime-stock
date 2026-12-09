import { describe, expect, it, vi } from 'vitest'
vi.mock('../lib/supabase', () => ({ supabase: {} }))
import { emptyEntity, validateEntity } from '../lib/adminEntities'

describe('Identité administrative', () => {
  it('normalise le code et le nom', () => {
    expect(validateEntity({ ...emptyEntity(), code: ' dolce_vita ', name: ' Dolce Vita ' })).toMatchObject({ code: 'DOLCE_VITA', name: 'Dolce Vita' })
  })
  it('refuse un nom vide ou un code invalide', () => {
    expect(() => validateEntity({ ...emptyEntity(), code: 'SIME' })).toThrow()
    expect(() => validateEntity({ ...emptyEntity(), code: 'a b', name: 'SIME' })).toThrow()
  })
  it('refuse un logo externe ou SVG', () => {
    for (const logo of ['https://example.com/logo.png', 'data:image/svg+xml;base64,AAAA']) {
      expect(() => validateEntity({ ...emptyEntity(), code: 'SIME', name: 'SIME', logo_data: logo })).toThrow()
    }
  })
  it('refuse une couleur invalide et accepte un logo raster', () => {
    const draft = { ...emptyEntity(), code: 'SIME', name: 'SIME' }
    expect(() => validateEntity({ ...draft, accent_color: 'red' })).toThrow()
    expect(validateEntity({ ...draft, logo_data: 'data:image/png;base64,AAAA' }).logo_data).toBe('data:image/png;base64,AAAA')
  })
})
