import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nuevaOportunidad, nuevaPosible, normalizarEntrada, normalizarCuotas, cuotasDe, vistaFase2 } from '../src/lib/fase2.js'
import { tableroFase2, totalesOportunidad, columnasPorFase, mesesDisponibles, tableroACsv } from '../src/lib/fase2Tablero.js'

const AHORA = new Date('2026-12-03T12:00:00')
const proy = (id) => ({ id, name: `P-${id}`, clientId: 'c1', stage: 'desarrollo' })
const clientes = [{ id: 'c1', name: 'Ana', company: 'Acme' }]
const cuotas = [{ monto: 4000, fecha: '2026-12-12' }, { monto: 4000, fecha: '2027-01-12' }]
const armar = (entradas) => tableroFase2({ proyectos: [proy('a')], clientes, entradas, grupos: {}, progresoDe: () => 40, ahora: AHORA }).filas
const conPago = (extra = {}) => [
  nuevaPosible({ projectId: 'a', offer: 'fase2', valor: 'si', now: AHORA }),
  nuevaOportunidad({ projectId: 'a', offer: 'fase2', now: AHORA, ...extra }),
]

test('con 2 o más cuotas, el total es la suma y el mes el de la primera; ordenadas por fecha', () => {
  const r = normalizarCuotas([{ monto: 4000, fecha: '2027-01-12' }, { monto: '4000', fecha: '2026-12-12' }])
  assert.deepEqual(r.cuotas, cuotas)
  assert.equal(r.monto, 8000)
  assert.equal(r.mes, '2026-12')
  const e = normalizarEntrada(nuevaOportunidad({ projectId: 'a', offer: 'fase2', monto: 1, mes: '2026-01', cuotas, now: AHORA }))
  assert.equal(e.monto, 8000)
  assert.equal(e.mes, '2026-12')
})

test('un pago sin día o datos rotos no guardan cuotas: manda monto y mes; un pago con día sí', () => {
  assert.deepEqual(normalizarCuotas([{ monto: 500, fecha: '' }]).cuotas, [])
  assert.deepEqual(normalizarCuotas([{ monto: 500, fecha: '2026-12-01' }]).cuotas, [{ monto: 500, fecha: '2026-12-01' }])
  assert.deepEqual(normalizarCuotas([{ monto: 0, fecha: '2026-12-01' }, { monto: -3, fecha: '2026-12-02' }]).cuotas, [])
  assert.deepEqual(normalizarCuotas('nada').cuotas, [])
  const e = normalizarEntrada(nuevaOportunidad({ projectId: 'a', offer: 'fase2', monto: 3000, mes: '2026-12', now: AHORA }))
  assert.deepEqual(e.cuotas, [])
  assert.equal(e.monto, 3000)
  assert.deepEqual(cuotasDe(e), [{ monto: 3000, fecha: '', mes: '2026-12' }])
})

test('una fecha inválida se descarta pero la cuota cuenta', () => {
  const r = normalizarCuotas([{ monto: 100, fecha: '2026-13-40' }, { monto: 200, fecha: '2026-12-05' }])
  assert.equal(r.monto, 300)
  assert.equal(r.cuotas.length, 2)
})

test('cada cuota cuenta en su mes: diciembre 4.000, enero 4.000, todos 8.000', () => {
  const filas = armar(conPago({ monto: 8000, mes: '2026-12', cuotas }))
  assert.equal(totalesOportunidad(filas, { mes: '2026-12' }).abierta, 4000)
  assert.equal(totalesOportunidad(filas, { mes: '2027-01' }).abierta, 4000)
  assert.equal(totalesOportunidad(filas, { mes: '2026-11' }).abierta, 0)
  assert.equal(totalesOportunidad(filas).abierta, 8000)
  assert.equal(totalesOportunidad(filas, { mes: '2027-01' }).propuestas, 1)
})

test('sin cuotas todo sigue como antes: el precio entero en el mes de la propuesta', () => {
  const filas = armar(conPago({ monto: 8000, mes: '2026-12' }))
  assert.equal(totalesOportunidad(filas, { mes: '2026-12' }).abierta, 8000)
  assert.equal(totalesOportunidad(filas, { mes: '2027-01' }).abierta, 0)
  assert.equal(totalesOportunidad(armar(conPago({ monto: 500 })), { mes: 'sin' }).abierta, 500)
})

test('el proyecto aparece en la columna de la fase en cada mes que cobra, y el filtro ofrece esos meses', () => {
  const filas = armar(conPago({ monto: 8000, mes: '2026-12', cuotas }))
  assert.equal(columnasPorFase(filas, { mes: '2026-12' }).fase2.length, 1)
  assert.equal(columnasPorFase(filas, { mes: '2027-01' }).fase2.length, 1)
  assert.equal(columnasPorFase(filas, { mes: '2027-02' }).fase2.length, 0)
  assert.ok(mesesDisponibles(filas, AHORA).includes('2027-01'))
})

test('un cliente perdido pasa sus cuotas abiertas a perdidas, mes por mes', () => {
  const seg = normalizarEntrada({ id: 'seguimiento-a', projectId: 'a', kind: 'nota', tipo: 'seguimiento', estado: 'perdido', at: AHORA.toISOString(), updatedAt: AHORA.toISOString() })
  const filas = armar([...conPago({ monto: 8000, mes: '2026-12', cuotas }), seg])
  const t = totalesOportunidad(filas, { mes: '2027-01' })
  assert.equal(t.perdida, 4000)
  assert.equal(t.abierta, 0)
})

test('el CSV muestra las cuotas', () => {
  const csv = tableroACsv(armar(conPago({ monto: 8000, mes: '2026-12', cuotas })))
  assert.match(csv, /en 2 cuotas/)
  assert.equal(vistaFase2(conPago({ cuotas, monto: 8000, mes: '2026-12' }), 'a').oportunidades.fase2.cuotas.length, 2)
})

test('un pago único con día cuenta en el mes de ese día', () => {
  const filas = armar(conPago({ monto: 3000, mes: '2026-11', cuotas: [{ monto: 3000, fecha: '2027-02-20' }] }))
  assert.equal(totalesOportunidad(filas, { mes: '2027-02' }).abierta, 3000)
  assert.equal(totalesOportunidad(filas, { mes: '2026-11' }).abierta, 0)
  assert.equal(filas[0].oportunidades.fase2.mes, '2027-02')
})
