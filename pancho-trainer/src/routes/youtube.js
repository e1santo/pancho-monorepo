// src/routes/youtube.js
import express from 'express'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

// 🧰 reutilizamos tus helpers
import { parseYouTubeId, canonicalWatchUrl, buildThumbs } from '../utils/youtube.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname  = path.dirname(__filename)

const router = express.Router()

// Manifests
const MANIFESTS_DIR = path.join(__dirname, '..', 'manifests')
const VIDEOS_JSON   = path.join(MANIFESTS_DIR, 'videos.json')

// -------- utils de IO --------
async function readJsonSafe(p, fallback) {
  try {
    const txt = await fs.readFile(p, 'utf8')
    return JSON.parse(txt)
  } catch {
    return fallback
  }
}
async function writeJsonPretty(p, data) {
  await fs.mkdir(path.dirname(p), { recursive: true })
  await fs.writeFile(p, JSON.stringify(data, null, 2), 'utf8')
}
function ensureNonEmptyStr(x){ return typeof x === 'string' && x.trim().length > 0 }
function normalizeTags(tags) {
  if (Array.isArray(tags)) return tags.map(t => String(t).trim()).filter(Boolean)
  if (typeof tags === 'string') return tags.split(',').map(s => s.trim()).filter(Boolean)
  return []
}

// -------- rutas --------

// Listar (array simple, p.ej. para la UI que te pasé)
router.get('/api/videos', async (_req, res) => {
  const list = await readJsonSafe(VIDEOS_JSON, [])
  res.json(list)
})

// Agregar
router.post('/api/videos/add', async (req, res) => {
  try {
    const { url, title, description, tags, keywords } = req.body || {}
    if (!ensureNonEmptyStr(url))   return res.status(400).json({ error: 'URL requerida' })
    if (!ensureNonEmptyStr(title)) return res.status(400).json({ error: 'Título requerido' })

    const id = parseYouTubeId(url)
    if (!id) return res.status(400).json({ error: 'No pude extraer el ID de YouTube' })

    const desc    = ensureNonEmptyStr(description) ? String(description).trim() : ''
    const allTags = [...normalizeTags(tags), ...normalizeTags(keywords)]
    if (allTags.length === 0) return res.status(400).json({ error: 'Al menos una etiqueta (tags) requerida' })

    const entry = {
      title: String(title).trim(),
      description: desc,
      tags: allTags,
      keywords: [], // ya fusionamos arriba
      url: canonicalWatchUrl(id),
      id,
      thumb_url: buildThumbs(id).hq,
      hidden: false
    }

    const list = await readJsonSafe(VIDEOS_JSON, [])
    list.push(entry)
    await writeJsonPretty(VIDEOS_JSON, list)

    res.status(201).json({ ok: true, index: list.length - 1, entry })
  } catch (e) {
    console.error('youtube:add error', e)
    res.status(500).json({ error: 'Error al agregar video' })
  }
})

// Borrar por índice
router.delete('/api/videos/:index', async (req, res) => {
  try {
    const idx = Number(req.params.index)
    if (!Number.isInteger(idx) || idx < 0) return res.status(400).json({ error: 'Índice inválido' })

    const list = await readJsonSafe(VIDEOS_JSON, [])
    if (idx >= list.length) return res.status(404).json({ error: 'No existe ese índice' })

    list.splice(idx, 1)
    await writeJsonPretty(VIDEOS_JSON, list)
    res.json({ ok: true })
  } catch (e) {
    console.error('youtube:delete error', e)
    res.status(500).json({ error: 'Error al borrar video' })
  }
})

export default router

