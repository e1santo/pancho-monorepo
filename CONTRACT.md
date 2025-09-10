Respuesta del chatbot (contrato frontend)
json
Copiar
Editar
{
  "message": "Texto principal para el usuario",
  "attachments": [
    { "type": "image", "thumb_url": "https://.../thumb.png", "full_url": "https://.../full.png", "caption": "..." },
    { "type": "video", "url": "https://www.youtube.com/watch?v=...", "thumb_url": "https://img.youtube.com/vi/.../hqdefault.jpg", "title": "..." },
    { "type": "product", "name": "Contactor 9A", "price": 45000, "url": "https://electrourquiza.mitiendaonline.com/p/...", "image_url": "https://..." }
  ]
}
attachments puede estar vacío [].

El frontend debe renderizar miniaturas y abrir full_url al click.

Para productos, mostrar name, price y botón “Ver en tienda” (link url).

Búsquedas que usará el chatbot en la API
Productos: GET /catalog/search?q=term

Respuesta: { items: [{ id, sku, name, description, price, url, stock, category, tags[], image_url }] }

Imágenes: GET /media/images/search?q=term (a implementar)

Respuesta esperada: { items: [{ thumb_url, full_url, caption, source_type, page? }] }

Videos: GET /media/videos/search?q=term (a implementar)

Respuesta esperada: { items: [{ url, thumb_url, title, tags[] }] }

Reglas de conversación
El chatbot mantiene contexto por conversationId (TTL ~30min).

Si encuentra recursos relevantes (imágenes/videos/productos), los adjunta.

Si la intención es de compra o materiales, sugiere productos del catálogo con link a la tienda.
