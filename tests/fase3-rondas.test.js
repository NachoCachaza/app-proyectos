import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  nuevoSeguimiento, nuevaOferta, nuevaSemilla, normalizarEntrada, vistaFase2, reunionesYSemillas, cierreFase2, rondaDeFecha,
  puedeCerrarFase2, cerrarFase2, reabrirFase2, idSeguimiento, idOfertaRonda,
} from '../src/lib/fase2.js'

const D = (s) => new Date(`${s}T12:00:00Z`)
const call = (id, dia, extra = {}) => ({
  id, projectId: 'p', kind: 'call', estado: 'lista', titulo: id, at: D(dia).toISOString(), updatedAt: D(dia).toISOString(), deletedAt: null,
  analisis: { resumen: 'r', implementar: [{ texto: `hacer ${id}`, cita: '' }], mejorar: [], cargar: [], objeciones: [], senales: [], pendientes: [], generadaAt: D(dia).toISOString() },
  ...extra,
})

test('los ids de la Fase 2 no cambian y los de la Fase 3 son propios', () => {
  assert.equal(idSeguimiento('p'), 'seguimiento-p')
  assert.equal(idSeguimiento('p', 'fase3'), 'seguimiento-p-fase3')
  assert.equal(idOfertaRonda('p'), 'oferta-p')
  assert.equal(idOfertaRonda('p', 'fase3'), 'oferta-p-fase3')
  assert.equal(nuevaOferta({ projectId: 'p', campos: { oferta: 'x' } }).id, 'oferta-p')
  assert.equal(nuevaOferta({ projectId: 'p', ronda: 'fase3', campos: { oferta: 'x' } }).id, 'oferta-p-fase3')
})

test('sólo se puede cerrar la Fase 2 si está ganada y abierta', () => {
  assert.equal(puedeCerrarFase2(null), false)
  assert.equal(puedeCerrarFase2(nuevoSeguimiento({ projectId: 'p', estado: 'propuesta' })), false)
  assert.equal(puedeCerrarFase2(nuevoSeguimiento({ projectId: 'p', estado: 'ganado' })), true)
  assert.equal(puedeCerrarFase2(nuevoSeguimiento({ projectId: 'p', estado: 'ganado', cerradaAt: D('2026-12-04') })), false)
  assert.equal(puedeCerrarFase2(nuevoSeguimiento({ projectId: 'p', estado: 'ganado', ronda: 'fase3' })), false)
})

test('cerrar anota el día en el seguimiento de la Fase 2 y reabrir lo borra', () => {
  const seg = nuevoSeguimiento({ projectId: 'p', estado: 'ganado', hablado: 'Cerramos', contactoAt: '2026-12-01' })
  const c = cerrarFase2(seg, { projectId: 'p', now: D('2026-12-04') })
  assert.equal(c.id, 'seguimiento-p')
  assert.equal(c.estado, 'ganado')
  assert.equal(c.hablado, 'Cerramos')
  assert.equal(normalizarEntrada(c).cerradaAt, D('2026-12-04').toISOString())
  assert.equal(reabrirFase2(c).cerradaAt, '')
  assert.equal(normalizarEntrada(reabrirFase2(c)).cerradaAt, '')
})

test('el seguimiento de la Fase 3 no guarda cierre y se lee aparte', () => {
  const s3 = normalizarEntrada(nuevoSeguimiento({ projectId: 'p', ronda: 'fase3', estado: 'sin_hablar', cerradaAt: D('2026-12-04') }))
  assert.equal(s3.ronda, 'fase3')
  assert.equal(s3.cerradaAt, '')
})

test('rondaDeFecha: sin cierre todo es Fase 2; con cierre manda la fecha', () => {
  assert.equal(rondaDeFecha(D('2026-12-10').toISOString(), ''), 'fase2')
  const c = D('2026-12-04').toISOString()
  assert.equal(rondaDeFecha(D('2026-12-03').toISOString(), c), 'fase2')
  assert.equal(rondaDeFecha(D('2026-12-04').toISOString(), c), 'fase3')
  assert.equal(rondaDeFecha(D('2027-01-20').toISOString(), c), 'fase3')
})

test('sin cierre la Fase 2 ve todo y la Fase 3 está vacía', () => {
  const items = [call('c1', '2026-11-18'), nuevoSeguimiento({ projectId: 'p', estado: 'seguimiento' })]
  const v2 = vistaFase2(items, 'p')
  assert.equal(v2.entradas.length, 1)
  assert.equal(v2.seguimiento.estado, 'seguimiento')
  const v3 = vistaFase2(items, 'p', 'fase3')
  assert.equal(v3.entradas.length, 0)
  assert.equal(v3.seguimiento, null)
  assert.equal(cierreFase2(items, 'p'), '')
})

test('con cierre cada ronda ve lo suyo: calls, seguimiento, oferta y semillas', () => {
  const cierre = D('2026-12-04')
  const items = [
    call('c1', '2026-11-18'),
    call('c2', '2027-01-20'),
    cerrarFase2(nuevoSeguimiento({ projectId: 'p', estado: 'ganado' }), { projectId: 'p', now: cierre }),
    nuevoSeguimiento({ projectId: 'p', ronda: 'fase3', estado: 'sin_hablar', now: D('2026-12-04') }),
    nuevaOferta({ projectId: 'p', campos: { oferta: 'oferta fase 2' }, now: D('2026-11-20') }),
    nuevaOferta({ projectId: 'p', ronda: 'fase3', campos: { oferta: 'oferta fase 3' }, now: D('2027-01-21') }),
    nuevaSemilla({ projectId: 'p', texto: 'semilla vieja', reaccion: 'gusto', now: D('2026-11-25') }),
    nuevaSemilla({ projectId: 'p', texto: 'semilla nueva', now: D('2027-01-22') }),
  ]
  assert.equal(cierreFase2(items, 'p'), cierre.toISOString())
  const v2 = vistaFase2(items, 'p')
  const v3 = vistaFase2(items, 'p', 'fase3')
  assert.deepEqual(v2.entradas.map((e) => e.id), ['c1'])
  assert.deepEqual(v3.entradas.map((e) => e.id), ['c2'])
  assert.equal(v2.seguimiento.estado, 'ganado')
  assert.equal(v3.seguimiento.estado, 'sin_hablar')
  assert.equal(v2.oferta.oferta, 'oferta fase 2')
  assert.equal(v3.oferta.oferta, 'oferta fase 3')
  assert.deepEqual(reunionesYSemillas(items, 'p').gustaron.map((x) => x.texto), ['semilla vieja'])
  assert.deepEqual(reunionesYSemillas(items, 'p').otras.map((x) => x.texto), ['semilla vieja'])
  assert.deepEqual(reunionesYSemillas(items, 'p', 'fase3').otras.map((x) => x.texto), ['semilla nueva'])
  assert.deepEqual(reunionesYSemillas(items, 'p', 'fase3').reuniones.map((r) => r.callId), ['c2'])
})

test('deshacer el cierre devuelve todo a la Fase 2', () => {
  const cerrado = cerrarFase2(nuevoSeguimiento({ projectId: 'p', estado: 'ganado' }), { projectId: 'p', now: D('2026-12-04') })
  const items = [call('c2', '2027-01-20'), reabrirFase2(cerrado)]
  assert.equal(cierreFase2(items, 'p'), '')
  assert.equal(vistaFase2(items, 'p').entradas.length, 1)
  assert.equal(vistaFase2(items, 'p', 'fase3').entradas.length, 0)
})
