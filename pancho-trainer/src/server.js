// src/server.js
// src/server.js
import 'dotenv/config'
import express from 'express'
import path from 'path'
import { fileURLToPath } from 'url'
import cors from 'cors'
import basicAuth from 'express-basic-auth'
// opcional si instalaste: import morgan from 'morgan'

import uploadRouter from './routes/upload.js'
import listRouter from './routes/list.js'
import metadataRouter from './routes/metadata.js'
import youtubeRouter from './routes/youtube.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 👉 Tu public está en la RAÍZ del proyecto, no en src/
const PUBLIC_DIR = path.join(__dirname, '..', 'public')

const PORT = Number(process.env.PORT || 4000)
const ADMIN_USER = process.env.ADMIN_USER || 'admin'
const ADMIN_PASS = process.env.ADMIN_PASS || 'pancho123'

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean)

const app = express()

// si usás morgan:
// app.use(morgan('dev'))

// Body parsers
app.use(express.json({ limit: '30mb' }))
app.use(express.urlencoded({ extended: true, limit: '30mb' }))

// CORS con whitelist + credenciales + preflight explícito
const corsOptions = {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true) // curl / same-origin
    if (ALLOWED_ORIGINS.includes(origin)) return cb(null, true)
    return cb(new Error(`Origin not allowed by CORS: ${origin}`))
  },
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
}
app.use(cors(corsOptions))
app.options('*', cors(corsOptions)) // preflight

// Health sin auth
app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'pancho-trainer', time: new Date().toISOString() })
})

// Basic Auth para TODO lo demás (UI + APIs)
app.use(basicAuth({
  users: { [ADMIN_USER]: ADMIN_PASS },
  challenge: true,
  realm: 'PanchoTrainer',
  unauthorizedResponse: () => 'Unauthorized',
}))

// Estáticos del UI
app.use(express.static(PUBLIC_DIR))

// 👇 MONTAMOS routers con su base correcta
app.use('/api/upload', uploadRouter)     // router.post('/') → POST /api/upload
app.use('/api/files', listRouter)        // router.get('/:type') → GET /api/files/:type
app.use('/api/meta', metadataRouter)     // router.get('/:type/:id') → GET /api/meta/images/:id
app.use('/', youtubeRouter)           // ESTE router ya publica /api/videos/

// Catch-all SPA (si no es /api, servimos index.html)

app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) return next()
  const indexPath = path.join(PUBLIC_DIR, 'index.html')
  res.sendFile(indexPath, (err) => {
    if (err) {
      console.error('sendFile index.html error:', err)
      res.status(404).json({ error: true, status: 404, message: `No pude servir index.html en ${indexPath}` })
    }
  })
})

// Error handler
app.use((err, _req, res, _next) => {
  console.error('Trainer error:', err)
  const status = err.status || 500
  res.status(status).json({ error: true, status, message: err.message || 'Internal Server Error' })
})

app.listen(PORT, () => {
  console.log(`🚀 Trainer protegido corriendo en http://localhost:${PORT}`)
})

