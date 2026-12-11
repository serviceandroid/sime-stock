import {flushPromises,mount} from '@vue/test-utils'
import {describe,expect,it,vi} from 'vitest'
import {defaultBrand} from '../lib/documentBrand'
import ProformaView from '../components/admin/ProformaView.vue'
const {from}=vi.hoisted(()=>({from:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{from}}))
describe('Identité permanente',()=>{
  it('préremplit les coordonnées en mode réel et ne les modifie que sur demande explicite',async()=>{
    vi.stubEnv('VITE_ADMIN_DEMO','false')
    vi.spyOn(window,'confirm').mockReturnValue(true)
    const brand=defaultBrand('SIME')
    brand.footer[0]!.lines[0]!.text='+228 00 00 00 00'
    const logo='data:image/png;base64,AAAA'
    const entity={id:'test',code:'SIME',name:'SIME',activity:'',header_text:'Adresse initiale',footer_text:'Pied initial',accent_color:brand.accent,logo_data:logo,is_active:true,document_brand:brand}
    const update=vi.fn().mockReturnValue({eq:vi.fn().mockReturnValue({select:vi.fn().mockReturnValue({maybeSingle:vi.fn().mockResolvedValue({data:{code:'SIME'},error:null})})})})
    from.mockImplementation((table:string)=>table==='admin_entities'?{
      select:vi.fn().mockReturnValue({order:vi.fn().mockResolvedValue({data:[entity],error:null})}),update
    }:{select:vi.fn().mockReturnValue({order:vi.fn().mockReturnValue({order:vi.fn().mockReturnValue({range:vi.fn().mockResolvedValue({data:[],count:0,error:null})})})})})
    const wrapper=mount(ProformaView,{props:{canEditIdentity:true}})
    try {
      await flushPromises()
      expect(wrapper.get('.paper-head img').attributes('src')).toBe(logo)
      expect(wrapper.get('.paper-head').text()).toContain('Adresse initiale')
      expect(wrapper.get('.contact-line').text()).toContain('+228')
      const head=wrapper.findAll('textarea').find(x=>x.attributes('placeholder')?.startsWith('Adresse'))!
      await head.setValue('Nouvelle adresse')
      expect(update).not.toHaveBeenCalled()
      await wrapper.findAll('button').find(b=>b.text().includes('Enregistrer comme identité par défaut'))!.trigger('click')
      await flushPromises()
      expect(update).toHaveBeenCalledWith(expect.objectContaining({header_text:'Nouvelle adresse',logo_data:logo,document_brand:expect.objectContaining({footer:brand.footer})}))
      await wrapper.findAll('button').find(b=>b.text().includes('Nouvelle pro forma'))!.trigger('click')
      expect(wrapper.get('.paper-head').text()).toContain('Nouvelle adresse')
      await wrapper.setProps({canEditIdentity:false})
      expect(wrapper.findAll('button').some(b=>b.text().includes('Enregistrer comme identité par défaut'))).toBe(false)
      await head.setValue('Adresse ponctuelle')
      expect(wrapper.get('.paper-head').text()).toContain('Adresse ponctuelle')
      expect(update).toHaveBeenCalledTimes(1)
    } finally {wrapper.unmount();vi.restoreAllMocks();vi.unstubAllEnvs();from.mockReset()}
  })
})
