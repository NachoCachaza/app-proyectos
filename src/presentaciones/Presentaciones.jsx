import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useApp } from '../ui.jsx'
import { I2 } from '../ui/icons2.jsx'
import ProyectoAvatar from '../ui/ProyectoAvatar.jsx'
import { esSoloLectura } from '../lib/soloLectura.js'
import { puedeVerFase2, puedeEditarFase2, marcarBorrada } from '../lib/fase2.js'
import {
  RONDAS_PRESENTACION, MAX_RAMAS, MAX_COMOS, presentaciones, normalizarPresentacion, borradorPresentacion,
  nuevaRama, nuevoComo, layoutArbol, pasosPresentacion, camara, curva,
} from '../lib/presentaciones.js'

/*
 * Presentaciones (menú, debajo de Fase 2). Una lista por cliente, un editor con el árbol en vivo al costado
 * y el modo presentación: pantalla completa, la cámara viaja del objetivo a cada rama y sus "cómo", y cierra
 * con el mapa entero y la ecuación de valor. Teclas: → / espacio avanza, ← vuelve, Esc sale.
 * El modelo y el guion viven en src/lib/presentaciones.js.
 */

const SF = `-apple-system,BlinkMacSystemFont,'SF Pro Display','SF Pro Text','Helvetica Neue',Arial,sans-serif`
const AZUL = '#0A63E8'
const NIEBLA = '#D6E6FF'
const TINTA = '#1d1d1f'

const CSS = `
.pz{padding:30px clamp(16px,3vw,40px) 72px;min-height:100%}
.pz-top{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:22px}
.pz-top h1{font-size:30px;letter-spacing:-.03em}
.pz-top p{margin:6px 0 0;color:var(--text-dim);font-size:14px;max-width:620px;line-height:1.5}
.pz-new{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px;border-radius:14px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border)}
.pz-new select{height:36px;border-radius:10px;padding:0 10px;background:var(--bg-elevated);border:1px solid var(--border);font-size:13px;max-width:260px}
.pz-btn{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 14px;border-radius:10px;font-size:13px;font-weight:650;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border);transition:transform .16s var(--e),background .2s}
.pz-btn:hover:not(:disabled){background:var(--card)}
.pz-btn:active:not(:disabled){transform:scale(.97)}
.pz-btn:disabled{opacity:.5;cursor:default}
.pz-btn.pri{background:${AZUL};color:#fff;box-shadow:none}
.pz-btn.pri:hover:not(:disabled){background:#0857cc}
.pz-btn.dan{color:var(--red)}
.pz-btn svg{width:16px;height:16px}
.pz-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
.pz-card{position:relative;display:grid;gap:12px;padding:16px;border-radius:18px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border);text-align:left;cursor:pointer;transition:transform .3s var(--e),box-shadow .3s}
.pz-card:hover{transform:translateY(-2px);box-shadow:inset 0 0 0 1px var(--border),0 16px 34px -22px rgba(0,0,0,.45)}
.pz-card-h{display:flex;align-items:center;gap:10px;min-width:0}
.pz-card-h>span:first-child{flex:none}
.pz-card-h b{display:block;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pz-card-h small{display:block;font-size:12px;color:var(--text-dim)}
.pz-obj{margin:0;font-size:15px;font-weight:600;line-height:1.35;letter-spacing:-.01em}
.pz-meta{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.pz-pill{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:999px;font-size:11.5px;font-weight:650;background:var(--bg-elevated);color:var(--text-dim)}
.pz-pill.az{background:color-mix(in srgb,${AZUL} 14%,transparent);color:${AZUL}}
.pz-mini{height:130px;border-radius:12px;overflow:hidden;background:#fff;box-shadow:inset 0 0 0 1px var(--border);position:relative}
.pz-vacio{padding:40px;border-radius:18px;border:2px dashed var(--border);text-align:center;color:var(--text-dim);font-size:14px;line-height:1.6}
.pz-ed{display:grid;grid-template-columns:minmax(340px,440px) minmax(0,1fr);gap:18px;align-items:start}
.pz-form{display:grid;gap:14px}
.pz-sec{display:grid;gap:10px;padding:14px;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border)}
.pz-sec>h3{font-size:11.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--text-dim)}
.pz-f{display:grid;gap:5px}
.pz-f>span{font-size:12px;font-weight:600;color:var(--text-dim)}
.pz-f input,.pz-f textarea,.pz-f select{width:100%;border-radius:10px;padding:8px 10px;background:var(--bg-elevated);border:1px solid var(--border);font-size:13.5px;line-height:1.45}
.pz-f textarea{resize:vertical;min-height:58px}
.pz-f input:focus,.pz-f textarea:focus{outline:2px solid color-mix(in srgb,${AZUL} 55%,transparent);outline-offset:0}
.pz-rama{display:grid;gap:9px;padding:12px;border-radius:14px;background:var(--bg-elevated);box-shadow:inset 3px 0 0 ${AZUL}}
.pz-rama-h{display:flex;align-items:center;gap:8px}
.pz-rama-h .n{flex:none;font:700 12px/1 ${SF};color:${AZUL};width:26px}
.pz-rama-h input{flex:1;min-width:0;height:34px;border-radius:9px;padding:0 10px;background:var(--card);border:1px solid var(--border);font-size:14px;font-weight:650}
.pz-ic{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:8px;color:var(--text-dim);flex:none}
.pz-ic:hover:not(:disabled){background:var(--card);color:var(--text)}
.pz-ic:disabled{opacity:.3;cursor:default}
.pz-two{display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:8px}
.pz-como{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;padding:8px;border-radius:10px;background:var(--card)}
.pz-como input{height:30px;border-radius:8px;padding:0 9px;background:var(--bg-elevated);border:1px solid var(--border);font-size:13px}
.pz-como input.d{grid-column:1/-1;font-size:12.5px;color:var(--text-dim)}
.pz-add{justify-self:start;font-size:12.5px;font-weight:650;color:${AZUL};padding:4px 2px}
.pz-add:disabled{opacity:.4;cursor:default}
.pz-prev{position:sticky;top:16px;display:grid;gap:10px}
.pz-lienzo{position:relative;height:min(72vh,720px);border-radius:20px;overflow:hidden;background:#fff;box-shadow:inset 0 0 0 1px var(--border),0 24px 60px -40px rgba(0,0,0,.5)}
.pz-hint{font-size:12px;color:var(--text-faint)}
.pz-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:flex-end}
.pz-back{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--text-dim);margin-bottom:14px}
.pz-back:hover{color:var(--text)}
.pz-guardado{font-size:12px;color:var(--text-faint)}
@media (max-width:980px){.pz-ed{grid-template-columns:1fr}.pz-prev{position:static}}

/* ───── Escenario (lo que ve el cliente): marca Insights, tema claro ───── */
.pzs{position:fixed;inset:0;z-index:10000;background:#fff;color:${TINTA};font-family:${SF};overflow:hidden;cursor:default;user-select:none}
.pzs *{box-sizing:border-box}
.pzs-mundo{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.pzs-svg{position:absolute;left:0;top:0;overflow:visible;width:1px;height:1px}
.pzs-n{position:absolute;display:flex;flex-direction:column;justify-content:center;gap:6px;border-radius:24px;transition:opacity .6s ease,filter .6s ease}
.pzs-n.apagado{opacity:.22;filter:saturate(.4)}
.pzs-lbl{font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${AZUL}}
.pzs-raiz{padding:26px 30px;background:${NIEBLA};text-align:center;align-items:center;box-shadow:0 0 0 1.5px color-mix(in srgb,${AZUL} 40%,transparent),0 30px 80px -30px rgba(10,99,232,.55)}
.pzs-raiz h2{margin:0;font-size:30px;line-height:1.12;font-weight:650;letter-spacing:-.03em;color:${TINTA}}
.pzs-raiz p{margin:4px 0 0;font-size:14.5px;line-height:1.4;color:#3a3a3f}
.pzs-halo{position:absolute;inset:-14px;border-radius:34px;border:1.5px solid ${AZUL};opacity:0;pointer-events:none}
.pzs-rama{padding:18px 20px;background:#fff;box-shadow:0 0 0 1px #e4e4e9,0 22px 50px -30px rgba(0,0,0,.35)}
.pzs-rama.marca{box-shadow:0 0 0 2px ${AZUL},0 26px 60px -26px rgba(10,99,232,.5)}
.pzs-rama h3{margin:0;font-size:21px;line-height:1.15;font-weight:650;letter-spacing:-.02em}
.pzs-rama p{margin:0;font-size:13px;line-height:1.4;color:#6e6e73;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pzs-chips{display:flex;gap:6px;flex-wrap:wrap}
.pzs-chip{display:inline-flex;align-items:center;height:22px;padding:0 9px;border-radius:999px;background:#F5F5F7;font-size:11.5px;font-weight:600;color:#3a3a3f;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.pzs-chip.az{background:${NIEBLA};color:${AZUL}}
.pzs-como{padding:14px 16px;background:#F5F5F7;border-radius:18px}
.pzs-como h4{margin:0;font-size:16px;line-height:1.2;font-weight:600;letter-spacing:-.01em}
.pzs-como p{margin:0;font-size:12px;line-height:1.35;color:#6e6e73;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pzs-num{font:700 12px/1 ${SF};color:${AZUL};letter-spacing:.06em}
.pzs-grilla{position:absolute;inset:-50%;background-image:radial-gradient(#d9d9e0 1.1px,transparent 1.2px);background-size:34px 34px;opacity:.7;pointer-events:none}
.pzs-capa{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;padding:6vh 6vw}
.pzs-portada{text-align:center;max-width:1100px}
.pzs-portada .pzs-lbl{font-size:13px}
.pzs-portada h1{margin:18px 0 0;font-size:clamp(44px,7vw,96px);line-height:1;font-weight:650;letter-spacing:-.04em}
.pzs-portada p{margin:22px auto 0;font-size:clamp(18px,1.8vw,26px);line-height:1.4;color:#6e6e73;max-width:780px}
.pzs-portada p b{color:${TINTA};font-weight:600}
.pzs-hoy{max-width:900px}
.pzs-hoy h2{margin:16px 0 0;font-size:clamp(30px,4vw,56px);line-height:1.1;font-weight:600;letter-spacing:-.03em}
.pzs-cap{position:absolute;left:clamp(20px,4vw,56px);bottom:clamp(54px,8vh,90px);max-width:min(560px,44vw);pointer-events:none}
.pzs-cap .pzs-lbl{display:block;margin-bottom:8px}
.pzs-cap h2{margin:0;font-size:clamp(22px,2.3vw,34px);line-height:1.12;font-weight:650;letter-spacing:-.03em}
.pzs-cap p{margin:8px 0 0;font-size:15px;line-height:1.45;color:#6e6e73}
.pzs-valor{width:min(1120px,92vw);padding:clamp(26px,4vh,44px);border-radius:32px;background:rgba(255,255,255,.92);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 0 0 1px #e4e4e9,0 40px 120px -40px rgba(0,0,0,.35);pointer-events:auto}
.pzs-valor h2{margin:8px 0 0;font-size:clamp(28px,3.4vw,48px);line-height:1.05;font-weight:650;letter-spacing:-.035em}
.pzs-ec{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:26px}
.pzs-pal{display:grid;gap:10px;padding:18px 20px;border-radius:20px;background:#F5F5F7}
.pzs-pal-h{display:flex;align-items:center;justify-content:space-between;gap:10px}
.pzs-pal-h b{font-size:15px;font-weight:650}
.pzs-pal-h span{font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${AZUL}}
.pzs-pal p{margin:0;font-size:14.5px;line-height:1.4;color:#3a3a3f;min-height:20px}
.pzs-barra{height:8px;border-radius:99px;background:#e4e4e9;overflow:hidden}
.pzs-barra i{display:block;height:100%;border-radius:99px;background:${AZUL}}
.pzs-formula{display:flex;align-items:center;justify-content:center;gap:clamp(10px,2vw,22px);margin-top:24px;flex-wrap:wrap;font-size:clamp(15px,1.4vw,19px);font-weight:600}
.pzs-frac{display:inline-grid;text-align:center;gap:6px}
.pzs-frac>span:first-child{padding-bottom:6px;border-bottom:2px solid ${TINTA}}
.pzs-frac small{font-size:inherit;color:${AZUL}}
.pzs-cierre{margin:22px 0 0;text-align:center;font-size:clamp(17px,1.6vw,22px);line-height:1.4;color:#3a3a3f}
.pzs-cierre b{color:${TINTA}}
.pzs-ui{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;justify-content:space-between;padding:20px clamp(20px,3vw,40px);pointer-events:none}
.pzs-marca{font:700 22px/1 ${SF};letter-spacing:-.045em;color:${TINTA}}
.pzs-marca i{font-style:normal;color:${AZUL}}
.pzs-cliente{font-size:13px;font-weight:600;color:#6e6e73}
.pzs-ctl{position:absolute;right:clamp(16px,3vw,36px);bottom:22px;display:flex;align-items:center;gap:8px}
.pzs-ctl button{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:#F5F5F7;color:${TINTA};border:0;cursor:pointer;transition:background .2s,transform .16s}
.pzs-ctl button:hover{background:#EDEDF0}
.pzs-ctl button:active{transform:scale(.95)}
.pzs-ctl button svg{width:18px;height:18px}
.pzs-ctl span{font:600 12px/1 ${SF};color:#6e6e73;min-width:52px;text-align:center;font-variant-numeric:tabular-nums}
.pzs-prog{position:absolute;left:0;bottom:0;height:3px;background:${AZUL}}
.pzs-tecla{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);font-size:12.5px;color:#8e8e93}
.pzs-tecla kbd{display:inline-block;padding:2px 7px;margin:0 2px;border-radius:6px;background:#F5F5F7;font:600 11px/1.4 ${SF};color:${TINTA}}
.pzs.mini{position:absolute;inset:0;z-index:auto;cursor:inherit}
@keyframes pzs-flujo{to{stroke-dashoffset:-40}}
.pzs-flujo{animation:pzs-flujo 1.2s linear infinite}
@media (prefers-reduced-motion:reduce){.pzs-flujo{animation:none}}
@media (max-width:760px){.pzs-ec{grid-template-columns:1fr}.pzs-cap{max-width:none;right:20px;bottom:80px}}
`

const ease = [0.65, 0, 0.35, 1]
const Marca = () => <span className="pzs-marca">insights<i>.</i></span>
const dos = (n) => String(n + 1).padStart(2, '0')
const rondaLabel = (k) => (RONDAS_PRESENTACION.find((r) => r.key === k) || {}).label || ''

/* ───────────────────────────── El árbol ───────────────────────────── */

function Arbol({ nodos, visibles, marca, animar = true }) {
  const porId = useMemo(() => new Map(nodos.map((n) => [n.id, n])), [nodos])
  const ver = visibles ? new Set(visibles) : null
  const visible = (id) => !ver || ver.has(id)
  // Con una rama marcada, todo lo que no es esa rama (ni el objetivo) se apaga.
  const encendido = (n) => !marca || marca === 'raiz' || n.id === 'raiz' || n.id === marca || n.padre === marca
  const reducir = useReducedMotion() || !animar
  const lineas = nodos.filter((n) => n.padre && visible(n.id))
  return (
    <>
      <svg className="pzs-svg" aria-hidden="true">
        {lineas.map((n) => {
          const d = curva(porId.get(n.padre), n)
          const activa = marca && marca !== 'raiz' && (n.id === marca || n.padre === marca)
          const fuerte = n.tipo === 'rama'
          return (
            <g key={`l-${n.id}`} style={{ opacity: encendido(n) ? 1 : 0.18, transition: 'opacity .6s' }}>
              <motion.path d={d} fill="none" stroke={fuerte ? AZUL : '#b9cff5'} strokeWidth={fuerte ? 3 : 2} strokeLinecap="round"
                initial={reducir ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease, delay: n.tipo === 'como' ? 0.15 + n.indice * 0.12 : 0.2 }} />
              {activa && !reducir ? <path className="pzs-flujo" d={d} fill="none" stroke="#fff" strokeWidth={fuerte ? 3 : 2} strokeDasharray="4 16" strokeLinecap="round" opacity=".9" /> : null}
            </g>
          )
        })}
      </svg>
      <AnimatePresence initial={!reducir}>
        {nodos.filter((n) => visible(n.id)).map((n) => (
          <motion.div key={n.id} className={`pzs-n pzs-${n.tipo}${encendido(n) ? '' : ' apagado'}${marca === n.id ? ' marca' : ''}`}
            style={{ left: n.x - n.w / 2, top: n.y - n.h / 2, width: n.w, minHeight: n.h }}
            initial={reducir ? false : { opacity: 0, scale: 0.6, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.7, ease, delay: n.tipo === 'como' ? 0.45 + n.indice * 0.12 : n.tipo === 'rama' ? 0.55 : 0 }}>
            {n.tipo === 'raiz' ? (
              <>
                {!reducir ? [0, 1].map((k) => (
                  <motion.span key={k} className="pzs-halo" animate={{ opacity: [0.5, 0], scale: [1, 1.22] }} transition={{ duration: 2.8, repeat: Infinity, delay: k * 1.4, ease: 'easeOut' }} />
                )) : null}
                <span className="pzs-lbl">Objetivo</span>
                <h2>{n.titulo}</h2>
                {n.detalle ? <p>{n.detalle}</p> : null}
              </>
            ) : n.tipo === 'rama' ? (
              <>
                <span className="pzs-num">{dos(n.indice)}</span>
                <h3>{n.titulo}</h3>
                {n.detalle ? <p>{n.detalle}</p> : null}
                {n.resultado || n.semanas ? (
                  <span className="pzs-chips">
                    {n.resultado ? <span className="pzs-chip az" title={n.resultado}>→ {n.resultado}</span> : null}
                    {n.semanas ? <span className="pzs-chip">{n.semanas} sem</span> : null}
                  </span>
                ) : null}
              </>
            ) : (
              <>
                <span className="pzs-lbl" style={{ fontSize: 10.5 }}>Cómo</span>
                <h4>{n.titulo}</h4>
                {n.detalle ? <p>{n.detalle}</p> : null}
              </>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </>
  )
}

function useTamano(ref) {
  const [t, setT] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const medir = () => setT({ w: el.clientWidth, h: el.clientHeight })
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return t
}

/** El árbol entero quieto, encuadrado en su caja (vista previa del editor y de las tarjetas). */
function Vista({ p, margen = 40 }) {
  const ref = useRef(null)
  const { w, h } = useTamano(ref)
  const nodos = useMemo(() => layoutArbol(p), [p])
  const c = camara(nodos, null, w, h, { margen, max: 1 })
  return (
    <div ref={ref} className="pzs mini" aria-hidden="true">
      <div className="pzs-grilla" />
      {w ? (
        <div className="pzs-mundo" style={{ transform: `translate(${c.x}px,${c.y}px) scale(${c.s})`, transition: 'transform .5s cubic-bezier(.65,0,.35,1)' }}>
          <Arbol nodos={nodos} visibles={null} marca={null} animar={false} />
        </div>
      ) : null}
    </div>
  )
}

/* ───────────────────────── Modo presentación ───────────────────────── */

const Flecha = ({ izq }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={izq ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
)

function Leyenda({ paso, p }) {
  const r = paso.rama ? p.ramas.find((x) => x.id === paso.rama) : null
  const i = r ? p.ramas.indexOf(r) : -1
  let lbl = ''
  let tit = ''
  let sub = ''
  if (paso.tipo === 'objetivo') { lbl = 'A dónde vamos'; tit = p.objetivo; sub = 'Todo lo que sigue existe para llegar acá.' }
  if (paso.tipo === 'rama') { lbl = `Para llegar · ${dos(i)} de ${dos(p.ramas.length - 1)}`; tit = r.titulo; sub = r.porQue }
  if (paso.tipo === 'comos') { lbl = `Cómo lo hacemos · ${dos(i)}`; tit = r.comos.map((c) => c.titulo).join(' · '); sub = r.resultado ? `Lo que destraba: ${r.resultado}` : '' }
  if (paso.tipo === 'mapa') {
    const n = p.ramas.reduce((s, x) => s + x.comos.length, 0)
    lbl = 'El mapa completo'
    tit = `${p.ramas.length} ${p.ramas.length === 1 ? 'rama' : 'ramas'}, ${n} ${n === 1 ? 'paso concreto' : 'pasos concretos'}, un solo objetivo.`
  }
  if (!tit) return null
  return (
    <motion.div className="pzs-cap" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }} transition={{ duration: 0.5, ease, delay: 0.25 }}>
      <span className="pzs-lbl">{lbl}</span>
      <h2>{tit}</h2>
      {sub ? <p>{sub}</p> : null}
    </motion.div>
  )
}

function Palanca({ nombre, flecha, texto, lleno, i }) {
  return (
    <motion.div className="pzs-pal" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.25 + i * 0.12 }}>
      <div className="pzs-pal-h"><b>{nombre}</b><span>{flecha}</span></div>
      {texto ? <p>{texto}</p> : null}
      <div className="pzs-barra"><motion.i initial={{ width: '50%' }} animate={{ width: `${lleno}%` }} transition={{ duration: 1.2, ease, delay: 0.6 + i * 0.12 }} /></div>
    </motion.div>
  )
}

function Valor({ p }) {
  const v = p.valor
  return (
    <motion.div className="pzs-valor" initial={{ opacity: 0, scale: 0.96, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.7, ease }}>
      <span className="pzs-lbl">Por qué esto vale tanto</span>
      <h2>Todo el resultado. Nada del esfuerzo.</h2>
      <div className="pzs-ec">
        <Palanca i={0} nombre="El resultado" flecha="Al máximo" texto={v.resultado || p.objetivo} lleno={100} />
        <Palanca i={1} nombre="La certeza de lograrlo" flecha="Al máximo" texto={v.certeza} lleno={94} />
        <Palanca i={2} nombre="El tiempo" flecha="Al mínimo" texto={v.tiempo} lleno={22} />
        <Palanca i={3} nombre="Tu esfuerzo" flecha="Casi cero" texto={v.esfuerzo} lleno={4} />
      </div>
      <motion.div className="pzs-formula" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3, duration: 0.6 }}>
        <span>Valor =</span>
        <span className="pzs-frac"><span>Resultado × Certeza</span><span>Tiempo × <small>Tu esfuerzo ≈ 0</small></span></span>
      </motion.div>
      <motion.p className="pzs-cierre" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.7, duration: 0.6 }}>
        <b>Vos ponés el objetivo. Nosotros, todo lo demás.</b>{p.cierre ? <><br />{p.cierre}</> : null}
      </motion.p>
    </motion.div>
  )
}

function Presentador({ p, cliente, onSalir }) {
  const ref = useRef(null)
  const { w, h } = useTamano(ref)
  const nodos = useMemo(() => layoutArbol(p), [p])
  const pasos = useMemo(() => pasosPresentacion(p), [p])
  const [i, setI] = useState(0)
  const reducir = useReducedMotion()
  const paso = pasos[Math.min(i, pasos.length - 1)]
  const ir = useCallback((d) => setI((x) => Math.max(0, Math.min(pasos.length - 1, x + d))), [pasos.length])
  const salir = useRef(onSalir)
  salir.current = onSalir

  useEffect(() => {
    const el = ref.current
    let entro = false
    if (el && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().then(() => { entro = true }).catch(() => {})
    const tecla = (e) => {
      if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); ir(1) }
      else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); ir(-1) }
      else if (e.key === 'Home') setI(0)
      else if (e.key === 'End') setI(pasos.length - 1)
      else if (e.key === 'Escape') salir.current()
    }
    // Si sale de pantalla completa con Esc del navegador, se cierra la presentación.
    const fuera = () => { if (entro && !document.fullscreenElement) salir.current() }
    window.addEventListener('keydown', tecla)
    document.addEventListener('fullscreenchange', fuera)
    return () => {
      window.removeEventListener('keydown', tecla)
      document.removeEventListener('fullscreenchange', fuera)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [ir, pasos.length])

  // La leyenda de abajo a la izquierda ocupa lugar: en los pasos con leyenda el árbol se corre a la derecha.
  const conLeyenda = ['objetivo', 'rama', 'comos'].includes(paso.tipo)
  const correr = (conLeyenda || paso.tipo === 'mapa') && w > 900
  const portada = paso.tipo === 'portada' || paso.tipo === 'hoy'
  const c0 = camara(nodos, paso.foco, correr ? w * 0.62 : w, h, { margen: 110, max: paso.tipo === 'objetivo' ? 1.5 : 1.15 })
  const c = correr ? { ...c0, x: c0.x + w * 0.38 } : c0
  const cam = portada ? { x: c.x, y: c.y + h * 0.12, s: c.s * 0.7 } : c

  return (
    <div ref={ref} className="pzs" role="dialog" aria-label={`Presentación: ${p.titulo}`} onClick={(e) => { if (!e.target.closest('button')) ir(1) }}>
      <style>{CSS}</style>
      <motion.div className="pzs-grilla" animate={{ x: (cam.x % 34) - 17, y: (cam.y % 34) - 17 }} transition={{ duration: reducir ? 0 : 1.3, ease }} />
      {w ? (
        <motion.div className="pzs-mundo" initial={false}
          animate={{ x: cam.x, y: cam.y, scale: cam.s, opacity: portada ? 0 : paso.tipo === 'valor' ? 0.35 : 1, filter: paso.tipo === 'valor' ? 'blur(3px)' : 'blur(0px)' }}
          transition={{ duration: reducir ? 0 : 1.3, ease }}>
          <Arbol nodos={nodos} visibles={paso.visibles} marca={paso.marca} />
        </motion.div>
      ) : null}

      <div className="pzs-capa">
        <AnimatePresence mode="wait">
          {paso.tipo === 'portada' ? (
            <motion.div key="portada" className="pzs-portada" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -24, filter: 'blur(6px)' }} transition={{ duration: 0.8, ease }}>
              <span className="pzs-lbl">{cliente} · {rondaLabel(p.ronda)}</span>
              <h1>El camino a<br />tu próximo nivel.</h1>
              <p>No es una lista de tareas. Es un mapa: empieza en <b>lo que querés lograr</b> y baja, rama por rama, a <b>cómo lo vamos a hacer</b>.</p>
            </motion.div>
          ) : paso.tipo === 'hoy' ? (
            <motion.div key="hoy" className="pzs-portada pzs-hoy" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94, filter: 'blur(6px)' }} transition={{ duration: 0.8, ease }}>
              <span className="pzs-lbl">Dónde estamos hoy</span>
              <h2>{p.hoy}</h2>
            </motion.div>
          ) : paso.tipo === 'valor' ? <Valor key="valor" p={p} /> : null}
        </AnimatePresence>
      </div>

      <AnimatePresence>{conLeyenda || paso.tipo === 'mapa' ? <Leyenda key={i} paso={paso} p={p} /> : null}</AnimatePresence>

      <div className="pzs-ui"><Marca /><span className="pzs-cliente">{cliente}</span></div>
      {i === 0 ? <div className="pzs-tecla">Tocá la pantalla o <kbd>→</kbd> para avanzar · <kbd>Esc</kbd> para salir</div> : null}
      <div className="pzs-ctl">
        <button type="button" aria-label="Anterior" onClick={() => ir(-1)}><Flecha izq /></button>
        <span>{i + 1} / {pasos.length}</span>
        <button type="button" aria-label="Siguiente" onClick={() => ir(1)}><Flecha /></button>
        <button type="button" aria-label="Salir" onClick={() => salir.current()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      </div>
      <motion.div className="pzs-prog" animate={{ width: `${((i + 1) / pasos.length) * 100}%` }} transition={{ duration: 0.6, ease }} />
    </div>
  )
}

/* ───────────────────────────── Editor ───────────────────────────── */

const mover = (lista, i, d) => {
  const j = i + d
  if (j < 0 || j >= lista.length) return lista
  const out = [...lista]
  ;[out[i], out[j]] = [out[j], out[i]]
  return out
}

function Campo({ label, value, onChange, area, disabled, placeholder, maxLength }) {
  return (
    <label className="pz-f">
      <span>{label}</span>
      {area
        ? <textarea value={value || ''} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder} maxLength={maxLength} rows={2} />
        : <input value={value || ''} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder={placeholder} maxLength={maxLength} />}
    </label>
  )
}

function Editor({ inicial, project, puede, store, myId, items, onVolver, onPresentar, onBorrar }) {
  const [b, setB] = useState(inicial)
  const [guardado, setGuardado] = useState('')
  const primera = useRef(true)
  const norm = useMemo(() => normalizarPresentacion(b), [b])
  useEffect(() => {
    if (primera.current) { primera.current = false; return undefined }
    if (!puede || !norm) return undefined
    setGuardado('Guardando…')
    const t = setTimeout(() => {
      const ahora = new Date().toISOString()
      store.patch(norm.id, (x) => ({ ...x, ...norm, at: x.at || norm.at, updatedAt: ahora, by: myId || null }))
      setGuardado('Guardado')
    }, 600)
    return () => clearTimeout(t)
  }, [norm]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setB((x) => ({ ...x, [k]: v }))
  const setValor = (k, v) => setB((x) => ({ ...x, valor: { ...x.valor, [k]: v } }))
  const setRama = (i, f) => setB((x) => ({ ...x, ramas: x.ramas.map((r, j) => (j === i ? f(r) : r)) }))
  const setComo = (i, j, k, v) => setRama(i, (x) => ({ ...x, comos: x.comos.map((y, n) => (n === j ? { ...y, [k]: v } : y)) }))
  const off = !puede

  const rehacer = () => {
    if (!window.confirm('¿Rehacer el árbol con lo último de la Fase 2? Se reemplaza lo que escribiste acá.')) return
    const nuevo = borradorPresentacion({ project, items, ronda: b.ronda, by: myId })
    setB((x) => ({ ...nuevo, id: x.id, titulo: x.titulo, at: x.at }))
  }

  return (
    <div className="pz">
      <button type="button" className="pz-back" onClick={onVolver}>← Presentaciones</button>
      <div className="pz-top">
        <div>
          <h1>{b.titulo || 'Presentación'}</h1>
          <p>{(project && (project.client || project.name)) || 'Proyecto'} · editá a la izquierda y mirá el árbol a la derecha.</p>
        </div>
        <div className="pz-bar">
          <span className="pz-guardado">{off ? 'Sólo lectura' : guardado}</span>
          {puede ? <button type="button" className="pz-btn" onClick={rehacer}>Rehacer con la Fase 2</button> : null}
          {puede ? <button type="button" className="pz-btn dan" onClick={onBorrar}>Borrar</button> : null}
          <button type="button" className="pz-btn pri" onClick={() => onPresentar(norm)} disabled={!norm}><I2.tree /> Presentar</button>
        </div>
      </div>
      <div className="pz-ed">
        <div className="pz-form">
          <section className="pz-sec">
            <h3>La presentación</h3>
            <Campo label="Título" value={b.titulo} onChange={(v) => set('titulo', v)} disabled={off} maxLength={90} />
            <label className="pz-f"><span>Qué se presenta</span>
              <select value={b.ronda} onChange={(e) => set('ronda', e.target.value)} disabled={off}>
                {RONDAS_PRESENTACION.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </label>
          </section>
          <section className="pz-sec">
            <h3>El centro del árbol</h3>
            <Campo label="Dónde está hoy (opcional, abre la presentación)" value={b.hoy} onChange={(v) => set('hoy', v)} area disabled={off} maxLength={280} placeholder="Hoy todo pasa por WhatsApp y planillas…" />
            <Campo label="Objetivo del cliente" value={b.objetivo} onChange={(v) => set('objetivo', v)} disabled={off} maxLength={140} placeholder="Duplicar las ventas sin sumar gente" />
            <Campo label="Cómo se ve cuando lo logra (opcional)" value={b.objetivoDetalle} onChange={(v) => set('objetivoDetalle', v)} area disabled={off} maxLength={280} />
          </section>
          <section className="pz-sec">
            <h3>Ramas: para llegar hay que…</h3>
            {b.ramas.map((r, i) => (
              <div key={r.id} className="pz-rama">
                <div className="pz-rama-h">
                  <span className="n">{dos(i)}</span>
                  <input value={r.titulo} placeholder="Qué hay que lograr" onChange={(e) => setRama(i, (x) => ({ ...x, titulo: e.target.value }))} disabled={off} maxLength={90} aria-label={`Rama ${i + 1}`} />
                  <button type="button" className="pz-ic" aria-label="Subir" disabled={off || i === 0} onClick={() => set('ramas', mover(b.ramas, i, -1))}>↑</button>
                  <button type="button" className="pz-ic" aria-label="Bajar" disabled={off || i === b.ramas.length - 1} onClick={() => set('ramas', mover(b.ramas, i, 1))}>↓</button>
                  <button type="button" className="pz-ic" aria-label="Sacar rama" disabled={off} onClick={() => set('ramas', b.ramas.filter((_, j) => j !== i))}>✕</button>
                </div>
                <Campo label="Por qué hace falta" value={r.porQue} onChange={(v) => setRama(i, (x) => ({ ...x, porQue: v }))} area disabled={off} maxLength={280} />
                <div className="pz-two">
                  <Campo label="Qué destraba" value={r.resultado} onChange={(v) => setRama(i, (x) => ({ ...x, resultado: v }))} disabled={off} maxLength={160} />
                  <label className="pz-f"><span>Semanas</span>
                    <input type="number" min="0" max="99" value={r.semanas || ''} onChange={(e) => setRama(i, (x) => ({ ...x, semanas: Number(e.target.value) || 0 }))} disabled={off} />
                  </label>
                </div>
                {r.comos.map((c, j) => (
                  <div key={c.id} className="pz-como">
                    <input value={c.titulo} placeholder="Cómo lo hacemos" onChange={(e) => setComo(i, j, 'titulo', e.target.value)} disabled={off} maxLength={90} aria-label="Cómo" />
                    <button type="button" className="pz-ic" aria-label="Sacar" disabled={off} onClick={() => setRama(i, (x) => ({ ...x, comos: x.comos.filter((_, k) => k !== j) }))}>✕</button>
                    <input className="d" value={c.detalle} placeholder="Detalle (opcional)" onChange={(e) => setComo(i, j, 'detalle', e.target.value)} disabled={off} maxLength={280} aria-label="Detalle" />
                  </div>
                ))}
                <button type="button" className="pz-add" disabled={off || r.comos.length >= MAX_COMOS} onClick={() => setRama(i, (x) => ({ ...x, comos: [...x.comos, nuevoComo('')] }))}>+ Cómo</button>
              </div>
            ))}
            <button type="button" className="pz-add" disabled={off || b.ramas.length >= MAX_RAMAS} onClick={() => set('ramas', [...b.ramas, nuevaRama('')])}>+ Rama</button>
          </section>
          <section className="pz-sec">
            <h3>El cierre: la ecuación de valor</h3>
            <Campo label="El resultado" value={b.valor.resultado} onChange={(v) => setValor('resultado', v)} disabled={off} maxLength={160} placeholder={b.objetivo} />
            <Campo label="Por qué es seguro que funciona" value={b.valor.certeza} onChange={(v) => setValor('certeza', v)} disabled={off} maxLength={160} />
            <Campo label="En cuánto tiempo" value={b.valor.tiempo} onChange={(v) => setValor('tiempo', v)} disabled={off} maxLength={120} placeholder="6 semanas" />
            <Campo label="Su esfuerzo" value={b.valor.esfuerzo} onChange={(v) => setValor('esfuerzo', v)} disabled={off} maxLength={160} />
            <Campo label="Próximo paso (última línea)" value={b.cierre} onChange={(v) => set('cierre', v)} disabled={off} maxLength={160} />
          </section>
        </div>
        <div className="pz-prev">
          <div className="pz-lienzo">{norm ? <Vista p={norm} /> : null}</div>
          <span className="pz-hint">{norm ? `${pasosPresentacion(norm).length} pasos · las ramas y los cómo sin título no se muestran.` : 'Escribí el objetivo para ver el árbol.'}</span>
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────────── Pantalla ───────────────────────────── */

export default function Presentaciones() {
  const { data, myId, fase2Store } = useApp()
  const me = (data.team || []).find((u) => u.id === myId) || null
  const puede = !!fase2Store && !esSoloLectura() && (!me || puedeEditarFase2(me))
  const items = fase2Store?.items || []
  const lista = useMemo(() => presentaciones(items), [items])
  const proyectos = useMemo(() => (data.projects || []).filter((p) => p && !p.deletedAt && p.kind !== 'interno')
    .sort((a, b) => String(a.client || a.name).localeCompare(String(b.client || b.name))), [data.projects])
  const porId = useMemo(() => new Map((data.projects || []).map((p) => [p.id, p])), [data.projects])
  const [abierta, setAbierta] = useState(null)
  const [enVivo, setEnVivo] = useState(null)
  const [pid, setPid] = useState('')
  const [ronda, setRonda] = useState('fase2')
  const cerrar = useCallback(() => setEnVivo(null), [])

  if (me && !puedeVerFase2(me)) {
    return <div className="pz"><style>{CSS}</style><p style={{ color: 'var(--text-dim)' }}>Esta sección es sólo para el equipo comercial.</p></div>
  }

  const nombre = (p) => (p ? p.client || p.name : 'Proyecto')
  const crear = async () => {
    const project = porId.get(pid)
    if (!project || !puede) return
    const p = borradorPresentacion({ project, items, ronda, by: myId || null })
    const r = await fase2Store.create(p)
    if (!(r && r.error)) setAbierta(p.id)
  }
  const actual = abierta ? lista.find((x) => x.id === abierta) : null
  const escenario = enVivo ? createPortal(<Presentador p={enVivo} cliente={nombre(porId.get(enVivo.projectId))} onSalir={cerrar} />, document.body) : null

  if (actual) {
    return (
      <>
        <style>{CSS}</style>
        <Editor key={actual.id} inicial={actual} project={porId.get(actual.projectId)} puede={puede} store={fase2Store} myId={myId} items={items}
          onVolver={() => setAbierta(null)} onPresentar={setEnVivo}
          onBorrar={() => { if (window.confirm('¿Borrar esta presentación?')) { fase2Store.patch(actual.id, (x) => marcarBorrada(x)); setAbierta(null) } }} />
        {escenario}
      </>
    )
  }

  return (
    <div className="pz">
      <style>{CSS}</style>
      <div className="pz-top">
        <div>
          <h1>Presentaciones</h1>
          <p>Un árbol en vez de slides: en el centro lo que el cliente quiere lograr y, rama por rama, cómo lo hacemos nosotros. Se arma solo con lo que ya sabemos de su Fase 2.</p>
        </div>
        {puede ? (
          <div className="pz-new">
            <select value={pid} onChange={(e) => setPid(e.target.value)} aria-label="Cliente">
              <option value="">Elegí un cliente…</option>
              {proyectos.map((p) => <option key={p.id} value={p.id}>{p.client && p.client !== p.name ? `${p.client} · ${p.name}` : p.name}</option>)}
            </select>
            <select value={ronda} onChange={(e) => setRonda(e.target.value)} aria-label="Qué se presenta">
              {RONDAS_PRESENTACION.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
            <button type="button" className="pz-btn pri" onClick={crear} disabled={!pid}><I2.tree /> Armar presentación</button>
          </div>
        ) : null}
      </div>
      {lista.length ? (
        <div className="pz-grid">
          {lista.map((p) => {
            const proj = porId.get(p.projectId)
            return (
              <div key={p.id} className="pz-card" role="button" tabIndex={0} onClick={() => setAbierta(p.id)} onKeyDown={(e) => { if (e.key === 'Enter') setAbierta(p.id) }}>
                <div className="pz-card-h">
                  <ProyectoAvatar project={proj} texto={nombre(proj)} />
                  <span style={{ minWidth: 0 }}><b>{p.titulo}</b><small>{nombre(proj)}</small></span>
                </div>
                <div className="pz-mini"><Vista p={p} margen={14} /></div>
                <p className="pz-obj">{p.objetivo}</p>
                <div className="pz-meta">
                  <span className="pz-pill az">{rondaLabel(p.ronda)}</span>
                  <span className="pz-pill">{p.ramas.length} ramas</span>
                  <span className="pz-pill">{pasosPresentacion(p).length} pasos</span>
                  <span style={{ flex: 1 }} />
                  <button type="button" className="pz-btn pri" onClick={(e) => { e.stopPropagation(); setEnVivo(p) }}>Presentar</button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="pz-vacio">Todavía no hay presentaciones.<br />Elegí un cliente arriba y la app arma el árbol con su objetivo y lo que hay que hacer para llegar.</div>
      )}
      {escenario}
    </div>
  )
}
