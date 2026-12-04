import React, { useMemo, useRef, useState } from 'react'
import { I2 } from '../ui/icons2.jsx'
import { nuevaSemilla, nuevaOferta, reunionesYSemillas, sumarALaOferta, marcarBorrada, idOfertaRonda } from '../lib/fase2.js'
import { FASES } from '../lib/fase2Tablero.js'

/*
 * Reuniones y semillas (pedido de Nacho): una línea por reunión que se abre para ver lo que se plantó en ella
 * (lo que propone la IA al analizar la llamada, más lo que se suma a mano) y marcar si gustó o no gustó.
 */

export const CSS_SEMILLAS = `
.sm-box{display:grid;gap:8px;margin-top:16px;padding-top:16px;border-top:1px solid var(--border)}
.sm-top{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}
.sm-top>b{font-size:13.5px}
.sm-top>span{font-size:12px;color:var(--text-dim)}
.sm-det{border-radius:12px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.sm-det>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;font-size:13.5px;border-radius:12px}
.sm-det>summary::-webkit-details-marker{display:none}
.sm-det>summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.sm-det>summary .sm-t{display:flex;align-items:center;gap:9px;min-width:0}
.sm-det>summary .sm-t svg{flex:none;color:var(--text-dim);transition:transform .2s var(--e)}
.sm-det[open]>summary .sm-t svg{transform:rotate(90deg)}
.sm-det>summary .sm-t span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-det>summary .sm-n{flex:none;font-size:12px;color:var(--text-dim)}
.sm-det>summary .sm-n b{color:var(--green);font-weight:650}
.sm-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;align-items:center;padding:10px 14px;border-top:1px solid var(--border);font-size:13px}
.sm-row p{margin:0;line-height:1.45}
.sm-row small{display:block;margin-top:2px;font-size:11.5px;color:var(--text-faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-rx{display:inline-flex;gap:5px}
.sm-rx button{height:28px;padding:0 10px;border:0;border-radius:8px;cursor:pointer;font-size:12px;font-weight:650;color:var(--text-dim);background:var(--card);box-shadow:inset 0 0 0 1px var(--border);transition:color .2s var(--e),background .2s var(--e),transform .16s var(--e)}
.sm-rx button:hover:not(:disabled){color:var(--text)}
.sm-rx button:active:not(:disabled){transform:scale(.96)}
.sm-rx button:disabled{cursor:default;opacity:.6}
.sm-rx button.g[aria-pressed="true"]{color:var(--text);background:color-mix(in srgb,var(--green) 16%,var(--card));box-shadow:inset 0 0 0 1.5px var(--green)}
.sm-rx button.n[aria-pressed="true"]{color:var(--text);background:color-mix(in srgb,var(--red) 14%,var(--card));box-shadow:inset 0 0 0 1.5px var(--red)}
.sm-vacio{margin:0;font-size:12.5px;line-height:1.5;color:var(--text-faint)}
.sm-add{display:grid;grid-template-columns:minmax(0,1fr) minmax(120px,190px) auto;gap:8px;align-items:center}
.sm-res{display:grid;gap:8px;padding:12px 14px;border-radius:12px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.sm-res>div{display:grid;grid-template-columns:92px minmax(0,1fr);gap:8px;align-items:baseline;font-size:13px}
.sm-res dt,.sm-res>div>span:first-child{font-size:11.5px;font-weight:650;letter-spacing:.02em;color:var(--text-dim)}
.sm-pills{display:flex;flex-wrap:wrap;gap:5px}
.sm-pill{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:3px 9px;border-radius:999px;font-size:12px;line-height:1.35;background:var(--card);box-shadow:inset 0 0 0 1px var(--border)}
.sm-pill.g{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--green) 55%,var(--border))}
.sm-pill.n{color:var(--text-dim);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--red) 40%,var(--border))}
.sm-pill span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-hint{font-size:12px;color:var(--text-faint)}
.sm-llevar{height:26px;padding:0 10px;border:0;border-radius:8px;cursor:pointer;font-size:12px;font-weight:650;color:var(--accent);background:transparent;box-shadow:inset 0 0 0 1px var(--border)}
.sm-llevar:hover{background:var(--card)}
.sm-ya{font-size:12px;color:var(--green)}
.sm-msg{display:flex;align-items:center;gap:10px;font-size:12.5px;color:var(--text-dim)}
.sm-msg button{border:0;background:none;padding:0;cursor:pointer;font-size:12.5px;font-weight:650;color:var(--accent);text-decoration:underline}
.sm-borrar{border:0;background:none;padding:0;cursor:pointer;font-size:11.5px;color:var(--text-faint);text-decoration:underline}
.sm-in{display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.sm-act{display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.f2-row.liked,.f2-row.noliked{padding-left:10px;padding-right:10px}
.f2-row.liked{background:color-mix(in srgb,var(--green) 11%,transparent);box-shadow:inset 3px 0 0 var(--green);border-radius:10px}
.f2-row.liked .t{font-weight:650}
.f2-row.noliked{opacity:.5}
.f2-sm{display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.f2-sm-add{display:flex;gap:8px;margin-top:6px}
.f2-sm-add .input{flex:1;min-width:0}
@media (max-width:640px){.sm-res>div{grid-template-columns:1fr;gap:3px}.sm-act{align-items:flex-start}.sm-add{grid-template-columns:1fr}.sm-row{grid-template-columns:1fr}}
`

const MAX_PILLS = 4
function Pills({ lista, clase, vacio }) {
  if (!lista.length) return <span className="sm-hint">{vacio}</span>
  const ver = lista.slice(0, MAX_PILLS)
  return (
    <span className="sm-pills">
      {ver.map((x) => <span key={x.id} className={`sm-pill ${clase}`} title={x.texto}>{x.llevadaAt ? <b aria-hidden="true">✓</b> : null}<span>{x.texto}</span></span>)}
      {lista.length > MAX_PILLS ? <span className="sm-hint">+{lista.length - MAX_PILLS} más</span> : null}
    </span>
  )
}

function Resumen({ f, v }) {
  const asignadas = f ? FASES.filter((x) => (f.asignadas || []).includes(x.key)).map((x) => x.corta) : []
  const d = f && f.destino
  const nombre = (k) => (FASES.find((x) => x.key === k) || {}).corta || k
  const entra = asignadas.length ? asignadas.join(' + ')
    : d && d.key ? `Posible ${nombre(d.key)}`
    : d && d.sugerido ? `Sugerido: ${nombre(d.sugerido)}`
    : 'Sin definir'
  return (
    <div className="sm-res" role="group" aria-label="Resumen de lo que se ofrece">
      <div><span>Entra en</span><b>{entra}</b></div>
      <div><span>Se ofrece</span><Pills lista={v.gustaron} clase="g" vacio="Nada todavía: marcá Gustó en las semillas" /></div>
      <div><span>No se ofrece</span><Pills lista={v.noGustaron} clase="n" vacio="Nada descartado" /></div>
      <span className="sm-hint">Sale de las reacciones de abajo: si cambiás una, esto se actualiza.</span>
    </div>
  )
}

// Las ideas viejas ("Ideas para ofrecerle") se leen como semillas: sí = Gustó, no = No gustó, el resto sin reacción.
const RX_IDEA = { si: 'gusto', no: 'no_gusto' }
const ideaComoSemilla = (i) => ({ id: i.id, texto: i.text, cita: i.reaccion || '', reaccion: RX_IDEA[i.estado] || '', llevadaAt: '', esIdea: true, dolor: i.dolor || '' })

/** Botones Gustó / No gustó y Llevar a mi oferta de una semilla (se usa en la ficha y dentro de cada call). */
export function AccionesSemilla({ s, puede, onReaccion, onLlevar, clase = 'sm-act' }) {
  return (
    <div className={clase}>
      <div className="sm-rx" role="group" aria-label={`Qué pasó con: ${s.texto}`}>
        <button type="button" className="g" aria-pressed={s.reaccion === 'gusto'} disabled={!puede} onClick={() => onReaccion(s, 'gusto')}>Gustó</button>
        <button type="button" className="n" aria-pressed={s.reaccion === 'no_gusto'} disabled={!puede} onClick={() => onReaccion(s, 'no_gusto')}>No gustó</button>
      </div>
      {s.reaccion === 'gusto' && !s.esIdea && (s.llevadaAt
        ? <span className="sm-ya">✓ Ya está en tu oferta</span>
        : puede ? <button type="button" className="sm-llevar" onClick={() => onLlevar(s)}>Llevar a mi oferta</button> : null)}
    </div>
  )
}

/** Aviso "Sumada a tu oferta · Deshacer" (o el motivo si no entró). */
export function AvisoOferta({ aviso, onDeshacer }) {
  if (!aviso) return null
  return (
    <div className="sm-msg" role="status">
      <span>{aviso.id ? 'Sumada a tu oferta.' : aviso.msg}</span>
      {aviso.id ? <button type="button" onClick={onDeshacer}>Deshacer</button> : null}
    </div>
  )
}

/**
 * Todo lo que se puede hacer con las semillas de un proyecto: reaccionar (Gustó / No gustó), llevar una a la oferta
 * (con Deshacer) y sumar una a mano. Lo comparten la ficha (resumen) y cada call analizada.
 */
export function useSemillas({ items, projectId, puede, store, myId, ideas = [], ronda = 'fase2' }) {
  const base = useMemo(() => reunionesYSemillas(items, projectId, ronda), [items, projectId, ronda])
  const otrasIdeas = useMemo(() => ideas.map(ideaComoSemilla), [ideas])
  const v = useMemo(() => ({
    ...base,
    gustaron: [...base.gustaron, ...otrasIdeas.filter((x) => x.reaccion === 'gusto')],
    noGustaron: [...base.noGustaron, ...otrasIdeas.filter((x) => x.reaccion === 'no_gusto')],
  }), [base, otrasIdeas])
  const [aviso, setAviso] = useState(null)
  const timer = useRef(null)
  const idOferta = idOfertaRonda(projectId, ronda)

  const reaccionar = (s, reaccion, callId = '') => {
    if (!puede || !store) return
    const nueva = s.reaccion === reaccion ? '' : reaccion
    if (s.esIdea) {
      const estado = nueva === 'gusto' ? 'si' : nueva === 'no_gusto' ? 'no' : 'pensada'
      store.patch(s.id, (x) => ({ ...x, estado, updatedAt: new Date().toISOString() }))
      return
    }
    if ((store.items || []).some((x) => x.id === s.id)) {
      store.patch(s.id, (x) => ({ ...x, kind: 'nota', tipo: 'semilla', reaccion: nueva, updatedAt: new Date().toISOString(), by: myId || null }))
    } else store.create(nuevaSemilla({ projectId, callId, texto: s.texto, origen: 'ia', reaccion: nueva, by: myId || null }))
  }
  const llevar = (s) => {
    if (!puede || !store || s.llevadaAt) return
    const ahora = new Date().toISOString()
    const actual = (store.items || []).find((x) => x.id === idOferta)
    const antes = actual ? (actual.oferta || '') : ''
    const nuevo = sumarALaOferta(antes, s.texto)
    if (nuevo === antes) { setAviso({ msg: 'No entra: la oferta ya tiene esa línea o llegó al tope de largo.' }); clearTimeout(timer.current); timer.current = setTimeout(() => setAviso(null), 5000); return }
    if (actual) store.patch(idOferta, (x) => ({ ...x, kind: 'nota', tipo: 'oferta', projectId, ronda, text: '', oferta: nuevo, updatedAt: ahora, by: myId || null }))
    else store.create(nuevaOferta({ projectId, ronda, campos: { oferta: nuevo }, by: myId || null }))
    if ((store.items || []).some((x) => x.id === s.id)) {
      store.patch(s.id, (x) => ({ ...x, kind: 'nota', tipo: 'semilla', llevadaAt: ahora, updatedAt: ahora, by: myId || null }))
    } else {
      const ref = base.reuniones.find((r) => r.semillas.some((q) => q.id === s.id))
      store.create(nuevaSemilla({ projectId, callId: ref ? ref.callId : '', texto: s.texto, origen: 'ia', reaccion: 'gusto', llevadaAt: ahora, by: myId || null }))
    }
    setAviso({ id: s.id, texto: s.texto, antes, existia: !!actual })
    clearTimeout(timer.current); timer.current = setTimeout(() => setAviso(null), 7000)
  }
  const deshacer = () => {
    if (!aviso || !aviso.id) return
    const a = aviso
    store.patch(idOferta, (x) => ({ ...x, oferta: a.antes, updatedAt: new Date().toISOString(), by: myId || null }))
    store.patch(a.id, (x) => ({ ...x, llevadaAt: '', updatedAt: new Date().toISOString(), by: myId || null }))
    clearTimeout(timer.current); setAviso(null)
  }
  const sumar = async (texto, callId = '') => {
    const t = String(texto || '').trim()
    if (!puede || !store || !t) return false
    const { error } = await store.create(nuevaSemilla({ projectId, callId, texto: t, by: myId || null }))
    return !error
  }
  /** Las semillas de una call (las de la IA y las sumadas a mano), por texto, y las sumadas a mano aparte. */
  const deCall = (callId) => {
    const r = base.reuniones.find((x) => x.callId === callId)
    const todas = r ? r.semillas : []
    return { porTexto: new Map(todas.map((s) => [s.texto, s])), aMano: todas.filter((s) => s.origen === 'manual') }
  }
  return { v, otrasIdeas, aviso, reaccionar, llevar, deshacer, sumar, deCall }
}

/** Lo que se ofrece: resumen de las reacciones y, si las hay, las semillas e ideas sueltas (sin call). */
export function Reuniones({ items, projectId, puede, store, myId, f, ideas = [], ronda = 'fase2' }) {
  const sem = useSemillas({ items, projectId, puede, store, myId, ideas, ronda })
  const { v, otrasIdeas } = sem
  const [texto, setTexto] = useState('')
  const sumar = async () => { if (await sem.sumar(texto, '')) setTexto('') }
  const grupo = (titulo, lista) => lista.length > 0 && (
    <details className="sm-det">
      <summary>
        <span className="sm-t"><I2.chevR width={12} height={12} aria-hidden="true" /><span>{titulo}</span></span>
        <span className="sm-n">{lista.length}</span>
      </summary>
      {lista.map((s) => (
        <div className="sm-row" key={s.id}>
          <div>
            <p>{s.texto}</p>
            {s.cita ? <small title={s.cita}>{s.esIdea ? 'Dijo el cliente: ' : ''}“{s.cita}”</small> : null}
            {s.esIdea && s.dolor ? <small title={s.dolor}>Dolor que resuelve: {s.dolor}</small> : null}
          </div>
          <div className="sm-act">
            <AccionesSemilla clase="sm-in" s={s} puede={puede} onReaccion={(x, rx) => sem.reaccionar(x, rx, '')} onLlevar={sem.llevar} />
            {s.esIdea && puede ? <button type="button" className="sm-borrar" onClick={() => store.patch(s.id, (y) => marcarBorrada(y))}>Borrar</button> : null}
          </div>
        </div>
      ))}
    </details>
  )
  return (
    <div className="sm-box" role="group" aria-label="Lo que se ofrece">
      <div className="sm-top">
        <b>Lo que se ofrece</b>
        <span>Se marca con Gustó / No gustó en cada call analizada</span>
      </div>
      <Resumen f={f} v={v} />
      <AvisoOferta aviso={sem.aviso} onDeshacer={sem.deshacer} />
      {grupo('Otras semillas', v.otras)}
      {grupo('Otras ideas', otrasIdeas)}
      {puede && (
        <div className="f2-sm-add">
          <input className="input" value={texto} maxLength={240} placeholder="Sumar algo que le gustó al cliente" aria-label="Texto de la semilla"
            onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') sumar() }} />
          <button type="button" className="tf-save" onClick={sumar} disabled={!texto.trim()}>Sumar</button>
        </div>
      )}
    </div>
  )
}
