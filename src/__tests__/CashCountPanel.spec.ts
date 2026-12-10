import {mount,flushPromises} from '@vue/test-utils'
import {describe,it,expect,vi} from 'vitest'
import CashCountPanel from '../components/admin/CashCountPanel.vue'
const {listCashCounts,recordCashCount}=vi.hoisted(()=>({listCashCounts:vi.fn(),recordCashCount:vi.fn()}))
vi.mock('../lib/cashProofRemote',()=>({listCashCounts,recordCashCount}))
describe('Rapprochement physique',()=>{
 it('bloque un écart inexpliqué puis enregistre le constat avec le solde de référence',async()=>{
  listCashCounts.mockResolvedValue({items:[],total:0})
  recordCashCount.mockResolvedValue(undefined)
  vi.spyOn(window,'confirm').mockReturnValue(true)
  const wrapper=mount(CashCountPanel,{props:{accounts:[{id:'a',entity_code:'SIME',name:'Principale',balance:5000,total_in:5000,total_out:0,validation_threshold:null}],label:a=>a.name}})
  try{
   await flushPromises()
   const field=(name:string)=>wrapper.findAll('label').find(l=>l.text().startsWith(name))!
   await field('Montant réel').get('input').setValue('4900')
   await field('Responsable').get('input').setValue('Nestor')
   expect(wrapper.get('button[type=submit]').attributes('disabled')).toBeDefined()
   await field('Observation').get('textarea').setValue('Écart vérifié')
   await wrapper.get('form').trigger('submit')
   await flushPromises()
   expect(recordCashCount).toHaveBeenCalledWith('a',5000,4900,'Nestor','Écart vérifié')
   expect(wrapper.text()).toContain('Aucun solde n’a été modifié')
  }finally{wrapper.unmount();vi.restoreAllMocks()}
 })
})
