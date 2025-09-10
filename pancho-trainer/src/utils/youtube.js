// src/utils/youtube.js
export function parseYouTubeId(raw = '') {
  const url = String(raw).trim()
  if (!url) return null

  // youtu.be/<id>
  let m = url.match(/^https?:\/\/youtu\.be\/([A-Za-z0-9_-]{11})(?:\?.*)?$/i)
  if (m) return m[1]

  // youtube.com/watch?v=<id>
  m = url.match(/[?&]v=([A-Za-z0-9_-]{11})/)
  if (m) return m[1]

  // youtube.com/embed/<id>
  m = url.match(/\/embed\/([A-Za-z0-9_-]{11})(?:\?.*)?$/i)
  if (m) return m[1]

  // shorts/<id>
  m = url.match(/\/shorts\/([A-Za-z0-9_-]{11})(?:\?.*)?$/i)
  if (m) return m[1]

  return null
}

export function canonicalWatchUrl(id) {
  return `https://www.youtube.com/watch?v=${id}`
}

export function buildThumbs(id) {
  // Thumbs públicas de YouTube
  return {
    default: `https://img.youtube.com/vi/${id}/default.jpg`,
    mq:      `https://img.youtube.com/vi/${id}/mqdefault.jpg`,
    hq:      `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
    sd:      `https://img.youtube.com/vi/${id}/sddefault.jpg`,
    max:     `https://img.youtube.com/vi/${id}/maxresdefault.jpg`
  }
}

