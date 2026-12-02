import React, { useEffect, useMemo, useState } from 'react'
import { useApp } from '../ui.jsx'
import { I2 } from '../ui/icons2.jsx'
import { fmtDay } from '../lib/stores.js'
import { projectProgress } from '../lib/progress.js'
import { esSoloLectura } from '../lib/soloLectura.js'
import {
  puedeVerFase2, puedeEditarFase2, nuevaIdea, nuevaPropuesta, nuevaPosible, nuevaNota, marcarBorrada, camposPropuesta,
  nuevoProximo, evaluacionVigente, MAX_NOTA,
} from '../lib/fase2.js'
import {
  tableroFase2, filtrarTablero, tableroACsv, fichaProyecto, GRUPOS, ETAPAS, ESTADOS_OFERTA, etapaMeta, grupoMeta, DIAS_FRIO,
} from '../lib/fase2Tablero.js'
import { Fase2Section, llamarFase2 } from './Fase2.jsx'
import ProyectoAvatar from '../ui/ProyectoAvatar.jsx'

/*
 * Pantalla "Fase 2": todos los proyectos juntos, para contestar sin abrir 30 proyectos
 *   1) ¿De qué depende cada upsell? (qué falta de la Fase 1 y si ya puede entrar)
 *   2) ¿En qué está cada uno? (etapa, calls de Fathom, plan, qué se ofreció, qué sigue)
 * Sale de lo que la app ya guarda (spec §10). Sólo lectura: para cargar calls, notas o el
 * plan se abre el proyecto. Descarga lo que se ve en CSV (spec §11).
 */

const CSS = `
.tf{max-width:1180px;margin:0 auto;padding:6px 0 40px}
.tf-hero{margin-bottom:18px}
.tf-hero h1{font-size:32px;line-height:1.05;letter-spacing:-.03em;margin:0}
.tf-hero p{margin:8px 0 0;font-size:13.5px;line-height:1.55;color:var(--text-dim);max-width:62ch}
.tf-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 0 16px}
.tf-card{--c:var(--accent);display:flex;flex-direction:column;gap:2px;text-align:left;padding:13px 15px;border-radius:14px;border:0;cursor:pointer;
  background:var(--card);box-shadow:inset 0 0 0 1px var(--border);color:var(--text);
  transition:box-shadow .2s var(--e),transform .16s var(--e)}
.tf-card:hover{box-shadow:inset 0 0 0 1px var(--c)}
.tf-card:active{transform:scale(.985)}
.tf-card[aria-pressed="true"]{box-shadow:inset 0 0 0 1.5px var(--c)}
.tf-card b{font-size:26px;letter-spacing:-.03em;line-height:1.1}
.tf-card span{font-size:12px;color:var(--text-dim);line-height:1.4}
.tf-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 14px}
.tf-bar .input{flex:1 1 220px;min-width:0;height:38px}
.tf-bar select.input{flex:0 1 190px}
.tf-dl{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 13px;border-radius:11px;border:0;cursor:pointer;white-space:nowrap;
  font-size:12.5px;font-weight:650;color:var(--text);background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border);
  transition:box-shadow .2s var(--e),transform .16s var(--e)}
.tf-dl:hover{box-shadow:inset 0 0 0 1px var(--accent-line)}
.tf-dl:active{transform:scale(.97)}
.tf-dl:disabled{opacity:.5;cursor:default}
.tf-grp{margin:0 0 22px}
.tf-gh{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--text-dim)}
.tf-gh i{width:8px;height:8px;border-radius:50%;background:var(--gc);flex:none}
.tf-gh span{display:inline-grid;place-items:center;min-width:20px;height:18px;padding:0 6px;border-radius:999px;font-size:11px;letter-spacing:0;color:var(--text);background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.tf-list{margin:0;padding:0;list-style:none;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border);overflow:hidden}
.tf-row{display:grid;grid-template-columns:minmax(190px,1.25fr) minmax(150px,1fr) minmax(130px,.8fr) minmax(170px,1.1fr) 28px;gap:14px;align-items:center;
  width:100%;padding:12px 15px;border:0;border-top:1px solid var(--border);background:none;text-align:left;color:var(--text);cursor:pointer;font:inherit;
  transition:background .18s var(--e)}
.tf-list li:first-child .tf-row{border-top:0}
.tf-row:hover{background:var(--bg-elevated)}
.tf-who{display:flex;align-items:center;gap:11px;min-width:0}
.tf-ini{width:34px;height:34px;border-radius:10px;flex:none;display:grid;place-items:center;font-size:12px;font-weight:700;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.tf-tx{display:flex;flex-direction:column;min-width:0}
.tf-tx b{font-size:13.5px;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tf-tx span{font-size:12px;color:var(--text-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tf-cell{display:flex;flex-direction:column;gap:3px;min-width:0;font-size:12.5px;line-height:1.4}
.tf-cell small{font-size:11.5px;color:var(--text-dim)}
.tf-tag{--c:var(--text-dim);display:inline-flex;align-items:center;gap:6px;width:fit-content;height:22px;padding:0 9px;border-radius:999px;font-size:11.5px;font-weight:650;
  color:var(--text);background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--c)}
.tf-tag i{width:6px;height:6px;border-radius:50%;background:var(--c)}
.tf-bar2{height:5px;border-radius:99px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border);overflow:hidden;width:100%;max-width:150px}
.tf-bar2 i{display:block;height:100%;background:var(--accent);border-radius:99px}
.tf-cold{color:var(--red);font-weight:650}
.tf-go{color:var(--text-faint);display:grid;place-items:center}
.tf-empty{padding:26px 18px;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border);font-size:13px;line-height:1.55;color:var(--text-dim)}
.tf-note{margin:18px 0 0;font-size:12px;line-height:1.55;color:var(--text-faint);max-width:80ch}
.tf-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.tf-ofs{display:flex;flex-direction:column;gap:5px}
.tf-of{--c:var(--text-dim);display:inline-flex;align-items:center;gap:6px;width:fit-content;max-width:100%;height:22px;padding:0 9px;border-radius:999px;font-size:11.5px;color:var(--text);
  background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--c);white-space:nowrap}
.tf-of i{width:6px;height:6px;border-radius:50%;background:var(--c);flex:none}
.tf-of b{font-weight:650}
.tf-back{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 11px;margin:0 0 14px;border-radius:9px;border:0;cursor:pointer;font-size:12.5px;font-weight:600;
  color:var(--text-dim);background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.tf-back:hover{color:var(--text)}
.tf-back svg{transform:rotate(180deg)}
.tf-fh{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 18px}
.tf-fh .tf-ini{width:46px;height:46px;border-radius:13px;font-size:14px}
.tf-fh h1{font-size:26px;letter-spacing:-.025em;line-height:1.1;margin:0}
.tf-fh p{margin:4px 0 0;font-size:13px;color:var(--text-dim)}
.tf-fh .tf-dl{margin-left:auto}
.tf-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin:0 0 6px}
.tf-offer{--c:var(--text-dim);padding:14px 16px;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border);position:relative;overflow:hidden}
.tf-offer::before{content:'';position:absolute;left:0;right:0;top:0;height:2px;background:var(--c)}
.tf-offer h4{margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--text-dim)}
.tf-offer b{display:block;font-size:19px;letter-spacing:-.02em;color:var(--text)}
.tf-offer p{margin:5px 0 0;font-size:12.5px;line-height:1.5;color:var(--text-dim)}
.tf-sum2{margin:0 0 16px;font-size:14px;font-weight:600;letter-spacing:-.01em}
.tf-sec{margin:0 0 24px}
.tf-sec>h3{margin:0 0 3px;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--text-dim)}
.tf-sec>.tf-sub{margin:0 0 10px;font-size:12.5px;color:var(--text-faint);line-height:1.5;max-width:70ch}
.tf-box{padding:14px 16px;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border);display:flex;flex-direction:column;gap:14px}
.tf-ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}
.tf-ul li{font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.tf-ul li q{display:block;margin-top:2px;font-size:12px;color:var(--text-dim);font-style:italic;quotes:'\\201C' '\\201D'}
.tf-ul.chk li{display:flex;gap:9px;align-items:flex-start}
.tf-ul.chk li::before{content:'';width:7px;height:7px;margin-top:6px;border-radius:50%;background:var(--accent);flex:none}
.tf-k{margin:0 0 6px;font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--text-faint)}
.tf-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px}
.tf-stats{display:flex;gap:18px;flex-wrap:wrap;font-size:12.5px;color:var(--text-dim)}
.tf-stats b{color:var(--text);font-size:15px}
.tf-pbar{height:8px;border-radius:99px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border);overflow:hidden}
.tf-pbar i{display:block;height:100%;background:var(--accent);border-radius:99px}
.tf-proy{padding:10px 12px;border-radius:12px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border);font-size:13px;line-height:1.5}
.tf-calls{margin:0;padding:0;list-style:none}
.tf-calls li{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:9px 0;border-top:1px solid var(--border);font-size:13px}
.tf-calls li:first-child{border-top:0}
.tf-calls small{color:var(--text-dim);font-size:12px}
.tf-calls a{color:var(--accent);font-weight:650;font-size:12.5px;text-decoration:none;white-space:nowrap}
.tf-calls a:hover{text-decoration:underline}
.tf-seg{display:inline-flex;flex-wrap:wrap;gap:4px;margin-top:10px}
.tf-seg button{height:28px;padding:0 10px;border-radius:8px;border:0;cursor:pointer;font-size:12px;font-weight:600;color:var(--text-dim);
  background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border);transition:color .18s var(--e),box-shadow .18s var(--e)}
.tf-seg button:hover:not(:disabled){color:var(--text)}
.tf-seg button[aria-pressed="true"]{color:var(--text);box-shadow:inset 0 0 0 1.5px var(--accent)}
.tf-seg button:disabled{opacity:.55;cursor:default}
.tf-offer .tf-why{width:100%;margin-top:9px;height:34px;font-size:12.5px}
.tf-offer small{display:block;margin-top:7px;font-size:11.5px;color:var(--text-faint);line-height:1.45}
.tf-form{display:flex;flex-direction:column;gap:8px}
.tf-form textarea{width:100%;min-height:84px;resize:vertical}
.tf-form .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.tf-form .row small{margin-right:auto;font-size:11.5px;color:var(--text-faint)}
.tf-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
.tf-lbl{display:block;margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--text-faint)}
.tf-save{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 14px;border-radius:10px;border:0;cursor:pointer;font-size:13px;font-weight:650;
  color:var(--accent-contrast);background:var(--accent);transition:filter .2s var(--e),transform .16s var(--e)}
.tf-save:hover:not(:disabled){filter:brightness(1.07)}
.tf-save:active:not(:disabled){transform:scale(.97)}
.tf-save:disabled{opacity:.5;cursor:default}
.tf-item{padding:12px 0;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:6px}
.tf-item:first-child{border-top:0;padding-top:0}
.tf-item p{margin:0;font-size:13.5px;line-height:1.55;overflow-wrap:anywhere;white-space:pre-wrap}
.tf-item .pain{font-size:12.5px;color:var(--text-dim)}
.tf-item .meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:11.5px;color:var(--text-faint)}
.tf-link{background:none;border:0;padding:0;color:var(--text-dim);font:inherit;font-size:12px;cursor:pointer}
.tf-link:hover{color:var(--red)}
.tf-ev{border-top:1px solid var(--border);padding-top:14px;display:flex;flex-direction:column;gap:12px}
.tf-ev details{border-radius:12px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border);padding:10px 13px}
.tf-ev summary{cursor:pointer;font-size:12.5px;font-weight:650}
.tf-ev details[open] summary{margin-bottom:9px}
.tf-ev .score{display:grid;grid-template-columns:150px 44px 1fr;gap:10px;align-items:baseline;font-size:12.5px;padding:4px 0}
.tf-ev .score b{font-size:14px}
.tf-warn{padding:9px 12px;border-radius:11px;font-size:12.5px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--yellow)}
.tf-err{padding:9px 12px;border-radius:11px;font-size:12.5px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--red)}
.tf-ghost{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 14px;border-radius:10px;border:0;cursor:pointer;font-size:13px;font-weight:650;color:var(--text);
  background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.tf-ghost:hover:not(:disabled){box-shadow:inset 0 0 0 1px var(--accent-line)}
.tf-ghost:disabled{opacity:.5;cursor:default}
.tf-prox{display:grid;grid-template-columns:minmax(220px,2fr) minmax(140px,1fr) minmax(150px,1fr);gap:8px}
@media (max-width:900px){
  .tf-prox{grid-template-columns:1fr}
  .tf-ev .score{grid-template-columns:110px 40px 1fr}
  .tf-row{grid-template-columns:1fr 28px;gap:8px}
  .tf-row .tf-cell{grid-column:1}
  .tf-row .tf-go{grid-column:2;grid-row:1}
  .tf-bar .tf-dl{width:100%;justify-content:center;height:44px}
}
`

function descargar(nombre, texto) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = nombre
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const hoy = () => new Date().toISOString().slice(0, 10)
const hace = (d) => (d == null ? '' : d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} d`)

function OfertaTag({ nombre, o }) {
  const m = ESTADOS_OFERTA[o.estado]
  return (
    <span className="tf-of" style={{ '--c': `var(${m.colorVar})` }} title={o.motivo}>
      <i aria-hidden="true" /><b>{nombre}</b> {m.label.toLowerCase()}{o.manual ? ' ✎' : ''}
    </span>
  )
}

function Fila({ f, onOpen }) {
  const et = etapaMeta(f.etapa)
  return (
    <li>
      <button type="button" className="tf-row" onClick={() => onOpen(f.id)} aria-label={`Ver la ficha de ${f.proyecto}`}>
        <span className="tf-who">
          <ProyectoAvatar project={f.project} texto={f.cliente || f.proyecto} className="tf-ini" />
          <span className="tf-tx"><b>{f.cliente || f.proyecto}</b><span>{f.cliente ? f.proyecto : f.stageLabel}</span></span>
        </span>

        <span className="tf-cell">
          {f.grupo === 'depende' ? (
            <>
              <span>{f.deQueDepende}</span>
              <span className="tf-bar2" role="img" aria-label={`Avance ${f.pct}%`}><i style={{ width: `${Math.max(0, Math.min(100, f.pct))}%` }} /></span>
            </>
          ) : (
            <>
              <span>{f.puedeEntrar === 'ahora' ? 'Fase 1 terminada' : f.stageLabel}</span>
              <small>{f.cliente ? f.stageLabel : ''}</small>
            </>
          )}
        </span>

        <span className="tf-cell">
          <span className="tf-ofs">
            <OfertaTag nombre="Fase 2" o={f.ofertas.fase2} />
            {f.ofertas.fase3 && <OfertaTag nombre="Fase 3" o={f.ofertas.fase3} />}
            <OfertaTag nombre="Marketing" o={f.ofertas.marketing} />
          </span>
        </span>

        <span className="tf-cell">
          {f.proximo ? (
            <>
              <span>{f.proximo.texto || 'Próximo paso'}</span>
              <small style={f.proximo.vencido ? { color: 'var(--red)', fontWeight: 650 } : undefined}>
                {f.proximo.fecha ? `${f.proximo.vencido ? 'Vencido: ' : ''}${fmtDay(`${f.proximo.fecha}T12:00:00`)}` : 'Sin fecha'}{f.proximo.quien ? ` · ${f.proximo.quien}` : ''}
              </small>
            </>
          ) : <span>{f.queSigue}</span>}
          <small>
            {f.grupo === 'listo' || f.grupo === 'cerrado' ? `${et.label} · ` : ''}
            {f.nCalls > 0
              ? `${f.nCalls} ${f.nCalls === 1 ? 'call' : 'calls'} · última ${f.ultimaCall ? fmtDay(f.ultimaCall.at) : ''}`
              : 'Sin calls de Fase 2'}
            {f.nIdeas > 0 && ` · ${f.nIdeas} ${f.nIdeas === 1 ? 'idea' : 'ideas'}`}
            {f.frio && <> · <span className="tf-cold">{hace(f.diasSinMovimiento)} sin novedades</span></>}
          </small>
        </span>

        <span className="tf-go" aria-hidden="true"><I2.chevR width={14} height={14} /></span>
      </button>
    </li>
  )
}

const TIPO_SENAL = { presupuesto: 'Presupuesto', urgencia: 'Urgencia', decisor: 'Quién decide', fecha: 'Fecha', otra: 'Otra señal' }

function Lista({ items, vacio }) {
  if (!items || !items.length) return <p className="tf-sub" style={{ margin: 0 }}>{vacio}</p>
  return (
    <ul className="tf-ul">
      {items.map((it, i) => <li key={i}>{it.texto}{it.cita ? <q>{it.cita}</q> : null}</li>)}
    </ul>
  )
}

const ESTADO_IDEA = { pensada: 'Pensada', presentada: 'La presenté', si: 'Le sirve', no: 'No le sirve' }
const CLAVES_IDEA = ['pensada', 'presentada', 'si', 'no']

function OfertaCard({ titulo, o, ex, puede, onMarcar }) {
  const m = ESTADOS_OFERTA[o.estado]
  const valor = ex && (ex.valor === 'si' || ex.valor === 'no') ? ex.valor : 'auto'
  const [motivo, setMotivo] = useState(ex ? ex.motivo || '' : '')
  useEffect(() => { setMotivo(ex ? ex.motivo || '' : '') }, [ex && ex.id, ex && ex.motivo])
  const hecho = o.estado === 'hecho'
  const guardarMotivo = () => { if (valor !== 'auto' && motivo !== (ex.motivo || '')) onMarcar(valor, motivo) }
  const boton = (v, texto) => (
    <button type="button" aria-pressed={valor === v} disabled={!puede || hecho} onClick={() => onMarcar(v, motivo)}>{texto}</button>
  )
  return (
    <div className="tf-offer" style={{ '--c': `var(${m.colorVar})` }}>
      <h4>{titulo}</h4>
      <b>{m.label}{o.manual ? ' ✎' : ''}</b>
      <p>{o.motivo}</p>
      {o.manual && o.auto && <small>La app decía: {ESTADOS_OFERTA[o.auto.estado].label.toLowerCase()}. {o.auto.motivo}.</small>}
      {puede && !hecho && (
        <>
          <div className="tf-seg" role="group" aria-label={`Marcar ${titulo}`}>
            {boton('auto', 'Automático')}{boton('si', 'Sí, es posible')}{boton('no', 'Todavía no')}
          </div>
          {valor !== 'auto' && (
            <input className="input tf-why" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} onBlur={guardarMotivo}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} placeholder="¿Por qué? Ej.: ya lo está pensando" aria-label={`Por qué ${titulo}`} />
          )}
        </>
      )}
    </div>
  )
}

function Ideas({ ideas, puede, store, projectId, myId }) {
  const [texto, setTexto] = useState('')
  const [dolor, setDolor] = useState('')
  const sumar = async () => {
    if (!puede || !texto.trim()) return
    const { error } = await store.create(nuevaIdea({ projectId, text: texto, dolor, by: myId || null }))
    if (!error) { setTexto(''); setDolor('') }
  }
  const cambiar = (i, campos) => store.patch(i.id, (x) => ({ ...x, ...campos, updatedAt: new Date().toISOString() }))
  return (
    <div className="tf-box">
      {puede && (
        <div className="tf-form">
          <label className="tf-lbl" htmlFor={`idea-${projectId}`}>¿Qué podríamos ofrecerle?</label>
          <textarea id={`idea-${projectId}`} className="input" value={texto} maxLength={MAX_NOTA} onChange={(e) => setTexto(e.target.value)} placeholder="Ej.: un bot que responda los mensajes de WhatsApp" />
          <label className="tf-lbl" htmlFor={`dolor-${projectId}`}>¿Qué dolor o necesidad suyo resuelve? (opcional)</label>
          <input id={`dolor-${projectId}`} className="input" value={dolor} maxLength={600} onChange={(e) => setDolor(e.target.value)} placeholder="Ej.: pierde clientes porque tarda en contestar" />
          <div className="row"><button type="button" className="tf-save" onClick={sumar} disabled={!texto.trim()}>Sumar idea</button></div>
        </div>
      )}
      {ideas.length === 0 && !puede && <p className="tf-sub" style={{ margin: 0 }}>Todavía no hay ideas anotadas.</p>}
      {ideas.length > 0 && (
        <div>
          {ideas.map((i) => (
            <article key={i.id} className="tf-item">
              <p>{i.text}</p>
              {i.dolor && <p className="pain">Dolor que resuelve: {i.dolor}</p>}
              <div className="tf-seg" style={{ marginTop: 2 }} role="group" aria-label="Qué pasó con esta idea">
                {CLAVES_IDEA.map((k) => (
                  <button key={k} type="button" aria-pressed={i.estado === k} disabled={!puede} onClick={() => cambiar(i, { estado: k })}>{ESTADO_IDEA[k]}</button>
                ))}
              </div>
              {(i.estado !== 'pensada' || i.reaccion) && (
                <input className="input" style={{ height: 34, fontSize: 12.5 }} defaultValue={i.reaccion} disabled={!puede} maxLength={1000}
                  onBlur={(e) => { if (e.target.value !== (i.reaccion || '')) cambiar(i, { reaccion: e.target.value }) }}
                  placeholder="Qué dijo el cliente cuando se la presentaste" aria-label="Qué dijo el cliente" />
              )}
              <div className="meta">
                <span>{fmtDay(i.at)}</span>
                {puede && <button type="button" className="tf-link" onClick={() => store.patch(i.id, (x) => marcarBorrada(x))}>Borrar</button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

function Propuesta({ propuesta, puede, store, projectId, myId, supabase }) {
  const [evaluando, setEvaluando] = useState(false)
  const [errorEv, setErrorEv] = useState('')
  const inicial = () => ({
    dolor: propuesta?.dolor || '', text: propuesta?.text || '', nombre: propuesta?.nombre || '', precio: propuesta?.precio || '',
    formaDePago: propuesta?.formaDePago || '', plazo: propuesta?.plazo || '',
  })
  const [c, setC] = useState(inicial)
  useEffect(() => { setC(inicial()) }, [propuesta?.id, propuesta?.updatedAt])
  const set = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }))
  const hayCambios = JSON.stringify(c) !== JSON.stringify(inicial())
  const vacia = !c.dolor.trim() && !c.text.trim() && !c.nombre.trim()
  const guardar = () => {
    if (!puede || vacia) return
    if (propuesta) store.patch(propuesta.id, (x) => ({ ...x, ...camposPropuesta(c), updatedAt: new Date().toISOString(), by: myId || null }))
    else store.create(nuevaPropuesta({ projectId, campos: c, by: myId || null }))
  }
  const evaluar = async () => {
    if (!puede || !supabase || evaluando || !propuesta?.text) return
    setEvaluando(true); setErrorEv('')
    const r = await llamarFase2(supabase, { accion: 'evaluar_propuesta', proyecto: projectId })
    setEvaluando(false)
    if (r.error) { setErrorEv(r.error); return }
    if (r.data?.evaluacion) store.patch(propuesta.id, (x) => ({ ...x, evaluacion: r.data.evaluacion }))
  }
  const puedeEvaluar = puede && !!supabase && !!propuesta?.text && !hayCambios && !evaluando
  return (
    <div className="tf-box">
      <div className="tf-form">
        <label className="tf-lbl" htmlFor={`pdolor-${projectId}`}>Su dolor, en sus palabras</label>
        <textarea id={`pdolor-${projectId}`} className="input" value={c.dolor} disabled={!puede} maxLength={1500} onChange={set('dolor')} placeholder="¿Qué le duele? ¿Qué necesita de verdad?" />
        <label className="tf-lbl" htmlFor={`ptext-${projectId}`}>Mi propuesta</label>
        <textarea id={`ptext-${projectId}`} className="input" style={{ minHeight: 130 }} value={c.text} disabled={!puede} maxLength={MAX_NOTA} onChange={set('text')} placeholder="Escribila con tus palabras: qué le ofrecemos, cómo le resuelve el dolor y qué incluye." />
        <div className="tf-grid2">
          <div><label className="tf-lbl" htmlFor={`pn-${projectId}`}>Nombre</label><input id={`pn-${projectId}`} className="input" value={c.nombre} disabled={!puede} maxLength={120} onChange={set('nombre')} /></div>
          <div><label className="tf-lbl" htmlFor={`pp-${projectId}`}>Precio (USD)</label><input id={`pp-${projectId}`} className="input" value={c.precio} disabled={!puede} maxLength={40} onChange={set('precio')} /></div>
          <div><label className="tf-lbl" htmlFor={`pf-${projectId}`}>Forma de pago</label><input id={`pf-${projectId}`} className="input" value={c.formaDePago} disabled={!puede} maxLength={80} onChange={set('formaDePago')} placeholder="Contado, 3 cuotas…" /></div>
          <div><label className="tf-lbl" htmlFor={`pz-${projectId}`}>Plazo</label><input id={`pz-${projectId}`} className="input" value={c.plazo} disabled={!puede} maxLength={80} onChange={set('plazo')} placeholder="12 meses" /></div>
        </div>
        <div className="row">
          <small>{propuesta ? `Guardada el ${fmtDay(propuesta.updatedAt || propuesta.at)}` : 'Todavía no hay propuesta guardada'}</small>
          {puede && <button type="button" className="tf-ghost" onClick={evaluar} disabled={!puedeEvaluar} aria-busy={evaluando}
            title={!supabase ? 'Evaluar anda con la app en línea' : hayCambios ? 'Guardá los cambios antes de evaluar' : !propuesta?.text ? 'Escribí y guardá la propuesta primero' : ''}>
            {evaluando ? 'Evaluando…' : 'Evaluar mi propuesta'}</button>}
          {puede && <button type="button" className="tf-save" onClick={guardar} disabled={vacia || !hayCambios}>Guardar propuesta</button>}
        </div>
        <p className="tf-sub" style={{ margin: 0 }}>Evaluar manda tu propuesta y lo que sabemos del proyecto a la IA (sin mails ni teléfonos). Te dice si funcionaría y qué cambiar, pero no escribe nada.</p>
        {errorEv && <div className="tf-err" role="alert">{errorEv}</div>}
      </div>
      {propuesta?.evaluacion && <Evaluacion ev={propuesta.evaluacion} vigente={evaluacionVigente(propuesta)} />}
    </div>
  )
}

function Notas({ notas, puede, store, projectId, myId }) {
  const [texto, setTexto] = useState('')
  const guardar = async () => {
    if (!puede || !texto.trim()) return
    const { error } = await store.create(nuevaNota({ projectId, text: texto, by: myId || null }))
    if (!error) setTexto('')
  }
  return (
    <div className="tf-box">
      {puede && (
        <div className="tf-form">
          <label className="tf-sr" htmlFor={`nota-${projectId}`}>Nueva nota</label>
          <textarea id={`nota-${projectId}`} className="input" value={texto} maxLength={MAX_NOTA} onChange={(e) => setTexto(e.target.value)} placeholder="Lo que pensás, lo que notaste, lo que no querés olvidarte…" />
          <div className="row"><button type="button" className="tf-save" onClick={guardar} disabled={!texto.trim()}>Guardar nota</button></div>
        </div>
      )}
      {notas.length === 0 && !puede && <p className="tf-sub" style={{ margin: 0 }}>Todavía no hay notas.</p>}
      {notas.length > 0 && (
        <div>
          {notas.map((n) => (
            <article key={n.id} className="tf-item">
              <p>{n.text}</p>
              <div className="meta">
                <span>{fmtDay(n.at)}</span>
                {puede && <button type="button" className="tf-link" onClick={() => store.patch(n.id, (x) => marcarBorrada(x))}>Borrar</button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

const VEREDICTO = { irresistible: ['Irresistible', '--green'], casi: ['Casi', '--yellow'], todavia_no: ['Todavía no', '--red'] }
const FUNCIONARIA_TXT = { si: 'Sí', parcial: 'Parcial', no: 'No' }
const PALANCA_TXT = { resultado: 'Resultado soñado', probabilidad: 'Probabilidad percibida', tiempo: 'Tiempo al 1.er resultado', esfuerzo: 'Esfuerzo que le pide' }

function Evaluacion({ ev, vigente }) {
  const [txt, color] = VEREDICTO[ev.veredicto] || VEREDICTO.casi
  return (
    <div className="tf-ev">
      {!vigente && <div className="tf-warn" role="status">Cambiaste la propuesta desde esta evaluación: conviene evaluarla de nuevo.</div>}
      <div>
        <span className="tf-tag" style={{ '--c': `var(${color})` }}><i aria-hidden="true" />{txt}</span>
        <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.55 }}>{ev.resumen}</p>
        <p className="tf-sub" style={{ margin: '6px 0 0' }}>¿Le funcionaría? <b style={{ color: 'var(--text)' }}>{FUNCIONARIA_TXT[ev.funcionaria.valor]}</b>. {ev.funcionaria.porque}</p>
        <p className="tf-sub" style={{ margin: '4px 0 0' }}>Evaluada el {fmtDay(ev.at)}. La IA evalúa: no escribe tu propuesta.</p>
      </div>
      {ev.razones.length > 0 && <details><summary>Por qué le funcionaría</summary><Lista items={ev.razones} vacio="" /></details>}
      <details>
        <summary>Ecuación de valor</summary>
        {Object.keys(PALANCA_TXT).map((k) => (
          <div key={k} className="score"><span>{PALANCA_TXT[k]}</span><b>{ev.ecuacion[k].puntaje}/5</b><span className="tf-sub" style={{ margin: 0 }}>{ev.ecuacion[k].porque}</span></div>
        ))}
        {ev.precioVsValor && <p className="tf-sub" style={{ margin: '8px 0 0' }}>Precio contra valor: {ev.precioVsValor}</p>}
      </details>
      {ev.objeciones.length > 0 && (
        <details><summary>Objeciones probables</summary>
          <ul className="tf-ul">{ev.objeciones.map((o, i) => <li key={i}>{o.objecion}<q>{o.respuesta}</q></li>)}</ul></details>
      )}
      {ev.mejoras.length > 0 && <details open><summary>Cómo mejorarla</summary><ul className="tf-ul chk">{ev.mejoras.map((m, i) => <li key={i}>{m}</li>)}</ul></details>}
      {ev.preguntasAntes.length > 0 && <details><summary>Preguntas antes de presentarla</summary><ul className="tf-ul chk">{ev.preguntasAntes.map((m, i) => <li key={i}>{m}</li>)}</ul></details>}
    </div>
  )
}

function ProximoPaso({ proximo, puede, store, projectId, myId, equipo }) {
  const [c, setC] = useState({ texto: proximo?.text || '', fecha: proximo?.fecha || '', responsable: proximo?.responsable || '' })
  useEffect(() => { setC({ texto: proximo?.text || '', fecha: proximo?.fecha || '', responsable: proximo?.responsable || '' }) }, [proximo?.id, proximo?.updatedAt])
  const hayCambios = c.texto !== (proximo?.text || '') || c.fecha !== (proximo?.fecha || '') || c.responsable !== (proximo?.responsable || '')
  const quienDe = (id) => (equipo.find((u) => u.id === id) || {}).name || ''
  const existe = (store?.items || []).some((e) => e.id === `proximo-${projectId}`)
  const guardar = (vacio = false) => {
    if (!puede) return
    const campos = vacio ? { texto: '', fecha: '', responsable: null } : c
    const quien = campos.responsable ? quienDe(campos.responsable) : ''
    if (existe) {
      store.patch(`proximo-${projectId}`, (x) => ({
        ...x, kind: 'nota', tipo: 'proximo', projectId, text: campos.texto, fecha: campos.fecha, responsable: campos.responsable || null,
        quien, updatedAt: new Date().toISOString(), by: myId || null,
      }))
    } else {
      store.create(nuevoProximo({ projectId, texto: campos.texto, fecha: campos.fecha, responsable: campos.responsable, quien, by: myId || null }))
    }
    if (vacio) setC({ texto: '', fecha: '', responsable: '' })
  }
  const vacio = !c.texto.trim() && !c.fecha
  const vencido = !!proximo?.fecha && proximo.fecha < new Date().toISOString().slice(0, 10)
  return (
    <div className="tf-box">
      <div className="tf-prox">
        <div><label className="tf-lbl" htmlFor={`px-t-${projectId}`}>Qué sigue</label>
          <input id={`px-t-${projectId}`} className="input" value={c.texto} disabled={!puede} maxLength={300} onChange={(e) => setC((x) => ({ ...x, texto: e.target.value }))} placeholder="Ej.: presentar la propuesta del bot" /></div>
        <div><label className="tf-lbl" htmlFor={`px-f-${projectId}`}>Para cuándo</label>
          <input id={`px-f-${projectId}`} type="date" className="input" value={c.fecha} disabled={!puede} onChange={(e) => setC((x) => ({ ...x, fecha: e.target.value }))} /></div>
        <div><label className="tf-lbl" htmlFor={`px-r-${projectId}`}>Responsable</label>
          <select id={`px-r-${projectId}`} className="input" value={c.responsable} disabled={!puede} onChange={(e) => setC((x) => ({ ...x, responsable: e.target.value }))}>
            <option value="">Sin asignar</option>
            {equipo.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select></div>
      </div>
      <div className="tf-form"><div className="row">
        <small style={vencido ? { color: 'var(--red)' } : undefined}>{vencido ? 'El próximo paso está vencido' : proximo ? `Guardado el ${fmtDay(proximo.updatedAt || proximo.at)}` : 'Todavía no hay próximo paso cargado'}</small>
        {puede && proximo && <button type="button" className="tf-link" onClick={() => guardar(true)}>Quitar</button>}
        {puede && <button type="button" className="tf-save" onClick={() => guardar(false)} disabled={vacio || !hayCambios}>Guardar</button>}
      </div></div>
    </div>
  )
}

function Ficha({ f, onBack, onOpenProject }) {
  const { data, myId, plans, fase2Store, supabase } = useApp()
  const project = f.project
  const me = (data.team || []).find((u) => u.id === myId)
  const puede = !!fase2Store && !esSoloLectura() && (!me || puedeEditarFase2(me))
  const plan = project.planId ? (plans || []).find((p) => p.id === project.planId) || null : null
  const [filas, setFilas] = useState([])

  useEffect(() => {
    let vivo = true
    setFilas([])
    if (!supabase) return undefined
    Promise.resolve(supabase.from('fathom_calls').select('id,title,call_date,share_url,type,asesor').eq('project_id', project.id)
      .order('call_date', { ascending: false }).limit(10))
      .then(({ data: rows }) => { if (vivo && rows) setFilas(rows) })
      .catch(() => {})
    return () => { vivo = false }
  }, [supabase, project.id])

  const llamadas = useMemo(() => {
    const out = []
    const urls = new Set()
    const sumar = (x) => { if (x.url) { if (urls.has(x.url)) return; urls.add(x.url) } out.push(x) }
    for (const r of filas) sumar({ id: `fa-${r.id}`, titulo: r.title || 'Call de Fathom', at: r.call_date, url: r.share_url || '', tipo: r.type || '', fuente: 'Fathom' })
    for (const c of data.calls || []) {
      if (c.projectId !== project.id) continue
      sumar({ id: `m-${c.id}`, titulo: c.summary ? String(c.summary).slice(0, 80) : 'Llamada', at: c.date, url: c.fathomUrl || '', tipo: c.type || '', fuente: 'Anotada' })
    }
    for (const e of fase2Store?.items || []) {
      if (e.projectId !== project.id || e.kind !== 'call' || e.deletedAt) continue
      sumar({ id: `f2-${e.id}`, titulo: e.titulo || 'Call de Fase 2', at: e.at, url: e.link || '', tipo: '', fuente: 'Fase 2' })
    }
    return out
  }, [filas, data.calls, fase2Store?.items, project.id])

  const ficha = useMemo(
    () => fichaProyecto({ project, plan, entradas: fase2Store?.items || [], llamadas, pct: f.pct }),
    [project, plan, fase2Store?.items, llamadas, f.pct],
  )
  const marcar = (clave, valor, motivo) => {
    if (!puede) return
    const ex = ficha.posibles[clave]
    if (ex) fase2Store.patch(ex.id, (x) => ({ ...x, valor, motivo: motivo ?? x.motivo ?? '', updatedAt: new Date().toISOString(), by: myId || null }))
    else fase2Store.create(nuevaPosible({ projectId: project.id, offer: clave, valor, motivo: motivo || '', by: myId || null }))
  }
  const d = ficha.desarrollo
  const o = ficha.ofertas
  const b = ficha.busca
  const pr = d.proyeccion
  const hayBusca = b.resumenes.length || b.implementar.length || b.mejorar.length || b.cargar.length || b.objeciones.length || b.senales.length || b.pendientes.length || b.plan

  return (
    <div className="tf">
      <style>{CSS}</style>
      <button type="button" className="tf-back" onClick={onBack}><I2.chevR width={12} height={12} /> Todos los proyectos</button>

      <header className="tf-fh">
        <ProyectoAvatar project={project} texto={f.cliente || f.proyecto} className="tf-ini" />
        <div>
          <h1>{f.cliente || f.proyecto}</h1>
          <p>{f.cliente ? `${f.proyecto} · ` : ''}{ficha.stageLabel} · {d.pct}% de avance{d.diasDesarrollo != null && d.diasDesarrollo >= 0 ? ` · ${d.diasDesarrollo} días de desarrollo` : ''}</p>
        </div>
        <button type="button" className="tf-dl" onClick={() => onOpenProject(project.id)}>Abrir el proyecto <I2.arrowRight width={13} height={13} /></button>
      </header>

      <section className="tf-sec" aria-label="Qué se le puede ofrecer">
        <h3>Qué se le puede ofrecer</h3>
        <p className="tf-sub">La app sugiere según cómo va el desarrollo y lo que ya se ofreció. Si sabés algo que ella no sabe (por ejemplo, que ya lo está pensando), marcalo vos: lo tuyo manda.</p>
        <p className="tf-sum2">{o.resumen}</p>
        <div className="tf-two">
          <OfertaCard titulo="Fase 2" o={o.fase2} ex={ficha.posibles.fase2} puede={puede} onMarcar={(v, m) => marcar('fase2', v, m)} />
          {o.fase3 && <OfertaCard titulo="Fase 3" o={o.fase3} ex={ficha.posibles.fase3} puede={puede} onMarcar={(v, m) => marcar('fase3', v, m)} />}
          <OfertaCard titulo="Plan de marketing" o={o.marketing} ex={ficha.posibles.marketing} puede={puede} onMarcar={(v, m) => marcar('marketing', v, m)} />
        </div>
      </section>

      <section className="tf-sec" aria-label="Próximo paso">
        <h3>Próximo paso</h3>
        <p className="tf-sub">Lo cargás vos: qué sigue con este cliente, para cuándo y quién se encarga.</p>
        <ProximoPaso proximo={ficha.proximo} puede={puede} store={fase2Store} projectId={project.id} myId={myId}
          equipo={(data.team || []).filter((u) => u.name && u.status !== 'pending')} />
      </section>

      <section className="tf-sec" aria-label="Qué necesita para seguir avanzando">
        <h3>Qué necesita para seguir avanzando</h3>
        <div className="tf-box">
          {ficha.necesita.length
            ? <ul className="tf-ul chk">{ficha.necesita.map((t, i) => <li key={i}>{t}</li>)}</ul>
            : <p className="tf-sub" style={{ margin: 0 }}>No hay nada pendiente que detecte la app.</p>}
        </div>
      </section>

      <section className="tf-sec" aria-label="Cómo va el desarrollo">
        <h3>Cómo va el desarrollo y el roadmap</h3>
        <div className="tf-box">
          <div>
            <div className="tf-pbar" role="img" aria-label={`Avance ${d.pct}%`}><i style={{ width: `${Math.max(0, Math.min(100, d.pct))}%` }} /></div>
          </div>
          {d.tienePlan ? (
            <div className="tf-stats">
              <span><b>{d.tareas.hechas}</b> de {d.tareas.total} tareas hechas</span>
              <span><b>{d.tareas.enCurso}</b> en curso</span>
              <span><b>{d.tareas.pendientes}</b> pendientes</span>
              <span style={d.tareas.bloqueadas ? { color: 'var(--red)' } : undefined}><b>{d.tareas.bloqueadas}</b> bloqueadas</span>
              {d.proximaFecha && <span>Próxima fecha: <b>{fmtDay(d.proximaFecha)}</b></span>}
            </div>
          ) : <p className="tf-sub" style={{ margin: 0 }}>Este proyecto no tiene roadmap con tareas cargadas, así que el avance sale del dato general del proyecto.</p>}
          <div className="tf-proy">
            {pr.estado === 'terminado' && 'La Fase 1 está terminada.'}
            {pr.estado === 'estimado' && <>A este ritmo, la Fase 1 termina el <b>{fmtDay(pr.fecha)}</b> (faltan unos {pr.diasRestantes} días). Es una estimación en línea recta según lo avanzado hasta hoy.</>}
            {pr.estado === 'sin_datos' && pr.motivo}
          </div>
          {(d.bloqueos.length > 0 || d.pendientesCliente.length > 0) && (
            <div className="tf-cols">
              {d.bloqueos.length > 0 && (
                <div><p className="tf-k">Bloqueadas</p>
                  <ul className="tf-ul">{d.bloqueos.map((x, i) => <li key={i}>{x.text}{x.motivo ? <q>{x.motivo}</q> : null}</li>)}</ul></div>
              )}
              {d.pendientesCliente.length > 0 && (
                <div><p className="tf-k">Lo que esperamos del cliente</p>
                  <ul className="tf-ul">{d.pendientesCliente.map((x, i) => <li key={i}>{x.text}</li>)}</ul></div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="tf-sec" aria-label="Lo que busca el cliente">
        <h3>Lo que busca el cliente</h3>
        <p className="tf-sub">Sale de las calls que se cargan abajo: lo que pide, lo que lo frena y qué señales de compra mostró.</p>
        {!hayBusca ? (
          <div className="tf-empty">Todavía no hay calls analizadas de este proyecto. Pegá abajo el link de la última call de Fathom y acá aparece lo que el cliente necesita.</div>
        ) : (
          <div className="tf-box">
            {b.resumenes.slice(0, 2).map((r) => (
              <div key={r.id}><p className="tf-k">{r.titulo || 'Call'}{r.at ? ` · ${fmtDay(r.at)}` : ''}</p><p style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>{r.resumen}</p></div>
            ))}
            <div className="tf-cols">
              <div><p className="tf-k">Pidió implementar</p><Lista items={b.implementar} vacio="Nada todavía." /></div>
              <div><p className="tf-k">Quiere mejorar</p><Lista items={b.mejorar} vacio="Nada todavía." /></div>
              <div><p className="tf-k">Datos para cargar</p><Lista items={b.cargar} vacio="Nada todavía." /></div>
            </div>
            <div className="tf-cols">
              <div><p className="tf-k">Señales de compra</p>
                <Lista items={b.senales.map((x) => ({ texto: `${TIPO_SENAL[x.tipo] || x.tipo}: ${x.texto}`, cita: x.cita }))} vacio="Ninguna todavía." /></div>
              <div><p className="tf-k">Objeciones</p><Lista items={b.objeciones} vacio="Ninguna todavía." /></div>
              <div><p className="tf-k">Pendientes</p>
                <Lista items={b.pendientes.map((x) => ({ texto: x.quien ? `${x.texto} (${x.quien})` : x.texto }))} vacio="Ninguno." /></div>
            </div>
            {b.plan && (
              <div><p className="tf-k">Plan sugerido para la Fase 2</p>
                {b.plan.porQueAhora && <p style={{ margin: '0 0 8px', fontSize: 13, lineHeight: 1.6 }}>{b.plan.porQueAhora}</p>}
                <ul className="tf-ul chk">{b.plan.queOfrecerPrimero.map((x, i) => <li key={i}>{x.titulo}{x.razon ? <q>{x.razon}</q> : null}</li>)}</ul>
                {b.plan.momento && <p className="tf-sub" style={{ margin: '8px 0 0' }}>Cuándo: {b.plan.momento}</p>}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="tf-sec" aria-label="Lo que podríamos ofrecerle">
        <h3>Su dolor y lo que podríamos ofrecerle</h3>
        <p className="tf-sub">Anotá acá lo que se te ocurre. Después lo presentás en la call y marcás si le sirvió o no.</p>
        <Ideas ideas={ficha.ideas} puede={puede} store={fase2Store} projectId={project.id} myId={myId} />
      </section>

      <section className="tf-sec" aria-label="Mi propuesta">
        <h3>Mi propuesta</h3>
        <p className="tf-sub">La escribís vos, con tus palabras: la app no la genera. Parte del dolor del cliente.</p>
        <Propuesta propuesta={ficha.propuesta} puede={puede} store={fase2Store} projectId={project.id} myId={myId} supabase={supabase} />
      </section>

      <section className="tf-sec" aria-label="Mis notas">
        <h3>Mis notas</h3>
        <Notas notas={ficha.notas} puede={puede} store={fase2Store} projectId={project.id} myId={myId} />
      </section>

      <section className="tf-sec" aria-label="Últimas llamadas">
        <h3>Últimas llamadas</h3>
        <div className="tf-box">
          {ficha.llamadas.length === 0
            ? <p className="tf-sub" style={{ margin: 0 }}>No hay llamadas registradas de este proyecto.</p>
            : (
              <ul className="tf-calls">
                {ficha.llamadas.slice(0, 8).map((c) => (
                  <li key={c.id}>
                    <span>{c.titulo}<br /><small>{c.at ? fmtDay(c.at) : 'sin fecha'} · {c.fuente}{c.tipo ? ` · ${c.tipo}` : ''}</small></span>
                    {c.url && /^https:\/\//.test(c.url) && <a href={c.url} target="_blank" rel="noopener noreferrer">Abrir</a>}
                  </li>
                ))}
              </ul>
            )}
        </div>
      </section>

      <section className="tf-sec" aria-label="Cargar calls y notas">
        <h3>Cargar una call</h3>
        <p className="tf-sub">Pegá el link de Fathom (o el texto de la call): la IA la analiza y alimenta lo de arriba.</p>
        <Fase2Section project={project} compact soloCalls />
      </section>
    </div>
  )
}

export default function TableroFase2({ onOpenProject }) {
  const { data, myId, plans, fase2Store } = useApp()
  const me = (data.team || []).find((u) => u.id === myId)
  const puedeVer = !me || puedeVerFase2(me)

  const [q, setQ] = useState('')
  const [grupo, setGrupo] = useState('todos')
  const [etapa, setEtapa] = useState('todas')
  const [sel, setSel] = useState(null)

  const { filas, totales } = useMemo(() => {
    const porId = new Map((plans || []).map((p) => [p.id, p]))
    return tableroFase2({
      proyectos: data.projects || [],
      clientes: data.clients || [],
      entradas: fase2Store?.items || [],
      progresoDe: (p) => projectProgress(p, p.planId ? porId.get(p.planId) || null : null),
    })
  }, [data.projects, data.clients, fase2Store?.items, plans])

  const visibles = useMemo(() => filtrarTablero(filas, { q, grupo, etapa }), [filas, q, grupo, etapa])
  const filtrado = q.trim() !== '' || grupo !== 'todos' || etapa !== 'todas'

  if (!puedeVer) {
    return <div className="tf"><style>{CSS}</style><div className="tf-empty">La Fase 2 la ve sólo el equipo autorizado.</div></div>
  }

  const elegida = sel ? filas.find((x) => x.id === sel) || null : null
  if (elegida) return <Ficha f={elegida} onBack={() => setSel(null)} onOpenProject={onOpenProject} />

  const cargando = !!fase2Store && fase2Store.ready === false && filas.length === 0

  const tarjeta = (key, n, texto, color) => (
    <button type="button" key={key} className="tf-card" style={{ '--c': `var(${color})` }} aria-pressed={grupo === key}
      onClick={() => setGrupo(grupo === key ? 'todos' : key)}>
      <b>{n}</b><span>{texto}</span>
    </button>
  )

  return (
    <div className="tf">
      <style>{CSS}</style>
      <header className="tf-hero">
        <h1>Fase 2</h1>
        <p>Todos los proyectos juntos: cuáles dependen de terminar la Fase 1 antes de ofrecer el upsell, y en qué está la conversación con cada cliente.</p>
      </header>

      <div className="tf-sum">
        {tarjeta('listo', totales.ahora, 'pueden recibir el upsell ya', '--green')}
        {tarjeta('depende', totales.dependen, 'dependen de terminar la Fase 1', '--accent')}
        {tarjeta('en_fase2', totales.enFase2, 'ya están en Fase 2', '--violet')}
        <div className="tf-card" style={{ '--c': 'var(--red)', cursor: 'default' }}>
          <b>{totales.frios}</b><span>sin novedades hace más de {DIAS_FRIO} días</span>
        </div>
        <div className="tf-card" style={{ '--c': 'var(--red)', cursor: 'default' }}>
          <b>{totales.vencidos}</b><span>con el próximo paso vencido</span>
        </div>
      </div>

      <div className="tf-bar">
        <label className="tf-sr" htmlFor="tf-q">Buscar proyecto o cliente</label>
        <input id="tf-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar proyecto o cliente" />
        <select className="input" value={etapa} onChange={(e) => setEtapa(e.target.value)} aria-label="Etapa del upsell">
          <option value="todas">Todas las etapas</option>
          {ETAPAS.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
        </select>
        <button type="button" className="tf-dl" disabled={!visibles.length}
          onClick={() => descargar(`upsells-${hoy()}.csv`, tableroACsv(visibles))}
          title={filtrado ? 'Descarga lo que se ve con los filtros puestos' : 'Descarga todos los proyectos'}>
          <I2.download width={14} height={14} /> Descargar{filtrado ? ` (${visibles.length})` : ''}
        </button>
        {filtrado && (
          <button type="button" className="tf-dl" onClick={() => descargar(`upsells-${hoy()}.csv`, tableroACsv(filas))}>
            <I2.download width={14} height={14} /> Descargar todo
          </button>
        )}
      </div>

      {cargando && <div className="tf-empty">Cargando…</div>}
      {!cargando && visibles.length === 0 && (
        <div className="tf-empty">{filtrado ? 'Ningún proyecto coincide con esos filtros.' : 'Todavía no hay proyectos de clientes.'}</div>
      )}

      {GRUPOS.map((g) => {
        const items = visibles.filter((f) => f.grupo === g.key)
        if (!items.length) return null
        return (
          <section key={g.key} className="tf-grp" style={{ '--gc': `var(${grupoMeta(g.key).colorVar})` }} aria-label={g.label}>
            <h2 className="tf-gh"><i aria-hidden="true" />{g.label}<span>{items.length}</span></h2>
            <ul className="tf-list">
              {items.map((f) => <Fila key={f.id} f={f} onOpen={setSel} />)}
            </ul>
          </section>
        )
      })}

      <p className="tf-note">
        La etapa sale de lo que ya está cargado: calls y notas de Fase 2, el plan y lo anotado en el upsell del proyecto. Para cargar una call,
        armar el plan o anotar una oferta, tocá el proyecto: ahí está la ficha con todo.
      </p>
    </div>
  )
}
