import {mount,flushPromises} from '@vue/test-utils'
import {describe,it,expect,vi} from 'vitest'
import {defaultBrand} from '../lib/documentBrand'
import DeliveryView from '../components/admin/DeliveryView.vue'
const {listEntities,issueDelivery,listDeliveries,readDelivery,updateDeliveryStatus}=vi.hoisted(()=>({listEntities:vi.fn(),issueDelivery:vi.fn(),listDeliveries:vi.fn(),readDelivery:vi.fn(),updateDeliveryStatus:vi.fn()}))
vi.mock('../lib/adminEntities',()=>({listEntities,readLogo:vi.fn(),validateEntity:vi.fn()}))
vi.mock('../lib/deliveryRemote',()=>({issueDelivery,listDeliveries,readDelivery,updateDeliveryStatus}))
vi.mock('../lib/proformaCatalogue',()=>({searchArticles:vi.fn(),catalogueLine:vi.fn()}))
describe('Interface des livraisons',()=>{
 it('préremplit l’identité et confirme la livraison après émission',async()=>{
  const brand=defaultBrand('SIME');brand.footer[0]!.lines[0]!.text='Contact validé'
  const entity={id:'e1',code:'SIME',name:'SIME',activity:'',header_text:'Adresse',footer_text:'',accent_color:brand.accent,logo_data:null,is_active:true,document_brand:brand}
  listEntities.mockResolvedValue([entity])
  issueDelivery.mockImplementation(async(e,b,d)=>({id:'bl1',entity_code:e.code,reference:d.reference,customer:d.customer,document_date:d.date,status:'Émis',cancellation_reason:null,snapshot:{entity:e,brand:b,draft:JSON.parse(JSON.stringify(d))}}))
  updateDeliveryStatus.mockImplementation(async(r,status)=>({...r,status}))
  vi.spyOn(window,'confirm').mockReturnValue(true)
  const wrapper=mount(DeliveryView)
  try{
    await flushPromises()
    expect(wrapper.get('.paper').text()).toContain('Contact validé')
    const field=(name:string)=>wrapper.findAll('label').find(l=>l.text().startsWith(name))!
    await field('Destinataire').get('input').setValue('Client fictif')
    await field('Remis par').get('input').setValue('Livreur')
    await field('Désignation').get('textarea').setValue('Balai')
    await wrapper.findAll('button').find(b=>b.text()==='Émettre et enregistrer')!.trigger('click')
    await vi.waitFor(()=>expect(issueDelivery).toHaveBeenCalledTimes(1),{timeout:10000})
    await flushPromises()
    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    await wrapper.findAll('button').find(b=>b.text()==='Confirmer la livraison')!.trigger('click')
    await flushPromises()
    expect(updateDeliveryStatus).toHaveBeenCalledWith(expect.objectContaining({id:'bl1'}),'Livré','')
    expect(wrapper.get('.badge').text()).toContain('LIVRAISON CONFIRMÉE')
  }finally{wrapper.unmount();vi.restoreAllMocks()}
 })
})
