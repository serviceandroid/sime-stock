import {describe,expect,it,vi} from 'vitest'
import {jsPDF} from 'jspdf'
import {unzipSync,strFromU8} from 'fflate'
import {defaultBrand,type DocumentBrand} from '../lib/documentBrand'
import {footerGroups,footerColumns,layoutFooter,sogemefAccount,footerSeparatorColor} from '../lib/documentFooter'
import {preparePdfFooter,registerDocumentFonts,createInvoicePdf,paintPdfFooter} from '../lib/exportProforma'
import {createInvoiceWord} from '../lib/exportProformaWord'
import {newProforma} from '../lib/proforma'
const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAYCAIAAABBUIs9AAAAG0lEQVR4nGN0nLiLgRBgIqhiVNGoolFFJCgCALESAbz3SQzHAAAAAElFTkSuQmCC'
function fixture():DocumentBrand{
 return {...defaultBrand('SIME'),footer:[
  {title:'CONTACTS',lines:[{icon:'phone',text:'+228 22 61 84 55 · 93 67 67 59 · 91 21 57 64'},{icon:'mail',text:'contact@sime-tg.com'},{icon:'pin',text:'Hédzranawoé ; Bd du Haho ; 07 BP 7163 Lomé'}]},
  {title:'RÉFÉRENCES',lines:[{icon:'id',text:'TG-LOM 2018 B 680 · NIF : 1001199079'},{icon:'bank',text:'BOA : TG167 01001 001075880006 87'},{icon:'bank',text:'Banque Atlantique : TG138 01003 0412813D0007 89'}]}
 ],partnerLogo:logo,partnerCaption:'www.putzi-sylt.de\nSociété partenaire allemande'}
}
const entity={code:'SIME',name:'SIME',activity:'',header_text:'',footer_text:'',logo_data:null,accent_color:'#075581',is_active:true}
const draft={...newProforma(),reference:'FAC-TEST',title:'Entretien',customer:'Client fictif',lines:[{description:'Service',unit:'forfait',quantity:1,unitPrice:5000}]}
describe('Pieds de page proportionnels et SOGEMEF',()=>{
 it.each(['SIME','SUTRA','JEFFERSON','DOLCE_VITA'])('ajoute le compte une seule fois pour %s et ne modifie pas la source',code=>{
  const brand=defaultBrand(code)
  const original=JSON.stringify(brand)
  const result=footerGroups(code,brand)
  const entries=result.flatMap(g=>g.lines)
  expect(entries.filter(l=>l.text===sogemefAccount)).toHaveLength(1)
  expect(JSON.stringify(brand)).toBe(original)
  expect(footerGroups(code,{...brand,footer:result}).flatMap(g=>g.lines).filter(l=>l.text===sogemefAccount)).toHaveLength(1)
 })
 it('préserve les coordonnées longues sans couper ni imposer des colonnes identiques',()=>{
  const b=fixture(),doc=new jsPDF();registerDocumentFonts(doc)
  const plan=preparePdfFooter(doc,entity,b)
  expect(plan.layout.bands).toHaveLength(1)
  const band=plan.layout.bands[0]!
  expect(band.columns).toHaveLength(3)
  expect(band.columns.reduce((n,c)=>n+c.width,0)).toBeCloseTo(180)
  expect(band.columns[2]!.width).toBeLessThan(band.columns[1]!.width)
  doc.setFont('BrandSans','normal');doc.setFontSize(plan.layout.size)
  for(const {column,width} of band.columns)for(const line of column.lines)expect(doc.getTextWidth(line.text)+6).toBeLessThanOrEqual(width)
  expect(band.columns[1]!.column.lines.map(l=>l.text)).toContain(sogemefAccount)
  const color=vi.spyOn(doc,'setDrawColor'),weight=vi.spyOn(doc,'setLineWidth'),dash=vi.spyOn(doc,'setLineDashPattern')
  paintPdfFooter(doc,entity,b,plan,250)
  expect(color).toHaveBeenCalledWith(footerSeparatorColor)
  expect(weight).toHaveBeenCalledWith(.35)
  expect(dash).toHaveBeenCalledWith([],0)
  expect(createInvoicePdf(entity,draft,'Émise',false,b).getNumberOfPages()).toBe(1)
 })
 it('refuse les lignes impossibles au lieu de masquer des caractères',()=>{
  expect(()=>layoutFooter([{title:'TEST',lines:[{icon:'bank',text:'x'.repeat(500)}],caption:[]}],t=>t.length)).toThrow('trop longue')
 })
 it('Word conserve le numéro entier dans un seul paragraphe et une cellule dimensionnée',()=>{
  const files=unzipSync(createInvoiceWord(entity,draft,'Émise',false,fixture()))
  const xml=strFromU8(files['word/footer1.xml']!)
  expect(xml).toContain(sogemefAccount)
  expect(xml).toContain('Banque Atlantique : TG138 01003 0412813D0007 89')
  expect(xml).toContain('<w:noWrap/>')
  expect(xml).toContain('<w:right w:val="single" w:sz="8" w:color="728596"/>')
  expect(new DOMParser().parseFromString(xml,'application/xml').querySelector('parsererror')).toBeNull()
  expect(footerColumns('OTHER')).toEqual([])
 })
})
