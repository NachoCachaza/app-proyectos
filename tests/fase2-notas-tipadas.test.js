import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizarEntrada, normalizarSugerenciaOferta, ESQUEMA_OFERTA_IA, nuevaIdea, nuevaPosible, nuevoProximo, vistaFase2, entradasParaPlan, lineasFase2, esNotaComun,
} from '../src/lib/fase2.js'

test('ideas de oferta: se normalizan con dolor, estado y reacción; el estado raro cae en "pensada"', () => {
  const i = normalizarEntrada({ id: 'i1', projectId: 'p1', kind: 'nota', tipo: 'idea', text: 'Bot que responda mensajes', dolor: 'Pierde clientes por no contestar', estado: 'rara', reaccion: 'Le interesa', at: '2026-12-01T10:00:00Z' })
  assert.equal(i.tipo, 'idea')
  assert.equal(i.estado, 'pensada')
  assert.equal(i.dolor, 'Pierde clientes por no contestar')
  assert.equal(normalizarEntrada({ id: 'i2', projectId: 'p1', kind: 'nota', tipo: 'idea', text: 'x', estado: 'si' }).estado, 'si')
  assert.equal(normalizarEntrada({ id: 'i3', projectId: 'p1', kind: 'nota', tipo: 'idea', text: '' }), null)
})

test('una nota común no gana campos de idea y sigue siendo común', () => {
  const n = normalizarEntrada({ id: 'n1', projectId: 'p1', kind: 'nota', text: 'hola', at: '2026-12-01T10:00:00Z' })
  assert.equal(n.tipo, undefined)
  assert.equal(esNotaComun(n), true)
  assert.equal(esNotaComun({ kind: 'nota', tipo: 'idea' }), false)
})

test('marca manual: una por proyecto y oferta, valor inválido cae en "auto", oferta inválida se descarta', () => {
  const p = nuevaPosible({ projectId: 'p1', offer: 'fase2', valor: 'si', motivo: ' ya lo piensa ' })
  assert.equal(p.id, 'posible-p1-fase2')
  const n = normalizarEntrada(p)
  assert.equal(n.valor, 'si')
  assert.equal(n.motivo, 'ya lo piensa')
  assert.equal(normalizarEntrada({ ...p, valor: 'quizás' }).valor, 'auto')
  assert.equal(normalizarEntrada({ ...p, offer: 'otra' }), null)
})

test('próximo paso: uno por proyecto, con fecha válida y responsable; sin texto ni fecha no existe', () => {
  const p = nuevoProximo({ projectId: 'p1', texto: 'Llamar para presentar la propuesta', fecha: '2026-12-10', responsable: 'u1', quien: 'Nacho', by: 'u1' })
  assert.equal(p.id, 'proximo-p1')
  const n = normalizarEntrada(p)
  assert.equal(n.fecha, '2026-12-10')
  assert.equal(n.quien, 'Nacho')
  assert.equal(normalizarEntrada({ ...p, fecha: '10/12/2026' }).fecha, '', 'una fecha mal escrita se descarta')
  assert.equal(normalizarEntrada({ ...p, text: '', fecha: '' }), null)
  const v = vistaFase2([p], 'p1')
  assert.equal(v.proximo.text, 'Llamar para presentar la propuesta')
  assert.equal(v.entradas.length, 0)
})

test('vistaFase2 separa ideas, marcas y próximo paso de las notas comunes y no ensucian el plan ni la IA', () => {
  const items = [
    { id: 'n1', projectId: 'p1', kind: 'nota', text: 'nota común', at: '2026-12-01T10:00:00Z' },
    nuevaIdea({ projectId: 'p1', text: 'Bot', dolor: 'x', now: new Date('2026-12-01T11:00:00Z') }),
    nuevaPosible({ projectId: 'p1', offer: 'marketing', valor: 'si', now: new Date('2026-12-01T12:00:00Z') }),
    nuevoProximo({ projectId: 'p1', texto: 'Llamar', fecha: '2026-12-05', now: new Date('2026-12-01T13:00:00Z') }),
  ]
  const v = vistaFase2(items, 'p1')
  assert.equal(v.entradas.length, 1)
  assert.equal(v.ideas.length, 1)
  assert.equal(v.posibles.marketing.valor, 'si')
  assert.equal(entradasParaPlan(items.map((e) => normalizarEntrada(e))).length, 1)
  const lineas = lineasFase2(items).join('\n')
  assert.ok(lineas.includes('nota común'))
  assert.ok(!lineas.includes('Bot') && !lineas.includes('Llamar'))
})

test('normalizarSugerenciaOferta: acota las listas, junta los beneficios por línea y descarta lo que no sirve', () => {
  const s = normalizarSugerenciaOferta({
    necesita: ' Ahorrar tiempo ', vision: 'Vender más', oferta: 'Bot de ventas',
    beneficios: ['Responde solo', '', 'Agenda llamadas', 3, 'a', 'b', 'c'],
    sugerencias: ['Preguntar la base de clientes', 'Ofrecer garantía', '', 'x', 'y', 'z'],
  })
  assert.equal(s.necesita, 'Ahorrar tiempo')
  assert.equal(s.beneficios.split('\n').length, 5)
  assert.ok(s.beneficios.startsWith('Responde solo\nAgenda llamadas'))
  assert.equal(s.sugerencias.length, 4)
  assert.equal(normalizarSugerenciaOferta({ necesita: '', oferta: '' }), null)
  assert.equal(normalizarSugerenciaOferta(null), null)
  assert.equal(normalizarSugerenciaOferta('texto'), null)
  assert.deepEqual(ESQUEMA_OFERTA_IA.required, ['necesita', 'vision', 'oferta', 'beneficios', 'sugerencias'])
})
