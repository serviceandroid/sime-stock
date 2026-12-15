import {cashSheetDocument,cashSheetFields,cashSheetStatus,type CashSheet} from './cashProof'
import { zipSync, strToU8 } from 'fflate'
import { jsPDF } from 'jspdf'
import type { EntityDraft } from './adminEntities'
import { showDocumentName, documentSubtitle, type DocumentBrand } from './documentBrand'
import {deliveryAsDocument,deliveryStatusLabel,validateDelivery,type DeliveryDraft,type DeliveryStatus} from './delivery'
import {validateReceipt,type ReceiptDraft} from './receipt'
import {validateInvoice,invoiceExportStatus,type InvoiceStatus} from './invoice'
import {footerColumns,layoutFooter,footerTextLines,fitFooterText,footerSeparatorColor} from './documentFooter'
import {letterDate,letterFilename,validateLetter,type LetterDraft} from './letter'
import { hasArticleImages, money, validateProforma, type ProformaDraft } from './proforma'

const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const r = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const rel = 'http://schemas.openxmlformats.org/package/2006/relationships'
const xml = (content: string) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + content
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
type P = { size?: number; color?: string; bold?: boolean; right?: boolean; keep?: boolean; after?: number; align?: 'center'|'left'|'right'; font?:string; before?:number }
function para(value: string, opt: P = {}) {
  const text = value.split(/\r?\n/).map(v=>'<w:t xml:space="preserve">'+esc(v)+'</w:t>').join('<w:br/>')
  return '<w:p><w:pPr>'+(opt.keep?'<w:keepNext/>':'')+'<w:spacing w:before="'+(opt.before??0)+'" w:after="'+(opt.after??45)+'"/>'+(opt.align||opt.right?'<w:jc w:val="'+(opt.align??'right')+'"/>':'')+'</w:pPr><w:r><w:rPr>'+(opt.font?'<w:rFonts w:ascii="'+opt.font+'" w:hAnsi="'+opt.font+'"/>':'')+(opt.bold?'<w:b/>':'')+'<w:color w:val="'+(opt.color??'172B42')+'"/><w:sz w:val="'+(opt.size??19)+'"/></w:rPr>'+text+'</w:r></w:p>'
}
const cell = (content: string, width: number, fill?: string, span=1,footer=false,separator=false) => '<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/>'+(span>1?'<w:gridSpan w:val="'+span+'"/>':'')+(separator?'<w:tcBorders><w:right w:val="single" w:sz="8" w:color="'+footerSeparatorColor.slice(1).toUpperCase()+'"/></w:tcBorders>':'')+(fill?'<w:shd w:val="clear" w:fill="'+fill+'"/>':'')+(footer?'<w:noWrap/><w:tcMar><w:left w:w="130" w:type="dxa"/><w:right w:w="130" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/>':'<w:vAlign w:val="center"/>')+'</w:tcPr>'+content+'</w:tc>'
const row = (cells: string[], head=false) => '<w:tr><w:trPr><w:cantSplit/>'+(head?'<w:tblHeader/>':'')+'</w:trPr>'+cells.join('')+'</w:tr>'
const table = (widths: number[], rows: string[]) => '<w:tbl><w:tblPr><w:tblW w:w="'+widths.reduce((a,b)=>a+b,0)+'" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+widths.map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid>'+rows.join('')+'</w:tbl>'
const relationships = (items: string[]) => xml('<Relationships xmlns="'+rel+'">'+items.join('')+'</Relationships>')
const relationship = (id:string,type:string,target:string) => '<Relationship Id="'+id+'" Type="'+r+'/'+type+'" Target="'+target+'"/>'
const hex = (value:string,fallback:string) => /^#[0-9a-f]{6}$/i.test(value)?value.slice(1).toUpperCase():fallback
const ns = ' xmlns:w="'+w+'" xmlns:r="'+r+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'

/** Native editable OOXML paragraphs, tables and images; no HTML disguised as Word. */
export function createProformaWord(entity: EntityDraft, draft: ProformaDraft, demo=false, brand?: DocumentBrand, receipt?:{draft:ReceiptDraft;issued:boolean},delivery?:{draft:DeliveryDraft;status?:DeliveryStatus},cash?:CashSheet,invoice?:InvoiceStatus,letter?:LetterDraft): Uint8Array<ArrayBuffer> {
  const totals=validateProforma(draft)
  if (!entity.name.trim()) throw new Error('Le nom de l’entité est obligatoire.')
  const files: Record<string,Uint8Array>={}
  const add=(name:string,content:string)=>{files[name]=strToU8(content)}
  const accent=hex(entity.accent_color,'173F65'), light=hex(brand?.light??'','F0F5F8')
  const rgb=accent.match(/../g)!.map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  const onAccent=(.2126*rgb[0]!+.7152*rgb[1]!+.0722*rgb[2]!)>.179?'13283C':'FFFFFF'
  const docRels=[relationship('rIdHeader','header','header1.xml'),relationship('rIdFooter','footer','footer1.xml')]
  const headerRels:string[]=[],footerRels:string[]=[]
  const imageReader=new jsPDF()
  let imageId=0
  function picture(data:string|null|undefined, maxWidth:number,maxHeight:number, links:string[], keep=false,center=false) {
    if (!data) return para('',{keep})
    const match=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data)
    if(!match) throw new Error('Image non compatible avec Word.')
    const id=++imageId, name='image'+id+'.'+(match[1]==='png'?'png':'jpg'), rid='rIdImage'+id
    let props:ReturnType<typeof imageReader.getImageProperties>
    try {props=imageReader.getImageProperties(data)} catch {throw new Error('Image illisible dans le document Word.')}
    const ratio=Math.min(maxWidth*36000/props.width,maxHeight*36000/props.height)
    const cx=Math.round(props.width*ratio),cy=Math.round(props.height*ratio)
    if (!Number.isFinite(cx)||!Number.isFinite(cy)||cx<1||cy<1) throw new Error('Dimensions d’image invalides.')
    files['word/media/'+name]=Uint8Array.from(atob(match[2]!),c=>c.charCodeAt(0))
    links.push(relationship(rid,'image','media/'+name))
    return '<w:p><w:pPr>'+(keep?'<w:keepNext/>':'')+(center?'<w:jc w:val="center"/>':'')+'<w:spacing w:after="30"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+id+'" name="Image '+id+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+id+'" name="'+name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+rid+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
  }
  const width=10200
  const identity=(entity.logo_data?picture(entity.logo_data,60,22,headerRels):'')+
    (showDocumentName(entity,brand)?para(entity.name,{size:28,bold:true,color:accent}):'')+
    (brand?.subtitle?para(documentSubtitle(entity.code,brand),{size:17}):'')+(entity.header_text?para(entity.header_text,{size:17}):'')
  const type=(brand?.activities??[]).map(a=>para(a+' •',{size:16,right:true,color:accent})).join('')+
    (letter?(demo?para('BROUILLON DE TEST',{size:16,right:true,color:accent}):''):para(cash?'CAISSE':delivery?'LIVRAISON':receipt?'REÇU':invoice?'FACTURE':'PRO FORMA',{bold:true,size:30,color:accent,right:true})+para(demo?'BROUILLON DE TEST':cash?cashSheetStatus(cash):delivery?deliveryStatusLabel(delivery.status):receipt?.issued?'PAIEMENT REÇU':invoice?invoiceExportStatus(invoice):'BROUILLON',{size:16,right:true,color:accent}))
  add('word/header1.xml',xml('<w:hdr'+ns+'>'+table([6800,3400],[row([cell(identity,6800),cell(type||para(''),3400)])])+para('',{after:0})+'</w:hdr>'))
  const measure=(text:string,size:number,bold=false)=>{
    imageReader.setFont('helvetica',bold?'bold':'normal');imageReader.setFontSize(size)
    return imageReader.getTextWidth(text)*1.15
  }
  const layout=layoutFooter(footerColumns(entity.code,brand),measure)
  const fontSize=Math.floor(layout.size*2)
  const footerHtml=layout.bands.map(band=>{
   const widths=band.columns.map(c=>Math.floor(c.width/180*width))
   widths[widths.length-1]!+=width-widths.reduce((a,b)=>a+b,0)
   return table(widths,[row(band.columns.map(({column,width:columnWidth},i)=>{
    const opt:P={size:fontSize,font:'Arial',after:25,...(column.partner?{align:'center'}:{})}
    const content=para(column.title,{...opt,bold:true,color:accent})+
      (column.partner?picture(column.partner,Math.max(8,columnWidth-6),9,footerRels,false,true)+column.caption.map(t=>para(t,opt)).join(''):column.lines.map(l=>para(l.text,opt)).join(''))
    return cell(content,widths[i]!,light,1,true,i<band.columns.length-1)
   }))])
  }).join('')
  const pageField='<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple><w:r><w:t xml:space="preserve"> / </w:t></w:r><w:fldSimple w:instr="NUMPAGES"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p>'
  const freeFooter=footerTextLines(entity.footer_text).map(t=>para(t,{font:'Arial',size:Math.floor(fitFooterText(t,measure,180)*2),after:0})).join('')
  add('word/footer1.xml',xml('<w:ftr'+ns+'>'+footerHtml+freeFooter+pageField+'</w:ftr>'))
  const images=hasArticleImages(draft), cols=images?[1250,3000,950,700,2150,2150]:[3800,1100,850,2225,2225]
  const n=cols.length
  const head=row([...(images?['Visuel']:[]),'Désignation','Unité','Qté','Prix unitaire','Montant'].map((v,i)=>cell(para(v,{bold:true,color:onAccent,size:17,keep:true}),cols[i]!,accent)),true)
  const body=draft.lines.map((line,i)=>{
    const keep=i===draft.lines.length-1, fill=i%2?light:undefined
    const values=[line.description,line.unit,String(line.quantity),money(line.unitPrice),money(totals.amounts[i]!)]
    return row([...(images?[cell(picture(line.image_data,18,18,docRels,keep),cols[0]!,fill)]:[]),...values.map((v,j)=>cell(para(v,{keep,right:j>=2,size:18}),cols[j+(images?1:0)]!,fill))])
  })
  const summary=(label:string,value:string,net=false)=>row([cell(para(label,{right:true,bold:net,keep:true,color:net?onAccent:undefined}),width-cols[n-1]!,net?accent:undefined,n-1),cell(para(value,{right:true,bold:net,keep:true,color:net?onAccent:undefined}),cols[n-1]!,net?accent:undefined)])
  body.push(summary('Sous-total',money(totals.subtotal)))
  if(draft.discountRate) body.push(summary('Remise ('+draft.discountRate+' %)','- '+money(totals.discount)))
  if(draft.taxEnabled) body.push(summary('TVA ('+draft.taxRate+' %)',money(totals.tax)))
  body.push(summary('NET À PAYER',money(totals.total),true))
  if(draft.notes.trim()) body.push(row([cell(para('CONDITIONS ET OBSERVATIONS',{bold:true,keep:true})+para(draft.notes,{keep:true}),width,undefined,n)]))
  body.push(row([cell(para('Signature et cachet',{right:true,after:600}),width,undefined,n)]))
  const info=table([6100,4100],[row([cell(para(cash?'BÉNÉFICIAIRE':delivery?'DESTINATAIRE':receipt?'REÇU DE':'CLIENT',{bold:true,size:16,keep:true})+para(draft.customer,{bold:true,keep:true}),6100,light),cell(para('DATE · '+draft.date.split('-').reverse().join('/'),{size:17,keep:true})+para(invoice?'N° FACTURE':'RÉFÉRENCE',{bold:true,size:16,keep:true})+para(draft.reference||'—',{size:17,keep:true})+(invoice&&draft.purchaseOrder?.trim()?para('BC : '+draft.purchaseOrder.trim(),{size:17,bold:true,keep:true}):''),4100,light)])])
  // Word adapts the page breaks; keepNext joins the final article to the totals.
  let content=para(draft.title,{size:28,bold:true,keep:true,after:120})+info+para('',{keep:true,after:80})+table(cols,[head,...body])+para('',{after:0})
  if(receipt){
    const d=receipt.draft, result=validateReceipt(d)
    const fields=[['Motif du paiement',d.reason],['Mode de paiement',d.method],...(d.paymentReference?[['Référence de paiement',d.paymentReference]]:[]),['MONTANT REÇU',money(d.amount)],['Montant en lettres',result.words],['Reçu par',d.receivedBy],...(d.notes?[['Observations',d.notes]]:[])]
    content=para('Reçu de paiement',{size:28,bold:true,keep:true})+info+para('',{keep:true})+table([3000,7200],fields.map(([label,value])=>row([cell(para(label!,{bold:true,keep:true}),3000,light),cell(para(value!,{bold:label==='MONTANT REÇU',keep:true}),7200)])))+para('Signature et cachet du réceptionnaire',{right:true,after:600})
  }
  if(delivery){
    const d=delivery.draft,widths=[6500,1900,1800]
    const header=row(['Désignation','Unité','Quantité'].map((v,i)=>cell(para(v,{bold:true,color:onAccent,keep:true}),widths[i]!,accent)),true)
    const details=d.lines.map((line,i)=>row([line.description,line.unit,String(line.quantity)].map((v,j)=>cell(para(v,{keep:i===d.lines.length-1,right:j===2}),widths[j]!,i%2?light:undefined))))
    const closing=[...(d.address?[['Lieu de livraison',d.address]]:[]),...(d.orderReference?[['Référence liée',d.orderReference]]:[]),...(d.notes?[['Observations',d.notes]]:[])]
    for(const [label,value] of closing)details.push(row([cell(para(label+': '+value,{keep:true}),10200,undefined,3)]))
    details.push(row([cell(para('Remis par : '+d.deliveredBy,{after:0})+para('Signature et cachet',{after:600}),6500),cell(para('Reçu par : '+(d.receivedBy||'________________'),{after:0})+para('Signature et cachet',{after:600}),3700,undefined,2)]))
    content=para(d.title,{size:28,bold:true,keep:true})+info+para('',{keep:true})+table(widths,[header,...details])+para('',{after:0})
  }
  if(cash){
    const fields=cashSheetFields(cash)
    content=para(draft.title,{size:28,bold:true,keep:true})+info+para('',{keep:true})+table([3000,7200],fields.map(([k,v])=>row([cell(para(k,{bold:true,keep:true}),3000,light),cell(para(v,{keep:k===fields[fields.length-1]![0]}),7200)])))+table([5100,5100],[row([cell(para('Signature de l’émetteur : '+cash.move.sender,{after:650}),5100),cell(para('Signature du réceptionnaire : '+cash.move.receiver,{after:650}),5100)])])
  }
  if(letter){
   const opt:P={font:'Times New Roman',size:23,color:'171717',after:150}
   const block=(value:string,options:P={})=>value.trim()?para(value,{...opt,...options}):''
   content=block(letterDate(letter),{right:true,after:220,keep:true})+
    table([4800,5400],[row([cell(para(''),4800),cell(block('À',{bold:true,keep:true})+block(letter.recipient,{bold:true,keep:true}),5400)])])+
    block('Objet : '+letter.subject,{bold:true,before:200,keep:true})+
    (letter.reference.trim()?block('Réf. : '+letter.reference,{keep:true}):'')+
    block(letter.salutation,{before:150,keep:true})+
    letter.body.split(/\n\s*\n/).map(p=>block(p,{align:'left'})).join('')+
    block(letter.closing,{align:'left'})+block(letter.signer,{right:true,bold:true,before:400,after:300})
  }
  add('word/document.xml',xml('<w:document'+ns+'><w:body>'+content+'<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="3200" w:right="853" w:bottom="3000" w:left="853" w:header="450" w:footer="450" w:gutter="0"/></w:sectPr></w:body></w:document>'))
  add('word/_rels/document.xml.rels',relationships(docRels))
  add('word/_rels/header1.xml.rels',relationships(headerRels))
  add('word/_rels/footer1.xml.rels',relationships(footerRels))
  add('_rels/.rels',relationships([relationship('rId1','officeDocument','word/document.xml')]))
  add('[Content_Types].xml',xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>'+['document','header1','footer1'].map((name,i)=>'<Override PartName="/word/'+name+'.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.'+['document.main','header','footer'][i]+'+xml"/>').join('')+'</Types>'))
  return zipSync(files,{level:6})
}

export function downloadProformaWord(entity: EntityDraft,draft: ProformaDraft,demo=false,brand?: DocumentBrand) {
  const bytes=createProformaWord(entity,draft,demo,brand)
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
  const link=document.createElement('a')
  link.href=url; link.download='PROFORMA-BROUILLON-'+entity.code+'-'+draft.date+'.docx'
  document.body.appendChild(link)
  try {link.click()} finally {link.remove(); window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
}

export function createReceiptWord(entity:EntityDraft, receipt:ReceiptDraft,demo=false,brand?:DocumentBrand,issued=false) {
  validateReceipt(receipt)
  const d:ProformaDraft={title:'Reçu de paiement',customer:receipt.customer,date:receipt.date,reference:receipt.reference,notes:'',lines:[{description:receipt.reason,unit:'unité',quantity:1,unitPrice:0}],discountRate:0,taxEnabled:false,taxRate:0,includeImages:false}
  return createProformaWord(entity,d,demo,brand,{draft:receipt,issued})
}
export function downloadReceiptWord(entity:EntityDraft,receipt:ReceiptDraft,demo=false,brand?:DocumentBrand,issued=false){
  const bytes=createReceiptWord(entity,receipt,demo,brand,issued)
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
  const link=document.createElement('a');link.href=url;link.download='RECU-'+receipt.reference+'.docx'
  document.body.appendChild(link)
  try{link.click()}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
}

export function createDeliveryWord(entity:EntityDraft,draft:DeliveryDraft,demo=false,brand?:DocumentBrand,status?:DeliveryStatus){
 validateDelivery(draft)
 return createProformaWord(entity,deliveryAsDocument(draft),demo,brand,undefined,{draft,status})
}
export function downloadDeliveryWord(entity:EntityDraft,draft:DeliveryDraft,demo=false,brand?:DocumentBrand,status?:DeliveryStatus){
 const bytes=createDeliveryWord(entity,draft,demo,brand,status)
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
 const link=document.createElement('a');link.href=url;link.download=draft.reference+'.docx'
 document.body.appendChild(link);try{link.click()}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
}

export function createCashSheetWord(entity:EntityDraft,sheet:CashSheet,brand?:DocumentBrand){
 return createProformaWord(entity,cashSheetDocument(sheet),false,brand,undefined,undefined,sheet)
}
export function downloadCashSheetWord(entity:EntityDraft,sheet:CashSheet,brand?:DocumentBrand){
 const url=URL.createObjectURL(new Blob([createCashSheetWord(entity,sheet,brand)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
 const a=document.createElement('a');a.href=url;a.download='FICHE-'+sheet.move.reference+'.docx';document.body.appendChild(a)
 try{a.click()}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
}

export function createInvoiceWord(entity:EntityDraft,draft:ProformaDraft,status:InvoiceStatus='Brouillon',demo=false,brand?:DocumentBrand){
 validateInvoice(draft)
 return createProformaWord(entity,draft,demo,brand,undefined,undefined,undefined,status)
}
export function downloadInvoiceWord(entity:EntityDraft,draft:ProformaDraft,status:InvoiceStatus='Brouillon',demo=false,brand?:DocumentBrand){
 const url=URL.createObjectURL(new Blob([createInvoiceWord(entity,draft,status,demo,brand)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
 const link=document.createElement('a');link.href=url;link.download=draft.reference.replace(/[^a-zA-Z0-9_.-]/g,'_')+'.docx'
 document.body.appendChild(link);try{link.click()}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
}

export function createLetterWord(entity:EntityDraft,draft:LetterDraft,brand?:DocumentBrand,demo=false){
 validateLetter(draft)
 const shim:ProformaDraft={title:'Courrier',customer:'Courrier',date:draft.date,reference:'',notes:'',lines:[{description:'Courrier',unit:'unité',quantity:1,unitPrice:0}],discountRate:0,taxEnabled:false,taxRate:0}
 return createProformaWord(entity,shim,demo,brand,undefined,undefined,undefined,undefined,draft)
}
export function downloadLetterWord(entity:EntityDraft,draft:LetterDraft,brand?:DocumentBrand,demo=false){
 const url=URL.createObjectURL(new Blob([createLetterWord(entity,draft,brand,demo)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
 const link=document.createElement('a');link.href=url;link.download=letterFilename(draft)+'.docx'
 document.body.appendChild(link);try{link.click()}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
