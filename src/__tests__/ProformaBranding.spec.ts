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
    const sutra={...defaultBrand('SUTRA'),logo}
    vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({SIME:sime,SUTRA:sutra})})))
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
      await wrapper.get('select').setValue('SUTRA')
      const head=wrapper.get('.paper-head')
      expect(head.find('img').exists()).toBe(true)
      expect(head.find('h2').exists()).toBe(false)
      expect(head.get('p').text()).toBe('Fourniture de produits, matériels et\néquipements de nettoyage et d’hygiène')
      expect(head.get('p').classes()).toContain('multiline')
      const toggle=wrapper.findAll('label').find(l=>l.text().includes('Afficher aussi le nom de l’entité'))!.get('input')
      expect((toggle.element as HTMLInputElement).checked).toBe(false)
      await toggle.setValue(true)
      expect(head.get('h2').text()).toBe('LE SUTRA')
      await toggle.setValue(false)
      expect(head.find('h2').exists()).toBe(false)
    } finally { wrapper.unmount(); vi.unstubAllEnvs(); vi.unstubAllGlobals() }
  })
})
