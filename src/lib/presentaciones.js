/*
 * Presentaciones guiadas (pedido de Nacho, 03/12): en vez de slides, un árbol. En el centro el objetivo del
 * cliente; de ahí salen las ramas ("para llegar ahí hay que…") y de cada rama los "cómo". Se presenta paso a
 * paso: la cámara viaja de rama en rama y al final muestra el mapa entero y la ecuación de valor (Hormozi):
 * mucho resultado, mucha certeza, poco tiempo y cero esfuerzo para el cliente, porque es done for you.
 *
 * Vive en project_fase2 como una nota con tipo 'presentacion' (sin `text`, así no viaja a la IA ni se
 * mezcla con las notas comunes) y no hace falta tocar la base. Puro y sin React: lo usan la pantalla
 * Presentaciones y tests/presentaciones.test.js.
 */

import { idNuevo, mapaVisible, normalizarPropuesta, normalizarTrabajo } from './fase2.js'

export const RONDAS_PRESENTACION = [
  { key: 'fase2', label: 'Fase 2' },
  { key: 'fase3', label: 'Fase 3' },
  { key: 'otra', label: 'Otra' },
]
export const MAX_RAMAS = 6
export const MAX_COMOS = 5
export const ESFUERZO_DFY = 'Cero. Lo hacemos nosotros: done for you.'

const clip = (s, n) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '')
const largo = (s, n) => (typeof s === 'string' ? s.replace(/\r/g, '').trim().slice(0, n) : '')
const iso = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? new Date(t).toISOString() : '' }
const ID_OK = /^[A-Za-z0-9_-]{1,80}$/
const idDe = (v) => (typeof v === 'string' && ID_OK.test(v) ? v : idNuevo())

function normalizarComo(c) {
  if (!c || typeof c !== 'object') return null
  const titulo = clip(c.titulo, 90)
  if (!titulo) return null
  return { id: idDe(c.id), titulo, detalle: largo(c.detalle, 280) }
}

function normalizarRama(r) {
  if (!r || typeof r !== 'object') return null
  const titulo = clip(r.titulo, 90)
  if (!titulo) return null
  const comos = (Array.isArray(r.comos) ? r.comos : []).map(normalizarComo).filter(Boolean).slice(0, MAX_COMOS)
  const semanas = Math.round(Number(r.semanas))
  return {
    id: idDe(r.id), titulo, porQue: largo(r.porQue, 280), resultado: clip(r.resultado, 160),
    semanas: Number.isFinite(semanas) && semanas > 0 && semanas < 100 ? semanas : 0, comos,
  }
}

/** La presentación como se guarda y se muestra. Sin objetivo o sin proyecto no hay presentación (null). */
export function normalizarPresentacion(p) {
  if (!p || typeof p !== 'object') return null
  const objetivo = clip(p.objetivo, 140)
  if (!objetivo || !p.projectId) return null
  const v = p.valor && typeof p.valor === 'object' ? p.valor : {}
  return {
    id: idDe(p.id), projectId: String(p.projectId), kind: 'nota', tipo: 'presentacion', text: '',
    titulo: clip(p.titulo, 90) || 'Presentación',
    ronda: RONDAS_PRESENTACION.some((r) => r.key === p.ronda) ? p.ronda : 'fase2',
    objetivo, objetivoDetalle: largo(p.objetivoDetalle, 280), hoy: largo(p.hoy, 280),
    ramas: (Array.isArray(p.ramas) ? p.ramas : []).map(normalizarRama).filter(Boolean).slice(0, MAX_RAMAS),
    valor: {
      resultado: clip(v.resultado, 160), certeza: clip(v.certeza, 160), tiempo: clip(v.tiempo, 120),
      esfuerzo: clip(v.esfuerzo, 160) || ESFUERZO_DFY,
    },
    cierre: clip(p.cierre, 160),
    at: iso(p.at), by: p.by ?? null, updatedAt: iso(p.updatedAt) || iso(p.at), deletedAt: iso(p.deletedAt) || null,
  }
}

/** Las presentaciones vivas, la más nueva primero. */
export function presentaciones(items = []) {
  return (items || [])
    .filter((e) => e && e.kind === 'nota' && e.tipo === 'presentacion' && !e.deletedAt)
    .map(normalizarPresentacion).filter(Boolean)
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
}

export const nuevaRama = (titulo = 'Nueva rama', extra = {}) => ({ id: idNuevo(), titulo, porQue: '', resultado: '', semanas: 0, comos: [], ...extra })
export const nuevoComo = (titulo = 'Cómo lo hacemos', detalle = '') => ({ id: idNuevo(), titulo, detalle })

/**
 * El borrador con lo que ya sabemos del proyecto: el deseo de fondo y A/B de "Pensar la oferta", y lo que la
 * IA propuso vender (cada ítem es una rama; lo que incluye, sus "cómo"). Sin nada de eso, una plantilla.
 */
export function borradorPresentacion({ project, items = [], ronda = 'fase2', by = null, now = new Date() } = {}) {
  const pid = project && project.id
  const mias = (items || []).filter((e) => e && e.projectId === pid && !e.deletedAt)
  const prop = normalizarPropuesta(mias.find((e) => e.kind === 'propuesta'))
  const mapa = mapaVisible(prop, normalizarTrabajo(mias.find((e) => e.kind === 'tablero')))
  const oferta = mias.find((e) => e.kind === 'nota' && e.tipo === 'oferta' && (e.ronda || 'fase2') === ronda)
  const ramas = prop.queVender.filter((i) => !i.quitado).slice(0, MAX_RAMAS).map((i) => nuevaRama(clip(i.titulo, 90), {
    porQue: i.porQue, resultado: clip(i.paraQue, 160), semanas: i.semanas || 0,
    comos: i.incluye.slice(0, MAX_COMOS).map((s) => nuevoComo(clip(s, 90))),
  }))
  const semanas = ramas.reduce((n, r) => n + (r.semanas || 0), 0)
  const objetivo = clip(mapa.deseo.fondo.texto || mapa.situacion.B.texto || (oferta && oferta.vision) || '', 140)
  const ideal = clip(mapa.situacion.B.texto, 280)
  const at = iso(now)
  const quien = (project && (project.client || project.name)) || 'Cliente'
  return normalizarPresentacion({
    id: idNuevo(), projectId: pid, ronda,
    titulo: `${quien} · ${(RONDAS_PRESENTACION.find((r) => r.key === ronda) || {}).label || ''}`,
    objetivo: objetivo || 'El objetivo del cliente, en una frase',
    objetivoDetalle: ideal && ideal !== objetivo ? ideal : '',
    hoy: clip(mapa.situacion.A.texto, 280),
    ramas: ramas.length ? ramas : [
      nuevaRama('Primer pilar para llegar', { comos: [nuevoComo('Cómo lo hacemos'), nuevoComo('Qué construimos')] }),
      nuevaRama('Segundo pilar', { comos: [nuevoComo('Cómo lo hacemos')] }),
      nuevaRama('Tercer pilar', { comos: [nuevoComo('Cómo lo hacemos')] }),
    ],
    valor: {
      resultado: objetivo,
      certeza: 'Ya lo construimos juntos en la etapa anterior: mismo equipo, mismo sistema.',
      tiempo: semanas ? `${semanas} semanas` : '',
      esfuerzo: ESFUERZO_DFY,
    },
    cierre: clip(prop.siguientePaso, 160),
    at, by, updatedAt: at,
  })
}

/* ───────────────────────── El árbol en el plano ───────────────────────── */

export const TAM = { raiz: { w: 400, h: 200 }, rama: { w: 300, h: 136 }, como: { w: 250, h: 96 } }
const R1 = 500
const R2 = 920
const APLASTAR = 0.74 // la pantalla es más ancha que alta: el círculo se aplasta un poco

/**
 * Dónde va cada nodo: el objetivo en (0,0), las ramas alrededor y sus "cómo" en abanico detrás de cada una.
 * Devuelve nodos { id, tipo, x, y, w, h, padre, ... } con x/y en el centro del nodo.
 */
export function layoutArbol(p) {
  const nodos = [{ id: 'raiz', tipo: 'raiz', x: 0, y: 0, ...TAM.raiz, titulo: p.objetivo, detalle: p.objetivoDetalle }]
  const n = p.ramas.length
  const sector = n ? (Math.PI * 2) / n : 0
  // Con dos ramas quedan a los costados; con una, a la derecha; con más, la primera arriba y siguen como el reloj.
  const inicio = n === 2 ? Math.PI : n === 1 ? 0 : -Math.PI / 2
  p.ramas.forEach((r, i) => {
    const a = inicio + i * sector
    nodos.push({ id: r.id, tipo: 'rama', x: Math.cos(a) * R1, y: Math.sin(a) * R1 * APLASTAR, ...TAM.rama, padre: 'raiz', indice: i, titulo: r.titulo, detalle: r.porQue, resultado: r.resultado, semanas: r.semanas })
    const m = r.comos.length
    const abanico = Math.min(0.36, (n > 1 ? sector * 0.84 : Math.PI * 0.8) / Math.max(m, 1))
    r.comos.forEach((c, j) => {
      const b = a + (j - (m - 1) / 2) * abanico
      const rad = R2 + (m > 3 && j % 2 ? 140 : 0)
      nodos.push({ id: c.id, tipo: 'como', x: Math.cos(b) * rad, y: Math.sin(b) * rad * APLASTAR, ...TAM.como, padre: r.id, indice: j, rama: i, titulo: c.titulo, detalle: c.detalle })
    })
  })
  return nodos
}

/**
 * El guion: qué se ve y a dónde mira la cámara en cada paso. Cada paso tiene `visibles` (los ids que ya
 * aparecieron), `foco` (los nodos a encuadrar; null = todo) y `marca` (el que se resalta).
 */
export function pasosPresentacion(p) {
  const pasos = [{ tipo: 'portada', visibles: [], foco: ['raiz'], marca: null }]
  const vistos = ['raiz']
  if (p.hoy) pasos.push({ tipo: 'hoy', visibles: [], foco: ['raiz'], marca: null })
  pasos.push({ tipo: 'objetivo', visibles: [...vistos], foco: ['raiz'], marca: 'raiz' })
  for (const r of p.ramas) {
    vistos.push(r.id)
    pasos.push({ tipo: 'rama', visibles: [...vistos], foco: ['raiz', r.id], marca: r.id, rama: r.id })
    if (r.comos.length) {
      vistos.push(...r.comos.map((c) => c.id))
      pasos.push({ tipo: 'comos', visibles: [...vistos], foco: [r.id, ...r.comos.map((c) => c.id)], marca: r.id, rama: r.id })
    }
  }
  pasos.push({ tipo: 'mapa', visibles: [...vistos], foco: null, marca: null })
  pasos.push({ tipo: 'valor', visibles: [...vistos], foco: null, marca: null })
  return pasos
}

/** Escala y desplazamiento para encuadrar unos nodos en una pantalla de `ancho` x `alto`. */
export function camara(nodos, ids, ancho, alto, { margen = 90, max = 1.15 } = {}) {
  const sel = ids ? nodos.filter((n) => ids.includes(n.id)) : nodos
  if (!sel.length || !ancho || !alto) return { x: ancho / 2, y: alto / 2, s: 1 }
  const x0 = Math.min(...sel.map((n) => n.x - n.w / 2))
  const x1 = Math.max(...sel.map((n) => n.x + n.w / 2))
  const y0 = Math.min(...sel.map((n) => n.y - n.h / 2))
  const y1 = Math.max(...sel.map((n) => n.y + n.h / 2))
  const s = Math.max(0.05, Math.min(max, (ancho - margen * 2) / Math.max(x1 - x0, 1), (alto - margen * 2) / Math.max(y1 - y0, 1)))
  return { x: ancho / 2 - ((x0 + x1) / 2) * s, y: alto / 2 - ((y0 + y1) / 2) * s, s }
}

/** Curva suave de un nodo a otro, para el `d` de un <path>. */
export function curva(a, b) {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const k = 0.16
  const cx = mx - (b.y - a.y) * k
  const cy = my + (b.x - a.x) * k
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
}
