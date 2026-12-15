import {describe,it,expect,vi} from 'vitest'
import {newDelivery,validateDelivery} from '../lib/delivery'
import {createDeliveryPdf} from '../lib/exportProforma'
import {createDeliveryWord} from '../lib/exportProformaWord'
import {defaultBrand} from '../lib/documentBrand'
import {strFromU8,unzipSync} from 'fflate'
import {issueDelivery,updateDeliveryStatus} from '../lib/deliveryRemote'
const {from}=vi.hoisted(()=>({from:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{from}}))
const entity={code:'SIME',name:'SIME',activity:'',header_text:'Adresse',footer_text:'Contact',accent_color:'#075581',logo_data:null,is_active:true}
const draft=()=>({...newDelivery('SIME'),customer:'Client fictif',deliveredBy:'Livreur',receivedBy:'Réceptionnaire',address:'Lieu de livraison',orderReference:'PF-123',lines:[{description:'Balai',unit:'pièce',quantity:12}]})
describe('Bordereaux de livraison',()=>{
 it('valide la quantité, le client et le livreur',()=>{
   expect(()=>validateDelivery({...draft(),lines:[{description:'Balai',unit:'pièce',quantity:0}]})).toThrow()
   expect(()=>validateDelivery({...draft(),deliveredBy:''})).toThrow()
   expect(()=>validateDelivery(draft())).not.toThrow()
 })
 it.each(['SIME','SUTRA','JEFFERSON','DOLCE_VITA'])('exporte sans prix et avec signatures (%s)',code=>{
   const brand=defaultBrand(code),e={...entity,code,name:code,accent_color:brand.accent}
   // Reproduit le cas CI : une référence hexadécimale peut contenir FCFA sans être un prix.
   const d={...draft(),reference:'BL-SIME-20261215-E07BFCFA836E'}
   expect(createDeliveryPdf(e,d,false,brand,'Émis').getNumberOfPages()).toBe(1)
   const files=unzipSync(createDeliveryWord(e,d,false,brand,'Émis'))
   const doc=strFromU8(files['word/document.xml']!)
   expect(doc).toContain('Balai');expect(doc).toContain('Remis par');expect(doc).toContain('Reçu par');expect(doc).toContain('PF-123')
   expect(doc).toContain(d.reference)
   // Seule la référence exacte est ignorée ; tout montant ou libellé tarifaire reste interdit.
   expect(doc.replace(d.reference,'')).not.toContain('FCFA')
   expect(doc).not.toContain('Prix unitaire');expect(doc).not.toContain('NET À PAYER')
   expect(strFromU8(files['word/header1.xml']!)).toContain('BORDEREAU ÉMIS')
 })
 it('conserve une dernière ligne avec les signatures sur un document multipage',()=>{
   const d=draft();d.lines=Array.from({length:70},(_,i)=>({description:'Article '+i,unit:'pièce',quantity:i+1}))
   expect(createDeliveryPdf(entity,d,false,defaultBrand('SIME'),'Émis').getNumberOfPages()).toBeGreaterThan(1)
 })
 it('enregistre un instantané sans mouvement de stock',async()=>{
   const insert=vi.fn().mockReturnValue({select:vi.fn().mockReturnValue({single:vi.fn().mockResolvedValue({data:{id:'bl1'},error:null})})})
   from.mockReset();from.mockReturnValue({insert})
   const d=draft();await issueDelivery(entity,defaultBrand('SIME'),d)
   expect(from).toHaveBeenCalledExactlyOnceWith('admin_deliveries')
   expect(insert).toHaveBeenCalledWith(expect.objectContaining({reference:d.reference,snapshot:expect.objectContaining({draft:d})}))
 })
 it('confirme la remise et protège les transitions concurrentes',async()=>{
   const item={id:'bl1',entity_code:'SIME',reference:'BL-1',customer:'Client',document_date:'2026-12-10',status:'Émis' as const,cancellation_reason:null}
   const q={update:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),select:vi.fn().mockReturnThis(),maybeSingle:vi.fn().mockResolvedValue({data:{...item,status:'Livré'},error:null})}
   from.mockReturnValue(q)
   await updateDeliveryStatus(item,'Livré')
   expect(q.update).toHaveBeenCalledWith({status:'Livré'});expect(q.eq).toHaveBeenCalledWith('status','Émis')
   await expect(updateDeliveryStatus(item,'Annulé','')).rejects.toThrow('Motif')
   await expect(updateDeliveryStatus({...item,status:'Annulé'},'Livré')).rejects.toThrow('Transition')
 })
})
