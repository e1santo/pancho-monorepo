// PanchoChatWidget.jsx
import { useState, useRef, useEffect } from 'react'

export default function PanchoChatWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState([
    {
      sender: 'Pancho',
      text: '¡Hola! Soy Pancho, tu electricista virtual. ¿En qué puedo ayudarte hoy?',
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [modalImage, setModalImage] = useState(null)
  const scrollRef = useRef(null)

  // Scroll AUTOMÁTICO SÓLO cuando el usuario envía
  

  const sendMessage = async () => {
    const text = input.trim()
    if (!text) return
    const userMsg = { sender: 'Usuario', text }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setLoading(true)

    try {
      console.log('▶️ Enviando a API:', text)
      const res = await fetch('https://api.maselectrourquiza.com/api/pancho', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      })
      const data = await res.json()
      console.log('🔍 RESPUESTA API:', data)

      const botText = { sender: 'Pancho', text: data.reply }
      const botRich = {
        sender: 'Pancho',
        products: data.products || [],
        images: data.images || [],
        videos: data.videos || []
      }

      setMessages(prev => [...prev, botText, botRich])
    } catch (err) {
      console.error('❌ Error en sendMessage:', err)
      setMessages(prev => [
        ...prev,
        { sender: 'Pancho', text: 'Uy, algo salió mal. Intentá de nuevo.' },
      ])
    } finally {
      setLoading(false)
      // espera render y luego scroll
      setTimeout(scrollToBottom, 100)
    }
  }

  const handleKeyDown = e => {
    if (e.key === 'Enter' && !loading) sendMessage()
  }

  return (
    <>
      {/* Modal de imagen grande */}
      {modalImage && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-60"
          onClick={() => setModalImage(null)}
        >
          <img src={modalImage} alt="Ampliada" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}

      {/* Widget flotante */}
      <div className="fixed bottom-6 right-6 z-50">
        {isOpen ? (
          <div className="w-80 max-w-full bg-white shadow-2xl rounded-2xl overflow-hidden border border-gray-200 flex flex-col">
            {/* Header */}
            <div className="bg-green-600 text-white px-4 py-2 font-semibold flex justify-between items-center">
              Pancho - Asistente Eléctrico
              <button onClick={() => setIsOpen(false)} className="text-lg leading-none">✖️</button>
            </div>
            {/* Mensajes */}
            <div 
              ref={scrollRef}
              className="flex-1 h-80 overflow-y-auto px-4 py-2 text-sm space-y-2 bg-gray-50"
            >
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex flex-col ${msg.sender === 'Pancho' ? 'items-start' : 'items-end'}`}
                >
                  {/* Texto */}
                  {msg.text && (
                    <div className={`inline-block px-3 py-2 rounded-xl ${
                      msg.sender === 'Pancho' ? 'bg-white' : 'bg-green-100'
                    } shadow-sm`}>
                      <strong>{msg.sender}:</strong> {msg.text}
                    </div>
                  )}

                  {/* Productos */}
                  {msg.products?.length > 0 && (
                    <ul className="mt-1 space-y-1">
                      {msg.products.map((p, j) => (
                        <li key={j}>
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline text-sm"
                          >
                            {p.name} — {p.price}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Imágenes miniatura */}
                  {msg.images?.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-2">
                      {msg.images.map((src, j) => (
                        <img
                          key={j}
                          src={src}
                          alt={`Imagen ${j + 1}`}
                          className="w-16 h-16 object-cover rounded-lg border cursor-pointer"
                          onClick={() => setModalImage(src)}
                        />
                      ))}
                    </div>
                  )}

                  {/* Vídeos en <details> */}
                  {msg.videos?.length > 0 && (
                    <details className="mt-1">
                      <summary className="text-red-600 hover:underline cursor-pointer">
                        Ver vídeos disponibles
                      </summary>
                      <ul className="mt-2 space-y-1">
                        {msg.videos.map((url, j) => (
                          <li key={j}>
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-red-600 hover:underline"
                            >
                              ▶ Video {j + 1}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              ))}
            </div>

            {/* Input */}
            <div className="flex items-center border-t border-gray-200 px-2 py-1">
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Escribí tu pregunta..."
                disabled={loading}
                className="flex-1 px-2 py-1 text-sm focus:outline-none"
              />
              <button
                onClick={sendMessage}
                disabled={loading}
                className={`ml-2 px-3 py-1 rounded-lg text-sm text-white ${
                  loading ? 'bg-green-300' : 'bg-green-600 hover:bg-green-700'
                }`}
              >
                {loading ? '...' : 'Enviar'}
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setIsOpen(true)}
            className="bg-green-600 text-white rounded-full p-4 shadow-xl hover:bg-green-700"
            aria-label="Abrir chat con Pancho"
          >
            💬
          </button>
        )}
      </div>
    </>
  )
}

