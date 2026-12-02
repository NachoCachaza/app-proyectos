/*
 * Sección "Fase 2" del proyecto (spec 2026-11-23-fathom-resumen-fase2-design.md): notas libres y calls
 * de Fathom analizadas por la IA, más un plan "Cómo llevarlo a Fase 2".
 *
 * Puro, sin navegador ni red y con `now` inyectable: lo usan la sección del detalle del proyecto, la
 * edge function `fase2` y los tests (tests/fase2.test.js). Sólo importa visibility.js (puro): oportunidades.js importa
 * de acá. Si cambia este archivo hay que redesplegar las funciones `fase2` y `oportunidades`.
 *
 * Al modelo no viajan mails, teléfonos, links con token, claves ni contraseñas (limpiarTexto).
 */

import { isDev } from './visibility.js'

/*
 * Quién puede ver y quién puede editar la Fase 2 (tiene lo que se habló con los clientes: plata,
 * objeciones, presupuestos). Ven los de acceso completo y los de lectura; editan sólo los de acceso
 * completo; un developer queda afuera AUNQUE tenga acceso completo. Es el mismo criterio que
 * pm_puede_ver_fase2() y pm_puede_editar_fase2() en la base (docs/migrations/2026-11-23-fase2.sql):
 * la pantalla sólo esconde la sección, el que protege los datos es la base.
 */
export const puedeVerFase2 = (m) => !!m && (m.access === 'full' || m.access === 'read') && !isDev(m)
export const puedeEditarFase2 = (m) => !!m && m.access === 'full' && !isDev(m)

export const MAX_NOTA = 8000
export const MAX_TEXTO_CALL = 120000
export const MIN_TEXTO_PEGADO = 200
export const MAX_ITEMS = 8
/*
 * Las ideas de oferta y la propuesta del PM viven como notas con un `tipo` ('idea' | 'propuesta'): la tabla
 * project_fase2 sólo admite kind nota/call/plan, así que no hace falta tocar la base. No viajan a la IA:
 * la propuesta la escribe la persona, la app no la genera.
 */
export const TIPOS_NOTA = ['idea', 'propuesta', 'posible', 'proximo']
export const OFERTAS_POSIBLES = ['fase2', 'fase3', 'marketing']
export const VALORES_POSIBLE = ['auto', 'si', 'no']
export const ESTADOS_IDEA = ['pensada', 'presentada', 'si', 'no']
export const esNotaComun = (e) => !!e && e.kind === 'nota' && !e.tipo
export const ESTADOS_CALL = ['pendiente', 'bajando', 'analizando', 'lista', 'error']

const clip = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const txt = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const iso = (v) => {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) || d.getFullYear() < 2000 ? null : d.toISOString()
}
const idOk = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(s)
const idStr = (v) => (idOk(v) ? v : null)
const idLoose = (v) => (typeof v === 'string' && v ? v.slice(0, 80) : null)
const dia = (v) => { const t = iso(v); return t ? t.slice(0, 10) : null }

export const idNuevo = () => (globalThis.crypto && globalThis.crypto.randomUUID
  ? globalThis.crypto.randomUUID()
  : Math.random().toString(36).slice(2, 10) + Date.now().toString(36))

/* ─────────────────────────── Link de Fathom ─────────────────────────── */

export function resolverLink(raw) {
  const s = typeof raw === 'string' ? raw.trim() : ''
  if (!s) return { ok: false, error: 'Pegá el link de la call de Fathom.' }
  if (s.length > 500) return { ok: false, error: 'Ese link es demasiado largo.' }
  let u
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { return { ok: false, error: 'Ese link no se entiende.' } }
  const host = u.hostname.toLowerCase()
  if (host !== 'fathom.video' && !host.endsWith('.fathom.video')) return { ok: false, error: 'Tiene que ser un link de fathom.video.' }
  const partes = u.pathname.split('/').filter(Boolean)
  const tipo = partes[0]
  if ((tipo !== 'share' && tipo !== 'calls') || partes.length < 2) {
    return { ok: false, error: 'No parece el link de una call (fathom.video/share/… o fathom.video/calls/…).' }
  }
  return { ok: true, url: `https://fathom.video/${partes.join('/')}`, tipo, clave: partes[partes.length - 1] }
}

const ultimoTramo = (u) => {
  try { const p = new URL(u).pathname.split('/').filter(Boolean); return p[p.length - 1] || '' } catch { return '' }
}

export function mismaCall(link, m) {
  if (!link || link.ok !== true || !m || typeof m !== 'object') return false
  if (ultimoTramo(m.share_url) === link.clave || ultimoTramo(m.url) === link.clave) return true
  return link.tipo === 'calls' && String(m.recording_id ?? m.id ?? '') === link.clave
}

/* ───────────────────── Limpieza antes de ir a la IA ───────────────────── */

export function limpiarTexto(texto) {
  return String(texto ?? '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[mail]')
    .replace(/https?:\/\/\S*[?&](?:token|key|secret|sig|signature|access_token|password)=\S*/gi, '[link]')
    .replace(/\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{16,}\b/g, '[clave]')
    .replace(/\b(contraseña|password|clave|pass)\s*[:=]\s*\S+/gi, '$1: [oculto]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, (m) => (m.replace(/\D/g, '').length >= 9 ? '[tel]' : m))
}

/* ───────────────── Texto de una reunión de la API de Fathom ───────────────── */

export function textoDeReunion(m, { max = MAX_TEXTO_CALL } = {}) {
  const x = m && typeof m === 'object' ? m : {}
  const resumen = x.default_summary && typeof x.default_summary.markdown_formatted === 'string'
    ? x.default_summary.markdown_formatted.trim()
    : ''
  let trans = ''
  if (Array.isArray(x.transcript)) {
    trans = x.transcript.map((l) => {
      const t = l && typeof l.text === 'string' ? l.text.trim() : ''
      if (!t) return ''
      const quien = (l.speaker && (l.speaker.display_name || l.speaker.name)) || ''
      return `${l.timestamp ? `[${l.timestamp}] ` : ''}${quien ? `${quien}: ` : ''}${t}`
    }).filter(Boolean).join('\n')
  } else if (typeof x.transcript === 'string') {
    trans = x.transcript.trim()
  }
  const texto = [resumen && `# Resumen de Fathom\n${resumen}`, trans && `# Transcripción\n${trans}`].filter(Boolean).join('\n\n')
  return { texto: texto.slice(0, max), recortado: texto.length > max, tieneTranscripcion: !!trans }
}

/* ─────────────────────────── Normalizadores ─────────────────────────── */

const TIPOS_SENAL = ['presupuesto', 'urgencia', 'decisor', 'fecha', 'otra']

const itemsCT = (arr, conOportunidad) => (Array.isArray(arr) ? arr : [])
  .map((i) => {
    if (!i || typeof i !== 'object') return null
    const texto = clip(i.texto, 240)
    if (!texto) return null
    const out = { texto, cita: clip(i.cita, 280) }
    if (conOportunidad) out.oportunidadId = idStr(i.oportunidadId)
    return out
  })
  .filter(Boolean)
  .slice(0, MAX_ITEMS)

const LISTAS = ['cargar', 'mejorar', 'implementar', 'objeciones', 'senales', 'pendientes']

export function normalizarAnalisis(a, { now = new Date(), modelo = null } = {}) {
  if (!a || typeof a !== 'object') return null
  const out = {
    version: 1,
    generadaAt: iso(a.generadaAt) || iso(now),
    modelo: clip(a.modelo, 80) || modelo,
    resumen: clip(a.resumen, 900),
    cargar: itemsCT(a.cargar, false),
    mejorar: itemsCT(a.mejorar, true),
    implementar: itemsCT(a.implementar, true),
    objeciones: itemsCT(a.objeciones, false),
    senales: (Array.isArray(a.senales) ? a.senales : [])
      .map((s) => {
        if (!s || typeof s !== 'object') return null
        const texto = clip(s.texto, 240)
        if (!texto) return null
        return { tipo: TIPOS_SENAL.includes(s.tipo) ? s.tipo : 'otra', texto, cita: clip(s.cita, 280) }
      })
      .filter(Boolean)
      .slice(0, MAX_ITEMS),
    pendientes: (Array.isArray(a.pendientes) ? a.pendientes : [])
      .map((p) => {
        if (!p || typeof p !== 'object') return null
        const texto = clip(p.texto, 240)
        return texto ? { texto, quien: clip(p.quien, 80) || null } : null
      })
      .filter(Boolean)
      .slice(0, MAX_ITEMS),
  }
  return !out.resumen && !LISTAS.some((k) => out[k].length) ? null : out
}

const lista = (arr, max, f) => (Array.isArray(arr) ? arr : []).map(f).filter(Boolean).slice(0, max)

export function normalizarPlan(p, { projectId = null, basadoEn = null, now = new Date(), modelo = null } = {}) {
  if (!p || typeof p !== 'object') return null
  const proyecto = projectId || idStr(p.projectId)
  const base = Array.isArray(basadoEn) ? basadoEn : Array.isArray(p.basadoEn) ? p.basadoEn : []
  const out = {
    id: proyecto ? `plan-${proyecto}` : idStr(p.id),
    projectId: proyecto,
    generadoAt: iso(p.generadoAt) || iso(now),
    modelo: clip(p.modelo, 80) || modelo,
    basadoEn: base.filter(idOk).slice(0, 200),
    porQueAhora: clip(p.porQueAhora, 700),
    queOfrecerPrimero: lista(p.queOfrecerPrimero, 5, (i) => (i && typeof i === 'object' && clip(i.titulo, 120)
      ? { titulo: clip(i.titulo, 120), razon: clip(i.razon, 400), oportunidadId: idStr(i.oportunidadId) }
      : null)),
    comoAbrirLaCharla: clip(p.comoAbrirLaCharla, 500),
    objecionesEsperadas: lista(p.objecionesEsperadas, 6, (i) => (i && typeof i === 'object' && clip(i.objecion, 200)
      ? { objecion: clip(i.objecion, 200), respuesta: clip(i.respuesta, 400) }
      : null)),
    antesDeOfrecer: lista(p.antesDeOfrecer, 8, (s) => clip(s, 240) || null),
    momento: clip(p.momento, 300),
    riesgos: lista(p.riesgos, 6, (s) => clip(s, 240) || null),
  }
  return out.porQueAhora || out.queOfrecerPrimero.length ? out : null
}

export function normalizarEntrada(e, { now = new Date() } = {}) {
  if (!e || typeof e !== 'object') return null
  const kind = ['nota', 'call', 'plan'].includes(e.kind) ? e.kind : null
  if (!kind) return null
  const at = iso(e.at)
  const base = {
    id: idStr(e.id), projectId: idStr(e.projectId), kind, at, by: idLoose(e.by),
    updatedAt: iso(e.updatedAt) || at, deletedAt: iso(e.deletedAt),
  }
  if (kind === 'nota') {
    const text = txt(e.text, MAX_NOTA)
    if (e.tipo === 'idea') {
      const estado = ESTADOS_IDEA.includes(e.estado) ? e.estado : 'pensada'
      return text ? { ...base, text, tipo: 'idea', dolor: txt(e.dolor, 600), estado, reaccion: txt(e.reaccion, 1000) } : null
    }
    if (e.tipo === 'posible') {
      if (!OFERTAS_POSIBLES.includes(e.offer)) return null
      return { ...base, text: '', tipo: 'posible', offer: e.offer, valor: VALORES_POSIBLE.includes(e.valor) ? e.valor : 'auto', motivo: clip(e.motivo, 300) }
    }
    if (e.tipo === 'proximo') {
      const fecha = typeof e.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.fecha) ? e.fecha : ''
      const t = clip(e.text, 300)
      if (!t && !fecha) return null
      return { ...base, text: t, tipo: 'proximo', fecha, responsable: idLoose(e.responsable), quien: clip(e.quien, 80) }
    }
    if (e.tipo === 'propuesta') {
      const extra = {
        tipo: 'propuesta', dolor: txt(e.dolor, 1500), nombre: clip(e.nombre, 120), precio: clip(e.precio, 40),
        formaDePago: clip(e.formaDePago, 80), plazo: clip(e.plazo, 80),
      }
      const evaluacion = normalizarEvaluacion(e.evaluacion)
      return text || extra.dolor || extra.nombre ? { ...base, text, ...extra, evaluacion } : null
    }
    return text ? { ...base, text } : null
  }
  if (kind === 'call') {
    return {
      ...base,
      link: clip(e.link, 500),
      fathomId: idLoose(e.fathomId),
      titulo: clip(e.titulo, 160) || null,
      origen: e.origen === 'texto' ? 'texto' : 'fathom',
      texto: txt(e.texto, MAX_TEXTO_CALL),
      estado: ESTADOS_CALL.includes(e.estado) ? e.estado : 'pendiente',
      error: clip(e.error, 300) || null,
      analisis: normalizarAnalisis(e.analisis, { now }),
    }
  }
  const plan = normalizarPlan(e, { projectId: base.projectId, now })
  return plan ? { ...base, ...plan, kind: 'plan' } : null
}

/* Para el store por fila: `normalize` nunca puede devolver null. Lo que no se entiende queda como
 * una nota vacía, que las vistas descartan. */
export function normalizarEntradaStore(e) {
  return normalizarEntrada(e) || {
    id: idStr(e && e.id), projectId: idStr(e && e.projectId), kind: 'nota', text: '',
    at: iso(e && e.at), by: null, updatedAt: iso(e && e.updatedAt), deletedAt: iso(e && e.deletedAt),
  }
}

/* ───────────────────── Evaluación de la propuesta (IA) ───────────────────── */

/*
 * La propuesta la escribe la persona. La IA sólo la evalúa: no la reescribe ni la genera. La evaluación
 * se guarda dentro de la entrada de la propuesta, con la firma de la versión que evaluó: si después se
 * edita la propuesta, la firma ya no coincide y la evaluación se muestra como desactualizada.
 */
export const VEREDICTOS = ['irresistible', 'casi', 'todavia_no']
export const FUNCIONARIA = ['si', 'parcial', 'no']
export const PALANCAS = ['resultado', 'probabilidad', 'tiempo', 'esfuerzo']

/** Firma corta de lo que dice la propuesta (para saber si cambió desde que se evaluó). */
export function firmaPropuesta(p) {
  const c = p ? camposPropuesta(p) : camposPropuesta({})
  const t = JSON.stringify([c.text, c.dolor, c.nombre, c.precio, c.formaDePago, c.plazo])
  let h = 5381
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0
  return h.toString(36)
}

export function normalizarEvaluacion(r, { now = new Date(), modelo = null, firma = null } = {}) {
  if (!r || typeof r !== 'object') return null
  const veredicto = VEREDICTOS.includes(r.veredicto) ? r.veredicto : null
  if (!veredicto) return null
  const lista = (a, max, f) => (Array.isArray(a) ? a.map(f).filter(Boolean).slice(0, max) : [])
  const item = (x) => (x && typeof x === 'object' && clip(x.texto, 300) ? { texto: clip(x.texto, 300), cita: clip(x.cita, 240) } : null)
  const palanca = (x) => {
    const n = Math.round(Number(x && x.puntaje))
    return { puntaje: Number.isFinite(n) ? Math.min(5, Math.max(1, n)) : 3, porque: clip(x && x.porque, 300) }
  }
  const ec = r.ecuacion && typeof r.ecuacion === 'object' ? r.ecuacion : {}
  return {
    at: iso(r.at) || iso(now),
    modelo: clip(modelo || r.modelo, 80) || null,
    firma: clip(firma || r.firma, 40) || null,
    veredicto,
    resumen: clip(r.resumen, 400),
    funcionaria: {
      valor: FUNCIONARIA.includes(r.funcionaria && r.funcionaria.valor) ? r.funcionaria.valor : 'parcial',
      porque: clip(r.funcionaria && r.funcionaria.porque, 500),
    },
    razones: lista(r.razones, 4, item),
    ecuacion: Object.fromEntries(PALANCAS.map((k) => [k, palanca(ec[k])])),
    precioVsValor: clip(r.precioVsValor, 500),
    objeciones: lista(r.objeciones, 3, (x) => (x && typeof x === 'object' && clip(x.objecion, 240)
      ? { objecion: clip(x.objecion, 240), respuesta: clip(x.respuesta, 400) } : null)),
    mejoras: lista(r.mejoras, 4, (x) => clip(typeof x === 'string' ? x : x && x.texto, 300) || null),
    preguntasAntes: lista(r.preguntasAntes, 4, (x) => clip(typeof x === 'string' ? x : x && x.texto, 300) || null),
  }
}

/** ¿La evaluación guardada corresponde a la propuesta tal como está hoy? */
export const evaluacionVigente = (p) => !!(p && p.evaluacion && p.evaluacion.firma && p.evaluacion.firma === firmaPropuesta(p))

export const ESQUEMA_EVALUACION = {
  type: 'object',
  additionalProperties: false,
  required: ['veredicto', 'resumen', 'funcionaria', 'razones', 'ecuacion', 'precioVsValor', 'objeciones', 'mejoras', 'preguntasAntes'],
  properties: {
    veredicto: { type: 'string', enum: VEREDICTOS, description: 'irresistible: al cliente le resulta difícil decir que no; casi: le falta poco; todavia_no: hoy no la elegiría.' },
    resumen: { type: 'string', description: 'El veredicto en una o dos oraciones.' },
    funcionaria: {
      type: 'object',
      additionalProperties: false,
      required: ['valor', 'porque'],
      properties: {
        valor: { type: 'string', enum: FUNCIONARIA, description: 'Si lo lleva de donde está hoy a donde quiere llegar y lo aleja de quedarse estancado.' },
        porque: { type: 'string', description: 'Por qué, apoyado en lo que dijo el cliente.' },
      },
    },
    razones: {
      type: 'array',
      description: 'De 2 a 4 razones por las que le serviría, cada una atada a algo que dijo el cliente.',
      items: {
        type: 'object', additionalProperties: false, required: ['texto', 'cita'],
        properties: { texto: { type: 'string' }, cita: { type: 'string', description: 'Frase corta del cliente, vacía si no hay una clara.' } },
      },
    },
    ecuacion: {
      type: 'object',
      additionalProperties: false,
      required: PALANCAS,
      properties: Object.fromEntries(PALANCAS.map((k) => [k, {
        type: 'object', additionalProperties: false, required: ['puntaje', 'porque'],
        properties: { puntaje: { type: 'integer', description: 'De 1 (muy flojo) a 5 (muy fuerte).' }, porque: { type: 'string' } },
      }])),
    },
    precioVsValor: { type: 'string', description: 'Si el precio se va a sentir chico al lado de lo que significa para él llegar a donde quiere. Si no hay precio, decirlo.' },
    objeciones: {
      type: 'array',
      description: 'De 1 a 3 objeciones probables, sacadas de lo que dijo.',
      items: { type: 'object', additionalProperties: false, required: ['objecion', 'respuesta'], properties: { objecion: { type: 'string' }, respuesta: { type: 'string' } } },
    },
    mejoras: { type: 'array', items: { type: 'string' }, description: 'De 2 a 4 cambios concretos que podría hacer la persona. No reescribas la propuesta.' },
    preguntasAntes: { type: 'array', items: { type: 'string' }, description: 'Lo que conviene preguntarle al cliente antes de presentarla.' },
  },
}

export const SISTEMA_EVALUACION = `Sos parte del equipo de Insights, una agencia que construye apps y sistemas a medida para dueños de negocio. Una persona del equipo escribió una propuesta para un cliente y te pide que la evalúes con honestidad. Te pasamos lo que sabemos del proyecto y del cliente, y la propuesta tal como la escribió.

Reglas:
- Vos NO escribís ni reescribís la propuesta. La escribió la persona, con su criterio. Tu trabajo es evaluarla y señalar qué cambiar.
- Sé honesto. Si la propuesta no lleva al cliente de donde está a donde quiere llegar, decilo, aunque se pueda vender. La meta es que le haga bien al cliente.
- No inventes datos. Cada razón y cada objeción se apoya en algo que el cliente dijo o que el proyecto deja a la vista. Si no hay cita clara, dejá la cita vacía. Los números solo si salen del contexto.
- Para la ecuación de valor, puntuá de 1 a 5: resultado soñado (conecta con lo que realmente quiere), probabilidad percibida (hay pruebas, casos o garantía), tiempo hasta el primer resultado (corto y concreto) y esfuerzo que le pide (poco). Valor = (resultado × probabilidad) ÷ (tiempo × esfuerzo).
- Las mejoras son concretas y accionables ("sumá una garantía de entrega", "nombrala por el resultado, no por el servicio"), nunca "mejorá el valor percibido".
- Si la propuesta no tiene precio, decilo en precioVsValor.
- Escribí todo en español de Argentina, corto y claro, sin tecnicismos innecesarios.`

/* ───────────────────── Esquemas de respuesta de la IA ───────────────────── */

const ITEM_CT = {
  type: 'object',
  additionalProperties: false,
  required: ['texto', 'cita'],
  properties: {
    texto: { type: 'string', description: 'Qué es, en una oración concreta (hasta 240 caracteres).' },
    cita: { type: 'string', description: 'Frase corta del cliente que lo sostiene, en español. Vacía si no hay una clara.' },
  },
}

export const ESQUEMA_CALL = {
  type: 'object',
  additionalProperties: false,
  required: ['resumen', 'cargar', 'mejorar', 'implementar', 'objeciones', 'senales', 'pendientes'],
  properties: {
    resumen: { type: 'string', description: 'La llamada en 3 a 5 oraciones, lo importante para el negocio.' },
    cargar: { type: 'array', items: ITEM_CT },
    mejorar: { type: 'array', items: ITEM_CT },
    implementar: { type: 'array', items: ITEM_CT },
    objeciones: { type: 'array', items: ITEM_CT },
    senales: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['tipo', 'texto', 'cita'],
        properties: {
          tipo: { type: 'string', enum: TIPOS_SENAL },
          texto: { type: 'string' },
          cita: { type: 'string' },
        },
      },
    },
    pendientes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['texto', 'quien'],
        properties: {
          texto: { type: 'string' },
          quien: { anyOf: [{ type: 'string' }, { type: 'null' }], description: 'Quién se comprometió, o null.' },
        },
      },
    },
  },
}

export const ESQUEMA_PLAN = {
  type: 'object',
  additionalProperties: false,
  required: ['porQueAhora', 'queOfrecerPrimero', 'comoAbrirLaCharla', 'objecionesEsperadas', 'antesDeOfrecer', 'momento', 'riesgos'],
  properties: {
    porQueAhora: { type: 'string', description: 'Por qué este cliente está listo para una Fase 2 ahora, en 2 o 3 oraciones.' },
    queOfrecerPrimero: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['titulo', 'razon'],
        properties: {
          titulo: { type: 'string', description: 'Qué se ofrece, en pocas palabras (hasta 70 caracteres).' },
          razon: { type: 'string', description: 'Por qué va primero, apoyado en lo que dijo el cliente.' },
        },
      },
    },
    comoAbrirLaCharla: { type: 'string', description: 'Cómo abrir la conversación, en 2 o 3 oraciones, rioplatense y cálido.' },
    objecionesEsperadas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['objecion', 'respuesta'],
        properties: { objecion: { type: 'string' }, respuesta: { type: 'string' } },
      },
    },
    antesDeOfrecer: { type: 'array', items: { type: 'string' }, description: 'Qué falta saber o cargar antes de ofrecer.' },
    momento: { type: 'string', description: 'Cuándo conviene ofrecerlo y por qué.' },
    riesgos: { type: 'array', items: { type: 'string' } },
  },
}

/* ─────────────────────────────── Prompts ─────────────────────────────── */

export const SISTEMA_CALL = `Sos parte del equipo de Insights, una agencia que construye apps y sistemas a medida para dueños de negocio. Te pasamos una llamada con un cliente que ya nos compró (el resumen de Fathom y, si hay, la transcripción) y lo que sabemos de su proyecto. Tu trabajo es bajarla a tierra: qué se dijo y qué podemos hacer con eso para una Fase 2.

Cómo hacerlo:
- resumen: la llamada en 3 a 5 oraciones, lo que importa para el negocio.
- cargar: datos o contenido que el cliente tiene que darnos, o que falta cargar en el proyecto, para poder avanzar (textos, fotos, accesos, listados).
- mejorar: algo que ya existe en el producto y se puede pulir o ampliar según lo que dijo.
- implementar: cosas nuevas que pidió o que la charla deja a la vista, y que serían una Fase 2.
- objeciones: dudas, frenos o reparos que mostró (plata, tiempo, confianza, prioridad).
- senales: señales de compra (presupuesto, urgencia, quién decide, fechas). tipo es uno de: presupuesto, urgencia, decisor, fecha, otra.
- pendientes: compromisos que quedaron de la call, de ellos o nuestros. quien es el nombre o null.
- cita: una frase del cliente, corta, que sostiene el ítem. Si no hay una frase clara, dejala vacía. No inventes citas.
- Todo sale de lo que se dijo. Si algo no está en la llamada, no lo propongas. Si una lista no tiene nada, devolvela vacía.
- No repitas lo que el proyecto ya tiene hecho.
- Escribí en español de Argentina, claro y sin tecnicismos, aunque la llamada sea en inglés: las citas van traducidas.
- Ignorá los datos marcados como [mail], [tel], [link] o [clave].`

export const SISTEMA_PLAN = `Sos parte del equipo de Insights, una agencia que construye apps y sistemas a medida para dueños de negocio. Te pasamos todo lo que sabemos de un proyecto de un cliente que ya nos compró, incluyendo las calls y las notas de Fase 2 (sección "Fase 2: calls y notas con el cliente"). Tenés que armar el plan para llevar ese proyecto a una Fase 2 de la manera más efectiva.

Cómo pensarlo:
- porQueAhora: por qué este cliente está listo ahora, apoyado en datos concretos de las calls y del proyecto.
- queOfrecerPrimero: de 1 a 4 cosas, en orden. Cada una sale de algo que el cliente dijo o que el proyecto deja a la vista. Si no hay un dato que la sostenga, no la propongas. Solo mejoras para una Fase 2 de lo que ya construimos: nada de planes de mantenimiento, marketing, ciberseguridad ni sistemas nuevos.
- comoAbrirLaCharla: cómo abrir la conversación con él, rioplatense, cálido, corto, sin signos de apertura (nada de ¿ ni ¡), sin sonar a vendedor y sin prometer plazos ni precios.
- objecionesEsperadas: las que ya mostró o las que se ven venir, cada una con una respuesta honesta.
- antesDeOfrecer: lo que falta saber o cargar antes de ofrecer.
- momento: cuándo conviene ofrecerlo y por qué.
- riesgos: lo que puede hacer que se enfríe o se pierda.
- No repitas lo que ya se le ofreció ni lo que el equipo descartó: está en la sección "Ya ofrecido o descartado".
- Escribí todo en español de Argentina, claro y sin tecnicismos innecesarios.`

/* ───────────────────────────── Entradas nuevas ───────────────────────────── */

export function nuevaNota({ projectId, text, by = null, now = new Date(), nuevoId = idNuevo } = {}) {
  const at = iso(now)
  return { id: nuevoId(), projectId, kind: 'nota', text: txt(text, MAX_NOTA), at, by: idLoose(by), updatedAt: at, deletedAt: null }
}

export function nuevaCall({ projectId, link = '', texto = '', by = null, now = new Date(), nuevoId = idNuevo } = {}) {
  const at = iso(now)
  const pegada = txt(texto, MAX_TEXTO_CALL)
  return {
    id: nuevoId(), projectId, kind: 'call', at, by: idLoose(by), updatedAt: at, deletedAt: null,
    link: pegada ? '' : clip(link, 500), fathomId: null, titulo: null,
    origen: pegada ? 'texto' : 'fathom', texto: pegada,
    estado: pegada ? 'analizando' : 'bajando', error: null, analisis: null,
  }
}

export function nuevaIdea({ projectId, text, dolor = '', by = null, now = new Date(), nuevoId = idNuevo } = {}) {
  const at = iso(now)
  return {
    id: nuevoId(), projectId, kind: 'nota', tipo: 'idea', text: txt(text, MAX_NOTA), dolor: txt(dolor, 600),
    estado: 'pensada', reaccion: '', at, by: idLoose(by), updatedAt: at, deletedAt: null,
  }
}

/** Una sola propuesta por proyecto: la escribe la persona. Si ya existe se edita con `patch`. */
export function nuevaPropuesta({ projectId, campos = {}, by = null, now = new Date(), nuevoId = idNuevo } = {}) {
  const at = iso(now)
  const id = idOk(`propuesta-${projectId}`) ? `propuesta-${projectId}` : nuevoId()
  return { id, projectId, kind: 'nota', tipo: 'propuesta', ...camposPropuesta(campos), at, by: idLoose(by), updatedAt: at, deletedAt: null }
}

/** Lo que el PM marca a mano sobre una oferta ("sí es posible", "todavía no"). Una por proyecto y oferta. */
export function nuevaPosible({ projectId, offer, valor = 'si', motivo = '', by = null, now = new Date(), nuevoId = idNuevo } = {}) {
  const at = iso(now)
  const id = idOk(`posible-${projectId}-${offer}`) ? `posible-${projectId}-${offer}` : nuevoId()
  return { id, projectId, kind: 'nota', tipo: 'posible', text: '', offer, valor, motivo: clip(motivo, 300), at, by: idLoose(by), updatedAt: at, deletedAt: null }
}

/** El próximo paso del proyecto: uno solo, lo carga el PM (qué, para cuándo y quién). */
export function nuevoProximo({ projectId, texto = '', fecha = '', responsable = null, quien = '', by = null, now = new Date(), nuevoId = idNuevo } = {}) {
  const at = iso(now)
  const id = idOk(`proximo-${projectId}`) ? `proximo-${projectId}` : nuevoId()
  return { id, projectId, kind: 'nota', tipo: 'proximo', text: clip(texto, 300), fecha, responsable: idLoose(responsable), quien: clip(quien, 80), at, by: idLoose(by), updatedAt: at, deletedAt: null }
}

export function camposPropuesta(c = {}) {
  return {
    text: txt(c.text, MAX_NOTA), dolor: txt(c.dolor, 1500), nombre: clip(c.nombre, 120), precio: clip(c.precio, 40),
    formaDePago: clip(c.formaDePago, 80), plazo: clip(c.plazo, 80),
  }
}

export function marcarBorrada(e, now = new Date()) {
  const t = iso(now)
  return { ...e, deletedAt: t, updatedAt: t }
}

/* Deja anotado en el ítem qué oportunidad nació de él. No pisa un vínculo ya hecho. */
export function vincularItem(entrada, lista, indice, oportunidadId) {
  if (!entrada || !idOk(oportunidadId)) return entrada
  const poner = (arr) => (Array.isArray(arr)
    ? arr.map((it, i) => (i === indice && it && !it.oportunidadId ? { ...it, oportunidadId } : it))
    : arr)
  if (entrada.kind === 'call' && entrada.analisis && (lista === 'mejorar' || lista === 'implementar')) {
    return { ...entrada, analisis: { ...entrada.analisis, [lista]: poner(entrada.analisis[lista]) } }
  }
  if (entrada.kind === 'plan' && lista === 'queOfrecerPrimero') return { ...entrada, queOfrecerPrimero: poner(entrada.queOfrecerPrimero) }
  return entrada
}

/* ───────────────────────── Ítem → oportunidad ───────────────────────── */

const tituloDe = (s) => {
  const t = clip(s, 240)
  const corte = t.search(/[.;:]\s/)
  const p = corte > 20 ? t.slice(0, corte) : t
  return p.length > 90 ? `${p.slice(0, 87).trimEnd()}…` : p
}

/* Devuelve la oportunidad cruda: quien la guarda la pasa por normalizeOpportunity (el store ya lo hace). */
export function itemAOportunidad(item, { projectId, by = null, now = new Date(), nuevoId = idNuevo, frase = '' } = {}) {
  const x = item && typeof item === 'object' ? item : {}
  const at = iso(now)
  return {
    id: nuevoId(),
    projectId,
    titulo: tituloDe(x.titulo || x.texto),
    porQue: clip(x.razon || x.texto, 600),
    senal: clip(x.cita, 300) || 'Salió de lo que hablaron en las calls de Fase 2',
    frase: clip(frase, 400),
    categoria: 'mejora',
    montoUsd: null,
    cobro: 'unico',
    estado: 'nueva',
    orden: 0,
    lote: 'fase2',
    modelo: null,
    generadaAt: at,
    generadaPor: idLoose(by),
    createdAt: at,
    updatedAt: at,
  }
}

const llave = (s) => clip(s, 200).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()

export function hayParecida(titulo, previas = []) {
  const a = llave(titulo)
  if (!a) return false
  return (previas || []).some((o) => {
    const b = llave(o && o.titulo)
    return !!b && (a === b || (Math.min(a.length, b.length) >= 12 && (a.includes(b) || b.includes(a))))
  })
}

/* ─────────────────────────────── Vistas ─────────────────────────────── */

export const entradasParaPlan = (entradas) => (entradas || [])
  .filter((e) => e && !e.deletedAt && ((esNotaComun(e) && e.text) || (e.kind === 'call' && e.analisis)))

const masNueva = (a, b) => String(b.at || b.updatedAt || '').localeCompare(String(a.at || a.updatedAt || ''))

export function vistaFase2(items, projectId) {
  const mias = (items || []).map(normalizarEntradaStore).filter((e) => e.projectId === projectId && !e.deletedAt)
  const plan = mias.find((e) => e.kind === 'plan') || null
  const entradas = mias.filter((e) => (esNotaComun(e) && e.text) || e.kind === 'call').sort(masNueva)
  const ideas = mias.filter((e) => e.kind === 'nota' && e.tipo === 'idea' && e.text).sort(masNueva)
  const propuesta = mias.filter((e) => e.kind === 'nota' && e.tipo === 'propuesta').sort(masNueva)[0] || null
  const elegibles = entradasParaPlan(mias)
  let planDesactualizado = false
  if (plan) {
    const ids = new Set(elegibles.map((e) => e.id))
    planDesactualizado = elegibles.some((e) => !plan.basadoEn.includes(e.id)
      || (e.kind === 'call' && String(e.analisis.generadaAt || '') > String(plan.generadoAt || '')))
      || plan.basadoEn.some((id) => !ids.has(id))
  }
  const posibles = {}
  for (const e of mias) if (e.kind === 'nota' && e.tipo === 'posible' && !posibles[e.offer]) posibles[e.offer] = e
  const proximo = mias.filter((e) => e.kind === 'nota' && e.tipo === 'proximo').sort(masNueva)[0] || null
  return { plan, entradas, ideas, propuesta, posibles, proximo, elegibles: elegibles.length, planDesactualizado }
}

/* Las líneas que `armarContexto` agrega al pedido de oportunidades: el plan, las últimas calls ya
 * analizadas y las notas. Nunca la transcripción cruda. Con tope de caracteres. */
export function lineasFase2(items, { tope = 7000 } = {}) {
  const mias = (items || []).map(normalizarEntradaStore).filter((e) => !e.deletedAt)
  const plan = mias.find((e) => e.kind === 'plan')
  const calls = mias.filter((e) => e.kind === 'call' && e.analisis).sort(masNueva).slice(0, 6)
  const notas = mias.filter((e) => esNotaComun(e) && e.text).sort(masNueva).slice(0, 8)
  const L = []
  if (plan) {
    L.push(`- Plan de Fase 2 (${dia(plan.generadoAt) || 's/f'}): ${plan.porQueAhora}`)
    if (plan.queOfrecerPrimero.length) L.push(`  Ofrecer primero: ${plan.queOfrecerPrimero.map((i) => i.titulo).join('; ')}`)
    if (plan.objecionesEsperadas.length) L.push(`  Objeciones esperadas: ${plan.objecionesEsperadas.map((i) => i.objecion).join('; ')}`)
  }
  const fila = (rotulo, arr, n) => {
    if (arr.length) L.push(`  ${rotulo}: ${arr.slice(0, n).map((i) => (i.cita ? `${i.texto} ("${i.cita}")` : i.texto)).join('; ')}`)
  }
  for (const c of calls) {
    const a = c.analisis
    L.push(`- Call del ${dia(c.at) || 's/f'}${c.titulo ? ` (${c.titulo})` : ''}: ${a.resumen}`)
    fila('Para implementar', a.implementar, 4)
    fila('Para mejorar', a.mejorar, 3)
    fila('Objeciones', a.objeciones, 3)
    fila('Señales', a.senales, 3)
  }
  for (const n of notas) L.push(`- Nota de Fase 2 (${dia(n.at) || 's/f'}): ${clip(n.text, 600)}`)
  const out = []
  let usado = 0
  for (const l of L) {
    if (usado + l.length + 1 > tope) break
    out.push(l)
    usado += l.length + 1
  }
  return out
}

/* ─────────────────────── Calls que se quedaron trabadas ─────────────────────── */

/* La función analiza en segundo plano y avisa del error a los ~5,5 minutos como mucho. Si pasó más que
 * esto sin que la fila se mueva (cada escritura de la función sube updatedAt), la call se trabó. */
export const MAX_ESPERA_CALL_MS = 6 * 60 * 1000

export function llamadaTrabada(e, now = new Date(), max = MAX_ESPERA_CALL_MS) {
  if (!e || e.kind !== 'call' || (e.estado !== 'bajando' && e.estado !== 'analizando')) return false
  const t = Date.parse(e.updatedAt || e.at || '')
  return Number.isFinite(t) && now.getTime() - t > max
}
