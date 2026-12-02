/**
 * fase2Tablero.js — tablero de upsells de TODOS los proyectos (spec §10 de "Fase 2 - espacio de oferta").
 *
 * JS PURO: cero React. Todo sale de datos que la app ya guarda (etapa del proyecto, avance del plan,
 * anotaciones de upsell y calls/notas/plan de Fase 2): no hay campos nuevos ni migración.
 *
 *   grupo  → qué tan cerca está el proyecto de poder recibir el upsell
 *     depende   → la Fase 1 sigue en obra (Onboarding o Desarrollo): hay que terminarla antes de ofertar
 *     listo     → el desarrollo terminó (Free Maint., Plan, Finalizado, Anual, Partner): se puede ofertar ya
 *     en_fase2  → ya se vendió la Fase 2 o un sistema nuevo y está en obra
 *     cerrado   → pausado o cancelado: no aplica
 *
 *   etapa  → en qué punto está la conversación del upsell de Fase 2
 *     sin_hablar → todavía no hay calls ni notas de Fase 2
 *     indagando  → hay calls o notas pero no hay plan armado
 *     plan_armado→ hay plan de Fase 2, falta presentarlo
 *     presentada → está anotada como "Ofrecida" en el upsell del proyecto
 *     cerrada    → aceptó o pagó (o ya está en obra de Fase 2)
 *     perdida    → dijo que no quiere
 */

import { projectStage, stageMeta, isDevelopmentDone } from './stages.js'
import { upsellState } from './journey.js'
import { daysBetween, normalizeLifecycle } from './lifecycle.js'
import { planBoardSummary, planPendingCliente } from '../plan/planModel.js'
import { vistaFase2 } from './fase2.js'

export const GRUPOS = [
  { key: 'listo', label: 'Pueden recibir el upsell ya', colorVar: '--green' },
  { key: 'depende', label: 'Dependen de terminar la Fase 1', colorVar: '--accent' },
  { key: 'en_fase2', label: 'Ya en Fase 2', colorVar: '--violet' },
  { key: 'cerrado', label: 'No aplica', colorVar: '--text-dim' },
]

export const ETAPAS = [
  { key: 'sin_hablar', label: 'Sin hablar', colorVar: '--text-dim' },
  { key: 'indagando', label: 'Indagando', colorVar: '--blue' },
  { key: 'plan_armado', label: 'Plan armado', colorVar: '--accent' },
  { key: 'presentada', label: 'Presentada', colorVar: '--yellow' },
  { key: 'cerrada', label: 'Cerrada', colorVar: '--green' },
  { key: 'perdida', label: 'No quiere', colorVar: '--red' },
]

/** Las fases del tablero, en el orden de las columnas. `key` es la misma clave de las marcas manuales. */
export const FASES = [
  { key: 'fase2', label: 'Fase 2', corta: 'Fase 2', colorVar: '--violet', hint: 'Un desarrollo nuevo sobre lo que ya construimos' },
  { key: 'fase3', label: 'Fase 3', corta: 'Fase 3', colorVar: '--pink', hint: 'Lo que sigue después de la Fase 2' },
  { key: 'marketing', label: 'Plan de marketing', corta: 'Marketing', colorVar: '--blue', hint: 'Ayuda con marketing y llegada a clientes' },
  { key: 'mantenimiento', label: 'Mantenimiento mensual', corta: 'Mantenim.', colorVar: '--green', hint: 'Plan mensual para lo ya terminado' },
]

export const etapaMeta = (k) => ETAPAS.find((e) => e.key === k) || ETAPAS[0]
export const grupoMeta = (k) => GRUPOS.find((g) => g.key === k) || GRUPOS[0]

/** Regla vigente: ningún cliente más de 2 meses en la misma etapa. */
export const DIAS_FRIO = 60

export function grupoDeProyecto(stageKey) {
  const meta = stageMeta(stageKey)
  if (meta.resale) return 'en_fase2'
  if (meta.key === 'pausado' || meta.key === 'cancelado') return 'cerrado'
  if (isDevelopmentDone(meta.key)) return 'listo'
  return 'depende'
}

function deQueDepende(stageKey, pct) {
  if (stageKey === 'onboarding') return 'Arrancar el desarrollo'
  const p = Number.isFinite(pct) ? Math.round(pct) : 0
  return p >= 100 ? 'Cerrar y entregar la Fase 1' : `Terminar el desarrollo (${p}%)`
}

function etapaDeUpsell({ grupo, entrada, nCalls, nNotas, tienePlan, ideasPresentadas = 0 }) {
  if (grupo === 'en_fase2') return 'cerrada'
  if (entrada && (entrada.status === 'acepta' || entrada.status === 'paga')) return 'cerrada'
  if (entrada && entrada.status === 'no_quiere') return 'perdida'
  if (entrada && entrada.status === 'ofrecido') return 'presentada'
  if (ideasPresentadas > 0) return 'presentada'
  if (tienePlan) return 'plan_armado'
  if (nCalls + nNotas > 0) return 'indagando'
  return 'sin_hablar'
}

function queSigue({ grupo, etapa, planDesactualizado }) {
  if (grupo === 'cerrado') return 'Sin acción: el proyecto está pausado o cancelado'
  if (grupo === 'depende') return 'Terminar la Fase 1 antes de ofrecer'
  if (grupo === 'en_fase2') return 'En obra: seguir el desarrollo de la Fase 2'
  if (planDesactualizado && etapa !== 'cerrada' && etapa !== 'perdida') return 'Rehacer el plan: hay calls o notas nuevas'
  switch (etapa) {
    case 'sin_hablar': return 'Hacer la primera call y cargarla en Fase 2'
    case 'indagando': return 'Armar el plan de Fase 2'
    case 'plan_armado': return 'Presentar la oferta al cliente'
    case 'presentada': return 'Hacer seguimiento a la respuesta'
    case 'perdida': return 'Retomar más adelante'
    default: return 'Cerrada: seguir el desarrollo'
  }
}


/* ─── Qué se le puede ofrecer ─────────────────────────────────────────────── */

/** Sugerencias, no reglas duras: con este avance de la Fase 1 ya se puede empezar a hablar. */
export const UMBRAL_FASE2 = 80
export const UMBRAL_MARKETING = 70

export const ESTADOS_OFERTA = {
  si: { label: 'Se puede', colorVar: '--green' },
  pronto: { label: 'Pronto', colorVar: '--yellow' },
  no: { label: 'Todavía no', colorVar: '--text-dim' },
  hecho: { label: 'Ya está', colorVar: '--blue' },
}

const cerrada = (e) => !!e && (e.status === 'acepta' || e.status === 'paga')

/**
 * Para cada oferta: `estado` (si | pronto | no | hecho) y el `motivo` en una línea.
 *   up       → upsellState(proyecto)
 *   pedidos  → cuántas cosas pidió el cliente en las calls (implementar + mejorar)
 *   manual   → lo que el PM marcó a mano: { fase2|fase3|marketing: { valor: 'si'|'no'|'auto', motivo } }
 * Lo marcado a mano manda sobre lo calculado (salvo lo que ya está hecho). La Fase 3 sólo aparece cuando la
 * Fase 2 ya está en marcha o cerrada. `auto` guarda lo que decía la app antes de la marca.
 */
export function ofertasDe({ grupo, stage, pct = 0, up = {}, pedidos = 0, manual = {} }) {
  const p = Math.round(Number.isFinite(pct) ? pct : 0)
  let fase2
  if (grupo === 'en_fase2') fase2 = { estado: 'hecho', motivo: 'Ya está en Fase 2' }
  else if (cerrada(up.fase2)) fase2 = { estado: 'hecho', motivo: 'Ya aceptó o pagó la Fase 2' }
  else if (up.fase2 && up.fase2.status === 'no_quiere') fase2 = { estado: 'no', motivo: 'Dijo que no quiere: retomar más adelante' }
  else if (grupo === 'cerrado') fase2 = { estado: 'no', motivo: 'El proyecto está pausado o cancelado' }
  else if (grupo === 'depende') {
    fase2 = p >= UMBRAL_FASE2
      ? { estado: 'pronto', motivo: `Falta poco de la Fase 1 (${p}%)` }
      : { estado: 'no', motivo: `Primero terminar la Fase 1 (${p}%)` }
  } else {
    fase2 = pedidos > 0
      ? { estado: 'si', motivo: `Terminó el desarrollo y pidió ${pedidos} ${pedidos === 1 ? 'cosa' : 'cosas'}` }
      : { estado: 'si', motivo: 'Terminó el desarrollo; falta saber qué necesita' }
  }

  let marketing
  if (cerrada(up.marketing)) marketing = { estado: 'hecho', motivo: 'Ya aceptó o pagó el marketing' }
  else if (stage === 'anual' || stage === 'partner') marketing = { estado: 'hecho', motivo: 'Ya tiene marketing por acuerdo' }
  else if (up.marketing && up.marketing.status === 'no_quiere') marketing = { estado: 'no', motivo: 'Dijo que no quiere marketing' }
  else if (grupo === 'cerrado') marketing = { estado: 'no', motivo: 'El proyecto está pausado o cancelado' }
  else if (grupo === 'depende') {
    marketing = p >= UMBRAL_MARKETING
      ? { estado: 'pronto', motivo: `Casi listo para empezar a mover tráfico (${p}%)` }
      : { estado: 'no', motivo: 'El producto todavía no está listo para recibir tráfico' }
  } else marketing = { estado: 'si', motivo: 'El producto está listo para recibir tráfico' }

  // Mantenimiento mensual (el plan de siempre): para lo ya terminado que todavía no lo paga.
  let mantenimiento
  if (cerrada(up.plan) || stage === 'plan') mantenimiento = { estado: 'hecho', motivo: 'Ya paga el plan mensual' }
  else if (stage === 'anual' || stage === 'partner') mantenimiento = { estado: 'hecho', motivo: 'El mantenimiento va incluido en el acuerdo' }
  else if (up.plan && up.plan.status === 'no_quiere') mantenimiento = { estado: 'no', motivo: 'Dijo que no quiere el plan mensual' }
  else if (grupo === 'cerrado') mantenimiento = { estado: 'no', motivo: 'El proyecto está pausado o cancelado' }
  else if (grupo === 'depende') mantenimiento = { estado: 'no', motivo: 'Primero terminar el desarrollo' }
  else if (grupo === 'en_fase2') mantenimiento = { estado: 'no', motivo: 'Todavía está en obra' }
  else mantenimiento = { estado: 'si', motivo: 'Terminó el desarrollo y todavía no paga el mantenimiento' }

  // Fase 3: sólo cuando la Fase 2 ya está en marcha o cerrada.
  let fase3 = null
  if (fase2.estado === 'hecho') {
    if (cerrada(up.fase3)) fase3 = { estado: 'hecho', motivo: 'Ya aceptó o pagó la Fase 3' }
    else if (up.fase3 && up.fase3.status === 'no_quiere') fase3 = { estado: 'no', motivo: 'Dijo que no quiere: retomar más adelante' }
    else if (grupo === 'en_fase2') {
      fase3 = p >= UMBRAL_FASE2
        ? { estado: 'pronto', motivo: `Falta poco de la Fase 2 (${p}%)` }
        : { estado: 'no', motivo: `Primero terminar la Fase 2 (${p}%)` }
    } else fase3 = { estado: 'si', motivo: 'La Fase 2 ya está cerrada: se puede pensar la siguiente' }
  }

  const aplicar = (o, clave) => {
    if (!o) return o
    const m = manual && manual[clave]
    if (!m || m.valor === 'auto' || (m.valor !== 'si' && m.valor !== 'no') || o.estado === 'hecho') return { ...o, manual: false }
    const porque = m.motivo ? `: ${m.motivo}` : ''
    return m.valor === 'si'
      ? { estado: 'si', motivo: `Lo marcaste como posible${porque}`, manual: true, auto: { estado: o.estado, motivo: o.motivo } }
      : { estado: 'no', motivo: `Lo marcaste como no por ahora${porque}`, manual: true, auto: { estado: o.estado, motivo: o.motivo } }
  }
  fase2 = aplicar(fase2, 'fase2'); marketing = aplicar(marketing, 'marketing'); fase3 = aplicar(fase3, 'fase3'); mantenimiento = aplicar(mantenimiento, 'mantenimiento')

  const nombres = [['Fase 2', fase2], ['Fase 3', fase3], ['plan de marketing', marketing], ['mantenimiento mensual', mantenimiento]].filter(([, o]) => o)
  const si = nombres.filter(([, o]) => o.estado === 'si').map(([n]) => n)
  const pronto = nombres.filter(([, o]) => o.estado === 'pronto').map(([n]) => n)
  const juntar = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}` : a[0])
  let resumen
  if (si.length) resumen = `Se puede ofrecer ${juntar(si)}`
  else if (pronto.length) resumen = `Pronto: ${juntar(pronto)}`
  else resumen = 'Todavía no hay nada para ofrecer'
  return { fase2, fase3, marketing, mantenimiento, resumen }
}

/** Cuántas cosas pidió el cliente en las calls ya analizadas (implementar + mejorar, sin repetidas). */
export function pedidosDeCalls(calls) {
  const vistos = new Set()
  for (const c of calls || []) {
    const a = c && c.analisis
    for (const it of [...((a && a.implementar) || []), ...((a && a.mejorar) || [])]) {
      const k = String((it && it.texto) || '').trim().toLowerCase()
      if (k) vistos.add(k)
    }
  }
  return vistos.size
}

/**
 * Cuándo terminaría la Fase 1 si sigue al ritmo que lleva: días que pasaron desde que arrancó el
 * desarrollo y el % hecho, proyectado en línea recta. Es una estimación: se avisa cuando hay poco avance.
 */
export function proyeccionDesarrollo(project, pct, ahora = new Date()) {
  const p = Number.isFinite(pct) ? pct : 0
  if (p >= 100) return { estado: 'terminado' }
  const lc = normalizeLifecycle(project)
  const inicio = lc.devAt || lc.startedAt
  const dias = inicio ? daysBetween(inicio, ahora) : null
  if (dias == null || dias < 7 || p < 5) return { estado: 'sin_datos', motivo: 'Todavía hay poco avance para estimar una fecha' }
  const faltan = Math.max(0, Math.round(dias / (p / 100) - dias))
  return { estado: 'estimado', diasTranscurridos: dias, diasRestantes: faltan, fecha: new Date(ahora.getTime() + faltan * 86400000).toISOString() }
}

const hoyLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const masReciente = (...fechas) => fechas.filter(Boolean).sort().pop() || null

/**
 * Una fila por proyecto de cliente (los internos no se venden).
 *   proyectos   → data.projects
 *   clientes    → data.clients
 *   entradas    → items del store project_fase2
 *   progresoDe  → (proyecto) => % de avance (la pantalla pasa projectProgress con su plan)
 */
export function tableroFase2({ proyectos = [], clientes = [], entradas = [], progresoDe = () => 0, ahora = new Date() } = {}) {
  const cliente = new Map((clientes || []).map((c) => [c.id, c]))
  const filas = []
  for (const p of proyectos || []) {
    if (!p || p.deletedAt || p.kind === 'interno') continue
    const stage = projectStage(p)
    const grupo = grupoDeProyecto(stage)
    const pct = progresoDe(p)
    const v = vistaFase2(entradas, p.id)
    const calls = v.entradas.filter((e) => e.kind === 'call' && e.estado === 'lista')
    const nNotas = v.entradas.filter((e) => e.kind === 'nota').length
    const ultimaCall = calls[0] || null
    const entrada = upsellState(p).fase2
    const ideasPresentadas = v.ideas.filter((i) => i.estado !== 'pensada').length
    const etapa = etapaDeUpsell({ grupo, entrada, nCalls: calls.length, nNotas, tienePlan: !!v.plan, ideasPresentadas })
    const pedidos = pedidosDeCalls(calls)
    const ofertas = ofertasDe({ grupo, stage, pct, up: upsellState(p), pedidos, manual: v.posibles })
    const ultimoMov = masReciente(
      entrada && entrada.at, ultimaCall && ultimaCall.at, v.entradas[0] && v.entradas[0].at, v.plan && v.plan.generadoAt,
    ) || p.stageAt || null
    const dias = ultimoMov ? daysBetween(ultimoMov, ahora) : null
    const abierta = grupo === 'listo' && etapa !== 'cerrada' && etapa !== 'perdida'
    const c = cliente.get(p.clientId) || null
    filas.push({
      id: p.id,
      proyecto: p.name || 'Sin nombre',
      cliente: (c && (c.company || c.name)) || '',
      project: p,
      stage,
      stageLabel: stageMeta(stage).label,
      grupo,
      pct,
      deQueDepende: grupo === 'depende' ? deQueDepende(stage, pct) : '',
      puedeEntrar: grupo === 'listo' ? 'ahora' : grupo === 'depende' ? 'al_cerrar' : 'no',
      etapa,
      ofertas,
      pedidos,
      nCalls: calls.length,
      nNotas,
      nIdeas: v.ideas.length,
      nIdeasPresentadas: ideasPresentadas,
      ultimaCall: ultimaCall ? { at: ultimaCall.at, titulo: ultimaCall.titulo || '', link: ultimaCall.link || '' } : null,
      tienePlan: !!v.plan,
      planDesactualizado: !!v.planDesactualizado,
      posibles: v.posibles,
      miOferta: v.oferta ? { necesita: v.oferta.necesita, vision: v.oferta.vision, oferta: v.oferta.oferta, beneficios: v.oferta.beneficios, updatedAt: v.oferta.updatedAt } : null,
      frena: grupo === 'depende' && FASES.some((x) => v.posibles[x.key] && v.posibles[x.key].valor === 'si'),
      oportunidades: Object.fromEntries(Object.entries(v.oportunidades).map(([k, o]) => [k, { monto: o.monto, mes: o.mes, estado: o.estado }])),
      asignadas: FASES.filter((x) => v.posibles[x.key] && v.posibles[x.key].valor === 'si').map((x) => x.key),
      sugeridas: FASES.filter((x) => ofertas[x.key] && ofertas[x.key].estado === 'si' && !ofertas[x.key].manual).map((x) => x.key),
      oferta: entrada ? { status: entrada.status, at: entrada.at, nota: entrada.note || '' } : null,
      queSigue: queSigue({ grupo, etapa, planDesactualizado: v.planDesactualizado }),
      proximo: v.proximo ? { texto: v.proximo.text, fecha: v.proximo.fecha, quien: v.proximo.quien, vencido: !!v.proximo.fecha && v.proximo.fecha < hoyLocal(ahora) } : null,
      ultimoMovimiento: ultimoMov,
      diasSinMovimiento: dias,
      frio: abierta && dias != null && dias > DIAS_FRIO,
    })
  }
  const orden = { listo: 0, depende: 1, en_fase2: 2, cerrado: 3 }
  filas.sort((a, b) => (orden[a.grupo] - orden[b.grupo])
    || (a.grupo === 'depende' ? b.pct - a.pct : (b.diasSinMovimiento ?? -1) - (a.diasSinMovimiento ?? -1))
    || a.proyecto.localeCompare(b.proyecto, 'es'))
  const totales = {
    todos: filas.length,
    ahora: filas.filter((f) => f.grupo === 'listo').length,
    dependen: filas.filter((f) => f.grupo === 'depende').length,
    enFase2: filas.filter((f) => f.grupo === 'en_fase2').length,
    frios: filas.filter((f) => f.frio).length,
    vencidos: filas.filter((f) => f.proximo && f.proximo.vencido).length,
  }
  return { filas, totales }
}

/**
 * Las columnas del tablero: "Sin asignar" y una por fase. Un proyecto aparece en cada fase que se le
 * eligió a mano (puede estar en varias) y en "Sin asignar" si todavía no se le eligió ninguna.
 */
export function columnasPorFase(filas, { mes = 'todos' } = {}) {
  const cols = { sinAsignar: [] }
  for (const x of FASES) cols[x.key] = []
  for (const f of filas || []) {
    // "Sin asignar" no tiene precio ni mes: sólo se ve sin filtro de mes (o en "sin mes").
    if (!f.asignadas.length && (mes === 'todos' || mes === 'sin')) cols.sinAsignar.push(f)
    for (const k of f.asignadas) {
      const m = (f.oportunidades[k] && f.oportunidades[k].mes) || 'sin'
      if (mes === 'todos' || m === mes) cols[k].push(f)
    }
  }
  return cols
}

/** Mes actual como "AAAA-MM", en hora local. */
export const mesDe = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

const SIG = (mes, n) => { const [y, m] = mes.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return mesDe(d) }

/** Los meses para el filtro: los que ya tienen una propuesta, más el actual y los 5 siguientes. */
export function mesesDisponibles(filas, ahora = new Date()) {
  const set = new Set()
  for (const f of filas || []) for (const o of Object.values(f.oportunidades || {})) if (o.mes) set.add(o.mes)
  const hoy = mesDe(ahora)
  for (let n = 0; n <= 5; n++) set.add(SIG(hoy, n))
  return [...set].sort()
}

/**
 * Cuánta plata hay en juego. Suma el precio de cada propuesta (una por proyecto y fase) de los proyectos del
 * tablero: `abierta` es lo que todavía se puede cerrar, `ganada` lo que ya se cerró, `perdida` lo que no.
 * Con `mes` sólo cuenta las de ese mes ('todos' = todas, 'sin' = las que todavía no tienen mes).
 * Sólo cuentan las fases en las que el proyecto está metido.
 */
export function totalesOportunidad(filas, { mes = 'todos' } = {}) {
  const vacio = () => ({ abierta: 0, ganada: 0, perdida: 0, propuestas: 0 })
  const total = vacio()
  const porFase = Object.fromEntries(FASES.map((x) => [x.key, vacio()]))
  for (const f of filas || []) {
    for (const k of f.asignadas) {
      const o = f.oportunidades[k]
      if (!o || !(o.monto > 0)) continue
      const m = o.mes || 'sin'
      if (mes !== 'todos' && m !== mes) continue
      for (const t of [total, porFase[k]]) { t[o.estado] += o.monto; t.propuestas += 1 }
    }
  }
  return { ...total, porFase }
}

/**
 * Qué cambia al soltar una tarjeta de una columna en otra: sale de la fase de origen (si era una fase, no
 * "Sin asignar") y entra a la de destino (si es una fase). Con `copiar` (tecla Alt) se queda también en el origen.
 * Soltarla en la misma columna no cambia nada.
 */
export function moverDeFase(desde, hacia, { copiar = false } = {}) {
  const esFase = (k) => FASES.some((x) => x.key === k)
  if (!desde || !hacia || desde === hacia) return { quitar: null, poner: null }
  return { quitar: !copiar && esFase(desde) ? desde : null, poner: esFase(hacia) ? hacia : null }
}

export function filtrarTablero(filas, { q = '', grupo = 'todos', etapa = 'todas' } = {}) {
  const t = String(q || '').trim().toLowerCase()
  return filas.filter((f) => (grupo === 'todos' || f.grupo === grupo)
    && (etapa === 'todas' || f.etapa === etapa)
    && (!t || `${f.proyecto} ${f.cliente}`.toLowerCase().includes(t)))
}

const celda = (v) => {
  let s = v == null ? '' : String(v).replace(/\r?\n/g, ' ')
  if (/^[=+\-@\t]/.test(s)) s = `'${s}` // una celda no puede arrancar como fórmula en Excel
  return `"${s.replace(/"/g, '""')}"`
}

const fechaCorta = (iso) => (iso ? String(iso).slice(0, 10) : '')

export const COLUMNAS_CSV = [
  'Proyecto', 'Cliente', 'Etapa del proyecto', 'Avance Fase 1 (%)', 'De qué depende', 'Puede entrar el upsell',
  'Se puede ofrecer', 'Fase 2', 'Fase 3', 'Plan de marketing', 'Etapa del upsell', 'Calls analizadas', 'Última call', 'Link de la última call', 'Plan de Fase 2',
  'Fases elegidas', 'Oportunidades (USD)', 'Oferta', 'Qué sigue', 'Próximo paso', 'Fecha del próximo paso', 'Responsable', 'Días sin movimiento',
]
const PUEDE = { ahora: 'Ahora', al_cerrar: 'Al cerrar la Fase 1', no: 'No aplica' }
const OFERTA = { ofrecido: 'Ofrecida', acepta: 'Acepta', paga: 'Paga', no_quiere: 'No quiere' }

/** CSV con tildes (BOM) para que Excel y Google Sheets lo abran bien. Respeta las filas que le pasen. */
export function tableroACsv(filas) {
  const filasCsv = filas.map((f) => [
    f.proyecto, f.cliente, f.stageLabel, f.grupo === 'depende' ? f.pct : '', f.deQueDepende, PUEDE[f.puedeEntrar],
    f.ofertas.resumen, f.ofertas.fase2.motivo, f.ofertas.fase3 ? f.ofertas.fase3.motivo : '', f.ofertas.marketing.motivo, etapaMeta(f.etapa).label, f.nCalls, fechaCorta(f.ultimaCall && f.ultimaCall.at), f.ultimaCall ? f.ultimaCall.link : '',
    f.tienePlan ? (f.planDesactualizado ? 'Desactualizado' : 'Sí') : 'No',
    f.asignadas.map((k) => (FASES.find((x) => x.key === k) || {}).label).filter(Boolean).join(' + '),
    FASES.filter((x) => f.asignadas.includes(x.key) && f.oportunidades[x.key] && f.oportunidades[x.key].monto > 0)
      .map((x) => `${x.label} USD ${f.oportunidades[x.key].monto}${f.oportunidades[x.key].mes ? ` · ${f.oportunidades[x.key].mes}` : ''} · ${f.oportunidades[x.key].estado}`).join(' + '),
    f.oferta ? `${OFERTA[f.oferta.status] || f.oferta.status} ${fechaCorta(f.oferta.at)}`.trim() : '',
    f.queSigue, f.proximo ? f.proximo.texto : '', f.proximo ? f.proximo.fecha : '', f.proximo ? f.proximo.quien : '',
    f.diasSinMovimiento == null ? '' : f.diasSinMovimiento,
  ])
  return `﻿${[COLUMNAS_CSV, ...filasCsv].map((r) => r.map(celda).join(',')).join('\r\n')}\r\n`
}

/* ─── Ficha de un proyecto (lo que se ve al abrirlo) ──────────────────────── */

const unicos = (arr, max = 8) => {
  const visto = new Set(); const out = []
  for (const it of arr) {
    const k = String((it && it.texto) || '').trim().toLowerCase()
    if (!k || visto.has(k)) continue
    visto.add(k); out.push(it)
    if (out.length >= max) break
  }
  return out
}

/**
 * Overview de un proyecto para decidir qué ofrecerle.
 *   plan      → el plan/roadmap del proyecto (o null)
 *   entradas  → items del store project_fase2
 *   llamadas  → [{ id, titulo, at, url, tipo, fuente }] ya unificadas (Fathom + manuales + Fase 2)
 *   pct       → % de avance (projectProgress)
 */
export function fichaProyecto({ project, plan = null, entradas = [], llamadas = [], pct = 0, ahora = new Date() } = {}) {
  const stage = projectStage(project)
  const grupo = grupoDeProyecto(stage)
  const v = vistaFase2(entradas, project.id)
  const analizadas = v.entradas.filter((e) => e.kind === 'call' && e.estado === 'lista' && e.analisis)
  const pedidos = pedidosDeCalls(analizadas)
  const ofertas = ofertasDe({ grupo, stage, pct, up: upsellState(project), pedidos, manual: v.posibles })
  const resumenPlan = planBoardSummary(plan)
  const pendCliente = planPendingCliente(plan).filter((t) => !t.done)
  const lc = normalizeLifecycle(project)
  const inicio = lc.devAt || lc.startedAt

  const necesita = []
  if (resumenPlan.bloqueada > 0) necesita.push(`Destrabar ${resumenPlan.bloqueada} ${resumenPlan.bloqueada === 1 ? 'tarea bloqueada' : 'tareas bloqueadas'} del roadmap`)
  if (pendCliente.length > 0) necesita.push(`Esperamos ${pendCliente.length} ${pendCliente.length === 1 ? 'cosa' : 'cosas'} del cliente`)
  if (grupo === 'depende') necesita.push(`Terminar la Fase 1 (${Math.round(pct)}%)`)
  if (!plan && grupo === 'depende') necesita.push('Cargar el roadmap: hoy no hay plan armado')
  if (grupo === 'listo' && analizadas.length === 0) necesita.push('Hacer una call y cargarla para saber qué necesita')
  if (grupo === 'listo' && v.plan && v.planDesactualizado) necesita.push('Rehacer el plan de Fase 2: hay calls o notas nuevas')
  if (grupo === 'listo' && !v.plan && analizadas.length > 0) necesita.push('Armar el plan de Fase 2')
  if (grupo === 'listo' && v.plan && !v.planDesactualizado && !upsellState(project).fase2) necesita.push('Presentar la oferta y anotarla en el upsell')

  const sinPresentar = v.ideas.filter((i) => i.estado === 'pensada').length
  if (grupo === 'listo' && sinPresentar > 0) necesita.push(`Presentar ${sinPresentar === 1 ? 'la idea pensada' : `las ${sinPresentar} ideas pensadas`} en la próxima call`)
  const analisis = analizadas.map((e) => e.analisis)
  const busca = {
    resumenes: analizadas.map((e) => ({ id: e.id, titulo: e.titulo || '', at: e.at, resumen: e.analisis.resumen })).filter((r) => r.resumen),
    implementar: unicos(analisis.flatMap((a) => a.implementar || [])),
    mejorar: unicos(analisis.flatMap((a) => a.mejorar || [])),
    cargar: unicos(analisis.flatMap((a) => a.cargar || [])),
    objeciones: unicos(analisis.flatMap((a) => a.objeciones || [])),
    senales: unicos(analisis.flatMap((a) => a.senales || [])),
    pendientes: unicos(analisis.flatMap((a) => a.pendientes || [])),
    plan: v.plan ? { porQueAhora: v.plan.porQueAhora || '', queOfrecerPrimero: v.plan.queOfrecerPrimero || [], momento: v.plan.momento || '' } : null,
  }

  const llamadasOrdenadas = [...llamadas].sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
  return {
    stage, stageLabel: stageMeta(stage).label, grupo, ofertas, necesita, busca,
    llamadas: llamadasOrdenadas,
    ideas: v.ideas,
    oferta: v.oferta,
    posibles: v.posibles,
    proximo: v.proximo,
    desarrollo: {
      pct: Math.round(pct),
      tareas: { total: resumenPlan.total, hechas: resumenPlan.done, enCurso: resumenPlan.curso, bloqueadas: resumenPlan.bloqueada, pendientes: resumenPlan.pendiente },
      bloqueos: resumenPlan.bloqueos.slice(0, 5),
      pendientesCliente: pendCliente.slice(0, 6),
      proximaFecha: resumenPlan.nextFecha || null,
      diasDesarrollo: inicio ? daysBetween(inicio, ahora) : null,
      tienePlan: !!plan && resumenPlan.total > 0,
      proyeccion: proyeccionDesarrollo(project, pct, ahora),
    },
    etapa: v.plan ? 'plan' : analizadas.length ? 'indagando' : 'sin_hablar',
  }
}

/* ─── Oferta escrita, resumen corto y avisos ──────────────────────────────── */

/** El texto de la oferta, listo para copiar o pegar en WhatsApp. `precios` = [{ fase, monto, mes }]. */
export function ofertaComoTexto(oferta, { cliente = '', precios = [] } = {}) {
  if (!oferta) return ''
  const L = []
  L.push(`Oferta${cliente ? ` para ${cliente}` : ''}`)
  if (oferta.necesita) L.push('', 'Qué necesita:', oferta.necesita)
  if (oferta.vision) L.push('', 'Su visión:', oferta.vision)
  if (oferta.oferta) L.push('', 'Lo que le ofrezco:', oferta.oferta)
  const bs = String(oferta.beneficios || '').split('\n').map((x) => x.replace(/^[-•*\s]+/, '').trim()).filter(Boolean)
  if (bs.length) L.push('', 'Beneficios:', ...bs.map((b) => `- ${b}`))
  const ps = (precios || []).filter((x) => x && x.monto > 0)
  if (ps.length) L.push('', ...ps.map((x) => `Precio${x.fase ? ` (${x.fase})` : ''}: USD ${x.monto.toLocaleString('es-AR')}${x.mes ? ` · ${x.mes}` : ''}`))
  return L.join('\n')
}

/** Primera frase del texto, cortada para que se lea de un vistazo. */
export function resumenCorto(texto, max = 180) {
  const t = String(texto || '').replace(/\s+/g, ' ').trim()
  if (!t) return ''
  const f = (t.match(/^.*?[.!?](\s|$)/) || [t])[0].trim()
  return f.length <= max ? f : `${f.slice(0, max - 1).trim()}…`
}

/**
 * Las preguntas para llegar al problema de fondo (Juan, daily del 2/12): que el cliente diga en voz alta
 * para qué lo quiere y qué cambia si lo tiene. `pedidos` = lo que pidió en las calls ({ texto }).
 */
export function preguntasParaQue(pedidos = []) {
  const p = (pedidos || []).map((x) => resumenCorto(x && x.texto, 70).replace(/[.…]+$/, '')).filter(Boolean)[0]
  return [
    p ? `Pediste "${p}": ¿para qué lo querés?` : '¿Para qué lo querés?',
    '¿Qué te pasa hoy por no tenerlo resuelto?',
    'Si lo tuvieras resuelto, ¿en qué te cambia el día a día? ¿Qué ganarías?',
    'Y ese tiempo o esa plata, ¿para qué la querés?',
  ]
}

/** El mensaje para avisar qué proyectos frenan una venta. Sin proyectos devuelve ''. */
export function mensajeAviso(filas) {
  const fr = (filas || []).filter((f) => f.frena)
  if (!fr.length) return ''
  const L = fr.map((f) => `- ${f.cliente || f.proyecto}${f.cliente ? ` (${f.proyecto})` : ''}: ${Math.round(f.pct)}%`)
  return [
    fr.length === 1 ? 'Hola! Hay un proyecto que hay que terminar para poder presentar la Fase 2:' : 'Hola! Hay proyectos que hay que terminar para poder presentar la Fase 2:',
    ...L,
    'Es prioridad: la venta depende de que estén listos. ¿Cómo vamos y para cuándo?',
  ].join('\n')
}

/**
 * Llena sólo los campos de la oferta que están vacíos con el borrador de la IA: lo que la persona ya escribió no se
 * toca nunca. Devuelve los campos nuevos y cuáles se llenaron.
 */
export function rellenarOferta(actual, borrador) {
  const campos = ['necesita', 'vision', 'oferta', 'beneficios']
  const out = { ...(actual || {}) }
  const llenados = []
  for (const k of campos) {
    const hay = String((actual && actual[k]) || '').trim()
    const nuevo = String((borrador && borrador[k]) || '').trim()
    if (!hay && nuevo) { out[k] = nuevo; llenados.push(k) } else out[k] = (actual && actual[k]) || ''
  }
  return { campos: out, llenados }
}
