// src/routes/catalog.js
import express from 'express'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
import { importCatalog } from '../services/importCatalog.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname  = dirname(__filename)

const router = express.Router()
const PRODUCTS_MANIFEST = path.resolve(__dirname, '../manifests/products.json')

// Auth básica opcional para reload
const ADMIN_USER = process.env.ADMIN_USER || 'admin'
const ADMIN_PASS = process.env.ADMIN_PASS || ''

function matches(p, q) {
  const hay = (s) => (s ? String(s).toLowerCase() : '')
  const ql = q.toLowerCase()
  return (
    hay(p.name).includes(ql) ||
    hay(p.description).includes(ql) ||
    hay(p.sku).includes(ql) ||
    hay(p.id).includes(ql) ||
    hay(p.category).includes(ql) ||
    (Array.isArray(p.tags) && p.tags.some(t => hay(t).includes(ql)))
  )
}

// GET /catalog/search?q=...
router.get('/search', async (req, res) => {
  const q = (req.query.q || '').toString().trim()
  if (!q) return res.json({ items: [] })
  let items = []
  try {
    const txt = await fs.readFile(PRODUCTS_MANIFEST, 'utf-8').catch(() => '[]')
    items = JSON.parse(txt || '[]')
  } catch { items = [] }
  const results = items.filter(p => matches(p, q)).slice(0, 20)
  res.json({ items: results })
})

// GET /catalog/items (primeros N sin filtro)
router.get('/items', async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 200)
  let items = []
  try {
    const txt = await fs.readFile(PRODUCTS_MANIFEST, 'utf-8').catch(() => '[]')
    items = JSON.parse(txt || '[]')
  } catch { items = [] }
  res.json({ items: items.slice(0, limit) })
})

// POST /catalog/reload  (protección básica)
router.post('/reload', async (req, res) => {
  const auth = req.headers.authorization || ''
  const expected = 'Basic ' + Buffer.from(`${ADMIN_USER}:${ADMIN_PASS}`).toString('base64')
  if (!ADMIN_PASS || auth !== expected) return res.status(401).set('WWW-Authenticate','Basic').end()

  try {
    const info = await importCatalog()
    res.json({ ok: true, ...info })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

export default router

