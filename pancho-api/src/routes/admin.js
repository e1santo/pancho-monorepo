// src/routes/admin.js
import express from 'express'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname  = dirname(__filename)

const router = express.Router()

// Helpers locales (sin imports externos)
async function readJsonSafe(p) {
  try { return JSON.parse(await fs.readFile(p, 'utf-8') || '[]') } catch { return [] }
}
async function writeJson(p, data) {
  await fs.mkdir(path.dirname(p), { recursive: true })
  await fs.writeFile(p, JSON.stringify(data, null, 2), 'utf-8')
}

// Config desde .env
const ADMIN_USER = process.env.ADMIN_USER || 'admin'
const ADMIN_PASS = process.env.ADMIN_PASS || ''
const FULL_DIR   = process.env.FULL_DIR   // /var/www/pancho-uploads/full
const THUMBS_DIR = process.env.THUMBS_DIR // /var/www/pancho-uploads/thumbs
const IMAGES_MAN = path.resolve(__dirname, '../manifests/images.json')

// Auth básica
router.use((req, res, next) => {
  const auth = req.headers.authorization || ''
  const expected = 'Basic ' + Buffer.from(`${ADMIN_USER}:${ADMIN_PASS}`).toString('base64')
  if (!ADMIN_PASS || auth !== expected) {
    return res.status(401).set('WWW-Authenticate','Basic realm="PanchoAPI Admin"').end()
  }
  next()
})

/**
 * DELETE /api/admin/purge-image?filename=FILENAME.jpg
 * Borra:
 *  - entrada en images.json
 *  - /uploads/full/FILENAME
 *  - /uploads/thumbs/FILENAME.thumb.png
 */
router.delete('/purge-image', async (req, res) => {
  try {
    const filename = (req.query.filename || '').toString()
    if (!filename) return res.status(400).json({ error: 'Falta filename' })
    if (!FULL_DIR || !THUMBS_DIR) return res.status(500).json({ error: 'Faltan FULL_DIR/THUMBS_DIR en .env' })

    const manifest = await readJsonSafe(IMAGES_MAN)
    const idx = manifest.findIndex(e => e?.filename === filename)
    if (idx === -1) return res.status(404).json({ error: 'No encontrado en manifest' })

    const thumbName = filename.replace(/\.(png|jpg|jpeg)$/i, '.thumb.png')
    const fullPath  = path.join(FULL_DIR, filename)
    const thumbPath = path.join(THUMBS_DIR, thumbName)

    const deleted = { manifest: false, full: false, thumb: false }

    // físico (ignorar si no existen)
    try { await fs.unlink(fullPath);  deleted.full = true }  catch {}
    try { await fs.unlink(thumbPath); deleted.thumb = true } catch {}

    // manifest
    manifest.splice(idx, 1)
    await writeJson(IMAGES_MAN, manifest)
    deleted.manifest = true

    return res.json({ ok: true, filename, deleted })
  } catch (e) {
    console.error('purge-image error:', e)
    return res.status(500).json({ error: e.message || 'Error interno' })
  }
})

export default router

