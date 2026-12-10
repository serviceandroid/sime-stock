import {describe,it,expect,vi} from 'vitest'
import {newReceipt,amountInWords,validateReceipt} from '../lib/receipt'
import {createReceiptPdf} from '../lib/exportProforma'
import {createReceiptWord} from '../lib/exportProformaWord'
import {defaultBrand} from '../lib/documentBrand'
import {strFromU8,unzipSync} from 'fflate'
import {issueReceipt,cancelReceipt} from '../lib/receiptRemote'
const {from}=vi.hoisted(()=>({from:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{from}}))
const entity={code:'SIME',name:'SIME',activity:'',header_text:'Adresse',footer_text:'Contact',accent_color:'#075581',logo_data:null,is_active:true}
const draft=()=>({...newReceipt('SIME'),customer:'Client fictif',reason:'Acompte de nettoyage',amount:18900,receivedBy:'Réceptionnaire fictif',paymentReference:'VIR-123'})
describe('Reçus administratifs',()=>{
 it.each([[1,'Un franc CFA'],[71,'Soixante et onze francs CFA'],[80,'Quatre-vingts francs CFA'],[80000,'Quatre-vingt mille francs CFA'],[200000,'Deux cent mille francs CFA'],[2000000,'Deux millions de francs CFA'],[18900,'Dix-huit mille neuf cents francs CFA']])('convertit %i en lettres',(n,text)=>expect(amountInWords(n)).toBe(text))
 it('refuse les paiements incomplets ou les montants incohérents',()=>{
   expect(()=>validateReceipt({...draft(),amount:0})).toThrow()
   expect(()=>validateReceipt({...draft(),amount:2.5})).toThrow()
   expect(()=>validateReceipt({...draft(),receivedBy:''})).toThrow()
 })
 it.each(['SIME','SUTRA','JEFFERSON','DOLCE_VITA'])('exporte PDF et Word avec une identité %s',(code)=>{
   const brand=defaultBrand(code);brand.footer[0]!.lines[0]!.text='Contact fictif'
   const e={...entity,code,name:code,accent_color:brand.accent}
   const pdf=createReceiptPdf(e,draft(),false,brand,true)
   expect(pdf.getNumberOfPages()).toBe(1)
   const files=unzipSync(createReceiptWord(e,draft(),false,brand,true))
   const doc=strFromU8(files['word/document.xml']!)
   expect(doc).toContain('18 900 FCFA');expect(doc).toContain('Acompte de nettoyage');expect(doc).not.toContain('NET À PAYER')
   expect(strFromU8(files['word/header1.xml']!)).toContain('PAIEMENT REÇU')
   expect(strFromU8(files['word/footer1.xml']!)).toContain('Contact fictif')
 })
 it('enregistre un reçu sans toucher au stock ni à la caisse',async()=>{
   const insert=vi.fn().mockReturnValue({select:vi.fn().mockReturnValue({single:vi.fn().mockResolvedValue({data:{id:'r1'},error:null})})})
   from.mockReset();from.mockReturnValue({insert})
   const d=draft();await issueReceipt(entity,defaultBrand('SIME'),d)
   expect(from).toHaveBeenCalledWith('admin_receipts');expect(from).toHaveBeenCalledTimes(1)
   expect(insert).toHaveBeenCalledWith(expect.objectContaining({amount:18900,reference:d.reference,snapshot:expect.objectContaining({draft:d})}))
 })
 it('annule avec motif et sans suppression',async()=>{
   const q={update:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),select:vi.fn().mockReturnThis(),maybeSingle:vi.fn().mockResolvedValue({data:{id:'r1'},error:null})}
   from.mockReturnValue(q)
   await expect(cancelReceipt('r1','')).rejects.toThrow('Motif')
   await cancelReceipt('r1','Erreur de saisie')
   expect(q.update).toHaveBeenCalledWith({status:'Annulé',cancellation_reason:'Erreur de saisie'})
   expect(q.eq).toHaveBeenCalledWith('status','Émis')
 })
})
