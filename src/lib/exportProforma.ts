import {cashSheetDocument,cashSheetFields,cashSheetStatus,type CashSheet} from './cashProof'
import sansRegular from '../assets/fonts/DejaVuSans.ttf?inline'
import sansBold from '../assets/fonts/DejaVuSans-Bold.ttf?inline'
import serifBold from '../assets/fonts/DejaVuSerif-Bold.ttf?inline'
import { jsPDF } from 'jspdf'
import { __createTable, __drawTable, type UserOptions } from 'jspdf-autotable'
import { resolveContactIcon, showDocumentName, documentSubtitle, type DocumentBrand, type ContactIcon } from './documentBrand'
import type { EntityDraft } from './adminEntities'
import {deliveryAsDocument,deliveryStatusLabel,validateDelivery,type DeliveryDraft,type DeliveryStatus} from './delivery'
import {validateReceipt, type ReceiptDraft} from './receipt'
import {validateInvoice,invoiceExportStatus,type InvoiceStatus} from './invoice'
import {footerColumns,layoutFooter,footerTextLines,fitFooterText,footerSeparatorColor} from './documentFooter'
import { money, validateProforma, hasArticleImages, type ProformaDraft } from './proforma'

function clean(text: string) {
  return text.replace(/[\u202f\u00a0]/g, ' ').replace(/[’‘]/g, "'").replace(/[–—]/g, '-')
}
export function registerDocumentFonts(doc:jsPDF){
  for (const [file, src, family, style] of [
    ['Sans-Regular.ttf',sansRegular,'BrandSans','normal'],
    ['Sans-Bold.ttf',sansBold,'BrandSans','bold'],
    ['Serif-Bold.ttf',serifBold,'BrandSerif','bold'],
  ]) {
    doc.addFileToVFS(file!,src!.split(',')[1]!)
    doc.addFont(file!,family!,style!)
  }
  doc.setFont('BrandSans','normal')
}
export function contrastOn(hex: string) {
  const rgb = hex.slice(1).match(/../g)?.map(s => parseInt(s, 16) / 255) ?? [0, 0, 0]
  const linear = rgb.map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
  return (0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!) > 0.179 ? '#13283c' : '#ffffff'
}

export function createProformaPdf(entity: EntityDraft, draft: ProformaDraft, demo = false, brand?: DocumentBrand) {
  const standard = renderProformaPdf(entity,draft,demo,brand,false)
  if (standard?.getNumberOfPages() === 1) return standard
  const compact = renderProformaPdf(entity,draft,demo,brand,true)
  if (!standard && !compact) throw new Error('Le dernier article, les totaux et la signature ne tiennent pas ensemble sur une page. Raccourcissez les observations, la désignation ou les coordonnées.')
  if (!standard) return compact!
  return compact && compact.getNumberOfPages() < standard.getNumberOfPages() ? compact : standard
}

export function createReceiptPdf(entity:EntityDraft, receipt:ReceiptDraft, demo=false, brand?:DocumentBrand, issued=false) {
  validateReceipt(receipt)
  const d:ProformaDraft={title:'Reçu de paiement',customer:receipt.customer,date:receipt.date,reference:receipt.reference,notes:'',lines:[{description:receipt.reason,unit:'unité',quantity:1,unitPrice:0}],discountRate:0,taxEnabled:false,taxRate:0,includeImages:false}
  const doc=renderProformaPdf(entity,d,demo,brand,false,{draft:receipt,issued})??renderProformaPdf(entity,d,demo,brand,true,{draft:receipt,issued})
  if(!doc)throw new Error('Le reçu ne tient pas sur une page. Raccourcissez les coordonnées ou observations.')
  return doc
}
export function createDeliveryPdf(entity:EntityDraft,draft:DeliveryDraft,demo=false,brand?:DocumentBrand,status?:DeliveryStatus){
  validateDelivery(draft)
  const d=deliveryAsDocument(draft), context={draft,status}
  const standard=renderProformaPdf(entity,d,demo,brand,false,undefined,context)
  if(standard?.getNumberOfPages()===1)return standard
  const compact=renderProformaPdf(entity,d,demo,brand,true,undefined,context)
  if(!standard&&!compact)throw new Error('Le dernier article et les signatures ne tiennent pas ensemble. Raccourcissez les observations ou coordonnées.')
  return !standard?compact!:compact&&compact.getNumberOfPages()<standard.getNumberOfPages()?compact:standard
}
export function createInvoicePdf(entity:EntityDraft,draft:ProformaDraft,status:InvoiceStatus='Brouillon',demo=false,brand?:DocumentBrand){
 validateInvoice(draft)
 const standard=renderProformaPdf(entity,draft,demo,brand,false,undefined,undefined,undefined,status)
 if(standard?.getNumberOfPages()===1)return standard
 const compact=renderProformaPdf(entity,draft,demo,brand,true,undefined,undefined,undefined,status)
 if(!standard&&!compact)throw new Error('Le dernier article, les totaux et la signature ne tiennent pas ensemble.')
 return !standard?compact!:compact&&compact.getNumberOfPages()<standard.getNumberOfPages()?compact:standard
}
function renderProformaPdf(entity: EntityDraft, draft: ProformaDraft, demo: boolean, brand: DocumentBrand | undefined, compact: boolean, receipt?:{draft:ReceiptDraft;issued:boolean}, delivery?:{draft:DeliveryDraft;status?:DeliveryStatus}, cash?:CashSheet,invoice?:InvoiceStatus) {
  const totals = validateProforma(draft)
  if (!entity.name.trim()) throw new Error('Le nom de l’entité est obligatoire.')
  const doc = new jsPDF()
  registerDocumentFonts(doc)
  const accent = /^#[a-f0-9]{6}$/i.test(entity.accent_color) ? entity.accent_color : '#173f65'
  const ink = '#172b42'
  const onAccent = contrastOn(accent)
  const split = (value: string, width: number, size: number, bold = false): string[] => {
    doc.setFont('BrandSans', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    return value.trim() ? doc.splitTextToSize(clean(value), width) as string[] : []
  }
  const write = (value: string | string[], x: number, y: number, size: number, color = ink, bold = false) => {
    doc.setFont('BrandSans', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(color)
    doc.text(value, x, y, { lineHeightFactor: 1.2 })
  }
  const sideLogo = !!entity.logo_data && brand?.code === 'JEFFERSON'
  const sutraLogo = !!entity.logo_data && entity.code === 'SUTRA'
  const hideName = !showDocumentName(entity,brand)
  const nameWidth = sideLogo ? 71 : 105
  const name = hideName ? [] : split(entity.name, nameWidth, 15, true)
  const header = split([documentSubtitle(entity.code,brand), entity.header_text].filter(Boolean).join('\n'), sideLogo ? 72 : 105, 9)
  const footerPlan=preparePdfFooter(doc,entity,brand)
  const structuredHeight=footerPlan.structuredHeight
  const title = split(draft.title, 176, 15, true)
  const customer = split(draft.customer, 105, 10)
  const reference = split(draft.reference || 'Non renseignée', 59, 9)
  const bc=invoice&&draft.purchaseOrder?.trim()?split('BC : '+draft.purchaseOrder.trim(),59,9,true):[]
  if (name.length > 3 || header.length > 7 || footerPlan.lines.length > 6) throw new Error('Identité trop longue pour cette mise en page : réduisez le nom, l’en-tête ou le pied de page.')
  let logo: { width: number; height: number; fileType: string } | null = null
  if (entity.logo_data) logo = doc.getImageProperties(entity.logo_data)
  const logoRatio = logo ? Math.min((sideLogo || sutraLogo ? 30 : 65) / logo.width, (sideLogo ? 32 : sutraLogo ? 30 : 22) / logo.height) : 0
  const identityY = sutraLogo && logo ? 9 + logo.height * logoRatio + 5 : sideLogo ? 16 : 14 + (logo ? 25 : 0)
  const headerY = hideName ? (sutraLogo ? identityY : 36) : identityY + name.length * 6 + 1
  const separatorY = Math.max(brand?.activities.length ? 58 : sideLogo ? 46 : 43, headerY + header.length * 4 + 3)
  const titleY = separatorY + (compact ? 8 : 11)
  const infoY = titleY + title.length * 6 + (compact ? 0 : 2)
  const infoH = Math.max(compact ? 22 : 24, 12 + customer.length * 4.5, 18 + reference.length * 4 + (bc.length?2+bc.length*4:0))
  const top = infoY + infoH + (compact ? 5 : 10)
  const bottom = footerPlan.bottom
  if (structuredHeight > 55 || top + bottom > 240) throw new Error('Les informations occupent trop de place. Raccourcissez le titre ou les coordonnées.')
  const paintedPages = new Set<number>()
  const paintHeader = () => {
    const page = doc.getCurrentPageInfo().pageNumber
    if (paintedPages.has(page)) return
    paintedPages.add(page)
    doc.setFillColor(accent)
    if (brand?.code === 'SIME') { doc.setFillColor('#1779B4'); doc.rect(0,0,8,100,'F'); doc.setFillColor(accent); doc.rect(0,100,8,197,'F') }
    else doc.rect(0, 0, 210, 4, 'F')
    if (logo && entity.logo_data) {
      doc.addImage(entity.logo_data, logo.fileType, 15, 9, logo.width * logoRatio, logo.height * logoRatio)
    }
    const labelX = sideLogo ? 49 : 15
    if(name.length) {
      if(brand?.code==='JEFFERSON'||brand?.code==='DOLCE_VITA') {
        doc.setFont('BrandSerif','bold');doc.setFontSize(15);doc.setTextColor(accent)
        doc.text(name,labelX,identityY,{lineHeightFactor:1.2})
      } else write(name,labelX,identityY,15,ink,true)
    }
    if (header.length) write(header, labelX, headerY, 9, '#52657a')
    doc.setFillColor(accent)
    const badgeY = brand?.activities.length ? 34 : 12
    if (brand?.activities.length) {
      brand.activities.slice(0,4).forEach((activity,i) => {
        doc.setFont('BrandSans','bold');doc.setFontSize(8);doc.setTextColor(accent)
        doc.text(clean(activity)+'  •',195,12+i*5,{align:'right'})
      })
    }
    doc.roundedRect(131, badgeY, 64, 19, 2, 2, 'F')
    const badgeStatus=demo ? 'BROUILLON DE TEST' : cash ? cashSheetStatus(cash) : delivery ? deliveryStatusLabel(delivery.status) : receipt?.issued ? 'PAIEMENT REÇU' : invoice?invoiceExportStatus(invoice):'BROUILLON'
    write(cash?'CAISSE':delivery?'LIVRAISON':receipt?'REÇU':invoice?'FACTURE':'PRO FORMA', 136, badgeY+(badgeStatus?8:12), 15, onAccent, true)
    if(badgeStatus)write(badgeStatus,136,badgeY+14,7,onAccent,true)
    doc.setDrawColor('#dbe4eb')
    doc.setLineWidth(0.35)
    doc.line(15, separatorY, 195, separatorY)
    write(title, 15, titleY, 15, ink, true)
    doc.setFillColor(brand?.light ?? '#f0f5f8')
    doc.roundedRect(15, infoY, 180, infoH, 2, 2, 'F')
    write(cash?'BÉNÉFICIAIRE':delivery?'DESTINATAIRE':receipt?'REÇU DE':'CLIENT', 20, infoY + 6, 8, '#52657a', true)
    write(customer, 20, infoY + 12, 10, ink, true)
    write('DATE  ·  ' + draft.date.split('-').reverse().join('/'), 130, infoY + 6, 9, ink, true)
    write(invoice?'N° FACTURE':'RÉFÉRENCE', 130, infoY + 12, 8, '#52657a', true)
    write(reference, 130, infoY + 17, 9)
    if(bc.length)write(bc,130,infoY+19+reference.length*4,9,ink,true)
  }
  const visualColumn = hasArticleImages(draft)
  const columnCount = delivery?3:visualColumn ? 6 : 5
  const rows = draft.lines.map((line, i) => [
    ...(visualColumn ? [{ content: '', styles: { minCellHeight: line.image_data ? (compact ? 18 : 24) : 0 } }] : []),
    clean(line.description), clean(line.unit), String(line.quantity), money(line.unitPrice), money(totals.amounts[i]!)
  ])
  const photos = visualColumn ? draft.lines.map(line => {
    if (!line.image_data) return null
    try { return {...doc.getImageProperties(line.image_data), data: line.image_data} }
    catch { throw new Error('Un visuel d’article ne peut pas être intégré au PDF.') }
  }) : []
  const shared: UserOptions = {
    startY: top,
    margin: { top, bottom, left: 15, right: 15 },
    theme: 'plain',
    styles: { font: 'BrandSans', fontSize: 9, overflow: 'linebreak', cellPadding: compact ? 2 : 3, textColor: ink },
    headStyles: { fillColor: accent, textColor: onAccent, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: brand?.light ?? '#f4f7fa' },
    columnStyles: delivery?{0:{cellWidth:115},1:{cellWidth:35},2:{cellWidth:30,halign:'right'}}:visualColumn ? {0:{cellWidth:23},1:{cellWidth:52},2:{cellWidth:18},3:{cellWidth:13,halign:'right'},4:{cellWidth:37,halign:'right'},5:{cellWidth:37,halign:'right'}} : { 0: { cellWidth: 65 }, 1: { cellWidth: 20 }, 2: { cellWidth: 15, halign: 'right' }, 3: { cellWidth: 40, halign: 'right' }, 4: { cellWidth: 40, halign: 'right' } },
    rowPageBreak: 'avoid',
    willDrawPage: paintHeader,
  }
  // Le pied de tableau est réservé sur la dernière page uniquement.
  // AutoTable déplace la dernière ligne avec ce bloc si la place manque.
  if(cash) {
    const fields=cashSheetFields(cash)
    const table=__createTable(doc,{...shared,columnStyles:{0:{cellWidth:49},1:{cellWidth:131}},head:[['INFORMATION','DÉTAIL']],body:fields.map(([k,v])=>k==='MONTANT'?[{content:k,styles:{fillColor:accent,textColor:onAccent,fontStyle:'bold'}},{content:clean(v),styles:{fillColor:accent,textColor:onAccent,fontStyle:'bold'}}]:[k,clean(v)]),showFoot:'lastPage',foot:[[{content:'',colSpan:2,styles:{minCellHeight:compact?29:36,fillColor:'#ffffff',textColor:ink}}]],didDrawCell:({section,cell})=>{
      if(section!=='foot')return
      const half=cell.width/2
      const labels=[['Signature de l’émetteur',cash.move.sender],['Signature du réceptionnaire',cash.move.receiver]]
      labels.forEach(([label,person],i)=>{
        const x=cell.x+half*i+2,y=cell.y+5
        write(label!,x,y,9,ink,true)
        write(split(person!,half-6,8),x,y+5,8)
        doc.setDrawColor('#cbd5dc');doc.line(x,cell.y+cell.height-3,x+half-6,cell.y+cell.height-3)
      })
    }})
    const last=table.body[table.body.length-1]!
    if(table.getHeadHeight(table.columns)+last.height+table.getFootHeight(table.columns)>297-top-bottom-.1)return null
    __drawTable(doc,table)
  } else if(receipt) {
    const d=receipt.draft, result=validateReceipt(d)
    const table=__createTable(doc,{...shared,columnStyles:{0:{cellWidth:51},1:{cellWidth:129}},head:[['INFORMATION','DÉTAIL']],body:[
      ['Motif du paiement',clean(d.reason)],
      ['Mode de paiement',d.method],
      ...(d.paymentReference.trim()?[['Référence de paiement',clean(d.paymentReference)]]:[]),
      [{content:'MONTANT REÇU',styles:{fillColor:accent,textColor:onAccent,fontStyle:'bold'}},{content:money(d.amount),styles:{fillColor:accent,textColor:onAccent,fontStyle:'bold',halign:'right'}}],
      ['Montant en lettres',result.words],
      ['Reçu par',clean(d.receivedBy)],
      ...(d.notes.trim()?[['Observations',clean(d.notes)]]:[]),
      [{content:'Signature et cachet du réceptionnaire',colSpan:2,styles:{halign:'right',minCellHeight:compact?15:22,fillColor:'#ffffff'}}]
    ]})
    const height=table.getHeadHeight(table.columns)+table.body.reduce((sum,row)=>sum+row.height,0)
    if(height>doc.internal.pageSize.getHeight()-top-bottom-0.1)return null
    __drawTable(doc,table)
  } else {
  const table = __createTable(doc, {
    ...shared,
    head: [delivery?['Désignation','Unité','Quantité']:[...(visualColumn ? ['Visuel'] : []), 'Désignation', 'Unité', 'Qté', 'Prix unitaire', 'Montant']],
    body: delivery?delivery.draft.lines.map(l=>[clean(l.description),clean(l.unit),String(l.quantity)]):rows,
    didDrawCell: ({section,row,column,cell}) => {
      if(!visualColumn || section !== 'body' || column.index !== 0 || row.index < 0 || row.index >= draft.lines.length) return
      const photo = photos[row.index]
      if(!photo) return
      const ratio = Math.min(19/photo.width, (compact ? 14 : 20)/photo.height, (cell.height-4)/photo.height)
      const w=photo.width*ratio, h=photo.height*ratio
      doc.addImage(photo.data,photo.fileType,cell.x+(cell.width-w)/2,cell.y+(cell.height-h)/2,w,h)
    },
    showFoot: 'lastPage',
    footStyles: { fontStyle: 'normal' },
    foot: delivery?[
      ...(delivery.draft.address.trim()?[[{content:'Lieu de livraison : '+clean(delivery.draft.address),colSpan:3,styles:{fillColor:'#ffffff'}}]]:[]),
      ...(delivery.draft.orderReference.trim()?[[{content:'Référence liée : '+clean(delivery.draft.orderReference),colSpan:3,styles:{fillColor:'#ffffff'}}]]:[]),
      ...(draft.notes.trim()?[[{content:'Observations : '+clean(draft.notes),colSpan:3,styles:{fillColor:'#ffffff'}}]]:[]),
      [{content:'Remis par : '+clean(delivery.draft.deliveredBy)+'\nSignature et cachet',styles:{minCellHeight:compact?19:27,fillColor:'#ffffff'}},{content:'Reçu par : '+clean(delivery.draft.receivedBy||'________________')+'\nSignature et cachet',colSpan:2,styles:{minCellHeight:compact?19:27,fillColor:'#ffffff'}}]
    ]:[
      [{ content: 'Sous-total', colSpan: columnCount - 1, styles: { halign: 'right', fillColor: '#ffffff' } }, { content: money(totals.subtotal), styles: { halign: 'right', fillColor: '#ffffff' } }],
      ...(draft.discountRate ? [[{ content: 'Remise (' + draft.discountRate + ' %)', colSpan: columnCount - 1, styles: { halign: 'right' as const, fillColor: '#ffffff' } }, { content: '- ' + money(totals.discount), styles: { halign: 'right' as const, fillColor: '#ffffff' } }]] : []),
      ...(draft.taxEnabled ? [[{ content: 'TVA (' + draft.taxRate + ' %)', colSpan: columnCount - 1, styles: { halign: 'right' as const, fillColor: '#ffffff' } }, { content: money(totals.tax), styles: { halign: 'right' as const, fillColor: '#ffffff' } }]] : []),
      [{ content: 'NET À PAYER', colSpan: columnCount - 1, styles: { halign: 'right', fontStyle: 'bold', fillColor: accent, textColor: onAccent, cellPadding: compact ? 3 : 4 } }, { content: money(totals.total), styles: { halign: 'right', fontStyle: 'bold', fillColor: accent, textColor: onAccent, cellPadding: compact ? 3 : 4 } }],
      ...(draft.notes.trim() ? [[{ content: 'CONDITIONS ET OBSERVATIONS\n' + clean(draft.notes), colSpan: columnCount, styles: { fillColor: '#ffffff', cellPadding: { top: compact ? 3 : 6, bottom: compact ? 2 : 4, left: 1, right: 1 } } }]] : []),
      [{ content: 'Signature et cachet', colSpan: columnCount, styles: { halign: 'right', fillColor: '#ffffff', textColor: '#52657a', minCellHeight: compact ? 15 : 24 } }],
    ],
  })
  // Mesurer avec les polices et largeurs réelles avant de dessiner.
  // Ne jamais exporter une page de clôture sans article, même si les textes sont très longs.
  const lastRow = table.body[table.body.length - 1]!
  const finalBlockHeight = table.getHeadHeight(table.columns) + lastRow.height + table.getFootHeight(table.columns)
  if (finalBlockHeight > doc.internal.pageSize.getHeight() - top - bottom - 0.1) return null
  __drawTable(doc, table)
  }
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i)
    paintPdfFooter(doc,entity,brand,footerPlan,297-bottom+3)
    doc.setFont('BrandSans','normal'); doc.setFontSize(8); doc.setTextColor('#52657a')
    doc.text(i + ' / ' + doc.getNumberOfPages(), 195, 290, { align: 'right' })
    doc.setFillColor(accent)
    if (brand?.code !== 'SIME') doc.rect(0, 294, 210, 3, 'F')
  }
  return doc
}

export function createCashSheetPdf(entity:EntityDraft,sheet:CashSheet,brand?:DocumentBrand){
 const d=cashSheetDocument(sheet)
 const standard=renderProformaPdf(entity,d,false,brand,false,undefined,undefined,sheet)
 if(standard?.getNumberOfPages()===1)return standard
 const compact=renderProformaPdf(entity,d,false,brand,true,undefined,undefined,sheet)
 if(!standard&&!compact)throw new Error('La fiche ne tient pas dans cette mise en page.')
 return !standard?compact!:compact&&compact.getNumberOfPages()<standard.getNumberOfPages()?compact:standard
}

export function preparePdfFooter(doc:jsPDF,entity:EntityDraft,brand?:DocumentBrand){
 const measure=(text:string,size:number,bold=false)=>{
  doc.setFont('BrandSans',bold?'bold':'normal');doc.setFontSize(size)
  return doc.getTextWidth(clean(text))
 }
 const layout=layoutFooter(footerColumns(entity.code,brand),measure)
 const lines=footerTextLines(entity.footer_text).map(text=>({text,size:fitFooterText(text,measure,180)}))
 return {layout,lines,structuredHeight:layout.height,bottom:19+layout.height+lines.length*4}
}
export function paintPdfFooter(doc:jsPDF,entity:EntityDraft,brand:DocumentBrand|undefined,plan:ReturnType<typeof preparePdfFooter>,y:number){
 const accent=/^#[a-f0-9]{6}$/i.test(entity.accent_color)?entity.accent_color:'#173f65'
 const write=(text:string,x:number,yy:number,size:number,color:string,bold=false,align:'left'|'center'='left')=>{
  doc.setFont('BrandSans',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(color);doc.text(clean(text),x,yy,{align})
 }
  function drawContactIcon(icon: ContactIcon, x: number, y: number) {
    // Pictogrammes vectoriels compacts (2,1 mm), indépendants du texte.
    const scale = .55
    const X = (v:number) => x + v*scale
    const Y = (v:number) => y + v*scale
    const line = (a:number,b:number,c:number,d:number) => doc.line(X(a),Y(b),X(c),Y(d))
    const rect = (a:number,b:number,w:number,h:number) => doc.rect(X(a),Y(b),w*scale,h*scale)
    const circle = (a:number,b:number,r:number,style='S') => doc.circle(X(a),Y(b),r*scale,style)
    doc.setDrawColor(accent); doc.setFillColor(accent); doc.setLineWidth(.17)
    if(icon==='mail'){rect(0,.35,3.8,2.7);line(0,.35,1.9,1.8);line(1.9,1.8,3.8,.35)}
    else if(icon==='web'){circle(1.8,1.9,1.7);doc.ellipse(X(1.8),Y(1.9),.75*scale,1.7*scale);line(.1,1.9,3.5,1.9)}
    else if(icon==='pin'){circle(1.8,1.1,1.3);line(.7,1.8,1.8,3.5);line(2.9,1.8,1.8,3.5);circle(1.8,1.1,.35)}
    else if(icon==='phone'){
      doc.roundedRect(X(.75),Y(0),2.2*scale,3.8*scale,.35*scale,.35*scale)
      line(1.35,3.1,2.35,3.1)
    }
    else if(icon==='instagram'){
      doc.roundedRect(X(.15),Y(.15),3.5*scale,3.5*scale,.65*scale,.65*scale)
      circle(1.9,1.9,.85);circle(2.95,.9,.22,'F')
    }
    else if(icon==='facebook'){
      // Silhouette du f Facebook.
      const points=[[2.35,3.8],[2.35,2.15],[3.1,2.15],[3.25,1.45],[2.35,1.45],[2.35,.9],[2.7,.65],[3.25,.65],[3.25,0],[2.65,0],[1.9,.15],[1.55,.65],[1.55,1.45],[.85,1.45],[.85,2.15],[1.55,2.15],[1.55,3.8]]
      doc.path([{op:'m',c:[X(points[0]![0]!),Y(points[0]![1]!)]},...points.slice(1).map(p=>({op:'l',c:[X(p[0]!),Y(p[1]!)]})),{op:'h',c:[]}]);doc.fill()
    }
    else if(icon==='twitter'){
      // Silhouette de l'oiseau Twitter historique (le réseau cité sur le modèle).
      const p = (a:number,b:number) => [X(a),Y(b)]
      const curve = (a:number,b:number,c:number,d:number,e:number,f:number) => ({op:'c',c:[...p(a,b),...p(c,d),...p(e,f)]})
      doc.path([{op:'m',c:p(3.8,.55)},curve(3.55,.72,3.32,.75,3.15,.77),curve(3.47,.53,3.55,.35,3.6,.15),curve(3.35,.33,3.15,.4,2.98,.45),curve(2.45,-.1,1.52,.28,1.75,1.22),curve(1.02,1.18,.5,.8,.12,.35),curve(-.03,.9,.16,1.35,.45,1.55),curve(.28,1.55,.16,1.5,.07,1.42),curve(.06,1.9,.3,2.2,.72,2.3),curve(.55,2.35,.45,2.35,.3,2.31),curve(.48,2.75,.82,2.95,1.15,2.98),curve(.7,3.3,.25,3.44,0,3.4),curve(1,4.02,2.15,3.85,2.8,3.14),curve(3.38,2.55,3.55,1.75,3.52,1.03),curve(3.65,.91,3.75,.72,3.8,.55),{op:'h',c:[]}]);doc.fill()
    }
    else if(icon==='bank'){doc.triangle(X(0),Y(1),X(1.9),Y(0),X(3.8),Y(1));[.6,1.9,3.2].forEach(a=>line(a,1.4,a,3));line(0,3.3,3.8,3.3)}
    else if(icon==='id'){rect(0,.35,3.8,2.8);line(.6,1.35,3.1,1.35);line(.6,2.35,2.6,2.35)}
    else {doc.roundedRect(X(0),Y(.3),1.9*scale,1.6*scale,.5*scale,.5*scale);doc.roundedRect(X(1.8),Y(1.2),1.9*scale,1.6*scale,.5*scale,.5*scale);line(1.4,1.4,2.5,1.7)}
  }

 doc.setDrawColor('#dbe4eb');doc.line(15,y,195,y)
 const {layout,lines,structuredHeight}=plan
 if(structuredHeight){
  doc.setFillColor(brand?.light??'#f0f5f8');doc.roundedRect(15,y+2,180,structuredHeight,1.5,1.5,'F')
  let bandY=y+2
  for(const band of layout.bands){
   let x=15
   for(const {column,width} of band.columns){
    if(x>15.01){doc.setDrawColor(footerSeparatorColor);doc.setLineWidth(.35);doc.setLineDashPattern([],0);doc.line(x,bandY+2,x,bandY+band.height-2)}
    const size=layout.size,mid=x+width/2
    if(column.partner){
     write(column.title,mid,bandY+5,size,accent,true,'center')
     const image=doc.getImageProperties(column.partner)
     const ratio=Math.min((width-6)/image.width,9/image.height)
     doc.addImage(column.partner,image.fileType,mid-image.width*ratio/2,bandY+7,image.width*ratio,image.height*ratio)
     column.caption.forEach((t,i)=>write(t,mid,bandY+19+i*layout.step,size,'#52657a',false,'center'))
    }else {
     write(column.title,x+3,bandY+5,size,accent,true)
     column.lines.forEach((item,i)=>{
      const rowY=bandY+9+i*layout.step
      drawContactIcon(resolveContactIcon(item),x+3,rowY-1.8)
      write(item.text,x+6,rowY,size,'#334155')
     })
    }
    x+=width
   }
   bandY+=band.height
  }
 }
 lines.forEach((line,i)=>write(line.text,15,y+5+structuredHeight+i*4,line.size,'#52657a'))
}
