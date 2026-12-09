<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { listEntities, emptyEntity, readLogo, type EntityDraft } from '../../lib/adminEntities'
import { defaultBrand, draftReference, newReferenceToken, iconLabels, iconPaths, resolveContactIcon, type DocumentBrand } from '../../lib/documentBrand'
import { calculateProforma, money, newLine, newProforma, hasArticleImages, readArticleImage, type ProformaLine } from '../../lib/proforma'

const props = defineProps<{ simeLogo?: string }>()
const demo = import.meta.env.VITE_ADMIN_DEMO === 'true'
const entities = ref<EntityDraft[]>([])
const selected = ref('')
const draft = ref(newProforma())
const error = ref('')
const loading = ref(true)
const brandingOpen = ref(true)
const logoBusy = ref(false)
const imageBusy = ref(false)
const showVisuals = computed(() => hasArticleImages(draft.value))
const exporting = ref(false)
const logoTouched = new Set<string>()
const brands = ref<Record<string, DocumentBrand>>({})
const brand = computed(() => brands.value[selected.value])
const token = ref(newReferenceToken())
const automaticReference = ref(true)
watch([selected, () => draft.value.date, token, automaticReference], () => {
  if (automaticReference.value) draft.value.reference = draftReference(selected.value,draft.value.date,token.value)
})

const entity = computed(() => entities.value.find(e => e.code === selected.value))
const accentInk = computed(() => {
  const hex = entity.value?.accent_color ?? '#173f65'
  const rgb = hex.slice(1).match(/../g)?.map(v => parseInt(v,16)/255) ?? [0,0,0]
  const lin = rgb.map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4)
  return .2126*lin[0]!+.7152*lin[1]!+.0722*lin[2]! > .179 ? '#13283c' : '#fff'
})
const totals = computed(() => {
  try { return calculateProforma(draft.value) } catch { return null }
})
onMounted(async () => {
  try {
    entities.value = demo
      ? [['SIME','SIME'], ['SUTRA','LE SUTRA'], ['JEFFERSON','LES RÉSIDENCES JEFFERSON'], ['DOLCE_VITA','DOLCE VITA']].map(([code, name]) => ({ ...emptyEntity(), code: code!, name: name!, header_text: '', accent_color: code === 'SUTRA' ? '#176658' : code === 'JEFFERSON' ? '#3c516a' : code === 'DOLCE_VITA' ? '#9a7252' : '#075581' }))
      : (await listEntities()).filter(e => e.is_active)
    for(const e of entities.value) brands.value[e.code] = defaultBrand(e.code)
    if(import.meta.env.DEV && demo) {
      try {
        const response = await fetch(import.meta.env.BASE_URL + 'src/assets/admin/identites.json.local')
        if (!response.ok) throw new Error('absent')
        const data = await response.json() as Record<string, DocumentBrand>
        for(const e of entities.value) {
          const config = data[e.code]
          if(config?.code === e.code && Array.isArray(config.footer) && Array.isArray(config.activities)) {
            brands.value[e.code] = config
            e.logo_data = config.logo
            e.accent_color = config.accent
          }
        }
      } catch { /* default empty contact fields remain editable */ }
    }
    selected.value = entities.value[0]?.code ?? ''
    useSimeLogo()
  } catch { error.value = 'Les entités sont indisponibles. Vérifiez la base de test.' }
  finally { loading.value = false }
})
function useSimeLogo() {
  const sime = entities.value.find(e => e.code === 'SIME')
  if (demo && sime && !logoTouched.has('SIME') && props.simeLogo && /^data:image\/(png|jpeg);base64,/.test(props.simeLogo)) sime.logo_data = props.simeLogo
}
watch(() => props.simeLogo, useSimeLogo)
async function uploadLogo(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const target = entity.value
  if (!file || !target) return
  logoBusy.value = true
  error.value = ''
  try { target.logo_data = await readLogo(file); logoTouched.add(target.code) }
  catch (e) { error.value = e instanceof Error ? e.message : 'Logo illisible.' }
  finally { logoBusy.value = false; input.value = '' }
}
async function uploadArticle(event: Event, line: ProformaLine) {
  const input=event.target as HTMLInputElement
  const file=input.files?.[0]
  if (!file) return
  imageBusy.value=true; error.value=''
  try { line.image_data=await readArticleImage(file) }
  catch(e) { error.value=e instanceof Error?e.message:'Visuel illisible.' }
  finally { imageBusy.value=false; input.value='' }
}
function removeLogo() {
  if (!entity.value) return
  logoTouched.add(entity.value.code)
  entity.value.logo_data = null
}
async function exportPdf() {
  if (exporting.value || logoBusy.value || imageBusy.value) return
  exporting.value = true
  error.value = ''
  try {
    if (!entity.value) throw new Error('Choisissez une entité.')
    const { createProformaPdf } = await import('../../lib/exportProforma')
    if (!entity.value) throw new Error('Choisissez une entité.')
    createProformaPdf(entity.value, draft.value, demo, brand.value).save('PROFORMA-BROUILLON-' + entity.value.code + '-' + draft.value.date + '.pdf')
  } catch (e) { error.value = e instanceof Error ? e.message : 'Export impossible.' } finally { exporting.value = false }
}
</script>
<template>
  <section class="proforma">
    <header><p class="eyebrow">GESTION ADMINISTRATIVE</p><h1>Créer une pro forma</h1><p>Préparation et export de brouillons administratifs. Aucun paiement ni mouvement de stock.</p></header>
    <p v-if="demo" class="demo" role="status">MODE DÉMONSTRATION — aucune lecture ou écriture administrative dans Supabase. Utilisez des données fictives.</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading" role="status">Chargement des entités…</p>
    <p v-else-if="!entities.length">Aucune entité active disponible.</p>
    <form v-else class="editor-layout" @submit.prevent="exportPdf">
    <div class="editor">
      <section class="panel fields">
        <h2 class="full">01 · Informations du document</h2>
        <label>Entité<select v-model="selected" required><option v-for="e in entities" :key="e.code" :value="e.code">{{ e.name }}</option></select></label>
        <label>Titre de la prestation<input v-model="draft.title" required maxlength="180" placeholder="Ex. Entretien des locaux" /></label>
        <label>Client<textarea v-model="draft.customer" required maxlength="300" rows="2" /></label>
        <label>Date<input v-model="draft.date" type="date" required /></label>
        <label>Référence du brouillon<input v-model="draft.reference" :readonly="automaticReference" maxlength="60" /></label>
        <label class="check"><input v-model="automaticReference" type="checkbox" /> Générer automatiquement la référence</label>
        <button v-if="automaticReference" type="button" class="light compact" @click="token = newReferenceToken()">Nouvelle référence</button>
      </section>
      <section v-if="entity" class="panel branding">
        <div class="section-head"><h2>02 · Identité du document</h2><button type="button" class="light compact" :aria-expanded="brandingOpen" @click="brandingOpen = !brandingOpen">{{ brandingOpen ? 'Replier' : 'Personnaliser' }}</button></div>
        <p class="hint">Les modifications s’appliquent à ce brouillon, sans modifier les paramètres enregistrés.</p>
        <div v-if="brandingOpen" class="fields">
          <label>Nom affiché<input v-model="entity.name" required maxlength="160" /></label>
          <label>Couleur du document<input v-model="entity.accent_color" type="color" /></label>
          <label class="full">Logo de l’entité<input :key="entity.code" type="file" accept="image/png,image/jpeg" :disabled="logoBusy" @change="uploadLogo" /></label>
          <div v-if="entity.logo_data" class="logo-tools full"><img :src="entity.logo_data" alt="Logo sélectionné" /><button type="button" class="light compact" :disabled="logoBusy" @click="removeLogo">Retirer le logo</button></div>
          <label class="full">En-tête personnalisé<textarea v-model="entity.header_text" rows="3" maxlength="3000" placeholder="Adresse, contacts, e-mail, mentions…" /></label>
          <template v-if="brand">
            <label class="full">Sous-titre de l’entité<input v-model="brand.subtitle" maxlength="200" /></label>
            <div v-for="(group,g) in brand.footer" :key="g" class="full foot-edit">
              <label>Titre de la rubrique<input v-model="group.title" maxlength="35" /></label>
              <label v-for="(entry,j) in group.lines" :key="j">{{ iconLabels[entry.icon] }}<input v-model="entry.text" maxlength="180" /></label>
            </div>
          </template>
          <label class="full">Pied de page personnalisé<textarea v-model="entity.footer_text" rows="3" maxlength="3000" placeholder="Coordonnées, conditions, mentions…" /></label>
        </div>
      </section>
      <section class="panel">
        <h2>03 · Articles et prestations</h2>
        <label class="check"><input v-model="draft.includeImages" type="checkbox" /> Inclure les visuels des articles dans le document</label>
        <div v-for="(line, i) in draft.lines" :key="i" class="line">
          <label>Désignation<input v-model="line.description" required maxlength="300" /></label>
          <label>Unité<input v-model="line.unit" required maxlength="40" /></label>
          <label>Quantité<input v-model.number="line.quantity" type="number" min="0.001" max="100000" step="0.001" required /></label>
          <label>Prix unitaire (FCFA)<input v-model.number="line.unitPrice" type="number" min="0" max="100000000" step="1" required /></label>
          <div class="line-visual full">
            <img v-if="line.image_data" :src="line.image_data" alt="Visuel de l’article" />
            <label>Visuel facultatif (PNG / JPEG)<input type="file" accept="image/png,image/jpeg" :disabled="imageBusy" @change="uploadArticle($event,line)" /></label>
            <button v-if="line.image_data" type="button" class="light compact" :disabled="imageBusy" @click="line.image_data = null">Retirer le visuel</button>
          </div>
          <div><small>Montant</small><strong>{{ totals ? money(totals.amounts[i]!) : '—' }}</strong></div>
          <button type="button" class="light" :disabled="draft.lines.length === 1" @click="draft.lines.splice(i, 1)">Retirer</button>
        </div>
        <button type="button" class="light" :disabled="draft.lines.length >= 100" @click="draft.lines.push(newLine())">+ Ajouter une ligne</button>
      </section>
      <section class="panel fields">
        <h2 class="full">04 · Conditions commerciales</h2>
        <label>Remise (%)<input v-model.number="draft.discountRate" type="number" min="0" max="100" step="0.01" required /></label>
        <label class="check"><input v-model="draft.taxEnabled" type="checkbox" /> Ajouter une TVA (taux saisi manuellement)</label>
        <label v-if="draft.taxEnabled">Taux TVA (%)<input v-model.number="draft.taxRate" type="number" min="0" max="100" step="0.01" required /></label>
        <label>Conditions et observations<textarea v-model="draft.notes" rows="3" maxlength="1000" /></label>
      </section>
    </div>
    <aside v-if="entity" class="preview-column">
      <div class="preview-heading"><h2>Aperçu du document</h2><span>A4 · PDF</span></div>
      <section class="paper" :class="{ 'sime-paper': entity.code === 'SIME' }" :style="{ '--accent': entity.accent_color, '--on-accent': accentInk }">
        <div class="paper-head">
          <div><img v-if="entity.logo_data" :src="entity.logo_data" alt="Logo de l’entité" /><h2>{{ entity.name }}</h2><p v-if="brand">{{ brand.subtitle }}</p><p class="multiline">{{ entity.header_text }}</p></div>
          <div><ul v-if="brand?.activities.length" class="activities"><li v-for="activity in brand.activities" :key="activity">{{ activity }} ·</li></ul><div class="document-type"><strong>PRO FORMA</strong><small>{{ demo ? 'BROUILLON DE TEST' : 'BROUILLON' }}</small></div></div>
        </div>
        <h3 class="paper-title">{{ draft.title || 'Titre de la prestation' }}</h3>
        <div class="client-box"><div><small>CLIENT</small><strong class="multiline">{{ draft.customer || 'Client' }}</strong></div><div><small>DATE</small><strong>{{ draft.date.split('-').reverse().join('/') }}</strong><small>RÉFÉRENCE</small><span>{{ draft.reference || '—' }}</span></div></div>
        <div class="table-scroll"><table><thead><tr><th v-if="showVisuals" scope="col">Visuel</th><th>Désignation</th><th>Unité</th><th>Qté</th><th>P.U.</th><th>Montant</th></tr></thead><tbody>
          <tr v-for="(line,i) in draft.lines" :key="i"><td v-if="showVisuals" class="visual-cell"><img v-if="line.image_data" :src="line.image_data" alt="Visuel de l’article" /></td><td>{{ line.description || 'Article / prestation' }}</td><td>{{ line.unit }}</td><td>{{ line.quantity }}</td><td>{{ money(line.unitPrice) }}</td><td>{{ totals ? money(totals.amounts[i]!) : '—' }}</td></tr>
        </tbody></table></div>
        <dl v-if="totals"><dt>Sous-total</dt><dd>{{ money(totals.subtotal) }}</dd><template v-if="draft.discountRate"><dt>Remise ({{ draft.discountRate }} %)</dt><dd>− {{ money(totals.discount) }}</dd></template><template v-if="draft.taxEnabled"><dt>TVA ({{ draft.taxRate }} %)</dt><dd>{{ money(totals.tax) }}</dd></template></dl>
        <div v-if="totals" class="net"><span>NET À PAYER</span><strong>{{ money(totals.total) }}</strong></div>
        <p v-else class="error">Vérifiez les quantités, prix et taux.</p>
        <div v-if="draft.notes"><h4>CONDITIONS ET OBSERVATIONS</h4><p class="multiline">{{ draft.notes }}</p></div>
        <div class="signature">Signature et cachet</div>
        <footer class="paper-footer">
          <div v-if="brand" class="foot-groups" :style="{ background:brand.light }">
            <section v-for="group in brand.footer.filter(g=>g.lines.some(l=>l.text.trim()))" :key="group.title"><h5>{{ group.title }}</h5><div v-for="entry in group.lines.filter(l=>l.text.trim())" :key="entry.text" class="contact-line"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="iconPaths[resolveContactIcon(entry)]" :fill="['facebook', 'twitter'].includes(resolveContactIcon(entry)) ? 'currentColor' : 'none'" :stroke="['facebook', 'twitter'].includes(resolveContactIcon(entry)) ? 'none' : 'currentColor'" /></svg><span>{{ entry.text }}</span></div></section>
            <section v-if="brand.partnerLogo"><h5>PARTENAIRE</h5><img :src="brand.partnerLogo" alt="Partenaire PUTZI" /><p v-if="brand.partnerCaption" class="multiline">{{ brand.partnerCaption }}</p></section>
          </div><p class="multiline">{{ entity.footer_text }}</p></footer>
      </section>
      <button type="submit" :disabled="!totals || logoBusy || imageBusy || exporting">{{ exporting ? 'Préparation…' : 'Télécharger le PDF brouillon' }}</button>
      <p class="hint">Le brouillon et ses personnalisations ne sont pas conservés après fermeture.</p>
    </aside>
    </form>
  </section>
</template>
<style scoped>
.proforma { display:grid; gap:16px; color:#172b42; } .eyebrow { color:#526b82; font-size:12px; margin:0 0 8px; }
.editor-layout { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,1fr); gap:20px; align-items:start; }
.editor,.preview-column { display:grid; gap:14px; min-width:0; }
.panel { border:1px solid #dce4ec; border-radius:12px; background:#fff; padding:18px; min-width:0; }
.panel h2,.preview-heading h2 { font-size:16px; margin:0 0 12px; }
.fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; align-items:start; }
.full { grid-column:1/-1; } .section-head,.preview-heading { display:flex; justify-content:space-between; align-items:center; gap:12px; } .section-head h2,.preview-heading h2 { margin:0; }
label { display:grid; gap:5px; } input,select,textarea { width:100%; min-width:0; border:1px solid #b9c7d5; border-radius:8px; padding:9px; margin:0; font:inherit; } textarea { resize:vertical; } input[type=color] { padding:4px; }
.line { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; align-items:end; margin:0 0 14px; border-bottom:1px solid #e1e8ef; padding-bottom:14px; }
.line label:first-child { grid-column:1/-1; } .line strong { display:block; font-size:13px; } button.light { background:#e7edf3; color:#173f65; } button.light:hover:not(:disabled) { background:#d5e5f2; color:#102f4d; }
.compact { width:auto; min-height:36px; padding:7px 12px; font-size:13px; }
.logo-tools { display:flex; align-items:center; gap:12px; } .logo-tools img { max-width:140px; max-height:65px; object-fit:contain; }
.check { display:flex; align-items:center; } .check input { width:auto; } .hint { color:#536b81; font-size:13px; margin:5px 0 12px; }
.preview-heading span { font-size:12px; color:#526b82; } .paper { background:#fff; border:1px solid #dce4ec; border-top:6px solid var(--accent); border-bottom:4px solid var(--accent); border-radius:3px; padding:24px; min-height:610px; display:flex; flex-direction:column; gap:15px; overflow-wrap:anywhere; box-shadow:0 8px 20px #172b4210; }
.paper-head { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:start; gap:10px; border-bottom:1px solid #dce4ec; padding-bottom:12px; }
.paper-head h2 { margin:6px 0; font-size:19px; } .paper-head img { max-width:145px; max-height:70px; object-fit:contain; } .paper-head p,.paper p { margin:0; font-size:12px; color:#52657a; }
.document-type { background:var(--accent); color:var(--on-accent); padding:12px; border-radius:6px; display:grid; gap:3px; } .document-type strong { font-size:18px; } .document-type small { font-size:9px; letter-spacing:.5px; }
.paper-title { font-size:19px; margin:0; } .multiline { white-space:pre-wrap; }
.client-box { background:#f0f5f8; border-radius:6px; padding:12px; display:grid; grid-template-columns:1.4fr 1fr; gap:12px; font-size:12px; } .client-box div { display:grid; gap:3px; align-content:start; } .client-box small { color:#52657a; font-weight:700; font-size:10px; }
.table-scroll { overflow-x:auto; } table { width:100%; border-collapse:collapse; font-size:11px; } td,th { padding:9px 6px; text-align:left; } th { background:var(--accent); color:var(--on-accent); } tbody tr:nth-child(even) { background:#f4f7fa; } td:nth-last-child(-n+3),th:nth-last-child(-n+3) { text-align:right; }
dl { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:0; font-size:13px; } dd { margin:0; text-align:right; } .net { background:var(--accent); color:var(--on-accent); border-radius:5px; display:flex; justify-content:space-between; gap:10px; align-items:center; padding:12px; font-size:12px; } .net strong { font-size:18px; } h4 { font-size:10px; margin:5px 0; }
.signature { text-align:right; color:#52657a; font-size:11px; padding:8px 0 35px; } .paper-footer { border-top:1px solid #dce4ec; padding-top:10px; margin-top:auto; text-align:left; color:#52657a; font-size:10px; }
.demo { padding:10px 14px; background:#fff4d5; color:#714900; border-radius:8px; margin:0; font-size:13px; }
@media(min-width:1500px) { .line { grid-template-columns:2fr 1fr 1fr; } .line label:first-child { grid-column:auto; } }
@media(max-width:1150px) { .editor-layout { grid-template-columns:1fr; } .preview-column { max-width:720px; width:100%; margin:auto; } }
@media(max-width:500px) { .fields,.line { grid-template-columns:1fr; } .paper { padding:12px; } .document-type { padding:8px; } .document-type strong { font-size:13px; } }
.activities { list-style:none; padding:0; margin:0 0 7px; text-align:right; color:var(--accent); font-size:10px; font-weight:700; }
.foot-edit { border-top:1px solid #dce4ec; display:grid; gap:7px; padding-top:8px; }
.foot-groups { display:flex; gap:8px; padding:9px; border-radius:4px; margin-bottom:10px; flex-wrap:wrap; }
.foot-groups section { flex:1; min-width:95px; border-right:1px solid #cbd5dc; padding-right:7px; }
.foot-groups section:last-child { border:0; }.foot-groups h5 { margin:0 0 5px;color:var(--accent);font-size:9px;}
.contact-line { display:flex;gap:3px; align-items:start; font-size:9px; margin-bottom:4px; }
.contact-line svg { flex:none;width:7px;height:7px;margin-top:2px;color:var(--accent); }.foot-groups img { max-width:100%;max-height:35px;object-fit:contain;}
.sime-paper { border-top:1px solid #dce4ec; border-bottom:1px solid #dce4ec; border-left:10px solid var(--accent); }
.line-visual { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:5px; border:1px dashed #b9c7d5; border-radius:8px; padding:8px; } .line-visual img { width:56px; height:56px; object-fit:contain; } .line-visual label { flex:1; min-width:130px; } .visual-cell { width:55px; min-width:42px; } .visual-cell img { max-width:48px; max-height:48px; object-fit:contain; display:block; margin:auto; }
</style>
