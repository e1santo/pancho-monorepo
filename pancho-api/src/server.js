// src/server.js

import express from 'express'
import dotenv from 'dotenv'
import cors from 'cors'
import path from 'path'
import fs from 'fs'


// Carga variables de entorno desde .env
dotenv.config()

const app = express()
const port = process.env.PORT || 3000


// 1) CORS cerrado a orígenes permitidos
const allowList = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean)
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true) // curl / server-side
    return cb(null, allowList.includes(origin))
  },
  credentials: true
}))
app.options(/.*/, cors())

// 2) Body parser para JSON
app.use(express.json())

// 3) Rutas de tu API
import panchoRouter from './routes/pancho.js'
// import reindexRouter from './routes/reindex.js'
import adminRouter from './routes/admin.js'
import catalogRouter from './routes/catalog.js'
import mediaRouter from './routes/media.js'

app.use('/media', mediaRouter)
app.use('/catalog', catalogRouter)
app.use('/api/admin', adminRouter)
app.use('/api/pancho', panchoRouter)
// app.use('/api/reindex', reindexRouter)

// 4) (Opcional) Servir tu frontend estático en producción
if (process.env.NODE_ENV === 'production') {
  const publicPath = path.join(process.cwd(), 'public')
  const indexFile  = path.join(publicPath, 'index.html')

  if (fs.existsSync(indexFile)) {
    app.use(express.static(publicPath))
    app.get('*', (req, res) => {
      res.sendFile(indexFile)
    })
  } else {
    console.warn('⚠️  No encontré public/index.html — no sirvo estático.')
  }
}


// 5) Arrancar servidor
app.listen(port, () => {
  console.log(`🚀 Pancho API corriendo en http://localhost:${port}`)
})

