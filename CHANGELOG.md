2025-08-10
Trainer

Límite de subida a MAX_UPLOAD_MB=30.

Videos YouTube normalizados (id, thumbs, url canónica).

Imágenes: el listado por defecto muestra solo subidas; las extraídas de PDF se ocultan (pero la API las usa).

Delete por nombre para imágenes subidas.

Catálogo Excel/CSV: “siempre 1 activo” (reemplaza y borra anteriores).

API

Extracción de PDF a chunks + imágenes + thumbs (/var/www/pancho-uploads).

images.json con URLs públicas (thumb/full) y source_type.

admin/purge-image borra archivo físico + thumb + manifest.

Catálogo: importador xlsx/csv → products.json.

Endpoints: /catalog/reload, /catalog/search, /catalog/items.

Chatbot

Servidor HTTP nuevo (:5000) con /chat y memoria de conversación.

Respuesta en schema { message, attachments: [] }.

CORS permitido desde maselectrourquiza.com.

Próximos
API: GET /media/images/search, GET /media/videos/search.

Chatbot: llamar a esos endpoints y poblar attachments automáticamente.

Frontend: render de miniaturas, videos y tarjetas de producto.
