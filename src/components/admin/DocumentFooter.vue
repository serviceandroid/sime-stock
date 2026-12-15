<script setup lang="ts">
import {computed} from 'vue'
import type {EntityDraft} from '../../lib/adminEntities'
import {iconPaths,resolveContactIcon,type DocumentBrand} from '../../lib/documentBrand'
import {footerColumns,footerTextLines,footerSeparatorColor} from '../../lib/documentFooter'
const props=defineProps<{entity:EntityDraft;brand?:DocumentBrand}>()
const columns=computed(()=>footerColumns(props.entity.code,props.brand))
const lines=computed(()=>footerTextLines(props.entity.footer_text))
</script>
<template>
 <div class="document-footer" :style="{'--footer-accent':entity.accent_color,'--footer-separator':footerSeparatorColor,'--footer-bg':brand?.light??'#f0f5f8'}">
  <div v-if="columns.length" class="footer-scroll" tabindex="0" aria-label="Coordonnées du document">
   <div class="foot-groups">
    <section v-for="(column,i) in columns" :key="i" :class="{partner:column.partner}">
     <h5>{{column.title}}</h5>
     <template v-if="column.partner"><img :src="column.partner" alt="Partenaire"/><div v-for="(caption,j) in column.caption" :key="j" class="caption">{{caption}}</div></template>
     <div v-else v-for="(entry,j) in column.lines" :key="j" class="contact-line"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="iconPaths[resolveContactIcon(entry)]" :fill="['facebook','twitter'].includes(resolveContactIcon(entry))?'currentColor':'none'" :stroke="['facebook','twitter'].includes(resolveContactIcon(entry))?'none':'currentColor'"/></svg><span>{{entry.text}}</span></div>
    </section>
   </div>
  </div>
  <div v-for="(line,i) in lines" :key="i" class="free-line">{{line}}</div>
 </div>
</template>
<style scoped>
.document-footer{container-type:inline-size;border-top:1px solid #dce4ec;padding-top:9px;min-width:0;color:#334155;margin-top:auto}
.footer-scroll{overflow-x:auto;max-width:100%;border-radius:4px;background:var(--footer-bg)}
.foot-groups{display:flex;min-width:100%;width:max-content;box-sizing:border-box;padding:8px 0;align-items:stretch;font-size:clamp(6px,1.28cqw,9px);line-height:1.45}
.foot-groups section{flex:1 0 auto;padding:0 .65em;border-right:1.5px solid var(--footer-separator);min-width:max-content}
.foot-groups section:last-child{border:0}
.foot-groups section.partner{flex:0 0 auto;min-width:0;text-align:center}
.foot-groups h5{font-size:1em;color:var(--footer-accent);margin:0 0 .3em;white-space:nowrap}
.contact-line{display:flex;gap:.35em;align-items:center;white-space:nowrap;margin:.15em 0}
.contact-line span,.caption,.free-line{white-space:nowrap;overflow-wrap:normal;word-break:normal}
.contact-line svg{flex:none;width:.95em;height:.95em;color:var(--footer-accent)}
.partner img{display:block;max-width:8em;max-height:4em;object-fit:contain;margin:.2em auto}
.caption{font-size:.95em}
.free-line{font-size:clamp(6px,1.28cqw,9px);overflow-x:auto;margin-top:3px}
</style>
