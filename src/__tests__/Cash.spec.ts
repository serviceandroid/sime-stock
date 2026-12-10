import {describe,it,expect,vi} from 'vitest'
import {newCashDraft,validateCash} from '../lib/cash'
import {submitCash,decideCash} from '../lib/cashRemote'
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{rpc}}))
const draft=()=>({...newCashDraft(),amount:50000,reason:'Fournitures',sender:'Émetteur',receiver:'Bénéficiaire',evidence:'Reçu signé R-1',source:'c1',destination:'c2'})
describe('Journal de caisse',()=>{
 it('refuse un montant nul, négatif ou fractionnaire',()=>{
  for(const amount of [0,-10,10.5,Infinity])expect(()=>validateCash({...draft(),amount})).toThrow()
 })
 it('exige une preuve écrite, un motif et les deux parties',()=>{
  for(const field of ['sender','receiver','reason','evidence'])expect(()=>validateCash({...draft(),[field]:''})).toThrow()
 })
 it('refuse les transferts vers la même caisse',()=>{
  expect(()=>validateCash({...draft(),kind:'transfer',destination:'c1'})).toThrow()
 })
 it('exige un lien vers la sortie initiale pour le remboursement',()=>{
  expect(()=>validateCash({...draft(),kind:'refund'})).toThrow()
 })
 it('soumet un prêt avec les deux caisses dans un seul RPC',async()=>{
  rpc.mockResolvedValue({data:'m1',error:null})
  await submitCash({...draft(),kind:'loan'})
  expect(rpc).toHaveBeenLastCalledWith('admin_cash_submit',expect.objectContaining({p_kind:'loan',p_source:'c1',p_destination:'c2',p_amount:50000,p_parent:null}))
 })
 it('laisse le serveur déterminer les caisses du remboursement lié',async()=>{
  rpc.mockResolvedValue({data:'m2',error:null})
  await submitCash({...draft(),kind:'refund',parent:'m1'})
  expect(rpc).toHaveBeenLastCalledWith('admin_cash_submit',expect.objectContaining({p_kind:'refund',p_source:null,p_destination:null,p_parent:'m1'}))
 })
 it('exige la confirmation et transmet la décision au serveur',async()=>{
  await expect(decideCash('m1',true,'')).rejects.toThrow()
  rpc.mockResolvedValue({error:null})
  await decideCash('m1',true,'Remise confirmée')
  expect(rpc).toHaveBeenLastCalledWith('admin_cash_decide',{p_id:'m1',p_accept:true,p_confirmation:'Remise confirmée'})
 })
 it('propage un refus serveur sans prétendre que les fonds sont confirmés',async()=>{
  rpc.mockResolvedValue({error:{message:'Solde insuffisant'}})
  await expect(decideCash('m1',true,'Remise confirmée')).rejects.toThrow('Solde insuffisant')
 })
})
