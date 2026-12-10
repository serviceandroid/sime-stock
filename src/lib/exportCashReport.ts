import {zipSync,strToU8} from 'fflate'
import {reportMetrics,reportNotes,type CashReport,type ReportSummary} from './cashReport'
type Cell=string|number|null
type Sheet={name:string;rows:Cell[][];widths:number[]}
const f=(value:number)=>new Intl.NumberFormat('fr-FR').format(value).replace(/[\u202f\u00a0]/g,' ')+' FCFA'
const date=(s:string)=>s.split('-').reverse().join('/')
const timestamp=(s:string|null)=>s?new Date(s).toLocaleString('fr-FR',{timeZone:'Africa/Lome'}):'Non effectué'
const metric=(s:ReportSummary,key:typeof reportMetrics[number][0])=>key==='pending_count'?String(s[key]):f(s[key])
export function reportSheets(r:CashReport):Sheet[]{
 return [
  {name:'Synthèse',widths:[65,30],rows:[['SIME Gestion · Rapport de trésorerie',r.summary.name],['Période',date(r.from)+' au '+date(r.to)],['Généré le',timestamp(r.generated_at)],['Indicateur','Valeur (FCFA, sauf nombre)'],...reportMetrics.map(([key,label])=>[label,r.summary[key]])]},
  {name:'Entités',widths:[40,...r.entities.map(()=>26)],rows:[['Indicateur',...r.entities.map(s=>s.name)],...reportMetrics.map(([key,label])=>[label,...r.entities.map(s=>s[key])])]},
  {name:'Évolution',widths:[18,24,24,24],rows:[['Date','Entrées (FCFA)','Sorties (FCFA)','Solde (FCFA)'],...r.trend.map(d=>[d.day,d.inflow,d.outflow,d.balance])]},
  {name:'Rapprochements',widths:[22,30,25,25,25,25,22,24,45,40],rows:[['Entité','Caisse','Solde actuel','Date dernier constat','Solde lors du constat','Montant compté','Écart constaté','Responsable','Observation','Identifiant du constat'],...r.checks.map(c=>[c.entity_code,c.account_name,c.current_balance,timestamp(c.created_at),c.recorded_balance,c.counted_balance,c.difference,c.counted_by,c.observation,c.count_id])]},
  {name:'Méthode',widths:[130],rows:[['Règles de lecture'],...reportNotes.map(n=>[n])]}
 ]
}
const xml=(s:string)=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s
const esc=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const col=(n:number):string=>n<26?String.fromCharCode(65+n):col(Math.floor(n/26)-1)+col(n%26)
export function createCashReportExcel(r:CashReport){
 const sheets=reportSheets(r),files:Record<string,Uint8Array>={}
 const add=(name:string,value:string)=>{files[name]=strToU8(xml(value))}
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pkg='http://schemas.openxmlformats.org/package/2006/relationships'
 add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>')
 add('_rels/.rels','<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>')
 add('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+esc(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>')
 add('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+pkg+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rIdStyles" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>')
 add('xl/styles.xml','<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF173F65"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
 sheets.forEach((s,i)=>{
  const data=s.rows.map((row,j)=>'<row r="'+(j+1)+'">'+row.map((v,k)=>{
   const ref=col(k)+(j+1),header=j===0||(i===0&&j===3)
   return v===null?'<c r="'+ref+'"/>':typeof v==='number'?'<c r="'+ref+'" s="2"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr" s="'+(header?1:0)+'"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>'
  }).join('')+'</row>').join('')
  add('xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+s.widths.map((w,k)=>'<col min="'+(k+1)+'" max="'+(k+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+data+'</sheetData></worksheet>')
 })
 return zipSync(files,{level:6})
}
export function downloadCashReportExcel(r:CashReport){
 const bytes=createCashReportExcel(r)
 const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
 const a=document.createElement('a');a.href=url;a.download='SIME-Tresorerie-'+(r.entity??'GLOBAL')+'-'+r.from+'-'+r.to+'.xlsx';document.body.appendChild(a)
 try{a.click()}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
export async function createCashReportPdf(r:CashReport){
 const [{jsPDF},{autoTable},regular,bold]=await Promise.all([import('jspdf'),import('jspdf-autotable'),import('../assets/fonts/DejaVuSans.ttf?inline'),import('../assets/fonts/DejaVuSans-Bold.ttf?inline')])
 const doc=new jsPDF({orientation:'landscape'})
 doc.addFileToVFS('Report-Regular.ttf',regular.default.split(',')[1]!);doc.addFont('Report-Regular.ttf','Report','normal')
 doc.addFileToVFS('Report-Bold.ttf',bold.default.split(',')[1]!);doc.addFont('Report-Bold.ttf','Report','bold')
 const header=(title:string)=>{doc.setFont('Report','bold');doc.setFontSize(19);doc.setTextColor('#173f65');doc.text(title,14,17);doc.setFont('Report','normal');doc.setFontSize(10);doc.setTextColor('#52657a');doc.text(r.summary.name+' · '+date(r.from)+' au '+date(r.to)+' · Généré le '+timestamp(r.generated_at),14,25)}
 const table=(head:string[],body:string[][],startY=33)=>autoTable(doc,{head:[head],body,startY,margin:{top:19,bottom:16,left:14,right:14},styles:{font:'Report',fontSize:8,overflow:'linebreak',cellPadding:2},headStyles:{fillColor:'#173f65'},alternateRowStyles:{fillColor:'#eef4f8'},rowPageBreak:'avoid'})
 header('SIME Gestion · Rapport de trésorerie')
 table(['Indicateur','Valeur'],reportMetrics.map(([key,label])=>[label,metric(r.summary,key)]))
 doc.addPage();header('Situation par entité')
 table(['Entité','Début','Entrées','Sorties','Fin','Solde actuel','Dépenses brutes','Restitutions'],r.entities.map(s=>[s.name,f(s.opening),f(s.inflow),f(s.outflow),f(s.closing),f(s.current_balance),f(s.expenses),f(s.expense_refunds)]))
 doc.addPage();header('Prêts et avances')
 table(['Entité','Prêts accordés','Avances accordées','Remboursements reçus','À récupérer fin période','À rembourser fin période'],r.entities.map(s=>[s.name,f(s.loans_issued),f(s.advances_issued),f(s.loan_refunds),f(s.receivable),f(s.payable)]))
 doc.addPage();header('Évolution journalière')
 table(['Date','Entrées','Sorties','Solde'],r.trend.map(d=>[date(d.day),f(d.inflow),f(d.outflow),f(d.balance)]))
 doc.addPage();header('Derniers rapprochements')
 table(['Entité / caisse','Solde actuel','Dernier constat','Solde constat','Montant compté','Écart','Responsable / observation'],r.checks.map(c=>[c.entity_code+' / '+c.account_name,f(c.current_balance),timestamp(c.created_at),c.recorded_balance===null?'—':f(c.recorded_balance),c.counted_balance===null?'—':f(c.counted_balance),c.difference===null?'—':f(c.difference),[c.counted_by,c.observation].filter(Boolean).join(' · ')]))
 doc.addPage();header('Méthode et limites')
 table(['Règles de lecture'],reportNotes.map(n=>[n]))
 for(let i=1;i<=doc.getNumberOfPages();i++){doc.setPage(i);doc.setFont('Report','normal');doc.setFontSize(8);doc.setTextColor('#52657a');doc.text('SIME Gestion · Rapport administratif de trésorerie',14,202);doc.text(i+' / '+doc.getNumberOfPages(),283,202,{align:'right'})}
 return doc
}
export async function downloadCashReportPdf(r:CashReport){
 const doc=await createCashReportPdf(r);doc.save('SIME-Tresorerie-'+(r.entity??'GLOBAL')+'-'+r.from+'-'+r.to+'.pdf')
}
