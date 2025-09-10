// src/routes/list.js
import express from 'express'
import fs from 'fs/promises'
import fscb from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname  = path.dirname(__filename)
const router     = express.Router()

// ================== Config ==================
const MANIFESTS_DIR = path.join(__dirname, '..', 'manifests')
const IMAGES_JSON   = path.join(MANIFESTS_DIR, 'images.json')
const VIDEOS_JSON   = path.join(MANIFESTS_DIR, 'videos.json')
const PDFS_MANIFEST = path.join(MANIFESTS_DIR, 'knowledge.json') // lista de { source }
const PRODUCTS_JSON = path.join(MANIFESTS_DIR, 'products.json')

const LOCAL_UPLOADS_DIR =
  process.env.LOCAL_UPLOADS_DIR ||
  path.join(__dirname, '..', 'uploads')

const EXCEL_DIR = path.join(LOCAL_UPLOADS_DIR, 'excel')
const PDFS_DIR  = path.join(LOCAL_UPLOADS_DIR, 'pdfs')

// Donde están los thumbnails/full públicos (para borrar imágenes)
const FULL_DIR   = process.env.FULL_DIR   || '/var/www/pancho-uploads/full'
const THUMBS_DIR = process.env.THUMBS_DIR || '/var/www/pancho-uploads/thumbs'

// ================== Utils ==================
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
function exists(p) { try { return fscb.existsSync(p) } catch { return false } }

function normalizeImageEntry(x) {
  return {
    filename: x.filename || '',
    title: String(x.title || '').trim(),
    description: String(x.description || '').trim(),
    tags: Array.isArray(x.tags) ? x.tags : [],
    sourcePdf: x.sourcePdf ?? '',
    page: Number.isInteger(x.page) ? x.page : null,
    source_type: x.source_type || (x.sourcePdf ? 'pdf' : 'uploaded'),
    thumb_url: x.thumb_url || '',
    full_url: x.full_url || '',
    hidden: !!x.hidden,
  }
}

// ================== GET lists ==================
router.get('/:type', async (req, res) => {
  const { type } = req.params
  try {
    if (type === 'images') {
      const list = (await readJsonSafe(IMAGES_JSON, [])).map(normalizeImageEntry)
      return res.json({ files: list })
    }

    if (type === 'videos') {
      const list = await readJsonSafe(VIDEOS_JSON, [])
      return res.json({ files: list })
    }

    if (type === 'pdfs') {
      let files = []
      if (exists(PDFS_DIR)) {
        const names = await fs.readdir(PDFS_DIR)
        files = names
          .filter(n => n.toLowerCase().endsWith('.pdf'))
          .map(n => ({ source: n }))
      }
      return res.json({ files })
    }

    if (type === 'excel') {
      let manifest = await readJsonSafe(PRODUCTS_JSON, [])
      if (!Array.isArray(manifest)) manifest = []
      // Merge con FS (por compatibilidad)
      let filesFs = []
      if (exists(EXCEL_DIR)) {
        const names = await fs.readdir(EXCEL_DIR)
        filesFs = await Promise.all(names
          .filter(n => /\.(xlsx|xls|csv)$/i.test(n))
          .map(async (n) => {
            const p = path.join(EXCEL_DIR, n)
            const st = await fs.stat(p).catch(() => null)
            return st ? {
              filename: n,
              uploaded_at: st.mtime.toISOString(),
              size: st.size,
              mimetype: /\.csv$/i.test(n) ? 'text/csv' :
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            } : null
          }))
        filesFs = filesFs.filter(Boolean)
      }
      const byName = new Map()
      ;[...manifest, ...filesFs].forEach((it) => {
        if (!it || !it.filename) return
        byName.set(it.filename, { ...byName.get(it.filename), ...it })
      })
      return res.json({ files: Array.from(byName.values()) })
    }

    return res.status(400).json({ error: true, message: 'Tipo no soportado' })
  } catch (e) {
    console.error('list:get error', e)
    return res.status(500).json({ error: true, message: 'Error listando archivos' })
  }
})

// ================== DELETE imágenes (por filename) ==================
router.delete('/images/by-filename/:filename', async (req, res) => {
  const { filename } = req.params
  if (!filename) return res.status(400).json({ error: true, message: 'filename requerido' })

  try {
    const list = (await readJsonSafe(IMAGES_JSON, [])).map(normalizeImageEntry)
    const idx = list.findIndex(x => x.filename === filename)
    if (idx === -1) return res.status(404).json({ error: true, message: 'Imagen no encontrada' })

    const entry = list[idx]
    if (entry.source_type !== 'uploaded') {
      return res.status(403).json({ error: true, message: 'No se pueden borrar imágenes provenientes de PDF' })
    }

    const fullPath  = path.join(FULL_DIR, entry.filename)
    const thumbName = entry.filename.replace(/\.(png|jpe?g|webp)$/i, '.png')
    const thumbPath = path.join(THUMBS_DIR, thumbName)
    await Promise.allSettled([ fs.unlink(fullPath), fs.unlink(thumbPath) ])

    list.splice(idx, 1)
    await writeJsonPretty(IMAGES_JSON, list)
    return res.json({ ok: true, deleted: { filename } })
  } catch (e) {
    console.error('list:delete by-filename error', e)
    return res.status(500).json({ error: true, message: 'Error al borrar imagen' })
  }
})

// Compat: borrado por índice → traduce a filename
router.delete('/images/:index', async (req, res) => {
  const index = Number(req.params.index)
  if (!Number.isInteger(index) || index < 0) {
    return res.status(400).json({ error: true, message: 'Índice inválido' })
  }
  try {
    const list = (await readJsonSafe(IMAGES_JSON, [])).map(normalizeImageEntry)
    if (index >= list.length) return res.status(404).json({ error: true, message: 'Índice fuera de rango' })
    const filename = list[index].filename
    req.params.filename = filename
    req.url = `/images/by-filename/${encodeURIComponent(filename)}`
    return router._router.handle(req, res)
  } catch (e) {
    console.error('list:delete by-index error', e)
    return res.status(500).json({ error: true, message: 'Error al borrar por índice' })
  }
})

// ================== DELETE PDFs (por filename) ==================
router.delete('/pdfs/:filename', async (req, res) => {
  const { filename } = req.params
  if (!filename) return res.status(400).json({ error: true, message: 'filename requerido' })

  try {
    // borrar físico si existe
    const p = path.join(PDFS_DIR, filename)
    await fs.unlink(p).catch(() => {})

    // sacar del manifest (del trainer)
    let list = await readJsonSafe(PDFS_MANIFEST, [])
    const before = list.length
    list = list.filter(x => x?.source !== filename)
    await writeJsonPretty(PDFS_MANIFEST, list)

    return res.json({ ok: true, deleted: { filename }, removedFromManifest: before - list.length })
  } catch (e) {
    console.error('list:delete pdf error', e)
    return res.status(500).json({ error: true, message: 'Error al borrar PDF' })
  }
})

// ================== DELETE Excel (borra archivos y limpia manifest) =========
router.delete('/excel', async (_req, res) => {
  try {
    if (exists(EXCEL_DIR)) {
      const names = await fs.readdir(EXCEL_DIR)
      for (const n of names) {
        await fs.unlink(path.join(EXCEL_DIR, n)).catch(()=>{})
      }
    }
    await writeJsonPretty(PRODUCTS_JSON, [])
    return res.json({ ok: true, cleared: true })
  } catch (e) {
    console.error('list:delete excel error', e)
    return res.status(500).json({ error: true, message: 'Error al limpiar Excel' })
  }
})

export default router

