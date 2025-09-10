// src/services/pdfProcessor.js
import 'dotenv/config'   // <-- agregar como primera línea
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname  = path.dirname(__filename)

const TRAINER_PDFS_DIR = process.env.TRAINER_PDFS_DIR
const KNOWLEDGE_JSON   = path.resolve(__dirname, '../manifests/knowledge.json')

// --- helpers ---------------------------------------------------------------

function hardNormalize(text = '') {
  return String(text)
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s([.,;:!?])/g, '$1')
    .trim()
}

function splitIntoChunks(text, target = 850, overlap = 150) {
  const chunks = []
  if (!text || text.length < 120) return chunks

  const paras = text.split(/(?:\r?\n){2,}/).map(p => p.trim()).filter(Boolean)
  let prelim = []

  if (paras.length > 1) {
    let buf = ''
    for (const p of paras) {
      if ((buf + ' ' + p).trim().length <= target + 200) {
        buf = (buf ? buf + ' ' : '') + p
      } else {
        if (buf) prelim.push(buf.trim())
        buf = p
      }
    }
    if (buf) prelim.push(buf.trim())
  } else {
    const sents = text.split(/([.!?])\s+/).reduce((acc, cur, i, arr) => {
      if (i % 2 === 0) acc.push(cur + (arr[i+1] || ''))
      return acc
    }, []).map(s => s.trim()).filter(Boolean)

    let buf = ''
    for (const s of sents) {
      if ((buf + ' ' + s).trim().length <= target + 200) {
        buf = (buf ? buf + ' ' : '') + s
      } else {
        if (buf) prelim.push(buf.trim())
        buf = s
      }
    }
    if (buf) prelim.push(buf.trim())
  }

  for (const c of prelim) {
    if (c.length <= target + 200) {
      chunks.push(c)
    } else {
      const max = Math.max(300, target)
      const step = Math.max(50, target - overlap)
      let start = 0
      while (start < c.length) {
        const end = Math.min(c.length, start + max)
        const piece = c.slice(start, end).trim()
        if (piece.length >= 120) chunks.push(piece)
        start += step
      }
    }
  }

  return chunks.filter(t => /[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(t) && t.length >= 120)
}

async function extractPages(buffer) {
  // Import dinámico del build puro de pdf-parse (evita el index con tests)
  const { default: pdfParse } = await import('pdf-parse/lib/pdf-parse.js')

  const PAGE_MARK = '<<__PAGE_BREAK__>>'
  const data = await pdfParse(buffer, {
    pagerender: async (pageData) => {
      const tc = await pageData.getTextContent()
      const pageText = tc.items.map(i => i.str).join(' ')
      return pageText + `\n${PAGE_MARK}\n`
    }
  })
  const raw = data.text || ''
  return raw.split(PAGE_MARK).map(s => hardNormalize(s)).map(s => s.trim()).filter(Boolean)
}

// --- main ------------------------------------------------------------------

export async function pdfProcessor() {
  try {
    if (!TRAINER_PDFS_DIR) {
      throw new Error('TRAINER_PDFS_DIR no definido en .env')
    }
    const exists = await fs.stat(TRAINER_PDFS_DIR).then(() => true).catch(() => false)
    if (!exists) {
      throw new Error(`No existe TRAINER_PDFS_DIR: ${TRAINER_PDFS_DIR}`)
    }

    const names = await fs.readdir(TRAINER_PDFS_DIR)
    const pdfs  = names.filter(n => n.toLowerCase().endsWith('.pdf'))
    const out   = []

    for (const name of pdfs) {
      const filePath = path.join(TRAINER_PDFS_DIR, name)
      const buf = await fs.readFile(filePath)

      const pages = await extractPages(buf)
      pages.forEach((pageText, i) => {
        const chunks = splitIntoChunks(pageText, 850, 150)
        for (const ch of chunks) {
          out.push({
            source: name,
            page: i + 1, // 1-based
            chunk: ch
          })
        }
      })
    }

    await fs.mkdir(path.dirname(KNOWLEDGE_JSON), { recursive: true })
    await fs.writeFile(KNOWLEDGE_JSON, JSON.stringify(out, null, 2), 'utf-8')
    console.log(`✅ pdfProcessor: ${out.length} chunks escritos en ${KNOWLEDGE_JSON}`)
  } catch (err) {
    console.error('❌ pdfProcessor error:', err)
    throw err
  }
}

