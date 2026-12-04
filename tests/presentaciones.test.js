import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizarEntradaStore, esNotaComun } from '../src/lib/fase2.js'
import { borradorPresentacion, normalizarPresentacion, presentaciones, layoutArbol, pasosPresentacion, camara } from '../src/lib/presentaciones.js'

const AHORA = new Date('2026-12-03T12:00:00Z')
const proyecto = { id: 'p1', name: 'App Evoria', client: 'Evoria' }

test('sin datos de Fase 2 el borrador es una plantilla de tres ramas', () => {
  const p = borradorPresentacion({ project: proyecto, items: [], now: AHORA })
  assert.equal(p.tipo, 'presentacion')
  assert.equal(p.text, '')
  assert.equal(p.ramas.length, 3)
  assert.equal(p.titulo, 'Evoria · Fase 2')
  assert.match(p.valor.esfuerzo, /done for you/)
})

test('con la propuesta de la IA cada cosa a vender es una rama y lo que incluye son sus cómo', () => {
  const items = [{
    id: 'p1', projectId: 'p1', kind: 'propuesta', estado: 'lista',
    deseo: { fondo: { texto: 'Duplicar las ventas sin sumar gente' } },
    situacion: { A: { texto: 'Todo a mano en planillas' }, B: { texto: 'Ventas automáticas' } },
    queVender: [
      { titulo: 'Cobros online', porQue: 'Pierde ventas', paraQue: 'Cobrar al toque', incluye: ['Checkout', 'Recordatorios'], semanas: 3 },
      { titulo: 'Panel de métricas', incluye: ['Tablero diario'], semanas: 2 },
      { titulo: 'Sacado', quitado: true },
    ],
    siguientePaso: 'Arrancamos el lunes',
  }]
  const p = borradorPresentacion({ project: proyecto, items, now: AHORA })
  assert.equal(p.objetivo, 'Duplicar las ventas sin sumar gente')
  assert.equal(p.hoy, 'Todo a mano en planillas')
  assert.deepEqual(p.ramas.map((r) => r.titulo), ['Cobros online', 'Panel de métricas'])
  assert.deepEqual(p.ramas[0].comos.map((c) => c.titulo), ['Checkout', 'Recordatorios'])
  assert.equal(p.valor.tiempo, '5 semanas')
  assert.equal(p.cierre, 'Arrancamos el lunes')
})

test('la presentación sobrevive al store de Fase 2 y no es una nota común', () => {
  const p = borradorPresentacion({ project: proyecto, now: AHORA })
  const guardada = normalizarEntradaStore(JSON.parse(JSON.stringify(p)))
  assert.equal(esNotaComun(guardada), false)
  const [vuelta] = presentaciones([guardada])
  assert.equal(vuelta.id, p.id)
  assert.deepEqual(vuelta.ramas, p.ramas)
  assert.equal(presentaciones([{ ...guardada, deletedAt: AHORA.toISOString() }]).length, 0)
})

test('sin objetivo o sin proyecto no hay presentación', () => {
  assert.equal(normalizarPresentacion({ projectId: 'p1', objetivo: '  ' }), null)
  assert.equal(normalizarPresentacion({ objetivo: 'x' }), null)
})

test('el guion muestra el objetivo, cada rama con sus cómo, el mapa y el valor; la cámara encuadra', () => {
  const p = borradorPresentacion({ project: proyecto, now: AHORA })
  const pasos = pasosPresentacion(p)
  assert.deepEqual(pasos.map((x) => x.tipo), ['portada', 'objetivo', 'rama', 'comos', 'rama', 'comos', 'rama', 'comos', 'mapa', 'valor'])
  const nodos = layoutArbol(p)
  assert.equal(nodos.length, 1 + 3 + 4)
  const c = camara(nodos, null, 1600, 900)
  assert.ok(c.s > 0 && c.s < 1)
})
