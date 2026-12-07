import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizarEntradaStore } from '../src/lib/fase2.js'
import {
  MARCA_BASE, colorValido, normalizarMarca, marcaDe, notaMarca, notaMarcaParaGuardar, varsMarca, sobre,
  paletaDePixeles, marcaDesdePaleta, fuentesGoogle,
} from '../src/lib/marca.js'
import {
  TIPOS_PIEZA, piezaNueva, normalizarPieza, cambiarSeccion, cambiarItem, agregarSeccion, borrarSeccion,
  moverSeccion, duplicarSeccion, agregarItem, borrarItem, numeroDe, MAX_ITEMS, variantesDe, seccionesDe, seccionNueva,
} from '../src/lib/piezas.js'
import { borradorPresentacion, normalizarPresentacion, pasosPresentacion, agregarHijo, RAIZ, layoutArbol, piezasArbol } from '../src/lib/presentaciones.js'

const AHORA = new Date('2026-12-06T12:00:00Z')

/* ───────── Marca ───────── */

test('colorValido acepta hex cortos y largos y descarta lo demás', () => {
  assert.equal(colorValido('#ABC'), '#aabbcc')
  assert.equal(colorValido('0a63e8'), '#0a63e8')
  assert.equal(colorValido('rojo'), '')
  assert.equal(colorValido('#12345'), '')
})

test('una marca incompleta se completa con la base', () => {
  const m = normalizarMarca({ primario: '#ff0000', fuente: 'inter', radio: 'cualquiera' })
  assert.equal(m.primario, '#ff0000')
  assert.equal(m.fondo, MARCA_BASE.fondo)
  assert.equal(m.fuente, 'inter')
  assert.equal(m.fuenteTitulos, 'inter', 'sin fuente de títulos usa la del texto')
  assert.equal(m.radio, 'suave')
})

test('la nota de marca pasa por el store de project_fase2 sin perder nada', () => {
  const e = normalizarEntradaStore({ id: 'm1', projectId: 'p1', kind: 'nota', tipo: 'marca', ronda: 'fase2', primario: '#112233', fuente: 'poppins', at: AHORA.toISOString() })
  assert.equal(e.tipo, 'marca')
  assert.equal(e.primario, '#112233')
  assert.equal(e.fuente, 'poppins')
  assert.equal(e.ronda, 'fase2')
  assert.equal(e.text, '')
})

test('la marca de una fase manda; si la fase no tiene, se usa la última del proyecto', () => {
  const items = [
    { id: 'a', projectId: 'p1', kind: 'nota', tipo: 'marca', ronda: 'fase2', primario: '#111111', updatedAt: '2026-12-01T00:00:00Z' },
    { id: 'b', projectId: 'p1', kind: 'nota', tipo: 'marca', ronda: 'fase3', primario: '#222222', updatedAt: '2026-12-05T00:00:00Z' },
    { id: 'c', projectId: 'p2', kind: 'nota', tipo: 'marca', ronda: 'fase2', primario: '#333333', updatedAt: '2026-12-06T00:00:00Z' },
    { id: 'd', projectId: 'p1', kind: 'nota', tipo: 'marca', ronda: 'fase2', primario: '#444444', updatedAt: '2026-12-06T00:00:00Z', deletedAt: '2026-12-06T01:00:00Z' },
  ]
  assert.equal(notaMarca(items, 'p1', 'fase2').id, 'a')
  assert.equal(notaMarca(items, 'p1', 'fase3').id, 'b')
  assert.equal(notaMarca(items, 'p1', 'otra').id, 'b', 'la última cargada')
  assert.equal(notaMarca(items, 'p9', 'fase2'), null)
  assert.equal(marcaDe(items, 'p9', 'fase2', { client: 'Evoria' }).nombre, 'Evoria', 'sin marca: base con el nombre del cliente')
})

test('guardar: actualiza la nota de la misma fase o crea una para la fase nueva', () => {
  const actual = { id: 'a', projectId: 'p1', kind: 'nota', tipo: 'marca', ronda: 'fase2', primario: '#111111', at: '2026-12-01T00:00:00.000Z' }
  const misma = notaMarcaParaGuardar({ actual, projectId: 'p1', ronda: 'fase2', marca: { primario: '#999999' }, id: 'nuevo', now: AHORA })
  assert.equal(misma.id, 'a')
  assert.equal(misma.primario, '#999999')
  assert.equal(misma.at, actual.at)
  const otra = notaMarcaParaGuardar({ actual, projectId: 'p1', ronda: 'fase3', marca: { primario: '#999999' }, id: 'nuevo', now: AHORA })
  assert.equal(otra.id, 'nuevo')
  assert.equal(otra.ronda, 'fase3')
  assert.equal(otra.tipo, 'marca')
})

test('variables CSS: el texto de los botones se lee sobre el color principal', () => {
  assert.equal(sobre('#0a63e8'), '#ffffff')
  assert.equal(sobre('#ffe14d'), '#111111')
  const v = varsMarca({ primario: '#ffe14d', fuenteTitulos: 'playfair' })
  assert.equal(v['--m-pri'], '#ffe14d')
  assert.equal(v['--m-pri-txt'], '#111111')
  assert.match(v['--m-fuente-t'], /Playfair/)
  assert.deepEqual(fuentesGoogle({ fuente: 'sistema', fuenteTitulos: 'sistema' }), [])
  assert.equal(fuentesGoogle({ fuente: 'inter', fuenteTitulos: 'lora' }).length, 2)
})

test('paleta del logo: deja de lado lo transparente y el blanco, y el más fuerte queda de principal', () => {
  const px = []
  const pinta = (r, g, b, a, n) => { for (let i = 0; i < n; i++) px.push(r, g, b, a) }
  pinta(255, 255, 255, 255, 500) // fondo blanco
  pinta(0, 0, 0, 0, 500) // transparente
  pinta(200, 30, 60, 255, 120) // rojo de marca
  pinta(250, 200, 80, 255, 60) // amarillo
  const pal = paletaDePixeles(px)
  assert.equal(pal.length, 2)
  assert.equal(pal[0], '#c81e3c')
  const m = marcaDesdePaleta(pal)
  assert.equal(m.primario, '#c81e3c')
  assert.notEqual(m.acento, MARCA_BASE.acento)
})

/* ───────── Piezas ───────── */

test('cada tipo de pieza arranca armada, con el título del cuadro donde corresponde', () => {
  for (const t of TIPOS_PIEZA) {
    const p = piezaNueva(t.key, { titulo: 'Reservas online', detalle: 'Que el cliente reserve solo', nombre: 'Evoria' })
    assert.ok(p && p.secciones.length >= 1, t.key)
    assert.deepEqual(normalizarPieza(p), p, `${t.key} ya viene normalizada`)
  }
  assert.equal(piezaNueva('landing', { titulo: 'Reservas online' }).secciones[0].titulo, 'Reservas online')
  assert.equal(piezaNueva('app', {}).secciones.length, 3, 'la app trae tres pantallas')
  assert.equal(piezaNueva('nada'), null)
})

test('normalizar descarta secciones que no son del tipo y recorta los textos', () => {
  const p = normalizarPieza({ tipo: 'landing', secciones: [{ id: 's1', tipo: 'hero', titulo: 'x'.repeat(500) }, { id: 's2', tipo: 'kpis' }, { id: 's1', tipo: 'cta' }] })
  assert.equal(p.secciones.length, 1)
  assert.equal(p.secciones[0].titulo.length, 140)
  assert.equal(normalizarPieza({ tipo: 'powerpoint' }), null)
  assert.equal(normalizarPieza(null), null)
})

test('editar: cambiar textos, items, agregar, mover, duplicar y borrar secciones', () => {
  let p = piezaNueva('landing', { nombre: 'Evoria' })
  const [a, b] = p.secciones
  p = cambiarSeccion(p, a.id, { titulo: 'Nuevo título', tipo: 'cta', id: 'otro' })
  assert.equal(p.secciones[0].titulo, 'Nuevo título')
  assert.equal(p.secciones[0].tipo, 'hero', 'el tipo y el id no se pisan')
  assert.equal(p.secciones[0].id, a.id)
  p = cambiarItem(p, b.id, b.items[0].id, { valor: '$10' })
  assert.equal(p.secciones[1].items[0].valor, '$10')
  const antes = p.secciones.length
  p = agregarSeccion(p, 'faq', a.id)
  assert.equal(p.secciones.length, antes + 1)
  assert.equal(p.secciones[1].tipo, 'faq', 'va después de la elegida')
  p = moverSeccion(p, p.secciones[1].id, -1)
  assert.equal(p.secciones[0].tipo, 'faq')
  p = moverSeccion(p, p.secciones[0].id, -1)
  assert.equal(p.secciones[0].tipo, 'faq', 'no se sale de la lista')
  p = duplicarSeccion(p, a.id)
  const copias = p.secciones.filter((s) => s.tipo === 'hero')
  assert.equal(copias.length, 2)
  assert.notEqual(copias[0].id, copias[1].id)
  p = borrarSeccion(p, copias[1].id)
  assert.equal(p.secciones.filter((s) => s.tipo === 'hero').length, 1)
  assert.equal(agregarSeccion(p, 'pantalla'), p, 'una pantalla de app no entra en una landing')
})

test('items: se agregan hasta el máximo y se borran', () => {
  let p = piezaNueva('dashboard')
  const s = p.secciones.find((x) => x.tipo === 'grafico')
  for (let i = 0; i < 20; i++) p = agregarItem(p, s.id)
  assert.equal(p.secciones.find((x) => x.id === s.id).items.length, MAX_ITEMS)
  const id = p.secciones.find((x) => x.id === s.id).items[0].id
  p = borrarItem(p, s.id, id)
  assert.equal(p.secciones.find((x) => x.id === s.id).items.length, MAX_ITEMS - 1)
})

test('numeroDe lee lo que se escribe a mano', () => {
  assert.equal(numeroDe('84'), 84)
  assert.equal(numeroDe('$4,2M'), 4.2)
  assert.equal(numeroDe('$13.460'), 13460)
  assert.equal(numeroDe('sin número'), 0)
})

test('landing: cada sección arranca con su primer diseño, se puede cambiar y uno inválido vuelve al primero', () => {
  let p = piezaNueva('landing', { nombre: 'Evoria' })
  const hero = p.secciones.find((s) => s.tipo === 'hero')
  assert.equal(hero.variante, 'centrado')
  assert.equal(hero.etiqueta, 'Evoria')
  p = cambiarSeccion(p, hero.id, { variante: 'foto' })
  assert.equal(p.secciones.find((s) => s.id === hero.id).variante, 'foto')
  p = cambiarSeccion(p, hero.id, { variante: 'poster' })
  assert.equal(p.secciones.find((s) => s.id === hero.id).variante, 'poster', 'la portada tipo póster')
  p = cambiarSeccion(p, hero.id, { variante: 'cualquiera' })
  assert.equal(p.secciones.find((s) => s.id === hero.id).variante, 'centrado')
  // Las piezas sin diseños guardan variante vacía.
  assert.equal(piezaNueva('email').secciones[0].variante, '')
  assert.deepEqual(variantesDe('email', 'parrafo'), [])
})

test('landing: todas las secciones se pueden agregar y arrancan con contenido', () => {
  for (const { key } of seccionesDe('landing')) {
    const s = seccionNueva('landing', key, { nombre: 'Evoria' })
    assert.ok(s, key)
    assert.ok(s.titulo || s.texto || s.items.length, `${key} no arranca vacía`)
  }
  const p = ['numeros', 'logos', 'texto', 'contacto'].reduce((acc, k) => agregarSeccion(acc, k), piezaNueva('landing'))
  assert.deepEqual(p.secciones.slice(-4).map((s) => s.tipo), ['numeros', 'logos', 'texto', 'contacto'])
  // Una landing guardada antes de los diseños (sin variante ni etiqueta) se sigue leyendo.
  const vieja = normalizarPieza({ tipo: 'landing', secciones: [{ id: 'h', tipo: 'hero', titulo: 'Hola' }] })
  assert.equal(vieja.secciones[0].variante, 'centrado')
  assert.equal(vieja.secciones[0].etiqueta, '')
})

/* ───────── En la presentación ───────── */

test('un cuadro con pieza la guarda y suma un paso para mostrarla en vivo', () => {
  let b = borradorPresentacion({ project: { id: 'p1', name: 'App', client: 'Evoria' }, now: AHORA })
  const sinPieza = pasosPresentacion(b).length
  b = normalizarPresentacion({ ...b, ...agregarHijo(b, RAIZ, { id: 'n1', titulo: 'Landing nueva', pieza: piezaNueva('landing', { titulo: 'Landing nueva' }) }) })
  const n1 = b.nodos.find((n) => n.id === 'n1')
  assert.equal(n1.pieza.tipo, 'landing')
  const pasos = pasosPresentacion(b)
  assert.equal(pasos.length, sinPieza + 2, 'el cuadro y su pieza')
  const k = pasos.findIndex((x) => x.tipo === 'pieza')
  assert.equal(pasos[k].nodo, 'n1')
  assert.equal(pasos[k - 1].tipo, 'nodo')
  // Una pieza rota no rompe la presentación.
  const rota = normalizarPresentacion({ ...b, nodos: b.nodos.map((n) => (n.id === 'n1' ? { ...n, pieza: { tipo: 'cualquiera' } } : n)) })
  assert.equal(rota.nodos.find((n) => n.id === 'n1').pieza, null)
})

test('las pantallas de la app tienen diseños (lista, métricas, gráfico, personas, videos)', () => {
  assert.deepEqual(variantesDe('app', 'pantalla').map((v) => v.key), ['lista', 'metricas', 'grafico', 'personas', 'videos'])
})

test('la pieza de un cuadro es un cuadro propio en el lienzo, que se puede mover', () => {
  const b = normalizarPresentacion({ ...borradorPresentacion({ project: { id: 'p1', name: 'App', client: 'Evoria' }, now: AHORA }), nodos: [
    { id: RAIZ, padre: null, titulo: 'Objetivo', x: 0, y: 0 },
    { id: 'n1', padre: RAIZ, titulo: 'Landing', x: 600, y: 0, pieza: piezaNueva('landing') },
    { id: 'n2', padre: RAIZ, titulo: 'Otro', x: -600, y: 0 },
  ] })
  const sats = piezasArbol(layoutArbol(b))
  assert.equal(sats.length, 1)
  assert.equal(sats[0].id, 'pz-n1')
  assert.ok(sats[0].x > 600, 'va hacia afuera del árbol')
  const movida = normalizarPresentacion({ ...b, nodos: b.nodos.map((n) => (n.id === 'n1' ? { ...n, px: 10, py: 20 } : n)) })
  assert.deepEqual([piezasArbol(layoutArbol(movida))[0].x, piezasArbol(layoutArbol(movida))[0].y], [10, 20])
  const paso = pasosPresentacion(b).find((x) => x.tipo === 'pieza')
  assert.deepEqual(paso.foco, ['n1', 'pz-n1'])
})

test('las piezas no se pisan con otros cuadros ni entre ellas', () => {
  const pz = piezaNueva('landing')
  const b = normalizarPresentacion({ ...borradorPresentacion({ project: { id: 'p1', name: 'App', client: 'Evoria' }, now: AHORA }), nodos: [
    { id: RAIZ, padre: null, titulo: 'Objetivo', x: 0, y: 0, pieza: pz },
    { id: 'n1', padre: RAIZ, titulo: 'A', x: 500, y: 0, pieza: pz },
    { id: 'n2', padre: RAIZ, titulo: 'B', x: 880, y: 0, pieza: pz },
    { id: 'n3', padre: RAIZ, titulo: 'C', x: 500, y: 300, pieza: pz },
  ] })
  const lay = layoutArbol(b)
  const cajas = [...lay, ...piezasArbol(lay)]
  for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
    const [a, c] = [cajas[i], cajas[j]]
    const pisa = a.x < c.x + c.w && a.x + a.w > c.x && a.y < c.y + c.h && a.y + a.h > c.y
    assert.ok(!pisa, `${a.id} pisa a ${c.id}`)
  }
})

test('ordenarArbol: mapa mental sin superposiciones, ramas a los dos lados y la pieza como subrama', async () => {
  const { ordenarArbol } = await import('../src/lib/presentaciones.js')
  const pz = piezaNueva('landing')
  const nodos = [{ id: RAIZ, padre: null, titulo: 'Objetivo', x: 0, y: 0, pieza: pz }]
  for (let i = 1; i <= 4; i++) {
    nodos.push({ id: `r${i}`, padre: RAIZ, titulo: `Rama ${i}`, x: 0, y: 0, pieza: i % 2 ? pz : null })
    for (let j = 1; j <= 3; j++) nodos.push({ id: `r${i}s${j}`, padre: `r${i}`, titulo: `Sub ${j}`, x: 0, y: 0 })
  }
  const b = normalizarPresentacion({ ...borradorPresentacion({ project: { id: 'p1', name: 'App', client: 'Evoria' }, now: AHORA }), nodos })
  const o = normalizarPresentacion({ ...b, ...ordenarArbol(b) })
  const lay = layoutArbol(o)
  const cajas = [...lay, ...piezasArbol(lay)]
  for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
    const [a, c] = [cajas[i], cajas[j]]
    assert.ok(!(a.x < c.x + c.w && a.x + a.w > c.x && a.y < c.y + c.h && a.y + a.h > c.y), `${a.id} pisa a ${c.id}`)
  }
  const ramas = lay.filter((n) => n.nivel === 1)
  assert.ok(ramas.some((n) => n.cx > 0) && ramas.some((n) => n.cx < 0), 'ramas a los dos lados')
  // Las subramas quedan más afuera que su rama, del mismo lado.
  for (const s of lay.filter((n) => n.nivel === 2)) {
    const r = lay.find((n) => n.id === s.padre)
    assert.ok(Math.sign(s.cx) === Math.sign(r.cx) && Math.abs(s.cx) > Math.abs(r.cx))
  }
})
