export interface ProformaLine {
  description: string
  unit: string
  quantity: number
  unitPrice: number
  image_data?: string | null
}
export interface ProformaDraft {
  title: string
  customer: string
  date: string
  reference: string
  purchaseOrder?: string
  notes: string
  lines: ProformaLine[]
  discountRate: number
  taxEnabled: boolean
  taxRate: number
  includeImages?: boolean
}

export const newLine = (): ProformaLine => ({ description: '', unit: 'unité', quantity: 1, unitPrice: 0, image_data: null })
export function newProforma(): ProformaDraft {
  const now = new Date()
  return { title: '', customer: '', date: [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'), reference: '', notes: '', lines: [newLine()], discountRate: 0, taxEnabled: false, taxRate: 0, includeImages: true }
}

function scaled(value: number, scale: number, max: number, label: string): number {
  const integer = Math.round(value * scale)
  if (!Number.isFinite(value) || value < 0 || value > max || Math.abs(value * scale - integer) > 0.00001) throw new Error(label + ' invalide.')
  return integer
}

export function calculateProforma(draft: ProformaDraft) {
  if (!draft.lines.length || draft.lines.length > 100) throw new Error('Ajoutez entre 1 et 100 lignes.')
  const amounts = draft.lines.map((line) => {
    const quantity = scaled(line.quantity, 1000, 100000, 'Quantité')
    if (quantity === 0) throw new Error('Quantité strictement positive requise.')
    const price = scaled(line.unitPrice, 1, 100000000, 'Prix unitaire')
    return Number((BigInt(quantity) * BigInt(price) + 500n) / 1000n)
  })
  const subtotal = amounts.reduce((a, b) => a + b, 0)
  if (subtotal > 100000000000) throw new Error('Montant total trop élevé.')
  const discount = Math.round(subtotal * scaled(draft.discountRate, 100, 100, 'Remise') / 10000)
  const net = subtotal - discount
  const tax = draft.taxEnabled ? Math.round(net * scaled(draft.taxRate, 100, 100, 'TVA') / 10000) : 0
  return { amounts, subtotal, discount, net, tax, total: net + tax }
}
export function validateProforma(draft: ProformaDraft) {
  if (!draft.title.trim() || !draft.customer.trim()) throw new Error('Renseignez le titre et le client.')
  if (draft.title.length > 180 || draft.customer.length > 300 || draft.reference.length > 60 || draft.notes.length > 1000) throw new Error('Texte trop long.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !Number.isFinite(Date.parse(draft.date)) || new Date(draft.date).toISOString().slice(0, 10) !== draft.date) throw new Error('Date invalide.')
  if (draft.lines.some(line => !line.description.trim() || line.description.length > 300 || !line.unit.trim() || line.unit.length > 40)) throw new Error('Chaque ligne doit avoir une désignation et une unité valides.')
  let imageSize = 0
  for (const line of draft.lines) {
    if (!line.image_data) continue
    if (line.image_data.length > 350000 || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(line.image_data)) throw new Error('Image d’article invalide.')
    imageSize += line.image_data.length
  }
  if (draft.includeImages !== false && imageSize > 12000000) throw new Error('Les visuels sont trop volumineux pour un seul document.')
  return calculateProforma(draft)
}
export function hasArticleImages(draft: ProformaDraft): boolean {
  return draft.includeImages !== false && draft.lines.some(line => !!line.image_data)
}

/** Redimensionne une photo avant l’insertion dans le brouillon, sans l’envoyer au serveur. */
export async function readArticleImage(file: File): Promise<string> {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) throw new Error('Choisissez une image PNG, JPEG ou WebP de 8 Mio maximum.')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 800 / Math.max(bitmap.width,bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width*scale))
    canvas.height = Math.max(1, Math.round(bitmap.height*scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Impossible de préparer le visuel.')
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    let data = canvas.toDataURL('image/jpeg',.82)
    if(data.length>350000) data=canvas.toDataURL('image/jpeg',.65)
    if(data.length>350000) throw new Error('Le visuel reste trop volumineux.')
    return data
  } finally { bitmap.close() }
}

export function money(amount: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount).replace(/[\u202f\u00a0]/g, ' ') + ' FCFA'
}
