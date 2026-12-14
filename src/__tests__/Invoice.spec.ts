import {describe,it,expect,vi} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import {strFromU8,unzipSync} from 'fflate'
import {invoiceReference,validateInvoice,invoiceExportStatus} from '../lib/invoice'
import {newProforma} from '../lib/proforma'
import {defaultBrand} from '../lib/documentBrand'
import {saveSnapshot,loadHistory,persistHistory} from '../lib/proformaHistory'
import {createInvoicePdf} from '../lib/exportProforma'
import {createInvoiceWord} from '../lib/exportProformaWord'
import {saveRemoteDocument,listRemoteHistory,readRemoteDocument} from '../lib/proformaRemote'
import ProformaView from '../components/admin/ProformaView.vue'

const {from}=vi.hoisted(()=>({from:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{from}}))
const entity={code:'SIME',name:'SIME',activity:'',header_text:'Adresse fictive',footer_text:'Exemple',accent_color:'#075581',logo_data:null,is_active:true}
const draft=()=>({...newProforma(),title:'Entretien',customer:'Client fictif',reference:'FAC-TEST-001',purchaseOrder:'BC-2026-045',lines:[{description:'Balai',unit:'unité',quantity:2,unitPrice:1000}]})
const record=()=>saveSnapshot([],entity,defaultBrand('SIME'),draft(),'Émise',null,'invoice')

describe('Factures administratives',()=>{
 it('génère une référence distincte et vérifie le BC facultatif',()=>{
  expect(invoiceReference('SIME','2026-12-13','ABCDEF123456')).toMatch(/^FAC-SIME-/)
  expect(validateInvoice(draft()).total).toBe(2000)
  expect(validateInvoice({...draft(),purchaseOrder:''}).total).toBe(2000)
  expect(()=>validateInvoice({...draft(),purchaseOrder:'X'.repeat(101)})).toThrow('BC invalide')
  expect(()=>validateInvoice({...draft(),purchaseOrder:'BC\n45'})).toThrow('BC invalide')
  expect(()=>validateInvoice({...draft(),reference:''})).toThrow('numéro')
  expect(()=>saveSnapshot([],entity,undefined,draft(),'Acceptée',null,'invoice')).toThrow('Statut')
  expect(invoiceExportStatus('Émise')).toBe('')
  expect(invoiceExportStatus('Annulée')).toBe('ANNULÉE')
 })
 it('conserve les historiques distincts et le même identifiant lors d’une modification du BC',()=>{
  const r=record()
  persistHistory('invoice-test',[r],localStorage,'invoice')
  expect(loadHistory('invoice-test')).toEqual([])
  expect(loadHistory('invoice-test',localStorage,'invoice')).toEqual([r])
  const updated=saveSnapshot([r],entity,r.brand,{...r.draft,purchaseOrder:'BC-46'},'Payée',r.id,'invoice')
  expect(updated.id).toBe(r.id)
  expect(updated.draft.reference).toBe(r.draft.reference)
  expect(updated.draft.purchaseOrder).toBe('BC-46')
  expect(updated.total).toBe(r.total)
  expect(()=>saveSnapshot([r],entity,r.brand,r.draft,'Brouillon',null,'invoice')).toThrow('référence')
  localStorage.clear()
 })
 it('exporte un Word éditable avec le BC immédiatement après le numéro',()=>{
  const files=unzipSync(createInvoiceWord(entity,draft(),'Émise',false,defaultBrand('SIME')))
  const header=strFromU8(files['word/header1.xml']!)
  const doc=strFromU8(files['word/document.xml']!)
  expect(header).toContain('FACTURE')
  expect(header).not.toContain('PRO FORMA')
  expect(header).not.toContain('BROUILLON')
  expect(doc).toContain('N° FACTURE')
  expect(doc).toContain('BC : BC-2026-045')
  expect(doc.indexOf('FAC-TEST-001')).toBeLessThan(doc.indexOf('BC : BC-2026-045'))
  expect(doc).toContain('2 000 FCFA')
  const empty=unzipSync(createInvoiceWord(entity,{...draft(),purchaseOrder:''},'Émise'))
  expect(strFromU8(empty['word/document.xml']!)).not.toContain('BC :')
 })
 it('exporte un PDF multipage avec BC long et article sur la dernière page',()=>{
  const d=draft()
  d.purchaseOrder='BC-'+'A'.repeat(97)
  d.lines=Array.from({length:35},(_,i)=>({...d.lines[0]!,description:'Article '+i,image_data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAYCAIAAABBUIs9AAAAG0lEQVR4nGN0nLiLgRBgIqhiVNGoolFFJCgCALESAbz3SQzHAAAAAElFTkSuQmCC'}))
  const pdf=createInvoicePdf(entity,d,'Émise',false)
  expect(pdf.getNumberOfPages()).toBeGreaterThan(1)
  const pages=(pdf.internal as unknown as {pages:string[][]}).pages
  expect(pages.slice(1).every(p=>/\/I\d+ Do/.test(p.join('\n')))).toBe(true)
  expect(pdf.output('arraybuffer').byteLength).toBeGreaterThan(1000)
 })
 it('enregistre et recherche uniquement dans admin_invoices',async()=>{
  const r=record(),stamp='2026-12-13T12:00:00.000Z'
  const q={insert:vi.fn().mockReturnThis(),update:vi.fn().mockReturnThis(),select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),ilike:vi.fn().mockReturnThis(),range:vi.fn().mockResolvedValue({data:[],count:0,error:null}),maybeSingle:vi.fn().mockResolvedValue({data:{updated_at:stamp},error:null}),single:vi.fn().mockResolvedValue({data:{id:r.id,status:r.status,total:r.total,updated_at:stamp,snapshot:{entity:r.entity,brand:r.brand,draft:r.draft}},error:null})}
  from.mockReset().mockReturnValue(q)
  expect(await saveRemoteDocument(r,null,'invoice')).toBe(stamp)
  expect(await readRemoteDocument(r.id,'invoice')).toEqual({...r,updatedAt:stamp})
  expect(await saveRemoteDocument({...r,draft:{...r.draft,purchaseOrder:'BC-46'}},stamp,'invoice')).toBe(stamp)
  expect(q.update).toHaveBeenCalledWith(expect.objectContaining({snapshot:expect.objectContaining({draft:expect.objectContaining({purchaseOrder:'BC-46'})})}))
  await listRemoteHistory(1,'BC-46','','invoice')
  expect(q.ilike).toHaveBeenCalledWith('search_text','%BC-46%')
  expect(q.select).toHaveBeenCalledWith(expect.stringContaining('purchase_order'),{count:'exact'})
  expect(from.mock.calls.every(([table])=>table==='admin_invoices')).toBe(true)
 })
 it('affiche et modifie le BC après réouverture dans le formulaire',async()=>{
  vi.stubEnv('VITE_ADMIN_DEMO','true')
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:false})))
  vi.spyOn(window,'confirm').mockReturnValue(true)
  localStorage.clear();from.mockClear()
  const wrapper=mount(ProformaView,{props:{historyScope:'invoice-ui',kind:'invoice'}})
  try {
   await flushPromises()
   const label=(text:string)=>wrapper.findAll('label').find(l=>l.text().startsWith(text))!
   await label('Titre de la prestation').get('input').setValue('Entretien')
   await label('Client').get('textarea').setValue('Client fictif')
   await label('Désignation').get('input').setValue('Balai')
   await label('Prix unitaire').get('input').setValue(2000)
   await label('BC (bon de commande)').get('input').setValue('BC-45')
   expect(wrapper.get('.document-type').text()).toContain('FACTURE')
   expect(wrapper.get('.bc-line').text()).toBe('BC : BC-45')
   const click=async(text:string)=>{await wrapper.findAll('button').find(b=>b.text().includes(text))!.trigger('click')}
   await click('Enregistrer dans l’historique')
   await click('Nouvelle facture')
   await click('Historique local')
   await click('Ouvrir')
   const number=label('Numéro de facture').get('input').element.value
   expect(number).toMatch(/^FAC-/)
   expect(label('BC (bon de commande)').get('input').element.value).toBe('BC-45')
   await label('BC (bon de commande)').get('input').setValue('BC-46')
   await label('Statut administratif').get('select').setValue('Émise')
   await click('Enregistrer les modifications')
   const rows=loadHistory('invoice-ui',localStorage,'invoice')
   expect(rows).toHaveLength(1)
   expect(rows[0]!.draft).toMatchObject({reference:number,purchaseOrder:'BC-46'})
   expect(rows[0]!.status).toBe('Émise')
   expect(from).not.toHaveBeenCalled()
  } finally {wrapper.unmount();vi.restoreAllMocks();vi.unstubAllEnvs();vi.unstubAllGlobals();localStorage.clear()}
 })
})
