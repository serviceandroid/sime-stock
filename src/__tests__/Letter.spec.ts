import {describe,it,expect,vi} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import {unzipSync,strFromU8} from 'fflate'
import {defaultBrand} from '../lib/documentBrand'
import {newLetter,validateLetter,letterDate} from '../lib/letter'
import {createLetterPdf} from '../lib/exportLetter'
import {createLetterWord} from '../lib/exportProformaWord'
import {sogemefAccount} from '../lib/documentFooter'
import LetterView from '../components/admin/LetterView.vue'
const entity={id:'e1',code:'SIME',name:'SIME',activity:'',header_text:'Adresse fictive',footer_text:'',accent_color:'#075581',logo_data:null,is_active:true,document_brand:defaultBrand('SIME')}
const {from}=vi.hoisted(()=>({from:vi.fn()}))
vi.mock('../lib/supabase',()=>({supabase:{from}}))
const letter=()=>({...newLetter(),date:'2026-12-15',recipient:'Monsieur le Directeur Général',subject:'Transmission de documents',body:'Nous vous transmettons les documents.\n\nVeuillez en accuser réception.',signer:'Le Chargé Administratif et RH'})
describe('Courrier rapide',()=>{
 it('préremplit la date et une référence modifiable, vérifie les champs',()=>{
  expect(newLetter('JEFFERSON').reference).toMatch(/^CR-RJ-/)
  expect(letterDate(letter())).toBe('Lomé, le 15 décembre 2026')
  expect(()=>validateLetter({...letter(),body:''})).toThrow('Renseignez')
  expect(()=>validateLetter({...letter(),date:'2026-02-30'})).toThrow('Date')
  expect(validateLetter({...letter(),reference:'COURRIER-001'}).reference).toBe('COURRIER-001')
 })
 it('exporte une lettre sur papier à en-tête et un long courrier sur plusieurs pages',()=>{
  expect(createLetterPdf(entity,letter(),entity.document_brand).getNumberOfPages()).toBe(1)
  expect(createLetterPdf(entity,{...letter(),body:('Un paragraphe de courrier pour les essais de pagination. '.repeat(25)+'\n\n').repeat(6)},entity.document_brand).getNumberOfPages()).toBeGreaterThan(1)
 })
 it('exporte un DOCX éditable, aligné à gauche, avec son pied de page et sans tableau tarifé',()=>{
  const f=unzipSync(createLetterWord(entity,letter(),entity.document_brand))
  const doc=strFromU8(f['word/document.xml']!)
  expect(doc).toContain('Objet : Transmission de documents')
  expect(doc).toContain('Le Chargé Administratif et RH')
  expect(doc).toContain('w:val="left"')
  expect(doc).toContain('w:val="right"')
  expect(doc).not.toContain('w:val="both"')
  expect(doc).not.toContain('NET À PAYER')
  expect(strFromU8(f['word/footer1.xml']!)).toContain(sogemefAccount)
  expect(strFromU8(f['word/header1.xml']!)).not.toContain('PRO FORMA')
  expect(strFromU8(f['word/header1.xml']!)).not.toContain('BROUILLON')
 })
 it('rédige et prévisualise sans écrire en base',async()=>{
  const query={select:vi.fn().mockReturnThis(),order:vi.fn().mockResolvedValue({data:[entity],error:null})}
  from.mockReset().mockReturnValue(query)
  vi.stubEnv('VITE_ADMIN_DEMO','false')
  const wrapper=mount(LetterView)
  try{
   await flushPromises()
   const field=(label:string)=>wrapper.findAll('label').find(l=>l.text().startsWith(label))!
   await field('Destinataire').get('textarea').setValue('Client fictif')
   await field('Objet').get('input').setValue('Objet test')
   await field('Corps du courrier').get('textarea').setValue('Texte du courrier')
   await field('Référence').get('input').setValue('CR-001')
   expect(wrapper.get('.letter-body').text()).toContain('CR-001')
   expect(wrapper.get('.document-footer').text()).toContain(sogemefAccount)
   expect(wrapper.get('button[type=submit]').attributes('disabled')).toBeUndefined()
   expect(from).toHaveBeenCalledTimes(1)
   expect(from).toHaveBeenCalledWith('admin_entities')
  }finally{wrapper.unmount();vi.unstubAllEnvs()}
 })
})
