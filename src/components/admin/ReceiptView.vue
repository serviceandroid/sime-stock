<script setup lang="ts">
import DocumentFooter from './DocumentFooter.vue'
import {computed,onMounted,ref,watch} from 'vue'
import {listEntities,readLogo,validateEntity,type AdminEntity,type EntityDraft} from '../../lib/adminEntities'
import {defaultBrand,iconLabels,canToggleDocumentName,showDocumentName, documentSubtitle,type DocumentBrand} from '../../lib/documentBrand'
import {newReceipt,receiptReference,validateReceipt,paymentMethods,amountInWords} from '../../lib/receipt'
import {money} from '../../lib/proforma'
import {issueReceipt,listReceipts,readReceipt,cancelReceipt,type ReceiptItem,type SavedReceipt} from '../../lib/receiptRemote'
const entities=ref<AdminEntity[]>([]),selected=ref(''),draft=ref(newReceipt('SIME'))
const saved=ref<SavedReceipt|null>(null),busy=ref(false),error=ref(''),notice=ref(''),ready=ref(false)
const historyOpen=ref(false),items=ref<ReceiptItem[]>([]),page=ref(1),total=ref(0),search=ref(''),cancelReason=ref('')
const current=computed(()=>entities.value.find(e=>e.code===selected.value))
const personal=ref<EntityDraft>(),personalBrand=ref<DocumentBrand>(),customize=ref(false)
function resetIdentity(){
 if(!current.value){personal.value=undefined;personalBrand.value=undefined;return}
 const {id:_id,document_brand,...entity}=current.value
 personal.value=JSON.parse(JSON.stringify(entity))
 personalBrand.value=JSON.parse(JSON.stringify(document_brand??defaultBrand(entity.code)))
}
watch(current,resetIdentity,{immediate:true})
const identity=computed(()=>saved.value?.snapshot.entity??personal.value)
const brand=computed(()=>saved.value?.snapshot.brand??personalBrand.value)
async function uploadLogo(event:Event){
 const input=event.target as HTMLInputElement,file=input.files?.[0]
 if(!file||!personal.value||saved.value||busy.value)return
 busy.value=true
 try{personal.value.logo_data=await readLogo(file)}
 catch(e){error.value=e instanceof Error?e.message:'Logo illisible.'}
 finally{busy.value=false;input.value=''}
}
const words=computed(()=>{try{return amountInWords(draft.value.amount)}catch{return '—'}})
const valid=computed(()=>{try{validateReceipt(draft.value);return true}catch{return false}})
watch([selected,()=>draft.value.date],()=>{if(!saved.value)draft.value.reference=receiptReference(selected.value,draft.value.date)})
async function init(){
 busy.value=true;error.value=''
 try{entities.value=(await listEntities()).filter(e=>e.is_active);selected.value=entities.value.find(e=>e.code==='SIME')?.code??entities.value[0]?.code??'';ready.value=true}
 catch(e){error.value=e instanceof Error?e.message:'Entités indisponibles.'}
 finally{busy.value=false}
}
onMounted(init)
async function loadHistory(p=1){
 if(busy.value)return
 busy.value=true;error.value=''
 try{const result=await listReceipts(p,search.value);items.value=result.items;page.value=p;total.value=result.total;historyOpen.value=true}
 catch(e){error.value=e instanceof Error?e.message:'Historique indisponible.'}
 finally{busy.value=false}
}
function reset(){
 if(busy.value||!window.confirm('Créer un nouveau reçu ? Les modifications du brouillon non enregistré seront perdues.'))return
 saved.value=null;if(!current.value)selected.value=entities.value[0]?.code??'';resetIdentity();draft.value=newReceipt(selected.value);cancelReason.value='';error.value='';notice.value=''
}
async function issue(){
 if(busy.value||saved.value||!identity.value||!brand.value)return
 try{validateReceipt(draft.value)}catch(e){error.value=(e as Error).message;return}
 if(!window.confirm('Confirmez-vous avoir réellement reçu ce montant ? Le reçu émis ne pourra plus être modifié, uniquement annulé.'))return
 busy.value=true;error.value='';notice.value=''
 try{validateEntity(identity.value);const {createReceiptPdf}=await import('../../lib/exportProforma');createReceiptPdf(identity.value,draft.value,false,brand.value,true);saved.value=await issueReceipt(identity.value,brand.value,draft.value);notice.value='Reçu enregistré. Aucun mouvement de caisse n’a été créé.'}
 catch(e){error.value=e instanceof Error?e.message:'Émission impossible.'}
 finally{busy.value=false}
}
async function open(item:ReceiptItem){
 if(busy.value||!window.confirm('Ouvrir ce reçu ? Le brouillon courant sera remplacé.'))return
 busy.value=true;error.value=''
 try{const record=await readReceipt(item.id);saved.value=record;draft.value=JSON.parse(JSON.stringify(record.snapshot.draft));selected.value=record.entity_code;cancelReason.value='';notice.value='Reçu ouvert.';historyOpen.value=false}
 catch(e){error.value=e instanceof Error?e.message:'Ouverture impossible.'}
 finally{busy.value=false}
}
async function cancel(){
 if(busy.value||saved.value?.status!=='Émis')return
 if(!cancelReason.value.trim()){error.value='Renseignez le motif d’annulation.';return}
 if(!window.confirm('Annuler définitivement ce reçu ?'))return
 busy.value=true;error.value=''
 try{await cancelReceipt(saved.value.id,cancelReason.value);saved.value={...saved.value,status:'Annulé',cancellation_reason:cancelReason.value};notice.value='Reçu annulé. Aucun remboursement automatique.'}
 catch(e){error.value=e instanceof Error?e.message:'Annulation impossible.'}
 finally{busy.value=false}
}
async function download(format:'pdf'|'word'){
 if(busy.value||!identity.value||!brand.value||saved.value?.status==='Annulé')return
 busy.value=true;error.value=''
 try{
  if(saved.value){
    saved.value=await readReceipt(saved.value.id)
    if(saved.value.status==='Annulé')throw new Error('Ce reçu a été annulé et ne peut plus être réexporté.')
    draft.value=JSON.parse(JSON.stringify(saved.value.snapshot.draft))
  }
  validateReceipt(draft.value)
  const issued=saved.value?.status==='Émis'
  if(!identity.value||!brand.value)throw new Error('Identité indisponible.')
  if(format==='pdf'){const {createReceiptPdf}=await import('../../lib/exportProforma');createReceiptPdf(identity.value,draft.value,false,brand.value,issued).save('RECU-'+draft.value.reference+'.pdf')}
  else{const {downloadReceiptWord}=await import('../../lib/exportProformaWord');downloadReceiptWord(identity.value,draft.value,false,brand.value,issued)}
 }catch(e){error.value=e instanceof Error?e.message:'Export impossible.'}
 finally{busy.value=false}
}
</script>
<template>
 <section class="receipts">
  <header><p class="kicker">GESTION ADMINISTRATIVE</p><h1>Reçus de paiement</h1><p>Préparez un reçu, puis confirmez uniquement un paiement réellement reçu. Aucun mouvement de caisse ou de stock automatique.</p></header>
  <p v-if="error" class="error" role="alert">{{error}}</p><p v-if="notice" class="ok" role="status">{{notice}}</p>
  <p v-if="busy" role="status">Traitement en cours…</p>
  <nav v-if="ready" class="actions"><button type="button" :disabled="busy" @click="reset">+ Nouveau reçu</button><button type="button" :disabled="busy" @click="historyOpen?historyOpen=false:loadHistory()">{{historyOpen?'Fermer l’historique':'Historique des reçus'}}</button></nav>
  <section v-if="historyOpen" class="panel"><h2>Historique partagé</h2><div class="actions"><input v-model="search" placeholder="Client, référence, entité…" @keydown.enter.prevent="loadHistory()"/><button :disabled="busy" @click="loadHistory()">Rechercher</button></div>
    <p v-if="!items.length">Aucun reçu.</p><div v-for="item in items" :key="item.id" class="record"><div><strong>{{item.reference}}</strong><p>{{item.customer}} · {{item.entity_code}} · {{item.document_date}} · {{money(item.amount)}} · {{item.status}}</p></div><button :disabled="busy" @click="open(item)">Ouvrir</button></div>
    <div class="actions"><button :disabled="busy||page<=1" @click="loadHistory(page-1)">Précédent</button><span>Page {{page}} / {{Math.max(1,Math.ceil(total/20))}}</span><button :disabled="busy||page*20>=total" @click="loadHistory(page+1)">Suivant</button></div>
  </section>
  <div v-if="ready&&identity" class="layout">
    <div class="panel"><h2>{{saved?'Reçu '+saved.status.toLowerCase():'Préparer un reçu'}}</h2>
      <fieldset :disabled="busy||!!saved" class="fields">
        <label>Entité<select v-model="selected"><option v-if="saved&&!current" :value="saved.entity_code">{{identity.name}}</option><option v-for="e in entities" :key="e.code" :value="e.code">{{e.name}}</option></select></label>
        <label>Référence<input v-model="draft.reference" readonly/></label>
        <label>Reçu de / client<input v-model="draft.customer" maxlength="300" required/></label>
        <label>Date du paiement<input v-model="draft.date" type="date" required/></label>
        <label class="full">Motif du paiement<textarea v-model="draft.reason" maxlength="300" rows="2" required placeholder="Ex. Acompte pour entretien des locaux"/></label>
        <label>Montant reçu (FCFA)<input v-model.number="draft.amount" type="number" min="1" max="999999999" step="1" required/></label>
        <label>Mode de paiement<select v-model="draft.method"><option v-for="method in paymentMethods" :key="method">{{method}}</option></select></label>
        <label>Référence de paiement / facture<input v-model="draft.paymentReference" maxlength="120"/></label>
        <label>Reçu par<input v-model="draft.receivedBy" maxlength="160" required/></label>
        <label class="full">Observations<textarea v-model="draft.notes" maxlength="500" rows="2"/></label>
      </fieldset>
      <button v-if="!saved" type="button" :disabled="busy" @click="customize=!customize">{{customize?'Replier l’identité':'Personnaliser l’identité de ce reçu'}}</button>
      <fieldset v-if="customize&&!saved&&personal&&personalBrand" :disabled="busy" class="fields">
        <label>Nom affiché<input v-model="personal.name" maxlength="160"/></label><label>Couleur<input v-model="personal.accent_color" type="color"/></label>
        <label class="full">Logo<input type="file" accept="image/png,image/jpeg" @change="uploadLogo"/></label><button v-if="personal.logo_data" type="button" @click="personal.logo_data=null">Retirer le logo</button>
        <label v-if="canToggleDocumentName(personal)" class="full name-option"><input type="checkbox" :checked="showDocumentName(personal,personalBrand)" @change="personalBrand.showName=($event.target as HTMLInputElement).checked"/> Afficher aussi le nom de l’entité dans l’en-tête</label><label class="full">Sous-titre<input v-model="personalBrand.subtitle" maxlength="200"/></label><label class="full">En-tête<textarea v-model="personal.header_text" maxlength="3000"/></label>
        <div v-for="(group,i) in personalBrand.footer" :key="i" class="full"><label>Titre de rubrique<input v-model="group.title" maxlength="35"/></label><label v-for="(line,j) in group.lines" :key="j">{{iconLabels[line.icon]}}<input v-model="line.text" maxlength="180"/></label></div>
        <label class="full">Pied de page<textarea v-model="personal.footer_text" maxlength="3000"/></label>
      </fieldset>
      <button v-if="!saved" :disabled="busy||!valid" @click="issue">Confirmer le paiement et enregistrer le reçu</button>
      <div v-if="saved?.status==='Émis'" class="cancel"><label>Motif d’annulation<input v-model="cancelReason" maxlength="300"/></label><button :disabled="busy||!cancelReason.trim()" @click="cancel">Annuler le reçu</button></div>
      <p v-if="saved?.status==='Annulé'" class="error">Annulé — {{saved.cancellation_reason}}</p>
    </div>
    <aside class="panel"><h2>Aperçu du reçu</h2>
      <article class="paper" :style="{'--accent':identity.accent_color}">
        <header class="paper-head"><div><img v-if="identity.logo_data" :src="identity.logo_data" alt="Logo"/><h3 v-if="showDocumentName(identity,brand)">{{identity.name}}</h3><p>{{documentSubtitle(identity.code,brand)}}</p><p>{{identity.header_text}}</p></div><div class="badge">REÇU<small>{{saved?.status==='Annulé'?'ANNULÉ':saved?'PAIEMENT REÇU':'BROUILLON'}}</small></div></header>
        <div class="info"><strong>Reçu de : {{draft.customer||'—'}}</strong><p>Date : {{draft.date}} · {{draft.reference}}</p></div>
        <p><strong>Motif :</strong> {{draft.reason||'—'}}</p><p><strong>Mode :</strong> {{draft.method}}</p><p v-if="draft.paymentReference">Réf. paiement : {{draft.paymentReference}}</p>
        <div class="amount"><span>MONTANT REÇU</span><strong>{{money(draft.amount||0)}}</strong></div><p>{{words}}</p><p>Reçu par : {{draft.receivedBy||'—'}}</p><p>{{draft.notes}}</p><p class="signature">Signature et cachet du réceptionnaire</p>
<DocumentFooter :entity="identity" :brand="brand" />
      </article>
      <div class="actions"><button :disabled="busy||!valid||saved?.status==='Annulé'" @click="download('pdf')">Télécharger PDF</button><button :disabled="busy||!valid||saved?.status==='Annulé'" @click="download('word')">Télécharger Word</button></div>
      <small>Avant enregistrement, le document porte la mention BROUILLON. Un reçu annulé ne peut pas être réexporté.</small>
    </aside>
  </div>
 </section>
</template>
<style scoped>
.receipts{display:grid;gap:18px;color:#172b42}.kicker{letter-spacing:.12em;font-size:12px;font-weight:700}.layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start}.panel{background:#fff;border:1px solid #dce4eb;border-radius:12px;padding:18px;min-width:0}.fields{border:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}.full{grid-column:1/-1}label{display:grid;gap:5px;font-size:13px;font-weight:600}input,select,textarea{width:100%;min-width:0;padding:10px;border:1px solid #bccada;border-radius:7px;font:inherit}button{background:#173f65;color:white;border:0;border-radius:8px;padding:10px 14px;cursor:pointer}button:not(:disabled):hover,button:not(:disabled):focus-visible{background:#0e2943;color:#fff}button:disabled{opacity:.55;cursor:default}.actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.actions input{flex:1}.record{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #dce4eb;padding:10px 0;align-items:center}.record p{margin:5px 0}.error,.ok{padding:12px;border-radius:8px;background:#fcecea;color:#982d24}.ok{background:#e6f5eb;color:#14613a}.paper{border-top:5px solid var(--accent);padding:19px;border-inline:1px solid #dce4eb;border-bottom:1px solid #dce4eb;font-size:13px;margin:12px 0}.paper-head{display:flex;justify-content:space-between;gap:12px;align-items:start}.paper-head img{width:auto;max-width:180px;max-height:65px}.paper p{white-space:pre-wrap;overflow-wrap:anywhere}.badge{background:#f0f5f8;color:var(--accent);font-size:20px;font-weight:700;padding:10px;border-radius:5px;min-width:100px}.badge small{display:block;font-size:10px}.info{background:#eef3f7;padding:12px;margin:14px 0;overflow-wrap:anywhere}.amount{background:#eef3f7;border-left:4px solid var(--accent);padding:12px;display:flex;justify-content:space-between;gap:6px;color:#172b42}.amount strong{font-size:17px}.signature{text-align:right;min-height:54px;margin-top:22px}.paper footer{display:flex;flex-wrap:wrap;gap:9px;border-top:1px solid #dce4eb;padding-top:9px;font-size:9px}.paper footer>div{flex:1;min-width:100px}.paper footer p{margin:3px 0}.paper footer svg{width:10px;height:10px;vertical-align:middle;color:var(--accent)}.paper footer img{max-width:85px;max-height:35px}.cancel{display:grid;gap:8px;margin-top:18px}@media(max-width:1050px){.layout{grid-template-columns:1fr}}@media(max-width:550px){.fields{grid-template-columns:1fr}}

.name-option{display:flex;align-items:center;gap:8px}.name-option input{width:auto}.paper-head img{display:block;margin-bottom:5px}
</style>
