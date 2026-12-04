import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nuevoSeguimiento, nuevoProximo, nuevaPosible, nuevaOportunidad, normalizarEntrada, vistaFase2, esNotaComun, entradasParaPlan } from '../src/lib/fase2.js'
import { tableroFase2, columnasPorFase, totalesOportunidad, repasoDelDia, repartoComercial, estadoComercial, destinoPosible, ultimoContacto, tableroACsv, COLUMNAS_CSV, DIAS_REPASO } from '../src/lib/fase2Tablero.js'

const AHORA = new Date('2026-12-03T12:00:00')
const proy = (id, stage, extra = {}) => ({ id, name: `P-${id}`, clientId: 'c1', stage, ...extra })
const clientes = [{ id: 'c1', name: 'Ana', company: 'Acme' }]
const armar = (proyectos, entradas = [], grupos = {}) => tableroFase2({ proyectos, clientes, entradas, grupos, progresoDe: () => 40, ahora: AHORA })
const seg = (projectId, campos) => nuevoSeguimiento({ projectId, ...campos, now: AHORA })

test('el seguimiento se guarda sin text: no es nota común ni viaja a la IA', () => {
  const e = normalizarEntrada(seg('a', { estado: 'propuesta', hablado: 'Le mandé la propuesta', contactoAt: '2026-12-01' }))
  assert.equal(e.tipo, 'seguimiento')
  assert.equal(e.text, '')
  assert.equal(e.hablado, 'Le mandé la propuesta')
  assert.equal(e.contactoAt, '2026-12-01')
  assert.equal(normalizarEntrada(seg('a', { contactoAt: 'ayer' })).contactoAt, '')
  assert.equal(esNotaComun(e), false)
  assert.equal(entradasParaPlan([e]).length, 0)
  assert.equal(vistaFase2([e], 'a').seguimiento.estado, 'propuesta')
})

test('el motivo sólo queda si el estado es perdido, y tiene que ser de la lista', () => {
  assert.equal(normalizarEntrada(seg('a', { estado: 'perdido', motivo: 'precio', motivoTexto: 'Pedía la mitad' })).motivo, 'precio')
  assert.equal(normalizarEntrada(seg('a', { estado: 'perdido', motivo: 'inventado' })).motivo, '')
  const e = normalizarEntrada(seg('a', { estado: 'seguimiento', motivo: 'precio', motivoTexto: 'x' }))
  assert.equal(e.motivo, '')
  assert.equal(e.motivoTexto, '')
  assert.equal(normalizarEntrada(seg('a', { estado: 'cualquiera' })).estado, '')
})

test('sin marca manual el estado sale de lo que la app ya sabe', () => {
  assert.deepEqual(estadoComercial({ etapa: 'sin_hablar', stage: 'desarrollo' }), { key: 'sin_hablar', manual: false })
  assert.equal(estadoComercial({ etapa: 'plan_armado', stage: 'free' }).key, 'seguimiento')
  assert.equal(estadoComercial({ etapa: 'presentada', stage: 'free' }).key, 'propuesta')
  assert.equal(estadoComercial({ etapa: 'cerrada', stage: 'fase2' }).key, 'ganado')
  assert.equal(estadoComercial({ etapa: 'sin_hablar', stage: 'pausado' }).key, 'pausa')
  assert.equal(estadoComercial({ etapa: 'sin_hablar', stage: 'cancelado' }).key, 'perdido')
  assert.deepEqual(estadoComercial({ etapa: 'sin_hablar', stage: 'pausado', seguimiento: { estado: 'propuesta' } }), { key: 'propuesta', manual: true })
})

test('último contacto: gana lo más reciente y el texto es lo que anotó la persona', () => {
  const c = ultimoContacto({
    seguimiento: { contactoAt: '2026-11-20', hablado: 'Quiere el bot' }, grupo: { at: '2026-12-01T15:00:00Z' },
    ultimaCall: { at: '2026-11-25T10:00:00Z' }, ahora: AHORA,
  })
  assert.equal(c.fuente, 'whatsapp')
  assert.equal(c.dias, 2)
  assert.equal(c.texto, 'Quiere el bot')
  assert.deepEqual(ultimoContacto({ ahora: AHORA }), { at: null, dias: null, fuente: null, texto: '' })
})

test('todos los proyectos de clientes entran al tablero aunque nadie los haya sumado, y caen en sin asignar', () => {
  const { filas } = armar([proy('a', 'desarrollo'), proy('b', 'free'), proy('i', 'plan', { kind: 'interno' })])
  assert.equal(filas.length, 2)
  assert.ok(filas.every((f) => f.asignadas.length === 0 && f.comercial === 'sin_hablar'))
})

test('se marca para repasar el abierto con el paso vencido o sin contacto hace mucho', () => {
  const viejo = new Date(AHORA.getTime() - (DIAS_REPASO + 3) * 86400000).toISOString()
  const { filas } = armar(
    [proy('a', 'free'), proy('b', 'free'), proy('c', 'free'), proy('d', 'pausado')],
    [
      nuevoProximo({ projectId: 'b', texto: 'Llamar', fecha: '2026-12-10', now: AHORA }),
      nuevoProximo({ projectId: 'c', texto: 'Llamar', fecha: '2026-11-30', now: AHORA }),
    ],
    { a: { at: AHORA.toISOString() }, b: { at: viejo }, c: { at: AHORA.toISOString() } },
  )
  const de = (id) => filas.find((f) => f.id === id).atencion
  assert.deepEqual(de('a'), [])
  assert.deepEqual(de('b'), ['sin_contacto'])
  assert.deepEqual(de('c'), ['vencido'])
  assert.deepEqual(de('d'), [])
})

test('perdido guarda el motivo y deja de contar como algo para vender', () => {
  const { filas } = armar([proy('a', 'free')], [seg('a', { estado: 'perdido', motivo: 'precio', motivoTexto: 'Pedía la mitad' })])
  assert.equal(filas[0].comercial, 'perdido')
  assert.deepEqual(filas[0].perdida, { motivo: 'precio', label: 'Le pareció caro', texto: 'Pedía la mitad', mejora: '', at: AHORA.toISOString() })
  assert.deepEqual(filas[0].paraVender, [])
  assert.deepEqual(filas[0].atencion, [])
  const csv = tableroACsv(filas)
  assert.equal(csv.split('\r\n')[1].split('","').length, COLUMNAS_CSV.length)
  assert.match(csv, /Perdido/)
  assert.match(csv, /Le pareció caro: Pedía la mitad/)
})

test('repaso del día: primero el paso vencido, después más días sin contacto, después más plata; los cerrados al final', () => {
  const hace = (d) => new Date(AHORA.getTime() - d * 86400000).toISOString()
  const prox = (id) => nuevoProximo({ projectId: id, texto: 'Llamar', fecha: '2026-12-20', now: AHORA })
  const plata = (id, monto) => [nuevaPosible({ projectId: id, offer: 'fase2', now: AHORA }), nuevaOportunidad({ projectId: id, offer: 'fase2', monto, now: AHORA })]
  const { filas } = armar(
    [proy('a', 'free'), proy('b', 'free'), proy('c', 'free'), proy('d', 'free'), proy('e', 'free'), proy('z', 'cancelado')],
    [prox('a'), prox('b'), prox('d'), prox('e'), ...plata('d', 1000), ...plata('e', 5000)],
    { a: { at: hace(2) }, b: { at: hace(9) }, c: { at: hace(1) }, d: { at: hace(4) }, e: { at: hace(4) } },
  )
  assert.deepEqual(repasoDelDia(filas).map((f) => f.id), ['b', 'e', 'd', 'a', 'c', 'z'])
  const r = repartoComercial(filas)
  assert.equal(r.total, 6)
  assert.equal(r.abiertaUsd, 6000)
  assert.equal(r.porEstado.find((e) => e.key === 'perdido').n, 1)
  assert.equal(r.porEstado.reduce((n, e) => n + e.n, 0), 6)
  assert.equal(r.paraVender, 5)
  assert.equal(r.paraRepasar, 0)
})

test('la plata abierta de un cliente perdido pasa a perdida sin tocar la propuesta', () => {
  const base = [nuevaPosible({ projectId: 'a', offer: 'fase2', now: AHORA }), nuevaOportunidad({ projectId: 'a', offer: 'fase2', monto: 3000, now: AHORA })]
  const abierto = armar([proy('a', 'free')], base).filas
  const perdido = armar([proy('a', 'free')], [...base, seg('a', { estado: 'perdido', motivo: 'momento' })]).filas
  assert.equal(totalesOportunidad(abierto).abierta, 3000)
  assert.equal(totalesOportunidad(perdido).abierta, 0)
  assert.equal(totalesOportunidad(perdido).perdida, 3000)
  assert.equal(perdido[0].abiertaUsd, 0)
  assert.equal(perdido[0].oportunidades.fase2.estado, 'abierta')
})

test('el posible destino sólo queda si es una de las fases, y el motivo se recorta', () => {
  const e = normalizarEntrada(seg('a', { destino: 'marketing', destinoMotivo: 'Pidió ayuda con anuncios' }))
  assert.equal(e.destino, 'marketing')
  assert.equal(e.destinoMotivo, 'Pidió ayuda con anuncios')
  assert.equal(normalizarEntrada(seg('a', { destino: 'inventado' })).destino, '')
  assert.equal(normalizarEntrada(seg('a', { destinoMotivo: 'x'.repeat(500) })).destinoMotivo.length <= 160, true)
  assert.equal(vistaFase2([e], 'a').seguimiento.destino, 'marketing')
})

test('destinoPosible: lo elegido manda y la app sólo sugiere, sin cambiar nada', () => {
  assert.deepEqual(destinoPosible({ seguimiento: { destino: 'fase3', destinoMotivo: 'Espera el cierre' }, sugeridas: ['fase2'] }),
    { key: 'fase3', motivo: 'Espera el cierre', manual: true, sugerido: '' })
  assert.deepEqual(destinoPosible({ seguimiento: null, sugeridas: ['fase2', 'marketing'] }), { key: '', motivo: '', manual: false, sugerido: 'fase2' })
  assert.deepEqual(destinoPosible({}), { key: '', motivo: '', manual: false, sugerido: '' })
})

test('en el tablero cada fila trae su posible destino y un proyecto sin elegir sigue en Sin asignar', () => {
  const filas = armar([proy('a', 'desarrollo'), proy('b', 'desarrollo')], [seg('a', { destino: 'mantenimiento', destinoMotivo: 'Ya terminó' })]).filas
  const a = filas.find((f) => f.id === 'a')
  const b = filas.find((f) => f.id === 'b')
  assert.equal(a.destino.key, 'mantenimiento')
  assert.equal(a.destino.manual, true)
  assert.equal(b.destino.key, '')
  assert.deepEqual(a.asignadas, [])
})

test('qué se podría haber mejorado: sólo se guarda si está perdido y aparece en el CSV', () => {
  assert.equal(normalizarEntrada(seg('a', { estado: 'perdido', motivo: 'precio', mejora: 'Mandar la propuesta antes' })).mejora, 'Mandar la propuesta antes')
  assert.equal(normalizarEntrada(seg('a', { estado: 'seguimiento', mejora: 'x' })).mejora, '')
  const { filas } = armar([proy('a', 'free')], [seg('a', { estado: 'perdido', motivo: 'precio', mejora: 'Mandar la propuesta antes' })])
  assert.equal(filas[0].perdida.mejora, 'Mandar la propuesta antes')
  assert.match(tableroACsv(filas), /Mejorar: Mandar la propuesta antes/)
})

test('los perdidos salen de Sin asignar y de las fases y van a su propia lista', () => {
  const ofertas = [nuevaPosible({ projectId: 'b', offer: 'fase2', valor: 'si', now: AHORA })]
  const { filas } = armar([proy('a', 'free'), proy('b', 'free'), proy('c', 'free')], [seg('a', { estado: 'perdido', motivo: 'precio' }), seg('b', { estado: 'perdido', motivo: 'momento' }), ...ofertas])
  const cols = columnasPorFase(filas)
  assert.deepEqual(cols.perdidos.map((f) => f.id).sort(), ['a', 'b'])
  assert.deepEqual(cols.sinAsignar.map((f) => f.id), ['c'])
  assert.equal(cols.fase2.length, 0)
  assert.equal(columnasPorFase(filas, { mes: '2027-05' }).perdidos.length, 0)
})
