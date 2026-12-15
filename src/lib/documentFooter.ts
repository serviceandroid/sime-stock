import {type ContactLine,type DocumentBrand,type FooterGroup} from './documentBrand'

export const footerSeparatorColor = '#728596'
export const sogemefAccount = 'SOGEMEF : T250 A 01201091100196510165'
const entities = new Set(['SIME','SUTRA','JEFFERSON','DOLCE_VITA'])
const normalized = (s:string) => s.replace(/\s+/g,'').toUpperCase()

/** Non-destructive: existing identities and historical snapshots stay unchanged. */
export function footerGroups(code:string,brand?:DocumentBrand):FooterGroup[]{
 const groups=(brand?.footer??[]).map(g=>({title:g.title,lines:g.lines.flatMap(l=>l.text.split(/\r?\n/).map(text=>({...l,text:text.trim()}))).filter(l=>l.text)}))
 if(entities.has(code)){
  const account=normalized(sogemefAccount)
  // Keep any independently configured bank account; avoid duplicating the requested line.
  const present=groups.some(g=>g.lines.some(l=>normalized(l.text)===account))
  if(!present){
   const target=groups.find(g=>g.lines.some(l=>l.icon==='bank'))??groups.find(g=>/réf|ref|mention|banque/i.test(g.title))
   if(target)target.lines.push({icon:'bank',text:sogemefAccount})
   else groups.push({title:'RÉFÉRENCES',lines:[{icon:'bank',text:sogemefAccount}]})
  }
 }
 return groups.filter(g=>g.lines.length)
}
export interface FooterColumn {title:string;lines:ContactLine[];partner?:string;caption:string[]}
export function footerColumns(code:string,brand?:DocumentBrand):FooterColumn[]{
 const columns:FooterColumn[]=footerGroups(code,brand).map(g=>({...g,caption:[]}))
 if(brand?.partnerLogo)columns.push({title:'PARTENAIRE',lines:[],partner:brand.partnerLogo,caption:(brand.partnerCaption??'').split(/\r?\n/).filter(Boolean)})
 return columns
}
export interface FooterBand {columns:{column:FooterColumn;width:number}[];height:number}
export interface FooterLayout {size:number;bands:FooterBand[];height:number;step:number}
type Measure=(text:string,size:number,bold?:boolean)=>number

/** Widths in mm, measured with the export font. Nothing is split or truncated.
 * A second band is only used when custom content cannot reasonably fit across one row. */
export function layoutFooter(columns:FooterColumn[],measure:Measure,width=180):FooterLayout{
 const stepFor=(size:number)=>Math.max(3.2,size*.46)
 const needed=(c:FooterColumn,size:number)=>Math.max(
  measure(c.title,size,true),...c.lines.map(l=>measure(l.text,size)+3.4),
  ...(c.partner?[23,...c.caption.map(t=>measure(t,size))]:[])
 )+6
 let size=7.5
 while(size>6&&columns.reduce((n,c)=>n+needed(c,size),0)>width)size-=.25
 const step=stepFor(size)
 const rows:FooterColumn[][]=[]
 for(const c of columns){
  if(needed(c,size)>width)throw new Error('Une ligne du pied de page est trop longue pour le format A4. Raccourcissez cette ligne.')
  const last=rows[rows.length-1]
  if(!last||last.reduce((n,item)=>n+needed(item,size),0)+needed(c,size)>width)rows.push([c])
  else last.push(c)
 }
 const bands=rows.map(row=>{
  const widths=row.map(c=>needed(c,size)),remaining=width-widths.reduce((a,b)=>a+b,0)
  // Reserve the compact partner column; give extra width to the contact/reference columns.
  const weight=row.map((c,i)=>c.partner&&row.length>1?0:widths[i]!)
  const sum=weight.reduce((a,b)=>a+b,0)
  const items=row.map((column,i)=>({column,width:widths[i]!+(sum?remaining*weight[i]!/sum:remaining/row.length)}))
  const height=Math.max(...row.map(c=>c.partner?19+c.caption.length*step:9+c.lines.length*step))
  return {columns:items,height}
 })
 return {size,bands,step,height:bands.reduce((n,b)=>n+b.height,0)}
}
export function footerTextLines(text:string){return text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)}
export function fitFooterText(text:string,measure:Measure,width:number,preferred=8){
 let size=preferred
 while(size>5.5&&measure(text,size)>width)size-=.25
 if(measure(text,size)>width)throw new Error('Une ligne du pied personnalisé est trop longue pour le format A4.')
 return size
}
