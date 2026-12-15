<script setup lang="ts">
import {computed,onMounted,ref,watch} from 'vue'
import {listEntities,emptyEntity,type AdminEntity} from '../../lib/adminEntities'
import {defaultBrand,canToggleDocumentName,showDocumentName, documentSubtitle,type DocumentBrand} from '../../lib/documentBrand'
import {letterDate,letterFilename,newLetter,validateLetter} from '../../lib/letter'
import DocumentFooter from './DocumentFooter.vue'
const props=defineProps<{simeLogo?:string}>()
const demo=import.meta.env.VITE_ADMIN_DEMO==='true'
const entities=ref<AdminEntity[]>([]),selected=ref(''),draft=ref(newLetter())
const loading=ref(true),busy=ref(false),error=ref('')
const entity=computed(()=>entities.value.find(e=>e.code===selected.value))
const nameOverrides=ref<Record<string,boolean>>({})
const brand=computed(()=>{const base=entity.value?.document_brand??defaultBrand(selected.value);const choice=nameOverrides.value[selected.value];return choice===undefined?base:{...base,showName:choice}})
const dateText=computed(()=>{try{return letterDate(draft.value)}catch{return 'Date à renseigner'}})
const valid=computed(()=>{try{validateLetter(draft.value);return !!entity.value}catch{return false}})
watch(selected,code=>{draft.value.reference=newLetter(code).reference})
onMounted(async()=>{
 try{
  if(demo){
   entities.value=[['SIME','SIME'],['SUTRA','LE SUTRA'],['JEFFERSON','LES RÉSIDENCES JEFFERSON'],['DOLCE_VITA','DOLCE VITA']].map(([code,name])=>({...emptyEntity(),id:code!,code:code!,name:name!,document_brand:defaultBrand(code!)}))
   const sime=entities.value[0]
   if(sime&&props.simeLogo&&/^data:image\/(png|jpeg);base64,/.test(props.simeLogo))sime.logo_data=props.simeLogo
   if(import.meta.env.DEV)try{
    const response=await fetch(import.meta.env.BASE_URL+'src/assets/admin/identites.json.local')
    if(response.ok){const configs=await response.json() as Record<string,DocumentBrand>;for(const e of entities.value){const b=configs[e.code];if(b?.code===e.code){e.document_brand=b;e.accent_color=b.accent;e.logo_data=b.logo}}}
   }catch{/* optional demo assets */}
  }else entities.value=(await listEntities()).filter(e=>e.is_active)
  selected.value=entities.value.find(e=>e.code==='SIME')?.code??entities.value[0]?.code??''
 }catch(e){error.value=e instanceof Error?e.message:'Impossible de charger les entités.'}
 finally{loading.value=false}
})
function reset(){if(window.confirm('Créer un nouveau courrier ? Le texte actuel sera remplacé.')){draft.value=newLetter(selected.value);nameOverrides.value={}}}
async function download(format:'pdf'|'word'){
 if(busy.value||!entity.value)return
 busy.value=true;error.value=''
 try{
  const d=validateLetter(draft.value)
  if(format==='pdf'){
   const {createLetterPdf}=await import('../../lib/exportLetter')
   createLetterPdf(entity.value,d,brand.value,demo).save(letterFilename(d)+'.pdf')
  }else{
   const {downloadLetterWord}=await import('../../lib/exportProformaWord')
   downloadLetterWord(entity.value,d,brand.value,demo)
  }
 }catch(e){error.value=e instanceof Error?e.message:'Export impossible.'}
 finally{busy.value=false}
}
</script>
<template>
 <section class="letters">
  <header><p class="eyebrow">GESTION ADMINISTRATIVE</p><h1>Courrier</h1><p>Rédigez un courrier sur le papier à en-tête de votre entité et téléchargez-le.</p></header>
  <p v-if="error" role="alert" class="error">{{error}}</p>
  <p v-if="loading" role="status">Chargement des entités…</p>
  <p v-else-if="!entity">Aucune entité active disponible.</p>
  <div v-else class="layout">
   <form class="panel fields" @submit.prevent="download('pdf')">
    <div class="section-head full"><h2>Rédaction</h2><button type="button" class="secondary" :disabled="busy" @click="reset">Nouveau courrier</button></div>
    <label class="full">Entité<select v-model="selected" :disabled="busy"><option v-for="e in entities" :key="e.code" :value="e.code">{{e.name}}</option></select></label>
    <label v-if="canToggleDocumentName(entity)" class="full name-option"><input type="checkbox" :checked="showDocumentName(entity,brand)" :disabled="busy" @change="nameOverrides[selected]=($event.target as HTMLInputElement).checked"/> Afficher aussi le nom de l’entité dans l’en-tête</label>
    <label>Ville<input v-model="draft.city" maxlength="80" required/></label>
    <label>Date<input v-model="draft.date" type="date" required/></label>
    <label class="full">Destinataire<textarea v-model="draft.recipient" rows="3" maxlength="350" placeholder="Monsieur le Directeur Général…" required/></label>
    <label class="full">Objet<input v-model="draft.subject" maxlength="250" required/></label>
    <label class="full">Référence<input v-model="draft.reference" maxlength="100"/></label>
    <label class="full">Formule d’appel<input v-model="draft.salutation" maxlength="200"/></label>
    <label class="full">Corps du courrier<textarea v-model="draft.body" rows="12" maxlength="18000" required placeholder="Rédigez votre courrier ici…"/></label>
    <label class="full">Formule de politesse<textarea v-model="draft.closing" rows="3" maxlength="600"/></label>
    <label class="full">Signataire / fonction<textarea v-model="draft.signer" rows="2" maxlength="200" placeholder="Le Chargé Administratif et RH"/></label>
    <div class="actions full"><button :disabled="busy||!valid" type="submit">Télécharger PDF</button><button :disabled="busy||!valid" type="button" class="secondary" @click="download('word')">Télécharger Word</button></div>
    <p class="hint full">Le courrier n’est pas enregistré dans la base. Téléchargez-le avant de quitter cette rubrique.</p>
   </form>
   <aside class="panel"><div class="section-head"><h2>Aperçu du courrier</h2><span>A4 · PDF / Word</span></div>
    <article class="paper" :class="{'sime-paper':entity.code==='SIME'}" :style="{'--accent':entity.accent_color}">
     <header class="letterhead"><div><img v-if="entity.logo_data" :src="entity.logo_data" alt="Logo de l’entité"/><h3 v-if="showDocumentName(entity,brand)">{{entity.name}}</h3><p>{{documentSubtitle(entity.code,brand)}}</p><p>{{entity.header_text}}</p></div><div class="activities"><div v-for="a in brand.activities" :key="a">{{a}} •</div><small v-if="demo">BROUILLON DE TEST</small></div></header>
     <div class="letter-body"><p class="date">{{dateText}}</p><div class="recipient"><strong>À</strong><p>{{draft.recipient||'Destinataire'}}</p></div>
      <p class="subject"><strong>Objet : {{draft.subject||'Objet du courrier'}}</strong></p><p v-if="draft.reference" class="ref">Réf. : {{draft.reference}}</p>
      <p>{{draft.salutation}}</p><p class="body">{{draft.body||'Votre texte…'}}</p><p class="body">{{draft.closing}}</p><p class="signer">{{draft.signer}}</p></div>
     <DocumentFooter :entity="entity" :brand="brand"/>
    </article>
   </aside>
  </div>
 </section>
</template>
<style scoped>
.letters{display:grid;gap:16px;color:#172b42}.eyebrow{font-size:12px;letter-spacing:.12em;font-weight:700;color:#526b82}.layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);align-items:start;gap:20px}.panel{background:#fff;border:1px solid #dce4ec;border-radius:12px;padding:18px;min-width:0}.fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}.full{grid-column:1/-1}.section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}.section-head h2{font-size:16px;margin:0}.section-head span,.hint{font-size:12px;color:#52657a}label{display:grid;gap:5px;font-size:13px;font-weight:600}input,textarea,select{width:100%;min-width:0;border:1px solid #bccada;border-radius:8px;padding:10px;font:inherit;font-weight:400}textarea{resize:vertical}.actions{display:flex;gap:8px;flex-wrap:wrap}button{width:auto;background:#173f65;color:white;border:0;border-radius:8px;padding:10px 14px;cursor:pointer}button:not(:disabled):hover,button:not(:disabled):focus-visible{background:#0e2943;color:white}button.secondary{background:#e7edf3;color:#173f65}button.secondary:hover:not(:disabled){background:#d5e5f2;color:#102f4d}button:disabled{opacity:.5;cursor:default}.error{color:#982d24;background:#fcecea;padding:12px;border-radius:8px}.paper{min-height:680px;padding:22px;background:white;display:flex;flex-direction:column;border:1px solid #dce4ec;border-top:5px solid var(--accent);gap:16px;min-width:0;box-shadow:0 8px 20px #172b4210}.sime-paper{border-top:1px solid #dce4ec;border-left:9px solid var(--accent)}.letterhead{display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid #dce4ec;padding-bottom:12px}.letterhead img{max-width:150px;max-height:66px;object-fit:contain}.letterhead h3{margin:5px 0;color:var(--accent)}.letterhead p{font-size:11px;color:#52657a;white-space:pre-wrap;margin:2px 0}.activities{font-size:10px;text-align:right;color:var(--accent);font-weight:700}.letter-body{text-align:left;font-family:Georgia,'Times New Roman',serif;font-size:13px;color:#171717;line-height:1.65;overflow-wrap:anywhere;white-space:pre-wrap}.letter-body p{margin:0 0 12px}.date,.signer{text-align:right}.recipient{margin:0 0 30px 50%;font-weight:700}.recipient p{margin:2px 0}.letter-body .subject{margin:0}.letter-body .ref{margin-bottom:16px}.body{text-align:left}.signer{font-weight:700;margin-top:32px!important;text-decoration:underline}@media(max-width:1150px){.layout{grid-template-columns:1fr}}@media(max-width:500px){.fields{grid-template-columns:1fr}.paper{padding:12px}.recipient{margin-left:38%}}

.name-option{display:flex;align-items:center;gap:8px}.name-option input{width:auto}.letterhead img{display:block;margin-bottom:5px}
</style>
