import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '../ui.jsx'
import { I2 } from '../ui/icons2.jsx'
import { fmtDay } from '../lib/stores.js'
import { projectProgress } from '../lib/progress.js'
import { projectStage, stageMeta } from '../lib/stages.js'
import { esSoloLectura } from '../lib/soloLectura.js'
import {
  puedeVerFase2, puedeEditarFase2, nuevaIdea, nuevaPosible, marcarBorrada, nuevoProximo, nuevoTablero, proyectosDelTablero, idTablero, nuevaOportunidad, nuevaOferta, ESTADOS_OPORTUNIDAD, usd, MAX_NOTA,
} from '../lib/fase2.js'
import {
  tableroFase2, filtrarTablero, tableroACsv, fichaProyecto, columnasPorFase, moverDeFase, etapaMeta, totalesOportunidad, mesesDisponibles, ofertaComoTexto, resumenCorto, preguntasParaQue, mensajeAviso, rellenarOferta, FASES,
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
.tb-top{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:0 0 16px}
.tb-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 16px}
.tb-bar .input{flex:1 1 220px;min-width:0;height:38px}
.tb-add{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 15px;border-radius:11px;border:0;cursor:pointer;white-space:nowrap;font-size:13px;font-weight:650;
  color:var(--accent-contrast);background:var(--accent);transition:filter .2s var(--e),transform .16s var(--e)}
.tb-add:hover:not(:disabled){filter:brightness(1.07)}
.tb-add:active:not(:disabled){transform:scale(.97)}
.tb-add:disabled{opacity:.5;cursor:default}
.tb-board{display:grid;grid-template-columns:repeat(5,minmax(224px,1fr));gap:14px;align-items:start;overflow-x:auto;padding:2px 2px 14px;scrollbar-width:thin}
.tb-col{--c:var(--text-dim);display:flex;flex-direction:column;gap:10px;min-width:0;padding:12px;border-radius:18px;background:color-mix(in srgb,var(--c) 5%,var(--card));
  box-shadow:inset 0 0 0 1px var(--border)}
.tb-col>header{display:flex;align-items:center;gap:8px;min-width:0}
.tb-col>header i{width:8px;height:8px;border-radius:50%;background:var(--c);flex:none}
.tb-col>header h2{margin:0;font-size:12.5px;font-weight:700;letter-spacing:-.005em;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-col>header span{margin-left:auto;display:inline-grid;place-items:center;min-width:22px;height:20px;padding:0 6px;border-radius:999px;font-size:11px;color:var(--text);background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.tb-hint{margin:-4px 0 0;font-size:11.5px;line-height:1.4;color:var(--text-faint)}
.tb-list{display:flex;flex-direction:column;gap:9px;margin:0;padding:0;list-style:none}
.tb-empty{margin:0;padding:14px 8px;border-radius:12px;border:1px dashed var(--border);text-align:center;font-size:12px;color:var(--text-faint)}
.tb-card{display:flex;flex-direction:column;gap:9px;padding:12px;border-radius:14px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border);min-width:0}
.tb-open{display:flex;align-items:center;gap:10px;min-width:0;padding:0;border:0;background:none;text-align:left;cursor:pointer;color:var(--text);font:inherit}
.tb-open:hover .tb-tx b{text-decoration:underline;text-underline-offset:3px}
.tb-card .tf-ini{width:32px;height:32px;border-radius:9px;font-size:11.5px}
.tb-tx{display:flex;flex-direction:column;min-width:0}
.tb-tx b{font-size:13px;font-weight:650;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-tx span{font-size:11.5px;color:var(--text-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-state{display:flex;flex-direction:column;gap:5px;font-size:12px;line-height:1.35;color:var(--text-dim)}
.tb-next{font-size:12px;line-height:1.4;color:var(--text)}
.tb-next small{display:block;margin-top:1px;font-size:11.5px;color:var(--text-dim)}
.tb-col.over{box-shadow:inset 0 0 0 2px var(--c);background:color-mix(in srgb,var(--c) 12%,var(--card))}
.tb-card[draggable="true"]{cursor:grab}
.tb-card[draggable="true"]:active{cursor:grabbing}
.tb-card.dragging{opacity:.4}
.tb-meta{font-size:11.5px;color:var(--text-dim)}
.tf-dev{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.tf-dev b{font-size:26px;letter-spacing:-.03em;line-height:1}
.tf-dev span{font-size:12.5px;color:var(--text-dim)}
.tf-det{margin:0 0 24px;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border);padding:13px 16px}
.tf-det>summary{cursor:pointer;font-size:12.5px;font-weight:650;color:var(--text-dim)}
.tf-det[open]>summary{margin-bottom:12px;color:var(--text)}
.tf-det .tf-box{padding:0;border-radius:0;background:none;box-shadow:none}
.tf-busca{margin:0;font-size:14px;line-height:1.55;font-weight:550;color:var(--text)}
.tf-pidio{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--text-dim)}
.tf-pidio em{font-style:normal;padding:3px 10px;border-radius:999px;color:var(--text);background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.tf-mas{border-top:1px solid var(--border);padding-top:10px}
.tf-mas>summary{cursor:pointer;font-size:12.5px;font-weight:650;color:var(--text-dim)}
.tf-mas[open]>summary{margin-bottom:10px;color:var(--text)}
.tf-of-body{overflow:auto;display:flex;flex-direction:column;gap:12px}
.tf-of-body p{margin:0;font-size:13.5px;line-height:1.55;white-space:pre-wrap}
.tf-of-body .tf-k{margin-bottom:3px}
.tb-frena{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11.5px;font-weight:650;color:var(--text)}
.tb-frena i{width:7px;height:7px;border-radius:50%;background:var(--red);flex:none}
.tb-frena button,.tb-ver{padding:0;border:0;background:none;cursor:pointer;font:inherit;font-size:11.5px;font-weight:650;color:var(--accent)}
.tb-ver{align-self:flex-start}
.tb-frena button{margin-left:auto}
.tb-frenan{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 16px;padding:11px 14px;border-radius:14px;background:var(--card);box-shadow:inset 0 0 0 1px var(--red)}
.tb-frenan>div{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:2px}
.tb-frenan b{font-size:13.5px}
.tb-frenan span{font-size:12px;color:var(--text-dim);overflow-wrap:anywhere}
.tf-borrador{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border-radius:12px;background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--accent-line)}
.tf-borrador p{margin:0;font-size:12.5px;line-height:1.5}
.tf-borrador .tf-link{align-self:flex-start}
.tb-stage{--c:var(--text-dim);display:inline-flex;align-items:center;gap:6px;width:fit-content;max-width:100%;height:22px;padding:0 9px;border-radius:999px;font-size:11.5px;font-weight:650;color:var(--text);
  background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--c);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-stage i{width:6px;height:6px;border-radius:50%;background:var(--c);flex:none}
.tb-op{display:flex;flex-direction:column;align-items:flex-start;gap:1px;width:100%;padding:8px 10px;border:0;border-radius:11px;cursor:pointer;text-align:left;font:inherit;
  color:var(--text);background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border)}
.tb-op:hover{box-shadow:inset 0 0 0 1px var(--accent-line)}
.tb-op b{font-size:14px;letter-spacing:-.01em}
.tb-op span{font-size:11.5px;color:var(--text-dim)}
.tb-op.ganada{box-shadow:inset 0 0 0 1px var(--green)}
.tb-op.perdida{box-shadow:inset 0 0 0 1px var(--red);opacity:.75}
.tb-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tb-move{flex:1;min-width:0;height:28px;padding:0 6px;border-radius:8px;border:0;font-size:11.5px;color:var(--text-dim);background:var(--bg-elevated);box-shadow:inset 0 0 0 1px var(--border);cursor:pointer}
.tb-suma{margin:-4px 0 0;font-size:12.5px;font-weight:650;color:var(--text)}
.tb-suma span{font-weight:500;color:var(--text-faint)}
.tb-resumen{display:grid;grid-template-columns:minmax(200px,1.2fr) repeat(3,minmax(150px,1fr));gap:10px;margin:0 0 16px;align-items:stretch}
.tb-mes{display:flex;flex-direction:column;gap:5px;justify-content:center;padding:10px 14px;border-radius:14px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border)}
.tb-mes label{font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--text-faint)}
.tb-mes select{height:36px}
.tb-tile{--c:var(--accent);display:flex;flex-direction:column;gap:2px;padding:11px 14px;border-radius:14px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border);min-width:0}
.tb-tile.abierta{--c:var(--accent)}
.tb-tile.ganada{--c:var(--green)}
.tb-tile.perdida{--c:var(--red)}
.tb-tile span{font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--text-faint)}
.tb-tile b{font-size:20px;letter-spacing:-.02em;line-height:1.15;color:var(--c)}
.tb-tile small{font-size:11.5px;color:var(--text-dim)}
.tf-op{display:grid;grid-template-columns:130px minmax(120px,1fr) minmax(140px,1fr) minmax(120px,.8fr);gap:10px;align-items:end}
.tf-op+.tf-op{margin-top:10px}
.tf-op>b{font-size:13px;padding-bottom:9px}
.tb-quit{align-self:flex-start;padding:0;border:0;background:none;cursor:pointer;font-size:11.5px;color:var(--text-faint)}
.tb-quit:hover{color:var(--red)}
.tb-aviso{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:14px;padding:10px 14px;border-radius:12px;font-size:12.5px;
  background:var(--card);box-shadow:inset 0 0 0 1px var(--border),0 12px 30px -12px rgba(0,0,0,.5)}
.tb-aviso button{border:0;background:none;color:var(--accent);font:inherit;font-weight:650;cursor:pointer}
.tb-ov{position:fixed;inset:0;z-index:70;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.5)}
.tb-dlg{width:min(520px,100%);max-height:min(620px,86vh);display:flex;flex-direction:column;gap:12px;padding:18px;border-radius:18px;background:var(--card);box-shadow:inset 0 0 0 1px var(--border),0 30px 60px -20px rgba(0,0,0,.6)}
.tb-dlg h2{margin:0;font-size:17px;letter-spacing:-.02em}
.tb-dlg ul{margin:0;padding:0;list-style:none;overflow:auto;display:flex;flex-direction:column;gap:2px}
.tb-pick{display:flex;align-items:center;gap:11px;width:100%;padding:9px 10px;border:0;border-radius:11px;background:none;text-align:left;color:var(--text);cursor:pointer;font:inherit}
.tb-pick:hover{background:var(--bg-elevated)}
.tb-pick .tb-tx{flex:1}
.tb-pick em{font-style:normal;font-size:11.5px;color:var(--text-faint);white-space:nowrap}
.tb-center{display:flex;flex-direction:column;align-items:center;gap:10px;padding:46px 20px;border-radius:20px;border:1.5px dashed var(--border);text-align:center}
.tb-center b{font-size:16px}
.tb-center p{margin:0;max-width:46ch;font-size:13px;line-height:1.55;color:var(--text-dim)}
@media (max-width:900px){
  .tf-prox{grid-template-columns:1fr}
  .tb-resumen{grid-template-columns:1fr 1fr}
  .tf-op{grid-template-columns:1fr 1fr}
  .tf-ev .score{grid-template-columns:110px 40px 1fr}
  .tf-row{grid-template-columns:1fr 28px;gap:8px}
  .tf-row .tf-cell{grid-column:1}
  .tf-row .tf-go{grid-column:2;grid-row:1}
  .tf-bar .tf-dl{width:100%;justify-content:center;height:44px}
}
`

const mesTxt = (m) => {
  if (!m) return 'sin mes'
  const [y, n] = m.split('-').map(Number)
  return new Date(y, n - 1, 1).toLocaleDateString('es-AR', { month: 'short', year: 'numeric' }).replace('.', '')
}
const mesLargo = (m) => {
  if (m === 'todos') return 'Todos los meses'
  if (m === 'sin') return 'Sin mes'
  const [y, n] = m.split('-').map(Number)
  const t = new Date(y, n - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const ETIQ_ESTADO = { abierta: 'Abierta', ganada: 'Cerrada', perdida: 'Perdida' }

function descargar(nombre, texto) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = nombre
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const hoy = () => new Date().toISOString().slice(0, 10)
const hace = (d) => (d == null ? '' : d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} d`)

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

function MiOferta({ oferta, f, puede, store, projectId, myId, supabase }) {
  const ini = () => ({ necesita: oferta?.necesita || '', vision: oferta?.vision || '', oferta: oferta?.oferta || '', beneficios: oferta?.beneficios || '' })
  const [c, setC] = useState(ini)
  const [copiado, setCopiado] = useState(false)
  const [pensando, setPensando] = useState(false)
  const [errorIA, setErrorIA] = useState('')
  const [borrador, setBorrador] = useState(null) // { llenados, sugerencias } mientras no se guarde
  useEffect(() => { setC(ini()) }, [oferta?.id, oferta?.updatedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }))
  const hayCambios = JSON.stringify(c) !== JSON.stringify(ini())
  // La IA arma un borrador: sólo llena lo que está vacío y no guarda nada. La persona lo revisa y lo guarda.
  const crear = async () => {
    if (!puede || !supabase || pensando) return
    setPensando(true); setErrorIA('')
    const r = await llamarFase2(supabase, { accion: 'sugerir_oferta', proyecto: projectId, oferta: c })
    setPensando(false)
    const sg = r.data && r.data.sugerencia
    if (r.error || !sg) { setErrorIA(r.error || 'La IA no devolvió nada. Probá de nuevo.'); return }
    const { campos, llenados } = rellenarOferta(c, sg)
    setC(campos)
    setBorrador({ llenados, sugerencias: Array.isArray(sg.sugerencias) ? sg.sugerencias : [] })
  }
  const vacia = !Object.values(c).some((v) => v.trim())
  const guardar = () => {
    if (!puede || vacia) return
    const id = `oferta-${projectId}`
    if ((store.items || []).some((e) => e.id === id)) {
      store.patch(id, (x) => ({ ...x, kind: 'nota', tipo: 'oferta', projectId, text: '', ...c, updatedAt: new Date().toISOString(), by: myId || null }))
    } else store.create(nuevaOferta({ projectId, campos: c, by: myId || null }))
  }
  const precios = FASES.filter((x) => f.asignadas.includes(x.key) && f.oportunidades[x.key]).map((x) => ({ fase: x.label, monto: f.oportunidades[x.key].monto, mes: f.oportunidades[x.key].mes ? mesTxt(f.oportunidades[x.key].mes) : '' }))
  const copiar = async () => {
    try { await navigator.clipboard.writeText(ofertaComoTexto({ ...c }, { cliente: f.cliente || f.proyecto, precios })); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch { /* sin portapapeles */ }
  }
  const campo = (k, titulo, ayuda, alto) => (
    <div>
      <label className="tf-lbl" htmlFor={`of-${projectId}-${k}`}>{titulo}</label>
      <textarea id={`of-${projectId}-${k}`} className="input" style={{ minHeight: alto }} value={c[k]} disabled={!puede} maxLength={k === 'oferta' ? 3000 : 2000} onChange={set(k)} placeholder={ayuda} />
    </div>
  )
  return (
    <div className="tf-box">
      <div className="tf-form">
        {campo('necesita', 'Qué necesita y cuál es su problema', 'Con tus palabras: lo que necesita de verdad y por qué.', 70)}
        {campo('vision', 'Su visión', 'Adónde quiere llegar.', 56)}
        {campo('oferta', 'La oferta que le voy a presentar', 'Qué le ofrezco y cómo le resuelve el problema.', 90)}
        {campo('beneficios', 'Beneficios', 'Uno por línea.', 70)}
        <div className="row">
          <small>{oferta ? `Guardada el ${fmtDay(oferta.updatedAt)}` : 'Todavía no escribiste la oferta'}</small>
          {puede && <button type="button" className="tf-ghost" onClick={crear} disabled={!supabase || pensando} aria-busy={pensando}
            title={!supabase ? 'Crear la oferta con IA anda con la app en línea' : 'La IA arma un borrador con lo que dijo el cliente en las llamadas'}>
            {pensando ? 'Pensando…' : 'Crear oferta con IA'}</button>}
          <button type="button" className="tf-ghost" onClick={copiar} disabled={vacia}>{copiado ? 'Copiada' : 'Copiar oferta'}</button>
          {puede && <button type="button" className="tf-save" onClick={guardar} disabled={vacia || !hayCambios}>Guardar oferta</button>}
        </div>
        {errorIA && <div className="tf-err" role="alert">{errorIA}</div>}
        {borrador && (
          <div className="tf-borrador" role="status">
            <p><b>Borrador de la IA.</b> {borrador.llenados.length ? 'Llenó lo que estaba vacío; lo que ya escribiste no se tocó.' : 'Ya tenías todo escrito, así que no cambió nada.'} Revisalo y editalo: todavía no se guardó.</p>
            {borrador.sugerencias.length > 0 && (
              <>
                <p className="tf-k">Ideas para mejorarla</p>
                <ul className="tf-ul chk">{borrador.sugerencias.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </>
            )}
            <button type="button" className="tf-link" onClick={() => setBorrador(null)}>Cerrar</button>
          </div>
        )}
      </div>
    </div>
  )
}

function VerOferta({ f, onClose, onEditar }) {
  const [copiado, setCopiado] = useState(false)
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const o = f.miOferta
  const precios = FASES.filter((x) => f.asignadas.includes(x.key) && f.oportunidades[x.key] && f.oportunidades[x.key].monto > 0)
    .map((x) => ({ fase: x.label, monto: f.oportunidades[x.key].monto, mes: f.oportunidades[x.key].mes ? mesTxt(f.oportunidades[x.key].mes) : '' }))
  const beneficios = String(o.beneficios || '').split('\n').map((x) => x.replace(/^[-•*\s]+/, '').trim()).filter(Boolean)
  const copiar = async () => {
    try { await navigator.clipboard.writeText(ofertaComoTexto(o, { cliente: f.cliente || f.proyecto, precios })); setCopiado(true); setTimeout(() => setCopiado(false), 2000) } catch { /* sin portapapeles */ }
  }
  return (
    <div className="tb-ov" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="tb-dlg" role="dialog" aria-modal="true" aria-label={`Oferta para ${f.cliente || f.proyecto}`}>
        <h2>Oferta para {f.cliente || f.proyecto}</h2>
        <div className="tf-of-body">
          {o.necesita && <div><p className="tf-k">Qué necesita</p><p>{o.necesita}</p></div>}
          {o.vision && <div><p className="tf-k">Su visión</p><p>{o.vision}</p></div>}
          {o.oferta && <div><p className="tf-k">Lo que le ofrezco</p><p>{o.oferta}</p></div>}
          {beneficios.length > 0 && <div><p className="tf-k">Beneficios</p><ul className="tf-ul chk">{beneficios.map((b, i) => <li key={i}>{b}</li>)}</ul></div>}
          {precios.length > 0 && <div><p className="tf-k">Precio</p>{precios.map((p) => <p key={p.fase}><b>{usd(p.monto)}</b> · {p.fase}{p.mes ? ` · ${p.mes}` : ''}</p>)}</div>}
        </div>
        <div className="tf-form"><div className="row">
          <button type="button" className="tf-ghost" onClick={onEditar}>Editar</button>
          <button type="button" className="tf-ghost" onClick={copiar}>{copiado ? 'Copiada' : 'Copiar'}</button>
          <button type="button" className="tf-save" onClick={onClose}>Cerrar</button>
        </div></div>
      </div>
    </div>
  )
}

function OportunidadFila({ fase, o, puede, store, projectId, myId }) {
  const [monto, setMonto] = useState(o && o.monto ? String(o.monto) : '')
  const [mes, setMes] = useState(o ? o.mes : '')
  const [estado, setEstado] = useState(o ? o.estado : 'abierta')
  useEffect(() => {
    setMonto(o && o.monto ? String(o.monto) : ''); setMes(o ? o.mes : ''); setEstado(o ? o.estado : 'abierta')
  }, [o && o.monto, o && o.mes, o && o.estado]) // eslint-disable-line react-hooks/exhaustive-deps
  const guardar = (campos) => {
    if (!puede) return
    const n = { monto, mes, estado, ...campos }
    const val = { monto: Math.max(0, Math.round(Number(n.monto) || 0)), mes: n.mes || '', estado: n.estado }
    const id = `oportunidad-${projectId}-${fase.key}`
    if ((store.items || []).some((e) => e.id === id)) {
      store.patch(id, (x) => ({ ...x, kind: 'nota', tipo: 'oportunidad', projectId, offer: fase.key, text: '', ...val, updatedAt: new Date().toISOString(), by: myId || null }))
    } else store.create(nuevaOportunidad({ projectId, offer: fase.key, ...val, by: myId || null }))
  }
  const id = `op-${projectId}-${fase.key}`
  return (
    <div className="tf-op">
      <b>{fase.label}</b>
      <div><label className="tf-lbl" htmlFor={`${id}-m`}>Precio (USD)</label>
        <input id={`${id}-m`} type="number" min="0" step="100" className="input" value={monto} disabled={!puede} placeholder="0"
          onChange={(e) => setMonto(e.target.value)} onBlur={() => guardar({ monto })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></div>
      <div><label className="tf-lbl" htmlFor={`${id}-f`}>Mes de la propuesta</label>
        <input id={`${id}-f`} type="month" className="input" value={mes} disabled={!puede} onChange={(e) => { setMes(e.target.value); guardar({ mes: e.target.value }) }} /></div>
      <div><label className="tf-lbl" htmlFor={`${id}-e`}>Cómo salió</label>
        <select id={`${id}-e`} className="input" value={estado} disabled={!puede} onChange={(e) => { setEstado(e.target.value); guardar({ estado: e.target.value }) }}>
          {ESTADOS_OPORTUNIDAD.map((k) => <option key={k} value={k}>{k === 'abierta' ? 'Abierta' : k === 'ganada' ? 'Cerrada (vendida)' : 'No se cerró'}</option>)}
        </select></div>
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
  const d = ficha.desarrollo
  const b = ficha.busca
  const pr = d.proyeccion
  const pedidos = [...b.implementar, ...b.mejorar]
  const hayBusca = b.resumenes.length || b.implementar.length || b.mejorar.length || b.cargar.length || b.objeciones.length || b.senales.length || b.pendientes.length || b.plan

  return (
    <div className="tf">
      <style>{CSS}</style>
      <button type="button" className="tf-back" onClick={onBack}><I2.chevR width={12} height={12} /> Volver al tablero</button>

      <header className="tf-fh">
        <ProyectoAvatar project={project} texto={f.cliente || f.proyecto} className="tf-ini" />
        <div>
          <h1>{f.cliente || f.proyecto}</h1>
          <p>{f.cliente ? `${f.proyecto} · ` : ''}{ficha.stageLabel} · {d.pct}% de avance{d.diasDesarrollo != null && d.diasDesarrollo >= 0 ? ` · ${d.diasDesarrollo} días de desarrollo` : ''}</p>
        </div>
        <button type="button" className="tf-dl" onClick={() => onOpenProject(project.id)}>Abrir el proyecto <I2.arrowRight width={13} height={13} /></button>
        {puede && <button type="button" className="tb-add" onClick={() => document.getElementById(`cargar-${project.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><I2.phone width={14} height={14} /> Cargar llamada</button>}
      </header>

      <section className="tf-sec" aria-label="Oportunidad">
        <h3>Oportunidad</h3>
        <div className="tf-box">
          {f.asignadas.length === 0
            ? <p className="tf-sub" style={{ margin: 0 }}>Metelo en una fase desde el tablero para ponerle el precio de la propuesta.</p>
            : FASES.filter((x) => f.asignadas.includes(x.key)).map((x) => (
              <OportunidadFila key={x.key} fase={x} o={f.oportunidades[x.key]} puede={puede} store={fase2Store} projectId={project.id} myId={myId} />
            ))}
        </div>
      </section>

      <section className="tf-sec" aria-label="Mi oferta">
        <h3>Mi oferta</h3>
        <MiOferta oferta={ficha.oferta} f={f} puede={puede} store={fase2Store} projectId={project.id} myId={myId} supabase={supabase} />
      </section>

      <section className="tf-sec" aria-label="Próximo paso">
        <h3>Próximo paso</h3>
        <ProximoPaso proximo={ficha.proximo} puede={puede} store={fase2Store} projectId={project.id} myId={myId}
          equipo={(data.team || []).filter((u) => u.name && u.status !== 'pending')} />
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

      <section className="tf-sec" id={`cargar-${project.id}`} aria-label="Cargar calls y notas">
        <h3>Cargar una llamada</h3>
        <p className="tf-sub">Pegá el link de Fathom o el texto de la llamada: la IA la analiza.</p>
        <Fase2Section project={project} compact soloCalls />
      </section>

      <section className="tf-sec" aria-label="Lo que busca el cliente">
        <h3>Lo que busca el cliente</h3>
        {!hayBusca ? (
          <div className="tf-empty">Todavía no hay llamadas analizadas. Cargá una más arriba y acá aparece lo que el cliente necesita.</div>
        ) : (
          <div className="tf-box">
            {b.resumenes[0] && <p className="tf-busca">{resumenCorto(b.resumenes[0].resumen)}</p>}
            {pedidos.length > 0 && (
              <div className="tf-pidio"><span>Pidió</span>{pedidos.slice(0, 3).map((x, i) => <em key={i}>{resumenCorto(x.texto, 60).replace(/[.…]+$/, '')}</em>)}</div>
            )}
            <details className="tf-mas">
              <summary>Preguntas para llegar al fondo</summary>
              <p className="tf-sub" style={{ margin: '0 0 8px' }}>Que lo diga en voz alta: así se compromete más.</p>
              <ul className="tf-ul chk">{preguntasParaQue(pedidos).map((q, i) => <li key={i}>{q}</li>)}</ul>
            </details>
            <details className="tf-mas">
              <summary>Ver el análisis completo</summary>
              <div className="tf-box" style={{ padding: 0, background: 'none', boxShadow: 'none' }}>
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
            </details>
          </div>
        )}
      </section>

      <section className="tf-sec" aria-label="Cómo va el desarrollo">
        <h3>Cómo va el desarrollo</h3>
        <div className="tf-box">
          <div className="tf-dev"><b>{d.pct}%</b>
            <span>
              {d.tienePlan
                ? `${d.tareas.hechas} de ${d.tareas.total} tareas hechas${d.tareas.bloqueadas ? ` · ${d.tareas.bloqueadas} bloqueadas` : ''}${d.proximaFecha ? ` · próxima fecha ${fmtDay(d.proximaFecha)}` : ''}`
                : 'Sin roadmap cargado'}
            </span>
          </div>
          <div className="tf-pbar" role="img" aria-label={`Avance ${d.pct}%`}><i style={{ width: `${Math.max(0, Math.min(100, d.pct))}%` }} /></div>
          {(pr.estado === 'terminado' || pr.estado === 'estimado') && (
            <p className="tf-sub" style={{ margin: 0 }}>{pr.estado === 'terminado' ? 'La Fase 1 está terminada.' : `A este ritmo termina aproximadamente el ${fmtDay(pr.fecha)}.`}</p>
          )}
          {(d.bloqueos.length > 0 || d.pendientesCliente.length > 0) && (
            <ul className="tf-ul">
              {d.bloqueos.slice(0, 3).map((x, i) => <li key={`b${i}`}><b>Bloqueada:</b> {x.text}</li>)}
              {d.pendientesCliente.slice(0, 3).map((x, i) => <li key={`c${i}`}><b>Espera del cliente:</b> {x.text}</li>)}
            </ul>
          )}
        </div>
      </section>

      <details className="tf-det">
        <summary>Ideas para ofrecerle ({ficha.ideas.length})</summary>
        <Ideas ideas={ficha.ideas} puede={puede} store={fase2Store} projectId={project.id} myId={myId} />
      </details>
    </div>
  )
}

function AgregarProyecto({ open, onClose, proyectos, clienteDe, onElegir }) {
  const [q, setQ] = useState('')
  useEffect(() => { if (!open) setQ('') }, [open])
  useEffect(() => {
    if (!open) return undefined
    const k = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  const t = q.trim().toLowerCase()
  const lista = proyectos.filter((p) => !t || `${p.name} ${clienteDe(p)}`.toLowerCase().includes(t))
  return (
    <div className="tb-ov" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="tb-dlg" role="dialog" aria-modal="true" aria-label="Agregar un proyecto">
        <h2>Agregar un proyecto</h2>
        <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar proyecto o cliente" aria-label="Buscar proyecto o cliente" />
        {lista.length === 0 ? <p className="tf-sub" style={{ margin: 0 }}>{proyectos.length === 0 ? 'Ya agregaste todos los proyectos.' : 'Ningún proyecto coincide.'}</p> : (
          <ul>
            {lista.map((p) => (
              <li key={p.id}>
                <button type="button" className="tb-pick" onClick={() => onElegir(p)}>
                  <ProyectoAvatar project={p} texto={clienteDe(p) || p.name} className="tf-ini" />
                  <span className="tb-tx"><b>{clienteDe(p) || p.name}</b><span>{clienteDe(p) ? p.name : ''}</span></span>
                  <em>{stageMeta(projectStage(p)).label}</em>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="tf-form"><div className="row"><button type="button" className="tf-ghost" onClick={onClose}>Cerrar</button></div></div>
      </div>
    </div>
  )
}

function Tarjeta({ f, desde, puede, onAbrir, onMover, onSacar, onVerOferta, onAvisar }) {
  const o = desde !== 'sinAsignar' ? f.oportunidades[desde] : null
  const destinos = [{ key: 'sinAsignar', label: 'Sin asignar' }, ...FASES].filter((x) => x.key !== desde)
  return (
    <article className="tb-card" draggable={puede}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify({ id: f.id, desde }))
        e.dataTransfer.effectAllowed = 'copyMove'
        e.currentTarget.classList.add('dragging')
      }}
      onDragEnd={(e) => e.currentTarget.classList.remove('dragging')}>
      <button type="button" className="tb-open" onClick={() => onAbrir(f.id)} aria-label={`Ver la ficha de ${f.proyecto}`}>
        <ProyectoAvatar project={f.project} texto={f.cliente || f.proyecto} className="tf-ini" />
        <span className="tb-tx"><b>{f.cliente || f.proyecto}</b><span>{f.cliente ? f.proyecto : ''}</span></span>
      </button>
      <span className="tb-stage" style={{ '--c': `var(${stageMeta(f.stage).colorVar})` }}>
        <i aria-hidden="true" />{f.stageLabel}{f.grupo === 'depende' ? ` · ${Math.round(f.pct)}%` : ''}
      </span>
      {f.grupo === 'depende' && <span className="tf-bar2" role="img" aria-label={`Avance ${f.pct}%`}><i style={{ width: `${Math.max(0, Math.min(100, f.pct))}%` }} /></span>}
      {f.frena && (
        <span className="tb-frena" role="status">
          <i aria-hidden="true" />Frena la venta · falta terminar
          <button type="button" onClick={() => onAvisar([f])}>Avisar</button>
        </span>
      )}
      {f.miOferta && <button type="button" className="tb-ver" onClick={() => onVerOferta(f)}>Ver la oferta</button>}
      {desde !== 'sinAsignar' && (
        <button type="button" className={`tb-op${o && o.monto > 0 ? ` ${o.estado}` : ''}`} onClick={() => onAbrir(f.id)}
          title="Tocá para poner o cambiar el precio y el mes en la ficha">
          {o && o.monto > 0
            ? <><b>{usd(o.monto)}</b><span>{mesTxt(o.mes)}{o.estado !== 'abierta' ? ` · ${ETIQ_ESTADO[o.estado].toLowerCase()}` : ''}</span></>
            : <span>Poné el precio</span>}
        </button>
      )}
      {puede && (
        <div className="tb-foot">
          <select className="tb-move" aria-label={`Mover ${f.proyecto} a otra columna`} value=""
            onChange={(e) => { if (e.target.value) onMover(f, desde, e.target.value) }}>
            <option value="">Mover a…</option>
            {destinos.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select>
          <button type="button" className="tb-quit" onClick={() => onSacar(f)}>Sacar</button>
        </div>
      )}
    </article>
  )
}

export default function TodosLosProyectos({ onOpenProject }) {
  const { data, myId, plans, fase2Store } = useApp()
  const me = (data.team || []).find((u) => u.id === myId)
  const puedeVer = !me || puedeVerFase2(me)
  const puede = !!fase2Store && !esSoloLectura() && (!me || puedeEditarFase2(me))

  const [q, setQ] = useState('')
  const [sel, setSel] = useState(null)
  const [eligiendo, setEligiendo] = useState(false)
  const [aviso, setAviso] = useState(null)
  const [sobre, setSobre] = useState(null)
  const [mes, setMes] = useState('todos')
  const [verOferta, setVerOferta] = useState(null)
  useEffect(() => {
    if (!aviso) return undefined
    const t = setTimeout(() => setAviso(null), 7000)
    return () => clearTimeout(t)
  }, [aviso])

  const items = fase2Store?.items || []
  const ids = useMemo(() => proyectosDelTablero(items), [items])
  const porId = useMemo(() => new Map((data.projects || []).map((p) => [p.id, p])), [data.projects])
  const agregados = useMemo(() => ids.map((id) => porId.get(id)).filter((p) => p && !p.deletedAt && p.kind !== 'interno'), [ids, porId])
  const clienteDe = useCallback((p) => {
    const c = (data.clients || []).find((x) => x.id === p?.clientId)
    return c ? (c.company || c.name || '') : ''
  }, [data.clients])
  const disponibles = useMemo(() => {
    const ya = new Set(agregados.map((p) => p.id))
    return (data.projects || []).filter((p) => p && !p.deletedAt && p.kind !== 'interno' && !ya.has(p.id))
      .sort((a, b) => clienteDe(a).localeCompare(clienteDe(b), 'es') || String(a.name).localeCompare(String(b.name), 'es'))
  }, [data.projects, agregados, clienteDe])

  const { filas } = useMemo(() => {
    const planPorId = new Map((plans || []).map((p) => [p.id, p]))
    return tableroFase2({
      proyectos: agregados,
      clientes: data.clients || [],
      entradas: items,
      progresoDe: (p) => projectProgress(p, p.planId ? planPorId.get(p.planId) || null : null),
    })
  }, [agregados, data.clients, items, plans])

  const visibles = useMemo(() => filtrarTablero(filas, { q }), [filas, q])
  const columnas = useMemo(() => columnasPorFase(visibles, { mes }), [visibles, mes])
  const meses = useMemo(() => mesesDisponibles(filas), [filas])
  const totales = useMemo(() => totalesOportunidad(visibles, { mes }), [visibles, mes])

  if (!puedeVer) {
    return <div className="tf"><style>{CSS}</style><div className="tf-empty">La Fase 2 la ve sólo el equipo autorizado.</div></div>
  }

  const elegida = sel ? filas.find((x) => x.id === sel) || null : null
  if (elegida) return <Ficha f={elegida} onBack={() => setSel(null)} onOpenProject={onOpenProject} />

  const cargando = !!fase2Store && fase2Store.ready === false && filas.length === 0

  const agregar = (p) => {
    setEligiendo(false)
    const id = idTablero(p.id)
    if (items.some((x) => x.id === id)) fase2Store.patch(id, (x) => ({ ...x, deletedAt: null, at: new Date().toISOString() }))
    else fase2Store.create(nuevoTablero({ projectId: p.id, by: myId || null }))
  }
  const sacar = (f) => {
    const id = idTablero(f.id)
    fase2Store.patch(id, (x) => marcarBorrada(x))
    setAviso({ texto: `${f.cliente || f.proyecto} salió del tablero`, deshacer: () => { fase2Store.patch(id, (x) => ({ ...x, deletedAt: null })); setAviso(null) } })
  }
  const alternar = (f, clave, entra) => {
    if (!puede) return
    const ex = f.posibles[clave]
    const valor = entra ? 'si' : 'auto'
    if (ex) fase2Store.patch(ex.id, (x) => ({ ...x, valor, updatedAt: new Date().toISOString(), by: myId || null }))
    else if (entra) fase2Store.create(nuevaPosible({ projectId: f.id, offer: clave, valor, by: myId || null }))
  }

  const frenan = filas.filter((f) => f.frena)
  const avisar = (lista) => {
    const msg = mensajeAviso(lista)
    if (msg) window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener')
  }
  const copiarAviso = async () => {
    try { await navigator.clipboard.writeText(mensajeAviso(frenan)); setAviso({ texto: 'Mensaje copiado', deshacer: () => setAviso(null) }) } catch { /* sin portapapeles */ }
  }

  const mover = (f, desde, hacia, copiar = false) => {
    const { quitar, poner } = moverDeFase(desde, hacia, { copiar })
    if (quitar) alternar(f, quitar, false)
    if (poner) alternar(f, poner, true)
  }

  const soltar = (e, hacia) => {
    if (!puede) return
    let dato = null
    try { dato = JSON.parse(e.dataTransfer.getData('text/plain')) } catch { /* no era una tarjeta */ }
    const f = dato && filas.find((x) => x.id === dato.id)
    if (!f) return
    mover(f, dato.desde, hacia, e.altKey)
  }

  const columna = (clave, titulo, color, hint, lista) => (
    <section key={clave} className={`tb-col${sobre === clave ? ' over' : ''}`} style={{ '--c': `var(${color})` }} aria-label={titulo}
      onDragOver={(e) => { if (!puede) return; e.preventDefault(); e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move' }}
      onDragEnter={() => { if (puede) setSobre(clave) }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSobre(null) }}
      onDrop={(e) => { e.preventDefault(); setSobre(null); soltar(e, clave) }}>
      <header><i aria-hidden="true" /><h2>{titulo}</h2><span>{lista.length}</span></header>
      {clave !== 'sinAsignar' && totales.porFase[clave] && totales.porFase[clave].abierta > 0
        ? <p className="tb-suma">{usd(totales.porFase[clave].abierta)} <span>abierta</span></p>
        : hint && <p className="tb-hint">{hint}</p>}
      {lista.length === 0
        ? <p className="tb-empty">{clave === 'sinAsignar' ? 'Acá van los que todavía no metiste en una fase' : mes !== 'todos' ? 'Nada en este mes' : 'Ningún proyecto en esta fase'}</p>
        : <ul className="tb-list">{lista.map((f) => <li key={f.id}><Tarjeta f={f} desde={clave} puede={puede} onAbrir={setSel} onMover={mover} onSacar={sacar} onVerOferta={setVerOferta} onAvisar={avisar} /></li>)}</ul>}
    </section>
  )

  return (
    <div className="tf">
      <style>{CSS}</style>
      <header className="tb-top">
        <div className="tf-hero" style={{ margin: 0 }}>
          <h1>Fase 2</h1>
          <p>Sumá los proyectos que querés trabajar y elegí en qué fase entra cada uno. Tocá un proyecto para ver su ficha.</p>
        </div>
        {puede && <button type="button" className="tb-add" onClick={() => setEligiendo(true)}><I2.plus width={14} height={14} /> Agregar proyecto</button>}
      </header>

      {filas.length > 0 && (
        <div className="tb-resumen">
          <div className="tb-mes">
            <label htmlFor="tb-mes">Mes de las propuestas</label>
            <select id="tb-mes" className="input" value={mes} onChange={(e) => setMes(e.target.value)}>
              <option value="todos">Todos los meses</option>
              {meses.map((m) => <option key={m} value={m}>{mesLargo(m)}</option>)}
              <option value="sin">Sin mes todavía</option>
            </select>
          </div>
          <div className="tb-tile abierta"><span>Oportunidad abierta</span><b>{usd(totales.abierta)}</b><small>{mes === 'todos' ? 'en todos los meses' : mesLargo(mes).toLowerCase()}</small></div>
          <div className="tb-tile ganada"><span>Cerrado</span><b>{usd(totales.ganada)}</b><small>{totales.propuestas} {totales.propuestas === 1 ? 'propuesta' : 'propuestas'} con precio</small></div>
          <div className="tb-tile perdida"><span>Perdido</span><b>{usd(totales.perdida)}</b><small>no se cerró</small></div>
        </div>
      )}

      {frenan.length > 0 && (
        <div className="tb-frenan" role="status">
          <div>
            <b>{frenan.length === 1 ? '1 proyecto frena una venta' : `${frenan.length} proyectos frenan una venta`}</b>
            <span>{frenan.map((f) => `${f.cliente || f.proyecto} (${Math.round(f.pct)}%)`).join(' · ')}</span>
          </div>
          <button type="button" className="tf-ghost" onClick={copiarAviso}>Copiar mensaje</button>
          <button type="button" className="tb-add" onClick={() => avisar(frenan)}>Avisar por WhatsApp</button>
        </div>
      )}

      {filas.length > 0 && (
        <div className="tb-bar">
          <label className="tf-sr" htmlFor="tb-q">Buscar en el tablero</label>
          <input id="tb-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar proyecto o cliente" />
          <button type="button" className="tf-dl" disabled={!visibles.length} onClick={() => descargar(`upsells-${hoy()}.csv`, tableroACsv(visibles))}
            title="Descarga los proyectos del tablero">
            <I2.download width={14} height={14} /> Descargar
          </button>
        </div>
      )}

      {cargando && <div className="tf-empty">Cargando…</div>}
      {!cargando && filas.length === 0 && (
        <div className="tb-center">
          <b>Todavía no sumaste proyectos</b>
          <p>{puede ? 'Agregá los proyectos que querés trabajar. Después los metés en Fase 2, Fase 3, Plan de marketing o Mantenimiento mensual.' : 'Todavía nadie sumó proyectos al tablero.'}</p>
          {puede && <button type="button" className="tb-add" onClick={() => setEligiendo(true)}><I2.plus width={14} height={14} /> Agregar proyecto</button>}
        </div>
      )}

      {filas.length > 0 && (
        <div className="tb-board">
          {columna('sinAsignar', 'Sin asignar', '--text-dim', 'Todavía sin fase', columnas.sinAsignar)}
          {FASES.map((x) => columna(x.key, x.label, x.colorVar, x.hint, columnas[x.key]))}
        </div>
      )}

      {filas.length > 0 && (
        <p className="tf-note">
          Arrastrá una tarjeta a otra columna (con Alt queda también en la de origen) o usá "Mover a…". Tocá un proyecto para ver toda su información y
          ponerle el precio de la propuesta.
        </p>
      )}

      {verOferta && <VerOferta f={filas.find((x) => x.id === verOferta.id) || verOferta} onClose={() => setVerOferta(null)} onEditar={() => { setSel(verOferta.id); setVerOferta(null) }} />}
      <AgregarProyecto open={eligiendo} onClose={() => setEligiendo(false)} proyectos={disponibles} clienteDe={clienteDe} onElegir={agregar} />
      {aviso && <div className="tb-aviso" role="status"><span>{aviso.texto}</span><button type="button" onClick={aviso.deshacer}>Deshacer</button></div>}
    </div>
  )
}
