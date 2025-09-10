Servicios y puertos
pancho-trainer (Node/Express) → :4000

Auth HTTP Basic (admin/pancho123)

Sube PDFs/Imágenes/YouTube/Excel-CSV

pancho-api (Node/Express 5) → :3000

Procesa PDFs (chunks + imágenes + thumbs)

Sirve estáticos /uploads/{full|thumbs}

Manifests: knowledge.json, images.json, videos.json, products.json

Endpoints catálago y admin

pancho-chatbot (nuevo HTTP) → :5000

Mantiene memoria por conversationId

Responde en JSON { message, attachments: [] }

DNS / Nginx
maselectrourquiza.com → web embebida

api.maselectrourquiza.com → proxy a 127.0.0.1:3000 (SSL Let’s Encrypt)

entrenarpancho.maselectrourquiza.com → proxy a 127.0.0.1:4000 (SSL Let’s Encrypt)

Rutas importantes (VPS)
Trainer uploads:

PDFs: ~/pancho-bot/pancho-trainer/uploads/pdfs

Imágenes: ~/pancho-bot/pancho-trainer/uploads/images

Excel/CSV: ~/pancho-bot/pancho-trainer/uploads/excel

API estáticos (servidos públicamente):

Full: /var/www/pancho-uploads/full

Thumbs: /var/www/pancho-uploads/thumbs

Env (resumen)
pancho-api/.env

ini
Copiar
Editar
TRAINER_PDFS_DIR=/home/matias/pancho-bot/pancho-trainer/uploads/pdfs
TRAINER_IMAGES_DIR=/home/matias/pancho-bot/pancho-trainer/uploads/images
TRAINER_EXCEL_DIR=/home/matias/pancho-bot/pancho-trainer/uploads/excel

FULL_DIR=/var/www/pancho-uploads/full
THUMBS_DIR=/var/www/pancho-uploads/thumbs
PUBLIC_BASE_URL=https://api.maselectrourquiza.com/uploads

ADMIN_USER=admin
ADMIN_PASS=pancho123
OPENAI_API_KEY=...
pancho-trainer/.env

ini
Copiar
Editar
MAX_UPLOAD_MB=30
ADMIN_USER=admin
ADMIN_PASS=pancho123
pancho-chatbot/.env

ini
Copiar
Editar
OPENAI_API_KEY=...
CHAT_MODEL=gpt-4o
CHAT_TEMPERATURE=0.5
PORT=5000
ALLOWED_ORIGIN=https://maselectrourquiza.com
Manifests actuales (API)
src/manifests/knowledge.json → chunks PDF { source, page, chunk }

src/manifests/images.json → imágenes (PDF + subidas) con URLs públicas

src/manifests/videos.json → YouTube normalizado { id, url, thumbs, ... }

src/manifests/products.json → catálogo normalizado

Endpoints activos (resumen)
Trainer

POST /api/upload → pdfs, images, videos (YouTube), excel/csv

GET /api/files/:type → lista (images por defecto SOLO subidas; ?all=1 incluye extraídas)

DELETE /api/files/images/by-name/:filename → borra imagen subida

DELETE /api/files/excel/reset → limpia catálogo (opcional)

API (públicos/admin)

GET /uploads/{full|thumbs}/... → estáticos

POST /catalog/reload (admin) → importa Excel/CSV → products.json

GET /catalog/search?q=...

GET /catalog/items?limit=...

DELETE /api/admin/purge-image?filename=... (admin) → borra imagen + thumb + manifest

Chatbot

GET /health

POST /chat { conversationId?, message } → { message, attachments: [] }


