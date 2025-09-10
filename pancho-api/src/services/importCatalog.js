// src/services/importCatalog.js
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import * as XLSX from 'xlsx'

const __filename = fileURLToPath(import.meta.url)
const __dirname  = path.dirname(__filename)

// Dónde busca el catálogo (carpeta del trainer)
const TRAINER_EXCEL_DIR = process.env.TRAINER_EXCEL_DIR || '/home/matias/pancho-bot/pancho-trainer/uploads/excel'
const PRODUCTS_MANIFEST = path.resolve(__dirname, '../manifests/products.json')

// Mapea nombres de columnas (flexible a tus headers)
const HEADER_MAP = {
  id: ['id','codigo','code','product_id','id_producto','sku'],
  sku: ['sku','codigo','code'],
  name: ['name','nombre','titulo','product','producto'],
  description: ['description','descripcion','detalle'],
  price: ['price','precio','importe'],
  url: ['url','link','enlace','product_url','href'],
  stock: ['stock','existencia','cantidad','qty'],
  category: ['category','categoria','rubro'],
  tags: ['tags','etiquetas','keywords','palabras_clave','kw'],
  image_url: ['image_url','imagen','img','thumbnail','photo']
}

function normalizeHeader(h) {
  return String(h || '').trim().toLowerCase()
}

function pickField(row, wanted) {
  for (const key of Object.keys(row)) {
    const nk = normalizeHeader(key)
    if (wanted.includes(nk)) return row[key]
  }
  return undefined
}

function toArrayTags(val) {
  if (val == null) return []
  if (Array.isArray(val)) return val.filter(Boolean).map(v => String(v).trim()).filter(Boolean)
  return String(val).split(/[;,]/).map(s => s.trim()).filter(Boolean)
}

function normalizeRow(row) {
  const id          = pickField(row, HEADER_MAP.id) || pickField(row, HEADER_MAP.sku)
  const sku         = pickField(row, HEADER_MAP.sku) || id
  const name        = pickField(row, HEADER_MAP.name) || ''
  const description = pickField(row, HEADER_MAP.description) || ''
  const priceRaw    = pickField(row, HEADER_MAP.price)
  const price       = priceRaw != null ? Number(String(priceRaw).replace(/[^\d.,]/g,'').replace(',','.')) : null
  const url         = pickField(row, HEADER_MAP.url) || ''
  const stockRaw    = pickField(row, HEADER_MAP.stock)
  const stock       = stockRaw != null ? Number(String(stockRaw).replace(/[^\d.-]/g,'')) : null
  const category    = pickField(row, HEADER_MAP.category) || ''
  const tags        = toArrayTags(pickField(row, HEADER_MAP.tags))
  const image_url   = pickField(row, HEADER_MAP.image_url) || ''

  return {
    id: id ? String(id) : sku ? String(sku) : '',
    sku: sku ? String(sku) : '',
    name: String(name),
    description: String(description),
    price,
    url,
    stock,
    category: String(category),
    tags,
    image_url
  }
}

export async function importCatalog() {
  // encontrar el último archivo subido (xlsx o csv)
  const entries = await fs.readdir(TRAINER_EXCEL_DIR, { withFileTypes: true }).catch(() => [])
  const files = entries
    .filter(e => e.isFile())
    .map(e => e.name)
    .filter(n => /\.(xlsx|csv)$/i.test(n))
    .sort((a,b) => b.localeCompare(a)) // caída simple
  if (!files.length) throw new Error(`No se encontraron .xlsx/.csv en ${TRAINER_EXCEL_DIR}`)

  const file = path.join(TRAINER_EXCEL_DIR, files[0])
  const wb = XLSX.readFile(file, { cellDates: false, raw: false })
  const sheetName = wb.SheetNames[0]
  const ws = wb.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' })

  const products = rows.map(normalizeRow).filter(p => p.name || p.id || p.sku)

  await fs.mkdir(path.dirname(PRODUCTS_MANIFEST), { recursive: true })
  await fs.writeFile(PRODUCTS_MANIFEST, JSON.stringify(products, null, 2), 'utf-8')

  console.log(`✅ importCatalog: ${products.length} productos → ${PRODUCTS_MANIFEST}`)
  return { count: products.length, file }
}

