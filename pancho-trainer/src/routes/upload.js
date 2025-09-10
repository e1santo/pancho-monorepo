// src/routes/upload.js
import express from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs/promises'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
import { parseYouTubeId, canonicalWatchUrl, buildThumbs } from '../utils/youtube.js'

// Thumbnail (optional): si no está instalado sharp, seguimos sin romper
let sharp = null
try {
  const mod = await import('sharp')
  sharp = mod.default || mod
} catch {
  console.warn('ℹ️  sharp no está instalado: generaré thumb_url = full_url')
}

const __filename = fileURLToPath(import.meta.url)
const __dirname  = dirname(__filename)
const router     = express.Router()

// ---------------------------------------------------------------------------
// Manifests (rutas ABSOLUTAS dentro del proyecto Trainer)
// ---------------------------------------------------------------------------
const manifest = {
  pdfs:   path.join(__dirname, '../manifests/knowledge.json'),
  images: path.join(__dirname, '../manifests/images.json'),
  videos: path.join(__dirname, '../manifests/videos.json'),
  excel:  path.join(__dirname, '../manifests/products.json'),
}

// ---------------------------------------------------------------------------
// Paths de uploads locales (Trainer) y storage público (servido por Nginx)
// ---------------------------------------------------------------------------
const LOCAL_UPLOADS_DIR = process.env.LOCAL_UPLOADS_DIR || path.join(__dirname, '../../uploads')
const PUBLIC_UPLOADS_BASE = (process.env.PUBLIC_UPLOADS_BASE || 'https://api.maselectrourquiza.com/uploads').replace(/\/+$/, '')
const FULL_DIR   = process.env.FULL_DIR   || '/var/www/pancho-uploads/full'
const THUMBS_DIR = process.env.THUMBS_DIR || '/var/www/pancho-uploads/thumbs'

// ---------------------------------------------------------------------------
// Multer storage
// ---------------------------------------------------------------------------
const MAX_MB = Number(process.env.MAX_UPLOAD_MB || 30)

const storage = multer.diskStorage({
  destination: async (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    let sub = 'others'
    if (ext === '.pdf') sub = 'pdfs'
    else if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) sub = 'images'
    else if (['.xlsx', '.csv'].includes(ext)) sub = 'excel'

    const dest = path.join(LOCAL_UPLOADS_DIR, sub)
    try {
      await fs.mkdir(dest, { recursive: true })
    } catch {}
    cb(null, dest)
  },
  filename: (_req, file, cb) => {
    const name = `${Date.now()}_${file.originalname}`
    cb(null, name)
  }
})

const upload = multer({
  storage,
  limits: { fileSize: MAX_MB * 1024 * 1024 }
})

// Admitimos estos campos en el mismo submit
const fieldsMiddleware = upload.fields([
  { name: 'pdfs',   maxCount: 5  },
  { name: 'images', maxCount: 20 },
  { name: 'excel',  maxCount: 1  }
])

// Utils JSON
async function readJsonSafe(p) {
  try {
    const t = await fs.readFile(p, 'utf-8')
    return t ? JSON.parse(t) : []
  } catch { return [] }
}
async function writeJsonPretty(p, data) {
  await fs.mkdir(path.dirname(p), { recursive: true })
  await fs.writeFile(p, JSON.stringify(data, null, 2), 'utf-8')
}

// Helpers imágenes
function thumbNameFrom(filename) {
  // normalizamos a .png manteniendo el nombre base
  return filename.replace(/\.(png|jpe?g|webp)$/i, '.png')
}
async function ensurePublicDirs() {
  await fs.mkdir(FULL_DIR,   { recursive: true })
  await fs.mkdir(THUMBS_DIR, { recursive: true })
}
async function generateThumb(srcFullPath, outThumbPath) {
  if (!sharp) return false
  try {
    await sharp(srcFullPath)
      .resize({ width: 640, withoutEnlargement: true })
      .png({ quality: 85 })
      .toFile(outThumbPath)
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// POST /api/upload
// ---------------------------------------------------------------------------
router.post('/', fieldsMiddleware, async (req, res) => {
  try {
    const files = req.files || {}

    // ---------------------- VIDEOS (YouTube) ----------------------
    if ((req.body.videos || '').trim()) {
      const raw = String(req.body.videos || '')
      const title       = (req.body.title || '').trim()
      const description = (req.body.description || '').trim()
      const tags        = (req.body.tags || '')
        .split(',')
        .map(t => t.trim())
        .filter(Boolean)

      let vids = await readJsonSafe(manifest.videos)
      const existingIds = new Set(vids.map(v => v?.id).filter(Boolean))

      const candidates = raw
        .split(/[\n,]/)
        .map(s => s.trim())
        .filter(Boolean)

      let added = 0
      for (const url of candidates) {
        const id = parseYouTubeId(url)
        if (!id) { console.warn('URL YouTube inválida:', url); continue }
        if (existingIds.has(id)) { console.log('YouTube duplicado:', id); continue }

        vids.push({
          id,
          url: canonicalWatchUrl(id),
          title,
          description,
          tags,
          thumbs: buildThumbs(id),
          source_type: 'youtube',
          hidden: false
        })
        existingIds.add(id)
        added++
      }

      await writeJsonPretty(manifest.videos, vids)
      console.log(`✅ videos: agregados ${added}`)
    }

    // ---------------------- PDFs (solo registrar archivo) ----------------------
    if (Array.isArray(files.pdfs)) {
      const arr = await readJsonSafe(manifest.pdfs)
      for (const f of files.pdfs) {
        if (!arr.some(x => x.source === f.filename)) {
          arr.push({ source: f.filename })
        }
      }
      await writeJsonPretty(manifest.pdfs, arr)
    }

    // ---------------------- IMÁGENES subidas ----------------------
    if (Array.isArray(files.images) && files.images.length) {
      await ensurePublicDirs()
      const imgs = await readJsonSafe(manifest.images)

      for (const f of files.images) {
        const localPath = path.join(LOCAL_UPLOADS_DIR, 'images', f.filename)
        const publicFull = path.join(FULL_DIR, f.filename)
        const tname = thumbNameFrom(f.filename)
        const publicThumb = path.join(THUMBS_DIR, tname)

        // copiar al storage público
        try {
          // si ya existe (re-subida con mismo nombre), lo reemplazamos
          await fs.copyFile(localPath, publicFull)
        } catch (e) {
          console.warn('copyFile full falló:', e?.message)
        }

        // generar thumbnail (o fallback)
        let thumbOk = await generateThumb(publicFull, publicThumb)
        if (!thumbOk) {
          try { await fs.copyFile(publicFull, publicThumb) } catch {}
        }

        const full_url  = `${PUBLIC_UPLOADS_BASE}/full/${encodeURIComponent(f.filename)}`
        const thumb_url = `${PUBLIC_UPLOADS_BASE}/thumbs/${encodeURIComponent(tname)}`

        if (!imgs.some(x => x.filename === f.filename)) {
          imgs.push({
            filename:    f.filename,
            title:       req.body.title       || '',
            description: req.body.description || '',
            tags: (req.body.tags || '').split(',').map(t => t.trim()).filter(Boolean),
            sourcePdf:   '',
            page:        null,
            source_type: 'uploaded',
            hidden:      false,
            full_url,
            thumb_url
          })
        } else {
          // si ya existía, actualizamos metadatos/urls por si cambiaron
          const ix = imgs.findIndex(x => x.filename === f.filename)
          imgs[ix] = {
            ...imgs[ix],
            title:       req.body.title       || imgs[ix].title || '',
            description: req.body.description || imgs[ix].description || '',
            tags: (req.body.tags || '').split(',').map(t => t.trim()).filter(Boolean),
            source_type: 'uploaded',
            hidden:      false,
            full_url,
            thumb_url
          }
        }
      }
      await writeJsonPretty(manifest.images, imgs)
    }

    // ---------------------- Excel/CSV (mantener último) ----------------------
    if (Array.isArray(files.excel) && files.excel.length) {
      const exArr = await readJsonSafe(manifest.excel)
      const newest = files.excel.at(-1) // el último del array subido

      // carpeta física donde Multer guardó
      const EXCEL_DIR = path.join(LOCAL_UPLOADS_DIR, 'excel')
      await fs.mkdir(EXCEL_DIR, { recursive: true }).catch(() => {})

      // Opcional: dejar SOLO el último archivo subido (limpiar los demás)
      try {
        const prev = await fs.readdir(EXCEL_DIR).catch(() => [])
        for (const fname of prev) {
          if (fname !== newest.filename) {
            await fs.unlink(path.join(EXCEL_DIR, fname)).catch(() => {})
          }
        }
      } catch {}

      // manifest con un solo entry (el actual)
      const entry = {
        filename: newest.filename,
        uploaded_at: new Date().toISOString(),
        size: newest.size,
        mimetype: newest.mimetype
      }
      await writeJsonPretty(manifest.excel, [entry])
    }

    // Volver al panel
    res.redirect('/')
  } catch (err) {
    console.error('Error en /api/upload:', err)
    res.status(500).json({ error: err.message || 'Error procesando subida' })
  }
})

export default router

