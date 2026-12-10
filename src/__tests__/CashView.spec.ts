import {describe,it,expect,vi} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import CashView from '../components/admin/CashView.vue'
const {listEntities,cashAccounts,addCashAccount,changeCashThreshold,cashJournal,cashDebts,submitCash,decideCash,cashRelated}=vi.hoisted(()=>({listEntities:vi.fn(),cashAccounts:vi.fn(),addCashAccount:vi.fn(),changeCashThreshold:vi.fn(),cashJournal:vi.fn(),cashDebts:vi.fn(),submitCash:vi.fn(),decideCash:vi.fn(),cashRelated:vi.fn()}))
vi.mock('../lib/adminEntities',()=>({listEntities}))
vi.mock('../lib/cashRemote',()=>({cashAccounts,addCashAccount,changeCashThreshold,cashJournal,cashDebts,submitCash,decideCash,cashRelated}))
vi.mock('../lib/cashProofRemote',()=>({listCashProofs:vi.fn(),addCashProof:vi.fn(),downloadCashProof:vi.fn(),currentCashMove:vi.fn(),listCashCounts:vi.fn(),recordCashCount:vi.fn()}))
describe('Interface de caisse',()=>{
 it('affiche la sortie initiale et préremplit le remboursement lié sans perdre son historique',async()=>{
  listEntities.mockResolvedValue([{code:'SIME',name:'SIME',is_active:true},{code:'SUTRA',name:'LE SUTRA',is_active:true}])
  cashAccounts.mockResolvedValue([{id:'c1',entity_code:'SIME',name:'Principale',balance:350000,total_in:500000,total_out:150000},{id:'c2',entity_code:'SUTRA',name:'Principale',balance:150000,total_in:150000,total_out:0}])
  const origin={id:'m1',reference:'CA-EXEMPLE-001',kind:'loan',source_id:'c1',destination_id:'c2',amount:150000,movement_date:'2026-12-10',reason:'Prêt',sender:'A',receiver:'B',evidence:'Bordereau signé',status:'posted',created_by:'owner',created_at:'2026-12-10T12:00:00Z'}
  cashJournal.mockResolvedValue({items:[origin],total:1})
  cashDebts.mockResolvedValue({items:[{...origin,repaid:50000,remaining:100000}],total:1})
  cashRelated.mockResolvedValue({origin:{...origin,repaid:50000,remaining:100000},refunds:[{id:'m2',reference:'CA-EXEMPLE-002',amount:50000,status:'posted',movement_date:'2026-12-10'}]})
  submitCash.mockResolvedValue('m3')
  const wrapper=mount(CashView)
  try{
   await flushPromises()
   await wrapper.findAll('button').find(b=>b.text()==='Détails')!.trigger('click')
   await flushPromises()
   expect(wrapper.text()).toContain('CA-EXEMPLE-002')
   expect(wrapper.text()).toContain('Non restitué')
   await wrapper.findAll('button').find(b=>b.text()==='Enregistrer un remboursement')!.trigger('click')
   const field=(s:string)=>wrapper.findAll('label').find(l=>l.text().startsWith(s))!
   expect(field('Sortie d’origine').get('input').element.value).toBe('CA-EXEMPLE-001')
   expect(field('Caisse débitée').get('select').element.value).toBe('c2')
   expect(field('Caisse créditée').get('select').element.value).toBe('c1')
   await field('Montant').get('input').setValue('50000')
   await field('Émetteur').get('input').setValue('B')
   await field('Bénéficiaire').get('input').setValue('A')
   await field('Justificatif').get('textarea').setValue('Reçu 2')
   await wrapper.get('form').trigger('submit')
   await flushPromises()
   expect(submitCash).toHaveBeenCalledWith(expect.objectContaining({kind:'refund',parent:'m1',amount:50000}))
   expect(wrapper.text()).toContain('CA-EXEMPLE-001')
  }finally{wrapper.unmount()}
 })
})
