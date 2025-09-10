import express from 'express'
import path from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
import { readJsonSafe } from '../utils/jsonUtils.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname  = dirname(__filename)

const router = express.Router()

const IMAGES_MANIFEST = path.join(__dirname, '../manifests/images.json')
const VIDEOS_MANIFEST_API = path.join(__dirname, '../manifests/videos.json')
// además, leemos el del trainer para unirlos
const TRAINER_VIDEOS_MANIFEST = process.env.TRAINER_VIDEOS_MANIFEST
  || '/home/matias/pancho-bot/pancho-trainer/src/manifests/videos.json'

// ------- helpers -------
function fold(s='') {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}
function matchText(haystack, needle) {
  if (!needle) return true
  return fold(haystack).includes(fold(needle))
}
function matchesImage(item, q) {
  if (!q) return true
  return (
    matchText(item.title, q) ||
    matchText(item.description, q) ||
    matchText(item.caption, q) ||
    matchText(item.filename, q) ||
    matchText(item.full_url, q) ||    // NUEVO
    matchText(item.thumb_url, q) ||   // NUEVO
    matchText(item.sourcePdf, q) ||
    (Array.isArray(item.tags) && item.tags.some(t => matchText(t, q)))
  )
}

function matchesVideo(item, q) {
  if (!q) return true
  return (
    matchText(item.title, q) ||
    matchText(item.description, q) ||
    matchText(item.url, q) ||
    matchText(item.id, q) ||
    (Array.isArray(item.tags) && item.tags.some(t => matchText(t, q)))
  )
}

// Acepta objetos {items:[]} o arrays directos
function toArray(data, key = 'items') {
  if (Array.isArray(data)) return data
  if (data && Array.isArray(data[key])) return data[key]
  return []
}

// Ordena “recientes” si hay fechas; si no, invierte
function orderRecent(items) {
  const hasDate = items.some(x => x?.mtime || x?.updated_at || x?.created_at || x?.uploaded_at || x?.date)
  if (!hasDate) return [...items].reverse()
  return [...items].sort((a,b) => {
    const da = new Date(a.mtime || a.updated_at || a.created_at || a.uploaded_at || a.date || 0).getTime()
    const db = new Date(b.mtime || b.updated_at || b.created_at || b.uploaded_at || b.date || 0).getTime()
    return db - da
  })
}

function ytIdFromUrl(url) {
  if (!url) return null
  try {
    const u = new URL(url)
    if (u.hostname.includes('youtube.com')) return u.searchParams.get('v')
    if (u.hostname === 'youtu.be') return u.pathname.slice(1)
  } catch {}
  return null
}

function withYTThumb(v) {
  // Si no viene thumb, lo generamos a partir de id o url
  let thumb = v?.thumbs?.hq || v?.thumbs?.default || v?.thumb_url || null
  if (!thumb) {
    const id = v.id || ytIdFromUrl(v.url)
    if (id) thumb = `https://img.youtube.com/vi/${id}/hqdefault.jpg`
  }
  return {
    ...v,
    thumb_url: thumb || null,
    source_type: v.source_type || 'youtube',
  }
}

function uniqBy(arr, keyFn) {
  const seen = new Set()
  const out = []
  for (const it of arr) {
    const k = keyFn(it)
    if (k && !seen.has(k)) {
      seen.add(k)
      out.push(it)
    }
  }
  return out
}

// --------- Rutas ---------

// GET /media/images/search?q=...&limit=20&source=uploaded|pdf|all
router.get('/images/search', async (req, res) => {
  const q = String(req.query.q || '').trim()
  const limit = Math.min(Number(req.query.limit || 20), 100)
  const source = String(req.query.source || 'all') // uploaded | pdf | all

  // Soportar {items:[]} y []
  const raw = await readJsonSafe(IMAGES_MANIFEST, { items: [] })
  let items = toArray(raw, 'items')

  // Filtro por origen
  if (source === 'uploaded') {
    items = items.filter(x => x.source_type === 'uploaded')
  } else if (source === 'pdf') {
    items = items.filter(x => x.source_type !== 'uploaded')
  }

  // Orden “recientes”
  items = orderRecent(items)

  // Filtrado + fallback a recientes si no hay match
  const filtered = q ? items.filter(x => matchesImage(x, q)) : items
  const finalList = (q && filtered.length === 0) ? items : filtered

  const mapped = finalList.slice(0, limit).map(x => ({
    type: 'image',
    thumb_url: x.thumb_url,
    full_url: x.full_url,
    caption: x.title || x.description || x.caption || x.filename || '',
    source_type: x.source_type || (x.sourcePdf ? 'pdf' : 'uploaded'),
    page: x.page ?? null,
    filename: x.filename
  }))

  res.json({ items: mapped })
})

// GET /media/videos/search?q=...&limit=20
router.get('/videos/search', async (req, res) => {
  const q = String(req.query.q || '').trim()
  const limit = Math.min(Number(req.query.limit || 20), 100)

  // Unir manifest de la API + del trainer, soportando {items:[]} y []
  const apiRaw = await readJsonSafe(VIDEOS_MANIFEST_API, { items: [] })
  const trRaw  = await readJsonSafe(TRAINER_VIDEOS_MANIFEST, { items: [] })
  let items = [...toArray(apiRaw, 'items'), ...toArray(trRaw, 'items')]

  // Evitar duplicados por url o id
  items = uniqBy(items, v => (v.url || v.id || '').toString().trim())

  // Asegurar thumb de YouTube si falta
  items = items.map(v => withYTThumb(v))

  // Orden “recientes”
  items = orderRecent(items)

  // Filtrado + fallback a recientes si no hay match
  const filtered = q ? items.filter(v => matchesVideo(v, q)) : items
  const finalList = (q && filtered.length === 0) ? items : filtered

  const mapped = finalList.slice(0, limit).map(v => ({
    type: 'video',
    url: v.url,
    thumb_url: v.thumb_url,
    title: v.title || '',
    tags: Array.isArray(v.tags) ? v.tags : [],
    source_type: v.source_type || 'youtube'
  }))

  res.json({ items: mapped })
})


export default router

