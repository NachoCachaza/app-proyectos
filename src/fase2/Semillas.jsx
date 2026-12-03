import React, { useMemo, useState } from 'react'
import { I2 } from '../ui/icons2.jsx'
import { fmtDay } from '../lib/stores.js'
import { nuevaSemilla, reunionesYSemillas } from '../lib/fase2.js'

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
@media (max-width:640px){.sm-add{grid-template-columns:1fr}.sm-row{grid-template-columns:1fr}}
`

const tituloReunion = (r) => {
  const d = r.at ? fmtDay(r.at) : 'sin fecha'
  return r.titulo ? `${d} · ${r.titulo}` : d
}
const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

function Fila({ s, puede, onReaccion }) {
  return (
    <div className="sm-row">
      <div>
        <p>{s.texto}</p>
        {s.cita ? <small title={s.cita}>“{s.cita}”</small> : null}
      </div>
      <div className="sm-rx" role="group" aria-label={`Qué pasó con: ${s.texto}`}>
        <button type="button" className="g" aria-pressed={s.reaccion === 'gusto'} disabled={!puede} onClick={() => onReaccion(s, 'gusto')}>Gustó</button>
        <button type="button" className="n" aria-pressed={s.reaccion === 'no_gusto'} disabled={!puede} onClick={() => onReaccion(s, 'no_gusto')}>No gustó</button>
      </div>
    </div>
  )
}

export function Reuniones({ items, projectId, puede, store, myId }) {
  const v = useMemo(() => reunionesYSemillas(items, projectId), [items, projectId])
  const [texto, setTexto] = useState('')
  const [destino, setDestino] = useState('')

  const reaccionar = (s, reaccion, callId) => {
    if (!puede) return
    const nueva = s.reaccion === reaccion ? '' : reaccion
    if ((store.items || []).some((x) => x.id === s.id)) {
      store.patch(s.id, (x) => ({ ...x, kind: 'nota', tipo: 'semilla', reaccion: nueva, updatedAt: new Date().toISOString(), by: myId || null }))
    } else store.create(nuevaSemilla({ projectId, callId, texto: s.texto, origen: 'ia', reaccion: nueva, by: myId || null }))
  }
  const sumar = async () => {
    const t = texto.trim()
    if (!puede || !t) return
    const { error } = await store.create(nuevaSemilla({ projectId, callId: destino, texto: t, by: myId || null }))
    if (!error) setTexto('')
  }

  const hayReuniones = v.reuniones.length > 0
  return (
    <div className="sm-box" role="group" aria-label="Reuniones y semillas">
      <div className="sm-top">
        <b>Reuniones y semillas</b>
        <span>{v.total ? `${cuenta(v.total, 'semilla', 'semillas')} · ${cuenta(v.gustaron.length, 'gustó', 'gustaron')}` : ''}</span>
      </div>

      {!hayReuniones && v.otras.length === 0 && (
        <p className="sm-vacio">Todavía no hay semillas. Cargá una llamada y la IA propone lo que se plantó en ella, o sumá una a mano.</p>
      )}

      {v.reuniones.map((r, i) => (
        <details className="sm-det" key={r.callId} open={i === 0}>
          <summary>
            <span className="sm-t"><I2.chevR width={12} height={12} aria-hidden="true" /><span>{tituloReunion(r)}</span></span>
            <span className="sm-n">{r.semillas.length ? <>{cuenta(r.semillas.length, 'semilla', 'semillas')}{r.gustaron ? <> · <b>{cuenta(r.gustaron, 'gustó', 'gustaron')}</b></> : null}</> : 'sin semillas'}</span>
          </summary>
          {r.semillas.map((s) => <Fila key={s.id} s={s} puede={puede} onReaccion={(x, rx) => reaccionar(x, rx, r.callId)} />)}
          {r.semillas.length === 0 && <p className="sm-vacio" style={{ padding: '4px 14px 12px' }}>La IA no encontró nada para plantar en esta reunión.</p>}
        </details>
      ))}

      {v.otras.length > 0 && (
        <details className="sm-det" open={!hayReuniones}>
          <summary>
            <span className="sm-t"><I2.chevR width={12} height={12} aria-hidden="true" /><span>Otras semillas</span></span>
            <span className="sm-n">{cuenta(v.otras.length, 'semilla', 'semillas')}</span>
          </summary>
          {v.otras.map((s) => <Fila key={s.id} s={s} puede={puede} onReaccion={(x, rx) => reaccionar(x, rx, '')} />)}
        </details>
      )}

      {puede && (
        <div className="sm-add">
          <input className="input" value={texto} maxLength={240} placeholder="Sumar una semilla que la IA no vio" aria-label="Texto de la semilla"
            onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') sumar() }} />
          <select className="input" value={destino} aria-label="En qué reunión" onChange={(e) => setDestino(e.target.value)}>
            <option value="">Sin reunión</option>
            {v.reuniones.map((r) => <option key={r.callId} value={r.callId}>{tituloReunion(r)}</option>)}
          </select>
          <button type="button" className="tf-save" onClick={sumar} disabled={!texto.trim()}>Sumar</button>
        </div>
      )}
    </div>
  )
}
