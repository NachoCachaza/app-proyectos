import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nuevaSemilla, idSemilla, normalizarEntrada, reunionesYSemillas, esNotaComun, entradasParaPlan } from '../src/lib/fase2.js'

const AHORA = new Date('2026-12-03T12:00:00')
const analisis = { resumen: 'Quiere cobrar', implementar: [{ texto: 'Cobrar con tarjeta', cita: 'queremos cobrar' }, { texto: 'Reporte por mail', cita: '' }], mejorar: [{ texto: 'Panel más rápido', cita: '' }, { texto: 'Cobrar con tarjeta', cita: '' }] }
const call = (id, at, extra = {}) => ({ id, projectId: 'a', kind: 'call', at, estado: 'lista', titulo: `Call ${id}`, analisis, ...extra })

test('la semilla se guarda sin text: no es nota común ni viaja a la IA', () => {
  const e = normalizarEntrada(nuevaSemilla({ projectId: 'a', callId: 'c1', texto: 'Cobrar con tarjeta', origen: 'ia', reaccion: 'gusto', now: AHORA }))
  assert.equal(e.tipo, 'semilla')
  assert.equal(e.text, '')
  assert.equal(e.texto, 'Cobrar con tarjeta')
  assert.equal(e.reaccion, 'gusto')
  assert.equal(esNotaComun(e), false)
  assert.equal(entradasParaPlan([e]).length, 0)
})

test('la reacción y el origen tienen que ser de la lista; sin texto no hay semilla', () => {
  const e = normalizarEntrada(nuevaSemilla({ projectId: 'a', texto: 'x', reaccion: 'me_encanta', origen: 'otro', now: AHORA }))
  assert.equal(e.reaccion, '')
  assert.equal(e.origen, 'manual')
  assert.equal(normalizarEntrada(nuevaSemilla({ projectId: 'a', texto: '   ', now: AHORA })), null)
})

test('el id de una semilla de la IA es siempre el mismo para la misma llamada y texto, y cumple el formato de ids', () => {
  assert.equal(idSemilla('c1', 'Cobrar con tarjeta'), idSemilla('c1', '  cobrar   con TARJETA '))
  assert.notEqual(idSemilla('c1', 'Cobrar con tarjeta'), idSemilla('c2', 'Cobrar con tarjeta'))
  assert.match(idSemilla('c1', 'Cobrar con tarjeta'), /^[A-Za-z0-9_-]{1,80}$/)
  assert.equal(nuevaSemilla({ projectId: 'a', callId: 'c1', texto: 'Cobrar con tarjeta', origen: 'ia', now: AHORA }).id, idSemilla('c1', 'Cobrar con tarjeta'))
})

test('cada reunión trae las semillas de la IA (implementar y mejorar) sin repetir, de la más nueva a la más vieja', () => {
  const r = reunionesYSemillas([call('c1', '2026-11-18T12:00:00Z'), call('c2', '2026-12-03T12:00:00Z')], 'a')
  assert.deepEqual(r.reuniones.map((x) => x.callId), ['c2', 'c1'])
  assert.deepEqual(r.reuniones[0].semillas.map((s) => s.texto), ['Cobrar con tarjeta', 'Reporte por mail', 'Panel más rápido'])
  assert.equal(r.reuniones[0].semillas[0].cita, 'queremos cobrar')
  assert.equal(r.total, 6)
  assert.deepEqual(r.otras, [])
})

test('la reacción guardada se ve en su semilla y suma a gustaron / no gustaron', () => {
  const g = nuevaSemilla({ projectId: 'a', callId: 'c2', texto: 'Cobrar con tarjeta', origen: 'ia', reaccion: 'gusto', now: AHORA })
  const n = nuevaSemilla({ projectId: 'a', callId: 'c2', texto: 'Panel más rápido', origen: 'ia', reaccion: 'no_gusto', now: AHORA })
  const r = reunionesYSemillas([call('c2', '2026-12-03T12:00:00Z'), g, n], 'a')
  assert.equal(r.reuniones[0].gustaron, 1)
  assert.deepEqual(r.gustaron.map((s) => s.texto), ['Cobrar con tarjeta'])
  assert.deepEqual(r.noGustaron.map((s) => s.texto), ['Panel más rápido'])
  assert.equal(r.reuniones[0].semillas.find((s) => s.texto === 'Reporte por mail').reaccion, '')
})

test('una semilla a mano va a su reunión; sin reunión, o si la reunión ya no está, queda en otras', () => {
  const enReunion = nuevaSemilla({ projectId: 'a', callId: 'c2', texto: 'Chat con clientes', now: AHORA })
  const suelta = nuevaSemilla({ projectId: 'a', texto: 'Integrar con Stripe', now: AHORA })
  const huerfana = nuevaSemilla({ projectId: 'a', callId: 'borrada', texto: 'Algo viejo', now: AHORA })
  const r = reunionesYSemillas([call('c2', '2026-12-03T12:00:00Z'), enReunion, suelta, huerfana], 'a')
  assert.ok(r.reuniones[0].semillas.some((s) => s.texto === 'Chat con clientes' && s.origen === 'manual'))
  assert.deepEqual(r.otras.map((s) => s.texto).sort(), ['Algo viejo', 'Integrar con Stripe'])
})

test('no cuentan las llamadas sin analizar, las de otro proyecto ni las semillas borradas', () => {
  const borrada = { ...nuevaSemilla({ projectId: 'a', texto: 'Fuera', now: AHORA }), deletedAt: AHORA.toISOString() }
  const r = reunionesYSemillas([call('c1', '2026-12-03T12:00:00Z', { estado: 'analizando' }), call('c3', '2026-12-03T12:00:00Z', { projectId: 'b' }), borrada], 'a')
  assert.equal(r.reuniones.length, 0)
  assert.equal(r.total, 0)
})

import { sumarALaOferta, MAX_OFERTA_NOTA as MAX_OFERTA } from '../src/lib/fase2.js'

test('sumarALaOferta agrega una línea con viñeta al final, sin repetirla', () => {
  assert.equal(sumarALaOferta('', 'Cobrar con tarjeta'), '• Cobrar con tarjeta')
  assert.equal(sumarALaOferta('Un panel nuevo.', 'Cobrar con tarjeta'), 'Un panel nuevo.\n• Cobrar con tarjeta')
  assert.equal(sumarALaOferta('Un panel nuevo.\n\n', 'Reporte'), 'Un panel nuevo.\n• Reporte')
  const una = sumarALaOferta('', 'Cobrar con tarjeta')
  assert.equal(sumarALaOferta(una, '  Cobrar   con tarjeta '), una)
  assert.equal(sumarALaOferta(una, 'Reporte'), '• Cobrar con tarjeta\n• Reporte')
})

test('sumarALaOferta no pasa el tope del campo ni agrega líneas vacías', () => {
  const lleno = 'x'.repeat(MAX_OFERTA - 5)
  assert.equal(sumarALaOferta(lleno, 'Otra cosa'), lleno)
  assert.equal(sumarALaOferta('Hola', '   '), 'Hola')
  assert.equal(sumarALaOferta(undefined, 'Algo'), '• Algo')
})

test('una semilla puede crearse ya llevada a la oferta', () => {
  const e = normalizarEntrada(nuevaSemilla({ projectId: 'a', callId: 'c1', texto: 'Cobrar', origen: 'ia', reaccion: 'gusto', llevadaAt: AHORA.toISOString(), now: AHORA }))
  assert.equal(e.llevadaAt, AHORA.toISOString())
  const r = reunionesYSemillas([call('c1', '2026-12-03T12:00:00Z'), nuevaSemilla({ projectId: 'a', callId: 'c1', texto: 'Cobrar con tarjeta', origen: 'ia', reaccion: 'gusto', llevadaAt: AHORA.toISOString(), now: AHORA })], 'a')
  assert.equal(r.gustaron[0].llevadaAt, AHORA.toISOString())
})

import { SISTEMA_OFERTA_IA, GUIA_OFERTA } from '../src/lib/fase2.js'

test('la guía de ofertas viaja en el pedido de la IA y no inventa urgencia ni resultados', () => {
  assert.ok(SISTEMA_OFERTA_IA.includes(GUIA_OFERTA))
  for (const k of ['certeza', 'esfuerzo', 'garantía', 'problema']) assert.ok(GUIA_OFERTA.toLowerCase().includes(k), k)
  assert.match(GUIA_OFERTA, /Nunca la inventes/)
  assert.ok(SISTEMA_OFERTA_IA.includes('No inventes datos, precios, plazos ni resultados'))
})
