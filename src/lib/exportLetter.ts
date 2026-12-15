import serifRegular from '../assets/fonts/DejaVuSerif.ttf?inline'
import {jsPDF} from 'jspdf'
import type {EntityDraft} from './adminEntities'
import {showDocumentName, documentSubtitle,type DocumentBrand} from './documentBrand'
import {letterDate,validateLetter,type LetterDraft} from './letter'
import {registerDocumentFonts,preparePdfFooter,paintPdfFooter} from './exportProforma'

export function createLetterPdf(entity:EntityDraft,draft:LetterDraft,brand?:DocumentBrand,demo=false){
 validateLetter(draft)
 const doc=new jsPDF(),accent=/^#[a-f0-9]{6}$/i.test(entity.accent_color)?entity.accent_color:'#173f65'
 registerDocumentFonts(doc)
 doc.addFileToVFS('Serif-Regular.ttf',serifRegular.split(',')[1]!)
 doc.addFont('Serif-Regular.ttf','BrandSerif','normal')
 const footer=preparePdfFooter(doc,entity,brand)
 const footerY=300-footer.bottom
 const bottom=footerY-7
 const measure=(value:string,width:number,size:number,bold=false)=>{
  doc.setFont('BrandSans',bold?'bold':'normal');doc.setFontSize(size)
  return value.trim()?doc.splitTextToSize(value.trim(),width) as string[]:[]
 }
 const identityName=showDocumentName(entity,brand)?measure(entity.name,115,14,true):[]
 const header=measure([documentSubtitle(entity.code,brand),entity.header_text].filter(Boolean).join('\n'),115,9)
 const logo=entity.logo_data?doc.getImageProperties(entity.logo_data):undefined
 const nameY=logo?36:15
 const headerY=nameY+identityName.length*5.5+2
 const top=Math.max(brand?.activities.length?37:25,headerY+header.length*4+4)+9
 if(top+70>bottom)throw new Error('Identité ou pied de page trop volumineux pour un courrier A4.')
 const headerText=(text:string|string[],x:number,y:number,size:number,bold=false,align:'left'|'right'='left')=>{
  doc.setFont('BrandSans',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(accent)
  doc.text(text,x,y,{align,lineHeightFactor:1.2})
 }
 const paintHead=()=>{
  doc.setFillColor(accent)
  if(entity.code==='SIME'){doc.setFillColor('#1779B4');doc.rect(0,0,8,100,'F');doc.setFillColor(accent);doc.rect(0,100,8,197,'F')}
  else doc.rect(0,0,210,4,'F')
  if(logo&&entity.logo_data){const ratio=Math.min(65/logo.width,22/logo.height);doc.addImage(entity.logo_data,logo.fileType,15,9,logo.width*ratio,logo.height*ratio)}
  if(identityName.length)headerText(identityName,15,nameY,14,true)
  if(header.length)headerText(header,15,headerY,9)
  brand?.activities.slice(0,4).forEach((a,i)=>headerText(a+' •',195,13+i*5,8,true,'right'))
  if(demo)headerText('BROUILLON DE TEST',195,35,7,true,'right')
  doc.setDrawColor('#dbe4eb');doc.line(15,top-6,195,top-6)
 }
 let y=top
 paintHead()
 const addPage=()=>{doc.addPage();paintHead();y=top}
 const lineHeight=5.7
 const normal=(bold=false)=>{doc.setFont('BrandSerif',bold?'bold':'normal');doc.setFontSize(11.5);doc.setTextColor('#171717')}
 const split=(text:string,width:number,bold=false)=>{normal(bold);return doc.splitTextToSize(text.trim(),width) as string[]}
 const ensure=(height:number)=>{if(y+height>bottom&&y>top)addPage()}
 const paragraph=(text:string,opts:{x?:number;width?:number;bold?:boolean;align?:'left'|'right';gap?:number;keep?:boolean}={})=>{
  if(!text.trim())return
  const x=opts.x??15,w=opts.width??180,lines=split(text,w,opts.bold),align=opts.align??'left'
  if(opts.keep)ensure(lines.length*lineHeight)
  let at=0
  while(at<lines.length){
   if(y+lineHeight>bottom)addPage()
   normal(opts.bold)
   const count=Math.max(1,Math.floor((bottom-y)/lineHeight)),chunk=lines.slice(at,at+count)
   // Keep natural word spacing in left-aligned paragraphs.
   doc.text(chunk,align==='right'?x+w:x,y,{align,maxWidth:w,lineHeightFactor:lineHeight/(11.5*25.4/72)})
   y+=chunk.length*lineHeight;at+=chunk.length
  }
  y+=opts.gap??3
 }
 paragraph(letterDate(draft),{align:'right',gap:5,keep:true})
 paragraph('À',{x:100,width:95,bold:true,gap:1})
 paragraph(draft.recipient,{x:100,width:95,bold:true,gap:10,keep:true})
 paragraph('Objet : '+draft.subject,{bold:true,gap:1,keep:true})
 if(draft.reference.trim())paragraph('Réf. : '+draft.reference,{gap:6,keep:true})
 else y+=4
 paragraph(draft.salutation,{gap:3,keep:true})
 for(const p of draft.body.split(/\n\s*\n/))paragraph(p,{align:'left',gap:4})
 if(draft.closing.trim())paragraph(draft.closing,{align:'left',gap:8,keep:true})
 if(draft.signer.trim())paragraph(draft.signer,{align:'right',bold:true,keep:true,gap:0})
 for(let i=1;i<=doc.getNumberOfPages();i++){
  doc.setPage(i);paintPdfFooter(doc,entity,brand,footer,footerY)
  headerText(i+' / '+doc.getNumberOfPages(),195,290,8,false,'right')
  if(entity.code!=='SIME'){doc.setFillColor(accent);doc.rect(0,294,210,3,'F')}
 }
 return doc
}
