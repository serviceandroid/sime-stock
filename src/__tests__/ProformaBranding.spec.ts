import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
vi.mock('../lib/supabase', () => ({ supabase: {} }))
import { defaultBrand } from '../lib/documentBrand'
import ProformaView from '../components/admin/ProformaView.vue'
describe('Personnalisation du brouillon', () => {
  it('reprend le logo SIME et garde les identités distinctes sans Supabase', async () => {
    vi.stubEnv('VITE_ADMIN_DEMO', 'true')
    const logo = 'data:image/png;base64,AAAA'
    const sime = defaultBrand('SIME')
    sime.footer[0]!.lines[0]!.text = '+228 00 00 00 00'
    vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({SIME:sime})})))
    const wrapper = mount(ProformaView, { props: { simeLogo: logo } })
    try {
      await flushPromises()
      expect(wrapper.get('.paper-head img').attributes('src')).toBe(logo)
      expect(wrapper.get('.contact-line').text()).toContain('+228')
      expect(wrapper.find('.contact-line svg').exists()).toBe(true)
      const refInput=wrapper.findAll('input').find(i=>i.attributes('readonly')!==undefined)!
      expect((refInput.element as HTMLInputElement).value).toMatch(/^PF-SIME-/)
      const header = wrapper.findAll('textarea').find(x => x.attributes('placeholder')?.startsWith('Adresse'))!
      await header.setValue('Adresse personnalisée')
      expect(wrapper.get('.paper-head').text()).toContain('Adresse personnalisée')
      await wrapper.get('select').setValue('DOLCE_VITA')
      expect(wrapper.get('.paper-head').text()).toContain('DOLCE VITA')
      expect(wrapper.get('.paper-head').text()).not.toContain('Adresse personnalisée')
      expect(wrapper.find('.paper-head img').exists()).toBe(false)
      await wrapper.get('select').setValue('SIME')
      expect(wrapper.get('.paper-head').text()).toContain('Adresse personnalisée')
      await wrapper.get('.logo-tools button').trigger('click')
      expect(wrapper.find('.paper-head img').exists()).toBe(false)
    } finally { wrapper.unmount(); vi.unstubAllEnvs(); vi.unstubAllGlobals() }
  })
})
