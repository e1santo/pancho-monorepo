// ============================================================================
// B1) IMPORTS BÁSICOS
// ============================================================================
// pancho-api/src/routes/pancho.js
import express from 'express'
import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'
import fetch from 'node-fetch'
import { readJsonSafe, normalize, topMatches } from '../utils/jsonUtils.js'
import { queryEmbeddings } from '../utils/embeddings.js'   // ⬅️ NUEVO

const router = express.Router()

// ---------------------------------------------------------------------------
// Manifests
// ---------------------------------------------------------------------------
const MANIFESTS = {
  knowledge: path.join(process.cwd(), 'src/manifests/knowledge.json'),
  images:    path.join(process.cwd(), 'src/manifests/images.json'),
  videos:    path.join(process.cwd(), 'src/manifests/videos.json'),
}

// ---------------------------------------------------------------------------
// Sesiones
// ---------------------------------------------------------------------------
const SESSIONS = new Map()
const TTL_MS = 20 * 60 * 1000

function ensureBucketShape(b) {
  if (!b) b = {}
  if (!Array.isArray(b.images))   b.images = []
  if (!Array.isArray(b.videos))   b.videos = []
  if (!Array.isArray(b.history))  b.history = []
  if (!b.expires)                 b.expires = Date.now() + TTL_MS
  return b
}
function getSession(req) {
  let sid = req.headers['x-pancho-session']
  if (!sid) sid = crypto.randomUUID()
  const existing = SESSIONS.get(sid)
  const bucket = ensureBucketShape(existing)
  bucket.expires = Date.now() + TTL_MS
  SESSIONS.set(sid, bucket)
  return { sid, bucket }
}
setInterval(() => {
  const now = Date.now()
  for (const [k, v] of SESSIONS.entries()) if ((v?.expires || 0) < now) SESSIONS.delete(k)
}, 120000)

// ---------------------------------------------------------------------------
/** Intención */
// ---------------------------------------------------------------------------
const WANT_IMAGE_RE = /\b(mostrar|mostrame|mostra|ver|quiero ver|ense(?:ñ|n)ame|pasame|mandame)\b.*\b(im(?:a|á)gen(?:es)?|foto(?:s)?)\b/i
const WANT_VIDEO_RE = /\b(mostrar|mostrame|mostra|ver|quiero ver|reproducir|poner|poneme|pasame|mandame)\b.*\b(vi(?:í|i)deo(?:s)?|video(?:s)?)\b|\byoutube\b/i

// ---------------------------------------------------------------------------
// Tokenización/score ES — SOLO título + descripción + tags/keywords
// ---------------------------------------------------------------------------
const STOP_ES = new Set([
  'el','la','los','las','un','una','unos','unas','y','o','u','de','del','al','a','en','por','para','con',
  'sin','sobre','entre','hasta','desde','que','qué','como','cómo','cuando','cuándo','donde','dónde',
  'cual','cuál','cuales','cuáles','esto','eso','aqui','aquí','alli','allí','muy','mas','más','menos',
  'ser','estar','tener','hacer','puede','pueden','puedo','quiero','necesito','informacion','información',
  // Evitamos que palabras de intención “contaminen” la búsqueda semántica:
  'ver','mostrar','mostrame','mostra','video','videos','imagen','imagenes','imágenes','foto','fotos'
])

function tokenizeEs(text) {
  return normalize(text)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 3 && !STOP_ES.has(t))
}

function expandQuery(q) {
  let s = normalize(q)
  s = s.replace(/\btableros\b/g, 'tablero')
       .replace(/\bmonofasicos\b/g, 'monofasico')
       .replace(/\btrifasicos\b/g, 'trifasico')
  return s
}

// Unifica tags + keywords a un solo array de términos
function extractAllTags(obj) {
  const tags = Array.isArray(obj.tags) ? obj.tags : []
  const kws  = Array.isArray(obj.keywords) ? obj.keywords : []
  return [...tags, ...kws]
}
// ——— Scoring SOLO en { tags/keywords, title, description } ———
function scoreItemGeneric({ title, description, tagsOrKeywords }, qTokens, weights) {
  const tTitle = tokenizeEs(title || '')
  const tDesc  = tokenizeEs(description || '')
  const tTags  = extractAllTags({ tags: tagsOrKeywords }).flatMap(tokenizeEs)

  const bag = new Map()
  for (const t of tTags)  bag.set(t, (bag.get(t) || 0) + (weights.tags ?? 2.2))
  for (const t of tTitle) bag.set(t, (bag.get(t) || 0) + (weights.title ?? 1.7))
  for (const t of tDesc)  bag.set(t, (bag.get(t) || 0) + (weights.desc  ?? 1.0))

  let score = 0
  const matched = new Set()
  for (const q of qTokens) {
    if (bag.has(q)) {
      score += bag.get(q)
      matched.add(q)
    }
  }
  const distinct = matched.size
  const hasLong = Array.from(matched).some(x => x.length >= 5)
  const ok = (distinct >= 2) || hasLong

  return { score, ok, distinct }
}

function mapImg(i) {
  return {
    thumb_url: i.thumb_url || i.full_url || null,
    full_url:  i.full_url  || i.thumb_url || null,
    caption:   i.caption   || i.title || '',
    sourcePdf: i.sourcePdf || '',
    page:      i.page ?? null
  }
}
function mapVid(v) {
  return {
    url: v.url,
    title: v.title || '',
    thumb_url: v.thumb_url || (v.thumbs?.hq || v.thumbs?.default) || null
  }
}

function findRelevantImages(q, images, limit = 6) {
  const qx = expandQuery(q)
  const qTokens = tokenizeEs(qx)
  if (qTokens.length === 0) return []

  const weights = { tags: 2.3, title: 1.6, desc: 1.0 }

  return images
    .map(it => {
      const payload = {
        title: it.title,
        description: it.description,
        tagsOrKeywords: extractAllTags(it)
      }
      const { score, ok, distinct } = scoreItemGeneric(payload, qTokens, weights)
      return { it, score, ok, distinct }
    })
    .filter(o => o.ok && o.score > 0)
    .sort((a, b) => b.score - a.score || b.distinct - a.distinct)
    .slice(0, limit)
    .map(o => mapImg(o.it))
}

function findRelevantVideos(q, videos, limit = 6) {
  const qx = expandQuery(q)
  const qTokens = tokenizeEs(qx)
  if (qTokens.length === 0) return []

  const weights = { tags: 2.4, title: 1.7, desc: 1.0 }

  return videos
    .map(it => {
      const payload = {
        title: it.title,
        description: it.description,
        tagsOrKeywords: extractAllTags(it)
      }
      const { score, ok, distinct } = scoreItemGeneric(payload, qTokens, weights)
      return { it, score, ok, distinct }
    })
    .filter(o => o.ok && o.score > 0)
    .sort((a, b) => b.score - a.score || b.distinct - a.distinct)
    .slice(0, limit)
    .map(o => mapVid(o.it))
}
// ---------------------------------------------------------------------------
// Chatbot adapter
// ---------------------------------------------------------------------------
async function askChatbot({ question, context, mediaHint }) {
  const BASE = process.env.CHATBOT_BASE || 'http://127.0.0.1:5000'
  const PATH = process.env.CHATBOT_PATH || '/chat'
  const URL  = process.env.CHATBOT_URL  || `${BASE}${PATH}`

  const instruction = `
Sos Pancho, electricista amable y claro.
Respuestas tecnicas y profesionales.
No repitas saludos en cada turno.
Usá el CONTEXTO si ayuda, pero NO lo pegues textual.
Respondé breve (7–9 oraciones) y, si ayuda, bullets.
Priorizá seguridad y sentido común.
NO menciones multimedia salvo que MEDIA_HINT indique disponibles (>0).
`.trim()

  const message = [
    instruction,
    mediaHint ? `\n[MEDIA_HINT]\n${mediaHint}` : '',
    context ? `\n[CONTEXTO]\n${context}` : '',
    `\n[PREGUNTA]\n${question}`
  ].join('')

  const res = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message })
  })
  if (!res.ok) {
    const t = await res.text().catch(()=> '')
    console.error('askChatbot non-200:', res.status, t)
    throw new Error(`chatbot HTTP ${res.status}`)
  }
  const data = await res.json()
  return data.text || data.reply || data.message || ''
}
// ---------------------------------------------------------------------------
// Post-procesado de texto
// ---------------------------------------------------------------------------
function stripPanchoGreeting(text='') {
  const lines = String(text).split('\n').map(s => s.trim())
  const first = (lines[0] || '').toLowerCase()
  const greetRe = /^(hola[,!.\s]|buen[oa]s[,!.\s]|soy pancho|hola.*soy pancho)/
  if (greetRe.test(first)) lines.shift()
  return lines.join('\n').trim()
}
function stripDuplicateHint(text='') {
  const re = /¿quer[eé]s ver .*?mostrar imagen.*?mostrar video.*?te los paso\.?/i
  return text.replace(re, '').trim()
}
function lastUserQuery(history=[]) {
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i]
    if (m.role === 'user' && !/mostrar\s+(imagen|video)/i.test(m.content || '')) return m.content
  }
  return ''
}

// ---------------------------------------------------------------------------
// Ruta principal
// ---------------------------------------------------------------------------
router.post('/', async (req, res) => {
  try {
    const { message = '' } = req.body || {}
    const q = String(message || '').trim()
    if (!q) return res.status(400).json({ error: 'Mensaje vacío' })

    const { sid, bucket } = getSession(req)
    res.setHeader('X-Pancho-Session', sid)
    ensureBucketShape(bucket)

    const nq = normalize(q)

    // 1) mostrar multimedia (sin “recientes” y sin includes laxo)
    const wantsImage = WANT_IMAGE_RE.test(nq)
    const wantsVideo = WANT_VIDEO_RE.test(nq)

    if (wantsImage || wantsVideo) {
      const payload = {}

      // si hay en bucket, usarlo
      if (wantsImage && (bucket.images?.length || 0) > 0) payload.images = bucket.images.slice(0)
      if (wantsVideo && (bucket.videos?.length || 0) > 0) payload.videos = bucket.videos.slice(0)

      // si no hay en bucket, buscar con la última consulta real
      if (wantsImage && !(payload.images?.length)) {
        const imagesManifest = await readJsonSafe(MANIFESTS.images, [])
        const q0 = lastUserQuery(bucket.history) || q
        const found = findRelevantImages(q0, imagesManifest, 6)
        if (found.length) payload.images = found
      }
      if (wantsVideo && !(payload.videos?.length)) {
        const videosManifest = await readJsonSafe(MANIFESTS.videos, [])
        const q0 = lastUserQuery(bucket.history) || q
        const found = findRelevantVideos(q0, videosManifest, 6)
        if (found.length) payload.videos = found
      }

      // limpiar cola si había algo
      if (wantsImage && (bucket.images?.length || 0) > 0) bucket.images = []
      if (wantsVideo && (bucket.videos?.length || 0) > 0) bucket.videos = []

      if (payload.images?.length || payload.videos?.length) {
        return res.json({ reply: 'Aquí tenés lo que te prometí 👇', ...payload })
      }
      return res.json({ reply: 'Por ahora no encontré material visual relevante para mostrar sobre eso.' })
    }

    // 2) contexto documental (knowledge) — PRIMERO embeddings, LUEGO fallback simple
    let contextText = ''
    try {
      const lines = await queryEmbeddings(q, 5) // usa embeddings.json
      if (Array.isArray(lines) && lines.length) {
        contextText = lines.map(l => `• ${l}`).join('\n')
      }
    } catch (e) {
      console.warn('queryEmbeddings falló, uso fallback simple:', e?.message || e)
    }
    if (!contextText) {
      const knowledge = await readJsonSafe(MANIFESTS.knowledge, [])
      const chunks = topMatches(knowledge, (c) => `${c.chunk || ''}`, q, 8)
      contextText = chunks.map(c => `• [${c.source} pág. ${c.page}] ${c.chunk}`).join('\n')
    }

    // 3) candidatos multimedia ESTRICTOS (para sugerir)
    const imagesManifest = await readJsonSafe(MANIFESTS.images, [])
    const videosManifest = await readJsonSafe(MANIFESTS.videos, [])

    const strictImgs = findRelevantImages(q, imagesManifest, 6)
    const strictVids = findRelevantVideos(q, videosManifest, 6)

    bucket.images = strictImgs
    bucket.videos = strictVids

    // 4) llamada al motor
    const chatContext = bucket.history
      .slice(-6)
      .map(m => `${m.role === 'user' ? 'Usuario' : 'Pancho'}: ${m.content}`)
      .join('\n')

    const mediaHint = `images=${strictImgs.length}; videos=${strictVids.length}`

    let reply = await askChatbot({
      question: `Historial breve:\n${chatContext}\n\nUsuario: ${q}\nPancho:`,
      context: contextText,
      mediaHint
    })
    reply = stripPanchoGreeting(stripDuplicateHint(reply))

    bucket.history.push({ role: 'user',      content: q })
    bucket.history.push({ role: 'assistant', content: reply })
    if (bucket.history.length > 8) bucket.history = bucket.history.slice(-8)

    // 5) sugerencia textual solo si hay matches estrictos
    const suggest = { imagesCount: strictImgs.length, videosCount: strictVids.length }
    let trailing = ''
    if (suggest.imagesCount || suggest.videosCount) {
      const parts = []
      if (suggest.imagesCount) parts.push(`imagen${suggest.imagesCount > 1 ? 'es' : ''}`)
      if (suggest.videosCount) parts.push(`video${suggest.videosCount > 1 ? 's' : ''}`)
      trailing = `\n\n¿Querés ver ${parts.join(' o ')}? Decime “mostrar imagen” o “mostrar video”.`
    }

    return res.json({ reply: `${reply}${trailing}`, suggest })
  } catch (e) {
    console.error('❌ /api/pancho error:', e)
    return res.status(500).json({ reply: 'Uy, algo salió mal. Probá de nuevo.' })
  }
})

export default router

