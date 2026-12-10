import {describe,it,expect,vi} from 'vitest'
import {validateCount,decodeProof,cashSheetStatus,cashSheetFields,type CashSheet} from '../lib/cashProof'
import {createCashSheetPdf} from '../lib/exportProforma'
import {createCashSheetWord} from '../lib/exportProformaWord'
import {defaultBrand} from '../lib/documentBrand'
import {strFromU8,unzipSync} from 'fflate'
import {recordCashCount} from '../lib/cashProofRemote'
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{rpc}}))
const sheet:CashSheet={source:'SIME · Principale',destination:'LE SUTRA · Principale',move:{id:'m1',reference:'CA-EXEMPLE-001',kind:'loan',source_id:'a',destination_id:'b',amount:150000,movement_date:'2026-12-10',reason:'Prêt inter-entités',sender:'Émetteur test',receiver:'Réceptionnaire test',evidence:'Pièce signée',parent_id:null,status:'posted',requires_second_approval:false,created_by:'owner',created_at:'2026-12-10T12:00:00Z',decided_by:'owner',decided_at:'2026-12-10T12:01:00Z',confirmation:'Remise confirmée'}}
describe('Preuves et rapprochements',()=>{
 it('exige une explication de l’écart sans créer de mouvement',()=>{
  expect(()=>validateCount(5000,4900,'A','')).toThrow('écart')
  expect(()=>validateCount(5000,4900,'A','Billet manquant')).not.toThrow()
  expect(()=>validateCount(5000,-100,'A','Test')).toThrow()
  expect(()=>validateCount(5000,5000,'A','')).not.toThrow()
 })
 it('transmet le solde de référence et le montant compté au RPC de constat',async()=>{
  rpc.mockResolvedValue({error:null})
  await recordCashCount('a',5000,4900,'A','Écart vérifié')
  expect(rpc).toHaveBeenLastCalledWith('admin_cash_record_count',{p_account:'a',p_expected:5000,p_counted:4900,p_counted_by:'A',p_observation:'Écart vérifié'})
 })
 it('refuse les pièces binaires malformées',()=>{
  expect(()=>decodeProof('javascript:alert(1)','application/pdf')).toThrow()
  expect(decodeProof('\\x255044462d','application/pdf').size).toBe(5)
 })
 it('ne présente pas un mouvement en attente ou refusé comme confirmé',()=>{
  expect(cashSheetStatus({...sheet,move:{...sheet.move,status:'pending'}})).toContain('EN ATTENTE')
  expect(cashSheetStatus({...sheet,move:{...sheet.move,status:'rejected'}})).toContain('REFUSÉ')
 })
 it('rattache la fiche de remboursement à la sortie initiale',()=>{
  expect(cashSheetFields({...sheet,originReference:'CA-ORIGINE',move:{...sheet.move,kind:'refund',parent_id:'m0'}})).toContainEqual(['Sortie initiale','CA-ORIGINE'])
 })
 it.each(['SIME','SUTRA','JEFFERSON','DOLCE_VITA'])('exporte une fiche %s PDF/Word avec les deux parties et sans faux reçu',code=>{
  const brand=defaultBrand(code),entity={code,name:code,activity:'',header_text:'',footer_text:'',accent_color:brand.accent,logo_data:null,is_active:true}
  expect(createCashSheetPdf(entity,sheet,brand).getNumberOfPages()).toBeGreaterThanOrEqual(1)
  const files=unzipSync(createCashSheetWord(entity,sheet,brand))
  const xml=strFromU8(files['word/document.xml']!)
  expect(xml).toContain('Fiche de sortie de caisse');expect(xml).toContain('Signature de l’émetteur');expect(xml).toContain('Signature du réceptionnaire');expect(xml).toContain('LE SUTRA');expect(xml).not.toContain('NET À PAYER')
  expect(strFromU8(files['word/header1.xml']!)).toContain('MOUVEMENT CONFIRMÉ')
 })
})
