import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nuevoSeguimiento, normalizarEntrada, sumarContacto, normalizarHistorial, MAX_HISTORIAL } from '../src/lib/fase2.js'
import { COMERCIAL } from '../src/lib/fase2Tablero.js'

test('"Esperando entrega" ya no es un estado: lo viejo se lee como propuesta enviada', () => {
  assert.ok(!COMERCIAL.some((e) => e.key === 'esperando'))
  const e = normalizarEntrada({ ...nuevoSeguimiento({ projectId: 'a' }), estado: 'esperando' })
  assert.equal(e.estado, 'propuesta')
})

test('cada estado trae su significado', () => {
  for (const k of ['sin_hablar', 'seguimiento', 'propuesta', 'ganado', 'perdido', 'pausa']) assert.ok(COMERCIAL.find((e) => e.key === k).ayuda)
})

test('sumarContacto deja lo más nuevo arriba, sin repetir y sin entradas vacías', () => {
  let h = sumarContacto([], { at: '2026-12-01', estado: 'seguimiento', texto: 'Pidió precio' })
  h = sumarContacto(h, { at: '2026-12-03', estado: 'propuesta', texto: 'Le mandé la propuesta' })
  h = sumarContacto(h, { at: '2026-12-03', estado: 'propuesta', texto: 'Le mandé la propuesta' })
  h = sumarContacto(h, { at: '2026-12-04', estado: 'propuesta', texto: '   ' })
  assert.deepEqual(h.map((x) => x.at), ['2026-12-03', '2026-12-01'])
  assert.equal(h[0].estado, 'propuesta')
})

test('el historial se sanea y tiene tope', () => {
  const muchos = Array.from({ length: MAX_HISTORIAL + 10 }, (_, i) => ({ at: '2026-12-01', estado: 'x', texto: `n${i}` }))
  assert.equal(normalizarHistorial(muchos).length, MAX_HISTORIAL)
  assert.equal(normalizarHistorial(muchos)[0].estado, '')
  assert.deepEqual(normalizarHistorial([{ at: 'ayer', texto: 'a' }, null, 'x']), [])
})

test('el seguimiento guarda su historial y sigue sin text', () => {
  const s = nuevoSeguimiento({ projectId: 'a', estado: 'seguimiento', historial: [{ at: '2026-12-01', estado: 'seguimiento', texto: 'Hablamos' }] })
  const e = normalizarEntrada(s)
  assert.equal(e.text, '')
  assert.equal(e.historial.length, 1)
})
