import {describe,expect,it} from 'vitest'
import {strFromU8,unzipSync} from 'fflate'
import {createProformaWord} from '../lib/exportProformaWord'
import type {EntityDraft} from '../lib/adminEntities'
import {defaultBrand} from '../lib/documentBrand'
import {newProforma} from '../lib/proforma'
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAYCAIAAABBUIs9AAAAG0lEQVR4nGN0nLiLgRBgIqhiVNGoolFFJCgCALESAbz3SQzHAAAAAElFTkSuQmCC'
const draft=()=>({...newProforma(),title:'Nettoyage & entretien',customer:'Client <test>',reference:'PF-TEST',notes:'Première ligne\nDeuxième ligne',discountRate:10,taxEnabled:true,taxRate:5,lines:[{description:'Balai',unit:'unité',quantity:2,unitPrice:10000,image_data:image}]})
describe('Export Word',()=>{
  it('place la description de LE SUTRA sous son logo et rend le nom facultatif',()=>{
    const brand=defaultBrand('SUTRA')
    const entity:EntityDraft={code:'SUTRA',name:'LE SUTRA',activity:'',logo_data:image,header_text:'',footer_text:'',accent_color:brand.accent,is_active:true}
    const header=(b=brand,e=entity)=>strFromU8(unzipSync(createProformaWord(e,draft(),false,b))['word/header1.xml']!)
    const normal=header()
    expect(normal).not.toContain('>LE SUTRA</w:t>')
    expect(normal.indexOf('<w:drawing>')).toBeGreaterThan(-1)
    expect(normal.indexOf('Fourniture de produits, matériels et</w:t><w:br/><w:t xml:space="preserve">équipements de nettoyage et d’hygiène')).toBeGreaterThan(normal.indexOf('</w:drawing>'))
    expect(header({...brand,showName:true})).toContain('>LE SUTRA</w:t>')
    expect(header(brand,{...entity,logo_data:null})).toContain('>LE SUTRA</w:t>')
  })
  it.each(['SIME','SUTRA','JEFFERSON','DOLCE_VITA'])('conserve identité, article et total dans un vrai DOCX (%s)',code=>{
    const brand=defaultBrand(code)
    brand.footer[0]!.lines[0]!.text='+228 00 00 00 00'
    const entity={code,name:code,activity:'',logo_data:image,header_text:'En-tête personnalisé',footer_text:'Pied personnalisé',accent_color:brand.accent,is_active:true}
    const files=unzipSync(createProformaWord(entity,draft(),true,brand))
    const get=(name:string)=>strFromU8(files[name]!)
    for(const [name,bytes] of Object.entries(files)) if(name.endsWith('.xml')||name.endsWith('.rels')) expect(new DOMParser().parseFromString(strFromU8(bytes),'application/xml').querySelector('parsererror')).toBeNull()
    const doc=get('word/document.xml')
    expect(doc).toContain('Nettoyage &amp; entretien')
    expect(doc).toContain('Client &lt;test&gt;')
    expect(doc).toContain('18 900 FCFA')
    expect(doc).toContain('Balai')
    expect(doc).toContain('Signature et cachet')
    expect(doc).toContain('<w:keepNext/>')
    expect(doc).toContain('<w:tblHeader/>')
    expect(get('word/header1.xml')).toContain('En-tête personnalisé')
    expect(get('word/footer1.xml')).toContain('+228')
    expect(get('word/footer1.xml')).toContain('Pied personnalisé')
    expect(Object.keys(files).filter(k=>k.startsWith('word/media/'))).toHaveLength(2)
    const d=draft();d.includeImages=false
    const noImage=unzipSync(createProformaWord(entity,d,true,brand))
    expect(Object.keys(noImage).filter(k=>k.startsWith('word/media/'))).toHaveLength(1)
  })
})
