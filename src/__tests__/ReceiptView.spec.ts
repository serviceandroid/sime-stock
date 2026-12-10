import {mount,flushPromises} from '@vue/test-utils'
import {describe,it,expect,vi} from 'vitest'
import {defaultBrand} from '../lib/documentBrand'
import ReceiptView from '../components/admin/ReceiptView.vue'
const {listEntities,issueReceipt,listReceipts,readReceipt,cancelReceipt}=vi.hoisted(()=>({listEntities:vi.fn(),issueReceipt:vi.fn(),listReceipts:vi.fn(),readReceipt:vi.fn(),cancelReceipt:vi.fn()}))
vi.mock('../lib/adminEntities',async()=>({listEntities,readLogo:vi.fn(),validateEntity:vi.fn()}))
vi.mock('../lib/receiptRemote',()=>({issueReceipt,listReceipts,readReceipt,cancelReceipt}))
describe('Interface des reçus',()=>{
 it('préremplit l’identité, émet une fois et bloque la modification après émission',async()=>{
  const brand=defaultBrand('SIME');brand.footer[0]!.lines[0]!.text='Contact validé'
  const entity={id:'e1',code:'SIME',name:'SIME',activity:'',header_text:'Adresse',footer_text:'',accent_color:brand.accent,logo_data:null,is_active:true,document_brand:brand}
  listEntities.mockResolvedValue([entity])
  issueReceipt.mockImplementation(async(e,b,d)=>({id:'r1',entity_code:e.code,reference:d.reference,amount:d.amount,customer:d.customer,document_date:d.date,status:'Émis',cancellation_reason:null,snapshot:{entity:e,brand:b,draft:JSON.parse(JSON.stringify(d))}}))
  cancelReceipt.mockResolvedValue(undefined)
  vi.spyOn(window,'confirm').mockReturnValue(true)
  const wrapper=mount(ReceiptView)
  try{
    await flushPromises()
    expect(wrapper.get('.paper').text()).toContain('Contact validé')
    const field=(name:string)=>wrapper.findAll('label').find(l=>l.text().startsWith(name))!
    await field('Reçu de / client').get('input').setValue('Client fictif')
    await field('Motif du paiement').get('textarea').setValue('Acompte')
    await field('Montant reçu').get('input').setValue(25000)
    await field('Reçu par').get('input').setValue('Responsable')
    await wrapper.findAll('button').find(b=>b.text().includes('Confirmer le paiement'))!.trigger('click')
    await vi.waitFor(()=>expect(issueReceipt).toHaveBeenCalledTimes(1),{timeout:10000})
    await flushPromises()
    expect(wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    expect(wrapper.get('.badge').text()).toContain('PAIEMENT REÇU')
    await field('Motif d’annulation').get('input').setValue('Saisie de test')
    await wrapper.findAll('button').find(b=>b.text()==='Annuler le reçu')!.trigger('click')
    await flushPromises()
    expect(cancelReceipt).toHaveBeenCalledWith('r1','Saisie de test')
    expect(wrapper.get('.badge').text()).toContain('ANNULÉ')
    expect(wrapper.findAll('button').find(b=>b.text()==='Télécharger PDF')!.attributes('disabled')).toBeDefined()
  }finally{wrapper.unmount();vi.restoreAllMocks()}
 })
})
