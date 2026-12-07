/*
 * La marca de cada proyecto (pedido de Nacho, 06/12): todo lo visual que se crea para un cliente (la landing,
 * las pantallas de la app, el dashboard, el mail o el WhatsApp que se muestran en una presentación) se dibuja
 * con SU marca, no con la de Insights, así la Fase 2 se ve como continuación de lo que ya tiene.
 *
 * Vive en project_fase2 como una nota con tipo 'marca' (sin `text`, no viaja a la IA): no hace falta tocar la
 * base. Hay una por proyecto y fase (`ronda`): si en la Fase 3 la marca cambió, la de la Fase 2 queda como
 * estaba. Si la fase no tiene la suya, se usa la última que se cargó para el proyecto.
 *
 * Puro y sin React: lo usan src/presentaciones/* y tests/marca.test.js.
 */

export const FUENTES = [
  { key: 'sistema', label: 'SF Pro (sistema)', css: `-apple-system,BlinkMacSystemFont,'SF Pro Display','Helvetica Neue',Arial,sans-serif`, google: '' },
  { key: 'inter', label: 'Inter', css: `'Inter',system-ui,sans-serif`, google: 'Inter:wght@400;500;600;700;800' },
  { key: 'dmsans', label: 'DM Sans', css: `'DM Sans',system-ui,sans-serif`, google: 'DM+Sans:wght@400;500;600;700;800' },
  { key: 'poppins', label: 'Poppins', css: `'Poppins',system-ui,sans-serif`, google: 'Poppins:wght@400;500;600;700;800' },
  { key: 'montserrat', label: 'Montserrat', css: `'Montserrat',system-ui,sans-serif`, google: 'Montserrat:wght@400;500;600;700;800' },
  { key: 'spacegrotesk', label: 'Space Grotesk', css: `'Space Grotesk',system-ui,sans-serif`, google: 'Space+Grotesk:wght@400;500;600;700' },
  { key: 'manrope', label: 'Manrope', css: `'Manrope',system-ui,sans-serif`, google: 'Manrope:wght@400;500;600;700;800' },
  { key: 'playfair', label: 'Playfair Display (serif)', css: `'Playfair Display',Georgia,serif`, google: 'Playfair+Display:wght@400;600;700;800' },
  { key: 'lora', label: 'Lora (serif)', css: `'Lora',Georgia,serif`, google: 'Lora:wght@400;500;600;700' },
  { key: 'cormorant', label: 'Cormorant (serif fina)', css: `'Cormorant Garamond',Georgia,serif`, google: 'Cormorant+Garamond:wght@400;500;600;700' },
]
export const RADIOS = [
  { key: 'recto', label: 'Recto', px: 4 },
  { key: 'suave', label: 'Suave', px: 12 },
  { key: 'redondo', label: 'Redondo', px: 22 },
]

/** Lo que se usa mientras el proyecto no tiene marca cargada: la de Insights, para que nada quede sin estilo. */
export const MARCA_BASE = {
  primario: '#0a63e8', acento: '#d6e6ff', fondo: '#ffffff', texto: '#1d1d1f',
  fuente: 'sistema', fuenteTitulos: 'sistema', radio: 'suave', nombre: '',
}

const HEX = /^#[0-9a-f]{6}$/i
const clip = (s, n) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '')
const iso = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? new Date(t).toISOString() : '' }

/** #abc, abc, #AABBCC → #aabbcc; lo que no es un color, ''. */
export function colorValido(v) {
  if (typeof v !== 'string') return ''
  let s = v.trim().toLowerCase()
  if (!s.startsWith('#')) s = `#${s}`
  if (/^#[0-9a-f]{3}$/.test(s)) s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`
  return HEX.test(s) ? s : ''
}

/** La marca como se guarda: siempre completa (lo que falta sale de MARCA_BASE). */
export function normalizarMarca(m) {
  const x = m && typeof m === 'object' ? m : {}
  const fuente = (k) => (FUENTES.some((f) => f.key === k) ? k : '')
  return {
    primario: colorValido(x.primario) || MARCA_BASE.primario,
    acento: colorValido(x.acento) || MARCA_BASE.acento,
    fondo: colorValido(x.fondo) || MARCA_BASE.fondo,
    texto: colorValido(x.texto) || MARCA_BASE.texto,
    fuente: fuente(x.fuente) || MARCA_BASE.fuente,
    fuenteTitulos: fuente(x.fuenteTitulos) || fuente(x.fuente) || MARCA_BASE.fuenteTitulos,
    radio: RADIOS.some((r) => r.key === x.radio) ? x.radio : MARCA_BASE.radio,
    nombre: clip(x.nombre, 60),
  }
}

/** La nota de marca como pasa por el store de project_fase2. */
export function normalizarNotaMarca(e, base) {
  if (!base || !base.projectId) return null
  return { ...base, text: '', tipo: 'marca', ronda: ['fase2', 'fase3', 'otra'].includes(e.ronda) ? e.ronda : '', ...normalizarMarca(e) }
}

/** La nota de marca que manda para un proyecto y una fase: la de esa fase, o la última que se cargó. */
export function notaMarca(items = [], projectId, ronda = '') {
  const mias = (items || []).filter((e) => e && e.kind === 'nota' && e.tipo === 'marca' && !e.deletedAt && e.projectId === projectId)
    .sort((a, b) => String(b.updatedAt || b.at || '').localeCompare(String(a.updatedAt || a.at || '')))
  return (ronda && mias.find((e) => e.ronda === ronda)) || mias[0] || null
}

/** La marca lista para dibujar (con el nombre del cliente si no se escribió otro). */
export function marcaDe(items, projectId, ronda = '', project = null) {
  const m = normalizarMarca(notaMarca(items, projectId, ronda))
  return { ...m, nombre: m.nombre || clip(project && (project.client || project.name), 60) }
}

/** Nota nueva o cambios sobre la que ya hay, para guardar la marca de un proyecto en una fase. */
export function notaMarcaParaGuardar({ actual = null, projectId, ronda = '', marca, by = null, id, now = new Date() }) {
  const at = iso(now)
  const m = normalizarMarca(marca)
  if (actual && actual.ronda === ronda) return { ...actual, ...m, updatedAt: at, by: by ?? actual.by ?? null }
  return { id, projectId, kind: 'nota', tipo: 'marca', text: '', ronda, ...m, at, updatedAt: at, by }
}

/* ───────────────────────── Colores ───────────────────────── */

const rgb = (hex) => { const h = colorValido(hex) || '#000000'; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) }
const aHex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`

/** Luminancia relativa (WCAG). */
export function luminancia(hex) {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Texto que se lee sobre un color: blanco o casi negro, el que más contraste tenga. */
export const sobre = (hex) => (contraste(hex, '#ffffff') >= contraste(hex, '#111111') ? '#ffffff' : '#111111')

/** Mezcla dos colores: t = 0 es `a`, t = 1 es `b`. */
export function mezclar(a, b, t) {
  const [x, y] = [rgb(a), rgb(b)]
  return aHex(...x.map((v, i) => v + (y[i] - v) * t))
}

/** Las variables CSS con las que se dibujan las piezas. */
export function varsMarca(marca) {
  const m = normalizarMarca(marca)
  const fuente = (k) => (FUENTES.find((f) => f.key === k) || FUENTES[0]).css
  const oscuro = luminancia(m.fondo) < 0.25
  return {
    '--m-pri': m.primario,
    '--m-pri-txt': sobre(m.primario),
    '--m-acento': m.acento,
    '--m-acento-txt': sobre(m.acento),
    '--m-fondo': m.fondo,
    '--m-texto': m.texto,
    '--m-suave': mezclar(m.fondo, m.texto, oscuro ? 0.1 : 0.045),
    '--m-linea': mezclar(m.fondo, m.texto, oscuro ? 0.2 : 0.11),
    '--m-tenue': mezclar(m.texto, m.fondo, 0.38),
    '--m-fuente': fuente(m.fuente),
    '--m-fuente-t': fuente(m.fuenteTitulos),
    '--m-radio': `${(RADIOS.find((r) => r.key === m.radio) || RADIOS[1]).px}px`,
  }
}

/** Las familias de Google Fonts que hay que cargar para una marca. */
export function fuentesGoogle(marca) {
  const m = normalizarMarca(marca)
  return [...new Set([m.fuente, m.fuenteTitulos])].map((k) => (FUENTES.find((f) => f.key === k) || {}).google).filter(Boolean)
}

/**
 * Colores de un logo a partir de sus píxeles (RGBA plano, como getImageData().data): agrupa en cubos, deja de
 * lado lo transparente y lo casi blanco/casi negro (suele ser el fondo o el texto), y devuelve los más usados
 * de más a menos, sin repetir tonos parecidos.
 */
export function paletaDePixeles(datos, max = 4) {
  const cubos = new Map()
  for (let i = 0; i + 3 < datos.length; i += 4) {
    const [r, g, b, a] = [datos[i], datos[i + 1], datos[i + 2], datos[i + 3]]
    if (a < 128) continue
    const mx = Math.max(r, g, b)
    const mn = Math.min(r, g, b)
    if (mx > 240 && mn > 225) continue
    if (mx < 22) continue
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const c = cubos.get(k) || { n: 0, r: 0, g: 0, b: 0, sat: 0 }
    c.n++; c.r += r; c.g += g; c.b += b; c.sat += mx - mn
    cubos.set(k, c)
  }
  const colores = [...cubos.values()]
    .map((c) => ({ hex: aHex(c.r / c.n, c.g / c.n, c.b / c.n), peso: c.n * (1 + (c.sat / c.n) / 128) }))
    .sort((a, b) => b.peso - a.peso)
  const out = []
  for (const c of colores) {
    const [r, g, b] = rgb(c.hex)
    if (out.some((o) => { const [x, y, z] = rgb(o); return Math.abs(x - r) + Math.abs(y - g) + Math.abs(z - b) < 90 })) continue
    out.push(c.hex)
    if (out.length >= max) break
  }
  return out
}

/** Una marca sugerida a partir de los colores del logo: el más fuerte de primario y una versión clara de acento. */
export function marcaDesdePaleta(paleta, actual = {}) {
  const base = normalizarMarca(actual)
  if (!paleta || !paleta.length) return base
  const fuerte = [...paleta].sort((a, b) => contraste(b, '#ffffff') - contraste(a, '#ffffff'))[0]
  const otro = paleta.find((c) => c !== fuerte) || fuerte
  return { ...base, primario: fuerte, acento: mezclar(otro, '#ffffff', otro === fuerte ? 0.82 : 0.55) }
}
