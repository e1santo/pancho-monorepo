// src/utils/jsonUtils.js
// Utilidades compartidas para lectura de JSON y búsqueda simple

import fs from 'fs/promises'

/**
 * Lee un JSON de forma segura.
 * @param {string} filePath - Ruta al archivo JSON.
 * @param {*} fallback - Valor por defecto si falla la lectura o el parseo.
 * @returns {Promise<*>} - Contenido del JSON o fallback.
 */
export async function readJsonSafe(filePath, fallback = []) {
  try {
    const raw = await fs.readFile(filePath, 'utf-8')
    if (!raw || !raw.trim()) return fallback
    return JSON.parse(raw)
  } catch (err) {
    // console.warn(`readJsonSafe: no se pudo leer ${filePath}:`, err?.message)
    return fallback
  }
}

/**
 * Normaliza texto para comparaciones “tolerantes”:
 * - a minúsculas
 * - sin tildes/diacríticos
 * - sin espacios sobrantes
 */
export function normalize(text = '') {
  return text
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // quita diacríticos
    .trim()
}

/**
 * Devuelve los top-N elementos que más “contienen” los tokens de q.
 * - items: array de objetos
 * - getText: fn(item) -> string a indexar
 * - q: query de usuario
 * - limit: cantidad máxima a devolver
 *
 * Estrategia simple: sumar 1 punto por token de q presente en el texto del item.
 */
export function topMatches(items = [], getText = () => '', q = '', limit = 8) {
  const qTokens = normalize(q).split(/[\s,.;:\/\-]+/).filter(Boolean)
  if (qTokens.length === 0) return []

  return items
    .map((x) => {
      const hay = normalize(getText(x) || '')
      const score = qTokens.reduce((sum, tok) => sum + (hay.includes(tok) ? 1 : 0), 0)
      return { x, score }
    })
    .filter((o) => o.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((o) => o.x)
}

