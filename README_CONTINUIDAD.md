# 📜 Continuidad del Proyecto Pancho – Chatbot Inteligente

## Contexto
Este proyecto desarrolla **Pancho**, un chatbot experto en electricidad y electrónica para **Mas Electro Urquiza**.  
Está organizado como un **monorepo** con 3 subproyectos:

---

## 1️⃣ pancho-api
**Rol:** API principal en Node.js + Express + LangChain.  
**Funcionalidad:**
- Endpoint `/api/pancho` para conversar con el bot.
- Endpoints `/api/admin/...` para administración (borrar imágenes/videos).
- Endpoints `/media/...` para buscar imágenes y videos relevantes.
- Lee contexto desde `manifests` generados por **pancho-trainer**.
- Expone la API públicamente en `https://api.maselectrourquiza.com` vía **Nginx** + SSL.
- **ESTABLE – No modificar lógica de carga de contexto ni endpoints que ya dieron OK.**

---

## 2️⃣ pancho-trainer
**Rol:** Panel web seguro para subir y gestionar material de entrenamiento.  
**Funcionalidad:**
- Ubicación: `https://entrenarpancho.maselectrourquiza.com`
- Subida de:
  - PDFs (solo para contexto, no visibles públicamente)
  - Imágenes (mostrables como miniaturas)
  - Videos de YouTube
  - Excel (catálogo de productos)
- Genera `manifests` con metadatos para que **pancho-api** use como contexto.
- Confirmado: subida y borrado de imágenes/videos → **OK**.
- Confirmado: búsqueda de artículos por Excel → **OK**.

---

## 3️⃣ pancho-chatbot
**Rol:** Lógica de conversación del bot.  
**Funcionalidad:**
- Usa OpenAI (GPT-4 o modelo configurado).
- Consume `/media/...` para incluir imágenes/videos relevantes en las respuestas.
- Combina:
  - Respuestas desde contexto de **pancho-trainer**
  - Razonamiento de IA
- **Pendiente:** mostrar miniaturas y videos en respuestas.

---

## ✅ Funciona y NO se debe tocar
- `/api/admin/...` → borrar imágenes/videos (probado, 200 OK)
- Subida de videos de YouTube (aparecen en `/media/videos/search`)
- Subida de imágenes (aparecen en `/media/images/search`)
- Integración de Excel como catálogo (búsqueda confirmada)
- Configuración Nginx con HTTPS y rutas `/api/...` y `/uploads/...`

---

## 🔄 En desarrollo
1. **Archivo `src/routes/media.js` en pancho-api**:
   - Buscador menos estricto (sin acentos, busca en `caption` y `filename`)
   - Devuelve recientes si no hay `q`
   - En videos, leer también manifest del trainer

2. Probar endpoints `/media/images/search` y `/media/videos/search`

3. Integrar en **pancho-chatbot**:
   - Mostrar miniaturas de imágenes
   - Mostrar videos de YouTube relevantes

---

## 📂 Archivos clave
- `pancho-api/src/routes/media.js`
- `pancho-api/src/server.js`
- `pancho-trainer/src/routes/...` (upload, delete)
- Manifests:
  - `pancho-api/src/manifests/images.json`
  - `pancho-api/src/manifests/videos.json`
  - `pancho-trainer/src/manifests/videos.json`
  - `pancho-trainer/uploads/excel/...`

---

## 🛠 Próximos pasos
1. Confirmar que `/media/...` devuelve resultados correctos.
2. Conectar `pancho-chatbot` para mostrar imágenes/videos relevantes.
3. Usar Excel del catálogo para sugerir productos.

---

## 📌 Instrucción para el próximo desarrollador / asistente
Seguir desde aquí:
- **NO modificar** lo que ya está probado y en producción.
- Mejorar buscador de `/media/...` solo si es necesario.
- Centrar cambios en `pancho-chatbot` para enriquecer respuestas con multimedia.
- Mantener compatibilidad con manifests y rutas existentes.

---

