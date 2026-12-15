<script setup lang="ts">
import DocumentFooter from './DocumentFooter.vue'
import {computed,onMounted,ref,watch} from 'vue'
import {listEntities,readLogo,validateEntity,type AdminEntity,type EntityDraft} from '../../lib/adminEntities'
import {defaultBrand,iconLabels,canToggleDocumentName,showDocumentName, documentSubtitle,type DocumentBrand} from '../../lib/documentBrand'
import {newDelivery,deliveryReference,validateDelivery,deliveryStatusLabel} from '../../lib/delivery'
import {issueDelivery,listDeliveries,readDelivery,updateDeliveryStatus,type DeliveryItem,type SavedDelivery} from '../../lib/deliveryRemote'
import {searchArticles,catalogueLine,type CatalogueArticle} from '../../lib/proformaCatalogue'
import type {Variant} from '../../lib/exportCatalogue'
const entities=ref<AdminEntity[]>([]),selected=ref(''),draft=ref(newDelivery('SIME')),saved=ref<SavedDelivery|null>(null)
const busy=ref(false),ready=ref(false),error=ref(''),notice=ref(''),custom=ref(false)
const historyOpen=ref(false),items=ref<DeliveryItem[]>([]),page=ref(1),total=ref(0),search=ref(''),cancelReason=ref('')
const current=computed(()=>entities.value.find(e=>e.code===selected.value)),personal=ref<EntityDraft>(),personalBrand=ref<DocumentBrand>()
function resetIdentity(){
 if(!current.value){personal.value=undefined;personalBrand.value=undefined;return}
 const {id:_id,document_brand,...entity}=current.value
 personal.value=JSON.parse(JSON.stringify(entity));personalBrand.value=JSON.parse(JSON.stringify(document_brand??defaultBrand(entity.code)))
}
watch(current,resetIdentity,{immediate:true})
watch([selected,()=>draft.value.date],()=>{if(!saved.value)draft.value.reference=deliveryReference(selected.value,draft.value.date)})
const identity=computed(()=>saved.value?.snapshot.entity??personal.value),brand=computed(()=>saved.value?.snapshot.brand??personalBrand.value)
const valid=computed(()=>{try{validateDelivery(draft.value);return true}catch{return false}})
async function init(){
 busy.value=true
 try{entities.value=(await listEntities()).filter(e=>e.is_active);selected.value=entities.value.find(e=>e.code==='SIME')?.code??entities.value[0]?.code??'';ready.value=true}
 catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
onMounted(init)
function reset(){
 if(busy.value||!window.confirm('Nouveau bordereau ? Le brouillon non enregistré sera perdu.'))return
 saved.value=null;if(!current.value)selected.value=entities.value[0]?.code??'';resetIdentity();draft.value=newDelivery(selected.value);cancelReason.value='';error.value='';notice.value=''
}
async function loadHistory(p=1){
 if(busy.value)return
 busy.value=true;error.value=''
 try{const r=await listDeliveries(p,search.value);items.value=r.items;total.value=r.total;page.value=p;historyOpen.value=true}
 catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
async function open(item:DeliveryItem){
 if(busy.value||!window.confirm('Ouvrir ce bordereau ? Le brouillon courant sera remplacé.'))return
 busy.value=true;error.value=''
 try{const r=await readDelivery(item.id);saved.value=r;draft.value=JSON.parse(JSON.stringify(r.snapshot.draft));selected.value=r.entity_code;historyOpen.value=false;cancelReason.value='';notice.value='Bordereau ouvert.'}
 catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
async function issue(){
 if(saved.value||busy.value||!identity.value||!brand.value)return
 if(!window.confirm('Enregistrer ce bordereau ? Les articles seront figés ; aucun stock ne sera débité.'))return
 busy.value=true;error.value=''
 try{validateEntity(identity.value);validateDelivery(draft.value);const {createDeliveryPdf}=await import('../../lib/exportProforma');createDeliveryPdf(identity.value,draft.value,false,brand.value,'Émis');saved.value=await issueDelivery(identity.value,brand.value,draft.value);notice.value='Bordereau enregistré.'}
 catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
async function changeStatus(status:'Livré'|'Annulé'){
 if(!saved.value||busy.value)return
 if(!window.confirm(status==='Livré'?'Confirmer que la remise physique a eu lieu ?':'Annuler ce bordereau ?'))return
 busy.value=true;error.value=''
 try{const r=await updateDeliveryStatus(saved.value,status,cancelReason.value);saved.value={...saved.value,...r};notice.value='Statut enregistré. Aucun mouvement de stock.'}
 catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
async function download(format:'pdf'|'word'){
 if(busy.value||!identity.value||!brand.value||saved.value?.status==='Annulé')return
 busy.value=true;error.value=''
 try{
  if(saved.value){saved.value=await readDelivery(saved.value.id);if(saved.value.status==='Annulé')throw new Error('Bordereau annulé.');draft.value=JSON.parse(JSON.stringify(saved.value.snapshot.draft))}
  validateDelivery(draft.value)
  if(!identity.value||!brand.value)throw new Error('Identité indisponible.')
  if(format==='pdf'){const {createDeliveryPdf}=await import('../../lib/exportProforma');createDeliveryPdf(identity.value,draft.value,false,brand.value,saved.value?.status).save(draft.value.reference+'.pdf')}
  else{const {downloadDeliveryWord}=await import('../../lib/exportProformaWord');downloadDeliveryWord(identity.value,draft.value,false,brand.value,saved.value?.status)}
 }catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
async function upload(event:Event){
 const input=event.target as HTMLInputElement,file=input.files?.[0]
 if(!file||!personal.value||busy.value)return
 busy.value=true
 try{personal.value.logo_data=await readLogo(file)}catch(e){error.value=(e as Error).message}finally{busy.value=false;input.value=''}
}
const catalogue=ref<CatalogueArticle[]>([]),catSearch=ref(''),catOpen=ref(false),catPage=ref(1),catTotal=ref(0)
async function findCatalogue(p=1){
 if(busy.value)return
 catOpen.value=true;busy.value=true;error.value=''
 try{const r=await searchArticles(catSearch.value,p);catalogue.value=r.articles;catPage.value=p;catTotal.value=r.total}
 catch(e){error.value=(e as Error).message}finally{busy.value=false}
}
function addCatalogue(article:CatalogueArticle,variant?:Variant){
 if(saved.value||draft.value.lines.length>=100)return
 const {description,unit}=catalogueLine(article,variant)
 const last=draft.value.lines[draft.value.lines.length-1]
 if(last&&!last.description)draft.value.lines.splice(draft.value.lines.length-1,1,{description,unit,quantity:1})
 else draft.value.lines.push({description,unit,quantity:1})
}
</script>
<template>
<section class="delivery">
 <header><p class="kicker">GESTION ADMINISTRATIVE</p><h1>Bordereaux de livraison</h1><p>Préparer, remettre et suivre les livraisons sans modifier les stocks automatiquement.</p></header>
 <p v-if="error" role="alert" class="error">{{error}}</p><p v-if="notice" role="status" class="ok">{{notice}}</p><p v-if="busy" role="status">Traitement…</p>
 <div v-if="ready" class="actions"><button :disabled="busy" @click="reset">+ Nouveau bordereau</button><button :disabled="busy" @click="historyOpen?historyOpen=false:loadHistory()">{{historyOpen?'Fermer':'Historique des livraisons'}}</button></div>
 <section v-if="historyOpen" class="panel"><h2>Historique partagé</h2><div class="actions"><input v-model="search" placeholder="Client, référence ou entité"/><button :disabled="busy" @click="loadHistory()">Rechercher</button></div>
 <p v-if="!items.length">Aucun document.</p><div v-for="item in items" :key="item.id" class="record"><div><strong>{{item.reference}}</strong><p>{{item.customer}} · {{item.entity_code}} · {{item.document_date}} · {{item.status}}</p></div><button :disabled="busy" @click="open(item)">Ouvrir</button></div>
 <div class="actions"><button :disabled="busy||page<=1" @click="loadHistory(page-1)">Précédent</button><span>Page {{page}} / {{Math.max(1,Math.ceil(total/20))}}</span><button :disabled="busy||page*20>=total" @click="loadHistory(page+1)">Suivant</button></div></section>
 <div v-if="ready&&identity" class="layout">
  <div class="panel"><h2>Informations de livraison</h2><fieldset :disabled="busy||!!saved" class="fields">
   <label>Entité<select v-model="selected"><option v-if="saved&&!current" :value="saved.entity_code">{{identity.name}}</option><option v-for="e in entities" :key="e.code" :value="e.code">{{e.name}}</option></select></label>
   <label>Référence<input v-model="draft.reference" readonly/></label><label>Destinataire<input v-model="draft.customer" maxlength="300"/></label><label>Date<input v-model="draft.date" type="date"/></label>
   <label class="full">Titre<input v-model="draft.title" maxlength="180"/></label><label class="full">Lieu de livraison<textarea v-model="draft.address" maxlength="300" rows="2"/></label>
   <label class="full">Référence commande / pro forma<input v-model="draft.orderReference" maxlength="120"/></label>
   <label>Remis par<input v-model="draft.deliveredBy" maxlength="160"/></label><label>Reçu par (facultatif)<input v-model="draft.receivedBy" maxlength="160"/></label><label class="full">Observations<textarea v-model="draft.notes" maxlength="1000" rows="2"/></label>
  </fieldset>
  <button v-if="!saved" :disabled="busy" @click="custom=!custom">{{custom?'Replier l’identité':'Personnaliser le bordereau'}}</button>
  <fieldset v-if="!saved&&custom&&personal&&personalBrand" :disabled="busy" class="fields">
  <label>Nom affiché<input v-model="personal.name" maxlength="160"/></label><label>Couleur<input v-model="personal.accent_color" type="color"/></label><label class="full">Logo<input type="file" @change="upload" accept="image/png,image/jpeg"/></label><button v-if="personal.logo_data" @click="personal.logo_data=null">Retirer le logo</button>
  <label v-if="canToggleDocumentName(personal)" class="full name-option"><input type="checkbox" :checked="showDocumentName(personal,personalBrand)" @change="personalBrand.showName=($event.target as HTMLInputElement).checked"/> Afficher aussi le nom de l’entité dans l’en-tête</label><label class="full">Sous-titre<input v-model="personalBrand.subtitle" maxlength="200"/></label><label class="full">En-tête<textarea v-model="personal.header_text" maxlength="3000"/></label>
  <div v-for="(group,i) in personalBrand.footer" :key="i" class="full"><label>Titre de rubrique<input v-model="group.title" maxlength="35"/></label><label v-for="(line,j) in group.lines" :key="j">{{iconLabels[line.icon]}}<input v-model="line.text" maxlength="180"/></label></div><label class="full">Pied de page<textarea v-model="personal.footer_text" maxlength="3000"/></label>
  </fieldset>
  <h2>Articles à livrer</h2><div v-if="!saved"><button :disabled="busy" @click="catOpen?catOpen=false:findCatalogue()">Choisir dans le catalogue</button>
  <div v-if="catOpen" class="catalogue"><div class="actions"><input v-model="catSearch" placeholder="Nom du produit"/><button :disabled="busy" @click="findCatalogue()">Rechercher</button></div><div v-for="article in catalogue" :key="article.id" class="record"><div><strong>{{article.name}}</strong><div v-for="variant in article.variants" :key="variant.id">{{variant.label||variant.reference}} <button :disabled="busy" @click="addCatalogue(article,variant)">Ajouter</button></div></div><button v-if="!article.variants.length" :disabled="busy" @click="addCatalogue(article)">Ajouter</button></div><div class="actions"><button :disabled="busy||catPage<=1" @click="findCatalogue(catPage-1)">Précédent</button><button :disabled="busy||catPage*20>=catTotal" @click="findCatalogue(catPage+1)">Suivant</button></div></div></div>
  <fieldset :disabled="busy||!!saved" class="lines"><div v-for="(line,i) in draft.lines" :key="i" class="line"><label>Désignation<textarea v-model="line.description" maxlength="300" rows="2"/></label><label>Unité<input v-model="line.unit" maxlength="40"/></label><label>Quantité<input type="number" v-model.number="line.quantity" min=".001" max="100000" step=".001"/></label><button v-if="!saved" :disabled="draft.lines.length===1" @click="draft.lines.splice(i,1)">Retirer</button></div><button v-if="!saved" :disabled="draft.lines.length>=100" @click="draft.lines.push({description:'',unit:'unité',quantity:1})">+ Ajouter une ligne</button></fieldset>
  <button v-if="!saved" :disabled="busy||!valid" @click="issue">Émettre et enregistrer</button>
  <div v-if="saved?.status==='Émis'" class="actions"><button :disabled="busy" @click="changeStatus('Livré')">Confirmer la livraison</button></div>
  <div v-if="saved&&saved.status!=='Annulé'" class="fields"><label class="full">Motif d’annulation<input v-model="cancelReason" maxlength="300"/></label><button :disabled="busy||!cancelReason.trim()" @click="changeStatus('Annulé')">Annuler</button></div>
  <p v-if="saved?.status==='Annulé'" class="error">Annulé — {{saved.cancellation_reason}}</p>
  </div>
  <aside class="panel"><h2>Aperçu du document</h2><article class="paper" :style="{'--accent':identity.accent_color}"><header class="paper-head"><div><img v-if="identity.logo_data" :src="identity.logo_data" alt="Logo"/><h3 v-if="showDocumentName(identity,brand)">{{identity.name}}</h3><p>{{documentSubtitle(identity.code,brand)}}</p><p>{{identity.header_text}}</p></div><div class="badge">LIVRAISON<small>{{deliveryStatusLabel(saved?.status)}}</small></div></header>
  <h3>{{draft.title}}</h3><div class="info"><strong>Destinataire : {{draft.customer||'—'}}</strong><p>{{draft.date}} · {{draft.reference}}</p></div>
  <table><thead><tr><th>Désignation</th><th>Unité</th><th>Qté</th></tr></thead><tbody><tr v-for="(line,i) in draft.lines" :key="i"><td>{{line.description||'—'}}</td><td>{{line.unit}}</td><td>{{line.quantity}}</td></tr></tbody></table>
  <p v-if="draft.address">Lieu : {{draft.address}}</p><p v-if="draft.orderReference">Référence liée : {{draft.orderReference}}</p><p>{{draft.notes}}</p><div class="signatures"><p>Remis par : {{draft.deliveredBy||'—'}}<br/>Signature et cachet</p><p>Reçu par : {{draft.receivedBy||'—'}}<br/>Signature et cachet</p></div>
<DocumentFooter :entity="identity" :brand="brand" /></article>
  <div class="actions"><button :disabled="busy||!valid||saved?.status==='Annulé'" @click="download('pdf')">Télécharger PDF</button><button :disabled="busy||!valid||saved?.status==='Annulé'" @click="download('word')">Télécharger Word</button></div>
  <small>Les exemplaires non enregistrés portent la mention BROUILLON.</small></aside>
 </div>
</section>
</template>
<style scoped>
.delivery{display:grid;gap:18px;color:#172b42}.kicker{letter-spacing:.12em;font-size:12px;font-weight:700}.layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start}.panel{background:#fff;border:1px solid #dce4eb;border-radius:12px;padding:18px;min-width:0}.fields,.lines{border:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0}.lines{grid-template-columns:1fr}.line{display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:8px;align-items:end;border-bottom:1px solid #dce4eb;padding-bottom:10px}.full{grid-column:1/-1}label{display:grid;gap:5px;font-size:13px;font-weight:600}input,select,textarea{width:100%;min-width:0;padding:10px;border:1px solid #bccada;border-radius:7px;font:inherit}button{background:#173f65;color:white;border:0;border-radius:8px;padding:10px 14px;cursor:pointer}button:not(:disabled):hover,button:not(:disabled):focus-visible{background:#0e2943;color:white}button:disabled{opacity:.55;cursor:default}.actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}.actions input{flex:1}.record{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #dce4eb;padding:10px 0;align-items:center}.record p{margin:5px 0}.error,.ok{padding:12px;border-radius:8px;background:#fcecea;color:#982d24}.ok{background:#e6f5eb;color:#14613a}.paper{border-top:5px solid var(--accent);padding:19px;border-inline:1px solid #dce4eb;border-bottom:1px solid #dce4eb;font-size:13px;margin:12px 0}.paper-head{display:flex;justify-content:space-between;gap:12px;align-items:start}.paper-head img{width:auto;max-width:170px;max-height:65px}.paper p{white-space:pre-wrap;overflow-wrap:anywhere}.badge{background:#f0f5f8;color:var(--accent);font-size:19px;font-weight:700;padding:10px;border-radius:5px}.badge small{display:block;font-size:10px}.info{background:#eef3f7;padding:12px;margin:14px 0;overflow-wrap:anywhere}.paper table{width:100%;border-collapse:collapse;table-layout:fixed;overflow-wrap:anywhere}.paper td,.paper th{padding:9px;text-align:left}.paper th{background:#e8eff5;color:#172b42}.paper th:first-child{width:60%}.paper td{border-bottom:1px solid #e3eaf0}.signatures{display:flex;justify-content:space-between;gap:15px;min-height:75px;margin-top:20px}.paper footer{display:flex;flex-wrap:wrap;gap:9px;border-top:1px solid #dce4eb;padding-top:9px;font-size:9px}.paper footer>div{flex:1;min-width:100px}.paper footer p{margin:3px 0}.paper footer img{max-width:85px;max-height:35px}.paper footer svg{width:10px;height:10px;vertical-align:middle;color:var(--accent)}.catalogue{background:#f1f5f9;padding:10px;margin-top:12px}@media(max-width:1050px){.layout{grid-template-columns:1fr}}@media(max-width:550px){.fields,.line{grid-template-columns:1fr}}

.name-option{display:flex;align-items:center;gap:8px}.name-option input{width:auto}.paper-head img{display:block;margin-bottom:5px}
</style>
