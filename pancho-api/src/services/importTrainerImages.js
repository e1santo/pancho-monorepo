// src/services/importTrainerImages.js
import fs from 'fs/promises'
import path from 'path'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname  = path.dirname(__filename)

const TRAINER_IMAGES_DIR = process.env.TRAINER_IMAGES_DIR
const FULL_DIR           = process.env.FULL_DIR
const THUMBS_DIR         = process.env.THUMBS_DIR
const PUBLIC_BASE_URL    = process.env.PUBLIC_BASE_URL
const API_IMAGES_MANIFEST = path.resolve(__dirname, '../manifests/images.json')

async function ensureDirs() {
  await fs.mkdir(FULL_DIR,   { recursive: true })
  await fs.mkdir(THUMBS_DIR, { recursive: true })
  await fs.mkdir(path.dirname(API_IMAGES_MANIFEST), { recursive: true })
}
async function readJsonSafe(p) {
  try { return JSON.parse(await fs.readFile(p, 'utf-8') || '[]') } catch { return [] }
}
function captionFrom(name) {
  return name.replace(/\.(png|jpg|jpeg)$/i, '')
}

export async function importTrainerImages() {
  if (!TRAINER_IMAGES_DIR || !FULL_DIR || !THUMBS_DIR || !PUBLIC_BASE_URL) {
    throw new Error('Faltan .env: TRAINER_IMAGES_DIR, FULL_DIR, THUMBS_DIR, PUBLIC_BASE_URL')
  }

  await ensureDirs()
  const existing = await readJsonSafe(API_IMAGES_MANIFEST)
  const existingSet = new Set(existing.map(e => e.filename))

  const files = (await fs.readdir(TRAINER_IMAGES_DIR))
    .filter(f => /\.(png|jpg|jpeg)$/i.test(f))

  let added = 0
  for (const file of files) {
    if (existingSet.has(file)) continue

    const src       = path.join(TRAINER_IMAGES_DIR, file)
    const destFull  = path.join(FULL_DIR,   file)
    const thumbName = file.replace(/\.(png|jpg|jpeg)$/i, '.thumb.png')
    const destThumb = path.join(THUMBS_DIR, thumbName)

    try {
      await fs.copyFile(src, destFull)
      await sharp(destFull).resize({ width: 320 }).toFile(destThumb)
    } catch (e) {
      console.error('Import/thumb error en', file, e?.message || e)
      continue
    }

    const full_url  = `${PUBLIC_BASE_URL}/uploads/full/${encodeURIComponent(file)}`
    const thumb_url = `${PUBLIC_BASE_URL}/uploads/thumbs/${encodeURIComponent(thumbName)}`
    existing.push({
      doc_id: null, page: null, chunk_id: null,
      full_url, thumb_url,
      caption: captionFrom(file),
      filename: file,
      sourcePdf: '',
      title: '', description: '', tags: [],
      source_type: 'uploaded'
    })
    added++
  }

  await fs.writeFile(API_IMAGES_MANIFEST, JSON.stringify(existing, null, 2), 'utf-8')
  console.log(`✅ importTrainerImages: importadas ${added} imágenes nuevas`)
}

