/* Mapa 3D ao vivo: menu, editor do mestre, solo e sessão com os jogadores. */
import { Cena } from './cena.js?v=1';
import { CATALOGO, GRUPOS, ACAB } from './pecas.js?v=1';
import { BASES, PRONTOS, ELENCO } from './prontos.js?v=1';
import { Rede, uid, de64 } from './rede.js?v=1';

const $ = id => document.getElementById(id), G90 = Math.PI/2, limpo = o => JSON.parse(JSON.stringify(o));
const el = (t, x, c, o = {}) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; for (const k in o) k in e ? e[k] = o[k] : e.setAttribute(k, o[k]); return e; };
const bt = (x, f, c, o) => el('button', x, c, { type:'button', onclick:f, ...o });
const li = (...f) => { const d = el('div', null, 'li'); d.append(...f); return d; };
const lbl = (t, e) => { const l = el('label', t, 'lbl'); l.append(e); return l; };
const chk = (t, v, f) => { const l = el('label', null, 'chk'), i = el('input', null, null, { type:'checkbox', checked:!!v }); i.onchange = () => f(i.checked); l.append(i, t); return l; };
const faixa = (min, max, step, value, f, fim) => { const i = el('input', null, null, { type:'range' }); Object.assign(i, { min, max, step, value }); i.oninput = () => f(+i.value); if (fim) i.onchange = fim; return i; };
let tAv; const avisar = (t, ms = 3800) => { $('aviso').textContent = t; $('aviso').classList.add('on'); clearTimeout(tAv); tAv = setTimeout(() => $('aviso').classList.remove('on'), ms); };
const carga = (t, p) => { $('carga').hidden = t == null; if (t != null) { $('cargaT').textContent = t; $('carga').style.setProperty('--p', (p*100 || 3)+'%'); } };

/* ---------- guardar no aparelho ---------- */
const banco = new Promise((ok, no) => { const r = indexedDB.open('masmorras-mapa', 1); r.onupgradeneeded = () => { r.result.createObjectStore('mapas'); r.result.createObjectStore('imgs'); r.result.createObjectStore('gente'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
banco.catch(() => avisar('Este navegador não deixa guardar mapas. Use "Baixar cópia" antes de sair.'));
const bd = async (loja, modo, f) => { const t = (await banco).transaction(loja, modo), q = f(t.objectStore(loja)); return new Promise((ok, no) => { t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
const guardar = (l, k, v) => bd(l, 'readwrite', s => s.put(v, k)), apagarDe = (l, k) => bd(l, 'readwrite', s => s.delete(k)), todos = l => bd(l, 'readonly', s => s.getAll()), pegar = (l, k) => bd(l, 'readonly', s => s.get(k));
const lerL = k => { try { return JSON.parse(localStorage.getItem('mapa-'+k)); } catch { return null; } }, porL = (k, v) => { try { localStorage.setItem('mapa-'+k, JSON.stringify(v)); } catch {} };

/* ---------- estado ---------- */
let papel = null, priv = null, rede = null, cena, mapa = null, noAr = null, trava = false, editar = false;   // papel: mestre, solo, jogador
let mapas = new Map(), elenco = [], ferr = 'mover', tipo = null, aba = 'Construir', passo = lerL('grade') ?? .25, piso = 0, giro = 0, acabNovo = {}, corNova = {}, desfaz = [], refaz = [], sv = 0, meu = null, meuNome = lerL('nome') || '';
const gente = new Map(), movel = matchMedia('(pointer:coarse)').matches, corAtual = { v: null };
const alta = lerL('alta') ?? !(movel || (navigator.hardwareConcurrency || 4) <= 4);

async function motor() { if (cena) return cena; carga('Preparando o 3D…', .1); await new Promise(k => setTimeout(k, 30)); try { cena = new Cena($('tela'), { alta, aviso: avisar }); } catch (e) { console.error(e); carga(null); avisar('Este aparelho não abriu o 3D. Tente em outro navegador.', 9000); throw e; } $('tela').addEventListener('webglcontextlost', e => { e.preventDefault(); avisar('O aparelho ficou sem memória de vídeo. Recarregando…'); setTimeout(() => location.reload(), 1800); }); ligarTela(); window.cenaTeste = cena; return cena; }

/* ---------- operações: tudo que muda no mapa passa por aqui ---------- */
const achar = i => mapa.pecas.find(p => p.i === i) || mapa.bonecos.find(b => b.i === i);
function aplicar(M, op) {
  const [a, d] = op, ver = M === mapa;
  if (a === 'p') { const k = M.pecas.findIndex(p => p.i === d.i); if (k < 0) M.pecas.push(d); else M.pecas[k] = d; if (ver) cena.por(d); }
  else if (a === '-p') { M.pecas = M.pecas.filter(p => p.i !== d); if (ver) cena.tirar(d); }
  else if (a === 'b') { const k = M.bonecos.findIndex(b => b.i === d.i), v = M.bonecos[k]; if (v && (v.q||0) > (d.q||0)) Object.assign(d, { x:v.x, y:v.y, z:v.z, r:v.r, q:v.q }); if (k < 0) M.bonecos.push(d); else M.bonecos[k] = d; if (ver) { cena.boneco(d); if (rede && !rede.priv) faltaImg(d); } }
  else if (a === '-b') { M.bonecos = M.bonecos.filter(b => b.i !== d); if (ver) cena.tirarBoneco(d); }
  else if (a === 'c') { M.clima = d; if (ver) cena.clima(d); }
}
const publica = op => { const [a, d] = op; if (a === 'p' && d.o) return ['-p', d.i]; if (a === 'b' && d.o) return ['-b', d.i]; return op; };
let tSalva, mudados = new Set();
function salvar(M = mapa) { if (papel !== 'mestre') return; M.em = Date.now(); mudados.add(M); clearTimeout(tSalva); tSalva = setTimeout(gravar, 700); }
async function gravar() { for (const M of [...mudados]) { mudados.delete(M); try { await guardar('mapas', M.id, limpo(M)); } catch { avisar('Não consegui salvar neste aparelho. Baixe uma cópia do mapa.'); } } }
addEventListener('pagehide', gravar); document.addEventListener('visibilitychange', () => document.hidden && gravar());
let filaOps = [], tOps;
function fazer(ops, M = mapa) { for (const o of ops) aplicar(M, o); salvar(M); if (rede && M.id === noAr) { filaOps.push(...ops.map(publica)); tOps ||= setTimeout(() => { tOps = 0; const L = limpo(filaOps); filaOps = []; const ult = new Map(); L.forEach((o,k) => ult.set((o[0].replace('-','')) + (o[1].i || o[1]), k)); mandarImgs(L.filter(o => o[0] === 'b').map(o => o[1])); rede.grande('ops', { ops: L.filter((o,k) => o[0] === 'c' ? k === L.findLastIndex(q => q[0] === 'c') : ult.get((o[0].replace('-','')) + (o[1].i || o[1])) === k), sv: ++sv }); }, 180); } }
const marco = () => { desfaz.push(JSON.stringify([mapa.pecas, mapa.bonecos])); if (desfaz.length > 40) desfaz.shift(); refaz = []; };
function voltar(de, para) { if (!de.length) return; para.push(JSON.stringify([mapa.pecas, mapa.bonecos])); const [P, B] = JSON.parse(de.pop()), ops = [], cmp = (a, b, k) => { const n = new Map(b.map(x => [x.i, x])); for (const x of a) if (!n.has(x.i)) ops.push(['-'+k, x.i]); const v = new Map(a.map(x => [x.i, JSON.stringify(x)])); for (const x of b) if (v.get(x.i) !== JSON.stringify(x)) ops.push([k, x]); }; cmp(mapa.pecas, P, 'p'); cmp(mapa.bonecos, B, 'b'); for (const o of ops) if (o[0] === 'b') o[1].q = (achar(o[1].i)?.q || 0) + 1; escolher([]); fazer(ops); }

/* ---------- imagens dos bonecos ---------- */
async function lerPng(f) {
  const url = URL.createObjectURL(f), im = new Image(); im.src = url; try { await im.decode(); } catch { throw new Error('Não consegui abrir ' + f.name); } URL.revokeObjectURL(url);
  const k = Math.min(1, 1100/Math.max(im.width, im.height)), c = el('canvas'), x = c.getContext('2d', { willReadFrequently:true }); c.width = Math.max(1, im.width*k|0); c.height = Math.max(1, im.height*k|0); x.drawImage(im,0,0,c.width,c.height);
  const d = x.getImageData(0,0,c.width,c.height).data; let a = c.width, b = c.height, A = 0, B = 0; for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (d[(j*c.width+i)*4+3] > 24) { if (i < a) a = i; if (i > A) A = i; if (j < b) b = j; if (j > B) B = j; } if (A < a) throw new Error('A imagem ' + f.name + ' está vazia');
  const w = A-a+1, h = B-b+1, e = Math.min(1, 640/h, 520/w), s = el('canvas'); s.width = Math.max(1, w*e|0); s.height = Math.max(1, h*e|0); const y = s.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c,a,b,w,h,0,0,s.width,s.height);
  let u = s.toDataURL('image/webp', .84); if (!u.startsWith('data:image/webp')) u = s.toDataURL('image/png'); const id = 'h' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(u))).slice(0,9)].map(q => q.toString(16).padStart(2,'0')).join('');
  await porImg(id, u); return id;
}
const porImg = async (id, u) => { cena.imgs[id] = u; await guardar('imgs', id, { id, u }).catch(() => {}); };
async function carregarImgs(B) { for (const b of B) for (const g of [b.g, b.v]) if (g?.[0] === 'h' && !cena.imgs[g]) { const x = await pegar('imgs', g).catch(() => null); if (x) cena.imgs[g] = x.u; } }
const verImg = g => g?.[0] === 'h' ? cena?.imgs[g] || '' : g || '';
const mandadas = new Set(); function mandarImgs(B, de_novo) { for (const b of B) for (const g of [b.g, b.v]) if (g?.[0] === 'h' && cena.imgs[g] && (de_novo || !mandadas.has(g))) { mandadas.add(g); rede.grande('img', { id: g, u: cena.imgs[g] }); } }
let pedir = new Set(), tPed; function faltaImg(b) { for (const g of [b.g, b.v]) if (g?.[0] === 'h' && !cena.imgs[g]) pedir.add(g); if (pedir.size) { clearTimeout(tPed); tPed = setTimeout(() => { const f = [...pedir].filter(g => !cena.imgs[g]); pedir.clear(); if (f.length) rede?.mandar({ k:'querimg', ids: f }); }, 2500); } }

/* ---------- abrir um mapa na tela ---------- */
async function mostrar(M, cam = true) {
  await motor(); mapa = M; escolher([]); desfaz = []; refaz = []; cena.eMestre = papel === 'mestre'; for (const i of [...cena.bonecos.keys()]) cena.tirarBoneco(i);
  carga('Carregando ' + M.nome + '…', .1); try { await carregarImgs(M.bonecos); cena.trocar(M.pecas); cena.clima(M.clima); if (cam && M.cam) { cena.ctl.target.set(...M.cam[0]); cena.cam.position.set(...M.cam[1]); } await cena.base(BASES[M.base], p => carga('Carregando ' + M.nome + '…', p)); if (M.pecas.some(p => CATALOGO[p.t]?.modelo)) await cena.modelos(); } catch (e) { console.error(e); avisar('Parte do mapa não carregou. Confira a internet e abra de novo.', 7000); }
  if (mapa !== M) return; M.bonecos.forEach(b => { cena.boneco(b); if (rede && !rede.priv) faltaImg(b); }); corte(corAtual.v); cena.acorda(20); carga(null);
}
const semSegredo = M => ({ id:M.id, nome:M.nome, base:M.base, clima:M.clima, cam:M.cam, pecas:M.pecas.filter(p => !p.o), bonecos:M.bonecos.filter(b => !b.o) });

/* ================= MENU ================= */
const folha = (...f) => { const c = el('div', null, 'cx'); c.append(...f); $('menu').replaceChildren(c); $('menu').hidden = false; $('menu').scrollTop = 0; return c; };
const opcao = (t, s, f, c = '') => { const b = bt(null, f, 'op ' + c); b.append(el('b', t), el('span', s)); return b; };
function inicio() {
  sairTudo(); folha(el('img', null, null, { src:'p/logo.webp', alt:'Masmorras Paranormais' }), el('h1', 'Mapa 3D'), opcao('Entrar na sessão', 'Para jogadores: entre quando o mestre liberar.', telaJogador, 'forte'), opcao('Testar sozinho', 'Ande pelo mapa sem ninguém online.', telaSolo), opcao('Mestre', 'Monte mapas e abra a sessão.', telaMestre), lbl('Gráficos', qualidade()), li(bt('Créditos dos modelos 3D', creditos), bt('Menu inicial', irMenu)));
}
const irMenu = () => { const vai = async () => { await gravar(); sairTudo(); setTimeout(() => location.href = './?menu' + location.hash, 350); }; rede?.priv ? confirmar('Voltar ao menu inicial fecha a sessão para todos.', 'Fechar e voltar', vai) : vai(); };
function qualidade() { const s = el('select'); s.append(el('option','Leve (celular e PC fraco)',null,{value:'0'}), el('option','Caprichado (sombras e texturas melhores)',null,{value:'1'})); s.value = alta ? '1' : '0'; s.onchange = () => { porL('alta', s.value === '1'); location.reload(); }; return s; }
const volta = f => bt('Voltar', f, 'volta');
function telaSolo() { sairTudo(); folha(volta(inicio), el('h1','Testar sozinho'), el('p','Escolha um mapa. Você move os bonecos à vontade e nada é salvo.','nota'), ...['casa','bairro'].map(k => { const m = PRONTOS[k](); return opcao(m.nome, k === 'bairro' ? 'O mapa de Taboão, em versão leve (8 MB).' : 'Montada só com peças do editor.', () => solo({ ...m, id:'solo' })); })); }
async function solo(M) { papel = 'solo'; editar = false; if (cena) cena.clarear = false; $('menu').hidden = true; await mostrar(semSegredo(limpo(M))); mostrarTudo(); avisar(movel ? 'Arraste o boneco para andar. Um dedo gira, dois dedos movem e aproximam.' : 'Arraste o boneco para andar. Botão esquerdo gira a câmera, direito move, roda aproxima.', 7000); }

/* ---------- mestre ---------- */
async function abrirCofre(senha) { const te = new TextEncoder(), C = window.COFRE, k = await crypto.subtle.deriveKey({ name:'PBKDF2', salt: de64(C.sal), iterations: C.n, hash:'SHA-256' }, await crypto.subtle.importKey('raw', te.encode(senha), 'PBKDF2', false, ['deriveKey']), { name:'AES-GCM', length:256 }, false, ['decrypt']); return new TextDecoder().decode(await crypto.subtle.decrypt({ name:'AES-GCM', iv: de64(C.iv) }, k, de64(C.ct))); }
const usarCofre = async t => { priv = await crypto.subtle.importKey('pkcs8', de64(JSON.parse(t).pk), { name:'ECDSA', namedCurve:'P-256' }, false, ['sign']); };
async function telaMestre() {
  if (!priv) try { const t = sessionStorage.getItem('dados-mestre'); if (t && sessionStorage.getItem('dados-mestre-v') === window.COFRE.iv) await usarCofre(t); } catch {}
  if (priv) return meusMapas();
  const s = el('input', null, null, { type:'password', autocomplete:'current-password' }), e = el('p', '', 'erro', { role:'alert' }), b = el('button', 'Entrar como mestre', 'forte'), f = el('form', null, 'cx'); f.append(lbl('Senha do mestre (a mesma da mesa de dados)', s), e, b);
  f.onsubmit = async v => { v.preventDefault(); b.disabled = true; b.textContent = 'Conferindo…'; try { const t = await abrirCofre(s.value); await usarCofre(t); try { sessionStorage.setItem('dados-mestre', t); sessionStorage.setItem('dados-mestre-v', window.COFRE.iv); } catch {} meusMapas(); } catch { e.textContent = 'Senha errada.'; b.disabled = false; b.textContent = 'Entrar como mestre'; } };
  folha(volta(inicio), el('h1','Mestre'), f); s.focus();
}
const novoMapa = k => ({ ...PRONTOS[k](), id: uid(), em: Date.now() });
async function meusMapas() {
  papel = 'mestre'; await gravar(); try { mapas = new Map((await todos('mapas')).map(m => [m.id, mapas.get(m.id) || m])); elenco = await todos('gente'); } catch {}
  if (!mapas.size) for (const k of ['casa','bairro']) { const m = novoMapa(k); m.em -= k === 'bairro' ? 1 : 0; mapas.set(m.id, m); guardar('mapas', m.id, m).catch(() => {}); }
  if (rede) { $('menu').hidden = true; return; } escondeTudo(); mapa = null;
  const g = el('div', null, null, { id:'mapas' });
  for (const m of [...mapas.values()].sort((a,b) => b.em-a.em)) { const c = el('article', null, 'mapa'), f = el('div', m.foto ? '' : 'Sem foto ainda', 'ft'), d = el('div', null, 'co'); if (m.foto) f.style.backgroundImage = `url(${m.foto})`; d.append(el('h2', m.nome), li(bt('Abrir sessão', () => abrirSessao(m), 'es forte'), bt('Editar', () => editarMapa(m), 'es')), li(bt('Testar', () => { voltaMestre = true; solo(m); }, 'es'), bt('Copiar', async () => { const n = { ...limpo(m), id:uid(), nome:m.nome + ' (cópia)', em:Date.now() }; mapas.set(n.id, n); await guardar('mapas', n.id, n); meusMapas(); }, 'es'), bt('Apagar', () => confirmar(`Apagar "${m.nome}"? Não dá para desfazer.`, 'Apagar', async () => { mapas.delete(m.id); await apagarDe('mapas', m.id); meusMapas(); }), 'es'))); c.append(f, d); g.append(c); }
  const c = folha(li(volta(inicio), el('span', null, 'es'), bt('Abrir cópia salva', () => arquivo('.json,.masmapa', false, importar))), el('h1','Seus mapas'), li(el('span','Novo mapa:','nota'), bt('Vazio', () => editarMapa(novoMapa('vazio'), 1)), bt('Casa abandonada', () => editarMapa(novoMapa('casa'), 1)), bt('Bairro de Taboão', () => editarMapa(novoMapa('bairro'), 1))), g, el('p','Os mapas ficam guardados neste navegador. Dentro do editor, em Sessão, você baixa uma cópia para levar a outro computador.','nota')); c.classList.add('largo');
}
let voltaMestre = false;
async function editarMapa(m, novo) { if (novo) { mapas.set(m.id, m); await guardar('mapas', m.id, limpo(m)).catch(() => {}); } editar = true; $('menu').hidden = true; await mostrar(m); mostrarTudo(); }
const confirmar = (t, s, f) => { const d = $('dlg'); d.replaceChildren(el('p', t), el('div', null, null, { style:'height:14px' }), li(bt('Cancelar', () => d.close(), 'es'), bt(s, () => { d.close(); f(); }, 'es forte'))); d.showModal(); };
const arquivo = (aceita, varios, f) => { const a = $('arq'); a.accept = aceita; a.multiple = varios; a.value = ''; a.onchange = () => a.files.length && f([...a.files]); a.click(); };
async function baixar() { const im = {}; for (const b of [...mapa.bonecos, ...elenco]) for (const g of [b.g,b.v]) if (g?.[0] === 'h') { const u = cena.imgs[g] || (await pegar('imgs', g).catch(() => null))?.u; if (u) im[g] = u; } const a = el('a', null, null, { href: URL.createObjectURL(new Blob([JSON.stringify({ masmorras:1, mapa, elenco, imgs:im })], { type:'application/json' })), download: mapa.nome.replace(/[^\p{L}\d ._-]/gu,'') + '.masmapa' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }
async function importar([f]) { try { const j = JSON.parse(await f.text()); if (!j.masmorras || !Array.isArray(j.mapa?.pecas)) throw 0; await motor(); carga(null); for (const g in j.imgs) if (/^h[0-9a-f]+$/.test(g) && /^data:image\//.test(j.imgs[g])) await porImg(g, j.imgs[g]); for (const p of j.elenco || []) await guardar('gente', p.i, p); const m = { ...j.mapa, id:uid(), em:Date.now(), pecas:j.mapa.pecas.filter(p => CATALOGO[p.t]) }; mapas.set(m.id, m); await guardar('mapas', m.id, m); meusMapas(); } catch { avisar('Esse arquivo não é uma cópia de mapa.'); } }

/* ================= SESSÃO ================= */
const mesa = decodeURIComponent(location.hash.slice(1)).trim().slice(0,60) || window.MESA_PADRAO;
async function abrirSessao(m) {
  $('menu').hidden = true; papel = 'mestre'; editar = editar && mapa === m; noAr = m.id; if (mapa !== m) await mostrar(m);
  if (!rede) { mandadas.clear(); gente.clear(); rede = new Rede({ mesa, pub: window.COFRE.pub, priv, ao: noMestre }); try { await rede.ligar(); } catch (e) { avisar(e.message); rede = null; return; } pulso = setInterval(vivo, 4000); }
  else mandarCena(); mostrarTudo(); avisar('Sessão aberta com "' + m.nome + '". Mande o link desta página para os jogadores.', 6000);
}
let pulso, tCena; const vivo = () => { for (const [i,g] of gente) if (Date.now()-g.visto > 30000) { gente.delete(i); pintarGente(); } rede?.ordem({ a:'vivo', mapa: noAr, sv, trava }); };
const mandarCena = () => { clearTimeout(tCena); tCena = setTimeout(() => { const M = mapas.get(noAr); if (!rede || !M) return; filaOps = []; rede.grande('cena', { M: semSegredo(M), sv, trava }); }, 350); };
function fecharSessao() { confirmar('Fechar a sessão? Os jogadores voltam para a tela de espera.', 'Fechar sessão', async () => { await rede.ordem({ a:'fim' }); const r = rede; rede = null; clearInterval(pulso); setTimeout(() => r.desligar(), 600); noAr = null; gente.clear(); mostrarTudo(); }); }
const moverDe = (M, m) => { const b = M.bonecos.find(x => x.i === m.i); if (!b || ![m.x,m.y,m.z,m.r].every(Number.isFinite) || !(m.q > (b.q||0))) return null; const L = v => Math.max(-600, Math.min(600, v)); Object.assign(b, { x:L(m.x), y:L(m.y), z:L(m.z), r:m.r, q:m.q }); if (M === mapa) cena.boneco(b); return b; };
function noMestre(k, m) {
  if (k === 'ligou') { vivo(); mandarCena(); pintarBarra(); } else if (k === 'caiu') pintarBarra();
  else if (k === 'oi') { const novo = !gente.has(m.de); if (gente.size > 40 && novo) return; gente.set(m.de, { nome:String(m.nome||'?').slice(0,24), b: typeof m.b === 'string' ? m.b : null, visto:Date.now() }); if (novo) { mandarCena(); avisar(gente.get(m.de).nome + ' entrou'); } pintarGente(); }
  else if (k === 'tchau') { gente.delete(m.de); pintarGente(); } else if (k === 'quero') mandarCena();
  else if (k === 'querimg' && Array.isArray(m.ids)) { const s = new Set(m.ids.slice(0,60)); mandarImgs(mapas.get(noAr).bonecos.filter(b => !b.o).map(b => ({ g: s.has(b.g) && b.g, v: s.has(b.v) && b.v })), true); }
  else if (k === 'mv') { if (trava || gente.get(m.de)?.b !== m.i) return; const M = mapas.get(noAr); if (moverDe(M, m)) salvar(M); }
  else if (k === 'porta') { const M = mapas.get(noAr), p = M.pecas.find(x => x.i === m.i); if (p && !p.o && CATALOGO[p.t].abre && !p.tr && !trava) fazer([['p', { ...p, ab: p.ab ? 0 : 1 }]], M); }
  else if (k === 'ponto') { if (noAr === mapa?.id && [m.x,m.y,m.z].every(Number.isFinite)) cena.ponto(m.x,m.y,m.z); }
}

/* ---------- jogador ---------- */
function telaJogador() { const n = el('input', null, null, { type:'text', maxLength:24, required:true, value:meuNome, placeholder:'Jogador ou personagem' }), f = el('form', null, 'cx'); f.append(lbl('Seu nome', n), el('button','Entrar','forte')); f.onsubmit = e => { e.preventDefault(); meuNome = n.value.trim(); if (!meuNome) return; porL('nome', meuNome); entrar(); }; folha(volta(inicio), el('h1','Entrar na sessão'), f); n.focus(); }
let ultimoVivo = 0, mudo = false, tEspera, tOi;
const oi = () => rede?.mandar({ k:'oi', nome: meuNome, b: meu });
async function entrar() {
  papel = 'jogador'; meu = null; sv = -1; telaEspera('Procurando a sessão…'); await motor(); carga(null); rede = new Rede({ mesa, pub: window.COFRE.pub, ao: noJogador }); try { await rede.ligar(); } catch (e) { avisar(e.message); return inicio(); }
  tOi = setInterval(oi, 9000); tEspera = setInterval(() => { const s = Date.now()-ultimoVivo > 14000; if (s !== mudo) { mudo = s; pintarBarra(); if (mapa && s) avisar('O mestre ficou sem conexão. O mapa continua aqui; espere um pouco.', 6000); } if (!mapa && s && !$('menu').hidden) telaEspera('Esperando o mestre abrir a sessão…'); }, 2000);
}
const telaEspera = t => { if ($('esperaT')) $('esperaT').textContent = t; else folha(volta(inicio), el('img', null, null, { src:'p/logo.webp', alt:'Masmorras Paranormais' }), el('h1', t, null, { id:'esperaT' }), el('p','Deixe esta tela aberta. O mapa aparece sozinho quando o mestre liberar.','nota',{ style:'text-align:center' })); };
let tQuero = 0; const quero = () => { if (Date.now()-tQuero > 4000) { tQuero = Date.now(); rede.mandar({ k:'quero' }); } };
async function noJogador(k, a) {
  if (k === 'ligou') { oi(); pintarBarra(); } else if (k === 'caiu') pintarBarra();
  else if (k === 'oi') { const n = !gente.has(a.de); if (gente.size < 60 || !n) gente.set(a.de, { nome:String(a.nome||'?').slice(0,24), b:a.b, visto:Date.now() }); if (!n && Math.random() < .5) return; pintarGente(); if (!$('dlg').open) return; pintarEscolha(); }
  else if (k === 'tchau') { gente.delete(a.de); pintarGente(); }
  else if (k === 'm:vivo') { ultimoVivo = Date.now(); if (mudo) { mudo = false; pintarBarra(); } if (trava !== a.trava) { trava = a.trava; if (mapa) avisar(trava ? 'O mestre travou os movimentos.' : 'Movimento liberado.'); pintarBarra(); } if (!mapa || mapa.id !== a.mapa || a.sv > sv) setTimeout(() => { if (rede && (!mapa || mapa.id !== a.mapa || a.sv > sv)) quero(); }, 1500); }
  else if (k === 'm:cena') { ultimoVivo = Date.now(); const M = a.M; if (mapa?.id === M.id && sv === a.sv) return; const mesmo = mapa?.id === M.id; sv = a.sv; trava = a.trava; M.pecas = M.pecas.filter(p => CATALOGO[p.t]); for (const v of mesmo ? mapa.bonecos : []) { const b = M.bonecos.find(x => x.i === v.i); if (b && (v.q||0) > (b.q||0)) Object.assign(b, { x:v.x, y:v.y, z:v.z, r:v.r, q:v.q }); } $('menu').hidden = true; if (!mesmo) { const nm = mapa?.bonecos.find(b => b.i === meu)?.n, b = M.bonecos.find(b => b.i === meu) || nm && M.bonecos.find(b => b.j && b.n === nm); meu = b?.i || null; oi(); } mostrar(M, !mesmo).then(() => { mostrarTudo(); if (!meu) escolherBoneco(); else if (!mesmo) focar(); }); }
  else if (k === 'm:ops') { if (!mapa) return; if (a.sv !== sv+1) { if (a.sv > sv) quero(); return; } sv = a.sv; for (const o of a.ops) if (o[0] !== 'p' || CATALOGO[o[1].t]) aplicar(mapa, o); if (meu && !achar(meu)) { meu = null; escolherBoneco(); } }
  else if (k === 'm:img') { if (/^h[0-9a-f]+$/.test(a.id) && /^data:image\/(webp|png);base64,/.test(a.u)) { await porImg(a.id, a.u); mapa?.bonecos.filter(b => b.g === a.id || b.v === a.id).forEach(b => cena.boneco(b)); } }
  else if (k === 'm:mv') { if (mapa) moverDe(mapa, a); } else if (k === 'mv') { if (mapa && !trava && gente.get(a.de)?.b === a.i) moverDe(mapa, a); }
  else if (k === 'm:cam') { if (mapa) { cena.irPara(a.alvo, a.pos, 1100); if (a.corte !== undefined) corte(a.corte); } } else if (k === 'm:raio') cena.raio();
  else if (k === 'm:ponto' || k === 'ponto') { if (mapa && [a.x,a.y,a.z].every(Number.isFinite)) cena.ponto(a.x,a.y,a.z, k === 'm:ponto' ? '#ff4a5a' : '#ffd27a'); }
  else if (k === 'm:fim') { mapa = null; meu = null; sv = -1; escondeTudo(); if ($('dlg').open) $('dlg').close(); telaEspera('O mestre fechou a sessão'); }
}
function escolherBoneco() { if (papel !== 'jogador') return; const d = $('dlg'); d.replaceChildren(el('h2','Quem é você?'), el('div', null, null, { id:'escolha', style:'display:grid;gap:8px;margin-top:14px' })); if (!d.open) d.showModal(); pintarEscolha(); }
function pintarEscolha() { const c = $('escolha'); if (!c || !mapa) return; const L = mapa.bonecos.filter(b => b.j); c.replaceChildren(...L.map(b => { const g = [...gente.values()].find(g => g.b === b.i), r = el('div', null, 'cel'), i = el('i'); i.style.backgroundImage = `url(${verImg(b.g)})`; r.append(i, el('b', b.n + (g ? ' (com ' + g.nome + ')' : '')), bt('Escolher', () => { meu = b.i; oi(); $('dlg').close(); focar(); avisar(movel ? 'Arraste seu boneco para andar. Um dedo gira a câmera, dois movem.' : 'Arraste seu boneco para andar. O esquerdo gira a câmera, o direito move.', 6000); }, null, { disabled: !!g })); return r; }), ...(L.length ? [] : [el('p','O mestre ainda não colocou personagens de jogador neste mapa.','nota')]), bt('Só assistir', () => { meu = null; $('dlg').close(); })); }
const focar = () => { const b = achar(meu) || mapa.bonecos.find(b => b.j); if (b) { const v = cena.cam.position.clone().sub(cena.ctl.target).setLength(12); if (v.y < 9) v.y = 9; cena.irPara([b.x,b.y+1,b.z], [b.x+v.x,b.y+1+v.y,b.z+v.z]); } };

function sairTudo() { if (rede) { rede.priv ? rede.ordem({ a:'fim' }) : rede.mandar({ k:'tchau' }); const r = rede; setTimeout(() => r.desligar(), 500); } rede = null; clearInterval(pulso); clearInterval(tEspera); clearInterval(tOi); noAr = null; gravar(); papel = null; mapa = null; editar = false; meu = null; trava = false; mudo = false; ultimoVivo = 0; gente.clear(); if ($('dlg').open) $('dlg').close(); escondeTudo(); }
addEventListener('pagehide', () => rede && !rede.priv && rede.mandar({ k:'tchau' }));

/* ================= TELA ================= */
const escondeTudo = () => ['barra','ed','prop','gente','dica','vista'].forEach(i => $(i).hidden = true);
function mostrarTudo() { const E = papel === 'mestre' && editar; document.body.classList.toggle('ed', E); $('barra').hidden = $('vista').hidden = false; $('ed').hidden = !E; cena.malha.visible = E; pintarBarra(); pintarVista(); pintarGente(); if (E) pintarAba(); usar('mover'); cena.acorda(9); }
function pintarBarra() {
  if (!papel || $('barra').hidden) return; const s = el('span', null, null, { id:'sit' }), L = [];
  if (papel === 'mestre') { s.textContent = rede ? (rede.ligado ? `Sessão aberta, ${gente.size} ${gente.size === 1 ? 'jogador' : 'jogadores'}` : 'Conectando…') : 'Só você vê'; s.className = rede ? rede.ligado ? 'on' : 'off' : '';
    L.push(bt(rede ? 'Fechar sessão' : 'Seus mapas', rede ? fecharSessao : async () => { await tirarFoto(); meusMapas(); }), bt('Menu inicial', irMenu), el('span', mapa.nome, null, { id:'titulo' }), s, el('span', null, 'vao'), bt(editar ? 'Fechar editor' : 'Editor', () => { editar = !editar; escolher([]); mostrarTudo(); }, null, { 'aria-pressed': String(editar) }));
    if (rede && mapa.id !== noAr) L.push(bt('Levar todos para este mapa', () => { noAr = mapa.id; mandarCena(); vivo(); mostrarTudo(); }, 'forte')); if (!rede) L.push(bt('Abrir sessão', () => abrirSessao(mapa), 'forte')); if (rede) L.push(bt('Chamar câmeras', () => { rede.ordem({ a:'cam', alvo: cena.ctl.target.toArray(), pos: cena.cam.position.toArray(), corte: corAtual.v }); avisar('Todos estão vendo o mesmo que você.'); })); }
  else { s.textContent = papel === 'solo' ? 'Solo' : !rede?.ligado ? 'Conectando…' : mudo ? 'Mestre sem conexão' : trava ? 'Movimento travado' : 'Ao vivo'; s.className = papel === 'solo' ? '' : rede?.ligado && !mudo ? 'on' : 'off'; L.push(bt('Sair', () => { if (papel === 'solo' && voltaMestre) { voltaMestre = false; meusMapas(); } else inicio(); }), bt('Menu inicial', irMenu), el('span', mapa?.nome || '', null, { id:'titulo' }), s, el('span', null, 'vao')); if (papel === 'jogador') L.push(bt('Trocar boneco', escolherBoneco)); }
  $('barra').replaceChildren(...L);
}
function pintarGente() { const g = $('gente'); g.hidden = !rede || editar || !gente.size; g.replaceChildren(...[...gente.values()].map(p => el('span', p.nome + (mapa?.bonecos.find(b => b.i === p.b) ? ': ' + mapa.bonecos.find(b => b.i === p.b).n : '')))); if (papel === 'mestre') { pintarBarra(); if (editar && aba === 'Sessao') pintarAba(); } }
const CORTES = [['Tudo',null],['1º andar',5.6],['Térreo',2.7],['Paredes baixas',1.25]];
function corte(v) { corAtual.v = v; cena.corte(v); pintarVista(); }
function pintarVista() { if (!papel) return; $('vista').replaceChildren(...CORTES.map(([n,v]) => bt(n, () => corte(v), null, { 'aria-pressed': String(corAtual.v === v), title:'Mostrar até aqui' })), bt('Achar boneco', focar), ...(papel === 'mestre' ? [bt('Clarear só para mim', () => { cena.clarear = !cena.clarear; cena.acorda(); pintarVista(); }, null, { 'aria-pressed': String(!!cena.clarear) })] : [])); }
async function tirarFoto() { if (!mapa || papel !== 'mestre') return; try { escolher([]); cena.malha.visible = false; mapa.foto = cena.foto(); mapa.cam = [cena.ctl.target.toArray(), cena.cam.position.toArray()].map(v => v.map(x => +x.toFixed(2))); mudados.add(mapa); await gravar(); } catch (e) { console.error(e); } }

/* ---------- escolher e mudar itens ---------- */
let sel = []; function escolher(L) { sel = L; if (cena) { cena.selec = new Set(L); cena.contorno(); } pintarProp(); }
const novoId = () => uid().slice(0,9), prende = v => passo ? Math.round(v/passo)*passo : v;
const muda = (f, m = true) => { if (m) marco(); fazer(sel.map(i => { const o = achar(i), n = f({ ...o }); if (!n) return null; if (!n.t) n.q = (o.q||0)+1; return [n.t ? 'p' : 'b', n]; }).filter(Boolean)); };
function girar(g) { const L = sel.map(achar); if (!L.length) { giro = (giro+g)%(Math.PI*2); return; } const cx = L.reduce((a,o) => a+o.x,0)/L.length, cz = L.reduce((a,o) => a+o.z,0)/L.length; muda(o => { const x = o.x-cx, z = o.z-cz; if (L.length > 1) { o.x = +(cx+x*Math.cos(g)+z*Math.sin(g)).toFixed(3); o.z = +(cz-x*Math.sin(g)+z*Math.cos(g)).toFixed(3); } o.r = +((o.r||0)+g).toFixed(4); return o; }); }
function apagarSel() { if (!sel.length) return; marco(); const ops = sel.map(i => [achar(i).t ? '-p' : '-b', i]); escolher([]); fazer(ops); }
function duplicar() { if (!sel.length) return; marco(); const N = sel.map(i => { const o = limpo(achar(i)); o.i = novoId(); o.x += .5; o.z += .5; delete o.q; return [o.t ? 'p' : 'b', o]; }); fazer(N); escolher(N.map(n => n[1].i)); }
function pintarProp() {
  const p = $('prop'), pode = papel === 'mestre'; p.hidden = !sel.length || !pode; if (p.hidden) return; const c = p.firstElementChild, o = achar(sel[0]); if (!o) { sel = []; p.hidden = true; return; } const um = sel.length === 1, cat = CATALOGO[o.t], F = [];
  F.push(li(el('b', um ? (cat?.n || o.n || 'Boneco') : sel.length + ' itens', 'es'), bt('Fechar', () => escolher([])))); const arr = (f) => { let m = 0; return v => { if (!m) { marco(); m = 1; } f(v); }; };
  F.push(li(bt('Girar -45°', () => girar(-G90/2), 'es'), bt('Girar 45°', () => girar(G90/2), 'es')));
  if (um) F.push(lbl('Direção', faixa(-180,180,5,Math.round((((o.r||0)*180/Math.PI+540)%360)-180), arr(v => muda(q => (q.r = v*Math.PI/180, q), false)))));
  F.push(lbl('Altura do chão', faixa(-1,9,.05,o.y, arr(v => muda(q => (q.y = v, q), false)))));
  if (o.t && um) { const s = o.s || [1,1,1]; if (cat.estica) { ['Comprimento','Altura','Largura'].forEach((n,k) => { if ((o.t === 'parede' || o.t === 'muro') && k === 2 || ['piso','laje','tapete'].includes(o.t) && k === 1 || o.t === 'balcao' && k) return; F.push(lbl(n, faixa(.2, k === 1 ? 6 : 20, .1, s[k], arr(v => muda(q => { q.s = [...(q.s||[1,1,1])]; q.s[k] = v; return q; }, false))))); }); } else F.push(lbl('Tamanho', faixa(.3,3,.05,s[0], arr(v => muda(q => (q.s = [v,v,v], q), false))))); }
  if (o.t && cat.cor) { const i = el('input', null, null, { type:'color', value: o.c || cat.cor }); i.oninput = arr(() => muda(q => (q.c = corNova[q.t] = i.value, q), false)); const l = li(el('span','Cor','nota es'), i); F.push(l); }
  if (o.t && cat.ac !== undefined) { const s = el('select'); ACAB.forEach((n,k) => s.append(el('option', n, null, { value:k }))); s.value = o.a ?? cat.ac; s.onchange = () => muda(q => (q.a = acabNovo[q.t] = +s.value, q)); F.push(lbl('Acabamento', s)); }
  if (o.t && cat.luz) F.push(chk('Luz apagada', o.ap, v => muda(q => (q.ap = v?1:0, q))), chk('Luz piscando', o.pi, v => muda(q => (q.pi = v?1:0, q))));
  if (o.t && cat.abre) F.push(li(bt(o.ab ? 'Fechar porta' : 'Abrir porta', () => { muda(q => (q.ab = q.ab?0:1, q)); pintarProp(); }, 'es')), chk('Trancada para os jogadores', o.tr, v => muda(q => (q.tr = v?1:0, q))));
  if (!o.t && um) { const n = el('input', null, null, { type:'text', value:o.n||'', maxLength:24 }); n.onchange = () => muda(q => (q.n = n.value.trim(), q)); F.push(lbl('Nome', n), lbl('Tamanho', faixa(.3,4,.05,o.e||1, arr(v => muda(q => (q.e = v, q), false)))), chk('Personagem de jogador', o.j, v => muda(q => (q.j = v?1:0, q))), chk('Lanterna acesa', o.l, v => muda(q => (q.l = v?1:0, q))), bt('Trocar imagens', () => fichaBoneco(o, true))); }
  F.push(chk('Escondido dos jogadores', o.o, v => muda(q => (q.o = v?1:0, q)))); F.push(li(bt('Duplicar', duplicar, 'es'), bt('Apagar', apagarSel, 'es'))); c.replaceChildren(...F);
}

/* ---------- ferramentas ---------- */
const DICAS = { mover:'', parede:'Arraste para levantar a parede.', piso:'Arraste para fazer o piso.', comodo:'Arraste para fazer um cômodo com piso e quatro paredes.', peca:'Clique para colocar. R gira, Esc termina.', boneco:'Clique no chão para colocar o boneco.', apagar:'Clique em um item para apagar.', ponto:'Clique para mostrar um lugar a todos.' };
let bonecoNovo = null;
function usar(f, t = null) { ferr = f; tipo = t; giro = 0; inicioTraco = null; cena.mostrarFantasma([]); if (f !== 'mover') escolher([]); const d = $('dica'); d.hidden = !DICAS[f]; d.textContent = DICAS[f]; if (editar && aba === 'Construir') marcarFerr(); }
const marcarFerr = () => { document.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === ferr))); document.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', String(ferr === 'peca' && b.dataset.t === tipo))); };
const nova = (t, x, y, z, r, o = {}) => { const c = CATALOGO[t], p = { i:novoId(), t, x:+x.toFixed(3), y:+(y+(c.alto||0)).toFixed(3), z:+z.toFixed(3), r:+r.toFixed(4), ...o }; if (c.s && !p.s) p.s = [...c.s]; if (acabNovo[t] !== undefined) p.a = acabNovo[t]; if (corNova[t]) p.c = corNova[t]; return p; };
const reta = (a, b, y) => { const L = Math.hypot(b.x-a.x, b.z-a.z); return L < .15 ? null : nova('parede', (a.x+b.x)/2, y, (a.z+b.z)/2, -Math.atan2(b.z-a.z, b.x-a.x), { s:[+L.toFixed(3),2.8,1] }); };
let inicioTraco = null;
function desenho(a, b) { const y = piso*2.96, x1 = Math.min(a.x,b.x), x2 = Math.max(a.x,b.x), z1 = Math.min(a.z,b.z), z2 = Math.max(a.z,b.z), w = x2-x1, d = z2-z1; if (ferr === 'parede') { let c = b; if (passo && Math.abs(b.x-a.x) < Math.abs(b.z-a.z)*.12) c = { x:a.x, z:b.z }; else if (passo && Math.abs(b.z-a.z) < Math.abs(b.x-a.x)*.12) c = { x:b.x, z:a.z }; return [reta(a,c,y)].filter(Boolean); } if (w < .2 || d < .2) return []; const P = nova('piso', (x1+x2)/2, y, (z1+z2)/2, 0, { s:[+w.toFixed(3),1,+d.toFixed(3)] }); if (ferr === 'piso') return [P]; const q = [[x1,z1],[x2,z1],[x2,z2],[x1,z2]].map(([x,z]) => ({ x, z })); return [P, ...q.map((k,i) => reta(k, q[(i+1)%4], y))]; }
/* porta e janela entram na parede: ela é cortada em volta */
function encaixe(t, h) {
  const C = CATALOGO[t]; if (h?.q !== 'peca') return null; const p = achar(h.id); if (p?.t !== 'parede') return null; const L = p.s[0], w = t === 'porta' ? 1 : C.larg, ux = Math.cos(p.r), uz = -Math.sin(p.r); if (L < w+.05 || p.s[1] < 2.3) return null;
  let d = (h.ponto.x-p.x)*ux+(h.ponto.z-p.z)*uz; d = Math.max(-L/2+w/2, Math.min(L/2-w/2, prende(d))); const em = k => [p.x+ux*k, p.z+uz*k], peda = (a, b, y, alt) => { const [x,z] = em((a+b)/2); return { ...p, i:novoId(), x:+x.toFixed(3), y:+(p.y+y).toFixed(3), z:+z.toFixed(3), s:[+(b-a).toFixed(3),+alt.toFixed(3),1] }; }, N = [], a = d-w/2, b = d+w/2; if (a > -L/2+.02) N.push(peda(-L/2,a,0,p.s[1])); if (b < L/2-.02) N.push(peda(b,L/2,0,p.s[1])); N.push(peda(a,b,C.topo,p.s[1]-C.topo)); const [x,z] = em(d);
  if (t === 'janela') N.push(peda(a,b,0,C.base), nova('janela',x,p.y,z,p.r)); else { const [hx,hz] = em(d-.45); N.push(nova('batente',x,p.y,z,p.r), nova('porta',hx,p.y,hz,p.r)); } return { tira:p.i, N };
}
const lugar = (x, y) => { const h = cena.acha(x,y,{ bonecos:false, plano: piso*2.96 }); if (!h) return null; const n = h.normal; return { h, x:prende(h.ponto.x), z:prende(h.ponto.z), y: h.q === 'chao' ? piso*2.96 : (n && Math.abs(n.y) < .5 ? cena.chaoEm(h.ponto.x,h.ponto.z,h.ponto.y) : h.ponto.y) }; };
function pecaEm(l) { const c = CATALOGO[tipo]; let { x, y, z } = l; if (tipo === 'quadro' || tipo === 'correntes') { const p = l.h.q === 'peca' && achar(l.h.id); if (p?.t === 'parede') { const lado = Math.sign(l.h.normal?.z || 1), k = .1*lado; return nova(tipo, l.h.ponto.x+Math.sin(p.r)*(k-.08*lado), l.h.ponto.y-(c.alto)-.3, l.h.ponto.z+Math.cos(p.r)*(k-.08*lado), p.r+(lado < 0 ? Math.PI : 0)); } } if (c.alto && !['quadro','correntes'].includes(tipo)) y = piso*2.96; return nova(tipo, x, y, z, giro); }

let arrasta = null, ultMv = 0, quadroPend = 0; const dedos = new Set();
function ligarTela() {
  const t = $('tela'); t.addEventListener('contextmenu', e => e.preventDefault());
  t.addEventListener('pointerdown', e => {
    t.focus({ preventScroll:true }); dedos.add(e.pointerId); if (dedos.size > 1) { if (arrasta) solta(); inicioTraco = null; cena.mostrarFantasma([]); cena.ctl.enabled = true; arrasta = null; return; } if (e.button || !mapa) return; const m = papel === 'mestre', x = e.clientX, y = e.clientY; arrasta = null;
    if (['parede','piso','comodo'].includes(ferr)) { const p = cena.noPlano(x,y,piso*2.96); if (p) { inicioTraco = { x:prende(p.x), z:prende(p.z) }; cena.ctl.enabled = false; } return; }
    let h = ferr === 'mover' ? cena.acha(x,y,{ pecas: m && editar || papel !== 'mestre', meu }) : null; arrasta = { x, y, h, clique: true };
    if (m && editar && h?.ponto && (h.q !== 'peca' && h.q !== 'boneco' || h.id && achar(h.id)?.t === 'piso')) { const r = fina(h.ponto); if (r) h = arrasta.h = { ...h, q:'peca', id:r.i }; }
    if (h?.q === 'boneco' && (m || papel === 'solo' || h.id === meu && !trava)) { const b = achar(h.id); Object.assign(arrasta, { move:'b', id:h.id, alt:b.y, dx:0, dz:0 }); const p = cena.noPlano(x,y,b.y); if (p) { arrasta.dx = b.x-p.x; arrasta.dz = b.z-p.z; } cena.ctl.enabled = false; }
    else if (h?.q === 'peca' && m && editar && sel.includes(h.id) && !e.shiftKey) { const p = cena.noPlano(x,y,h.ponto.y); Object.assign(arrasta, { move:'p', alt:h.ponto.y, p0:p, de: sel.map(i => { const o = achar(i); return [i,o.x,o.z]; }) }); cena.ctl.enabled = false; }
  }, true);
  t.addEventListener('pointermove', e => {
    const x = e.clientX, y = e.clientY; if (arrasta && Math.hypot(x-arrasta.x, y-arrasta.y) > 6) arrasta.clique = false; if (quadroPend) return; quadroPend = requestAnimationFrame(() => { quadroPend = 0; if (!mapa || !cena) return;
      if (inicioTraco) { const p = cena.noPlano(x,y,piso*2.96); if (p) cena.mostrarFantasma(desenho(inicioTraco, { x:prende(p.x), z:prende(p.z) })); return; }
      if (arrasta?.move === 'b' && !arrasta.clique) { const p = cena.noPlano(x,y,arrasta.alt); if (!p) return; if (!arrasta.marcou && papel === 'mestre') { marco(); arrasta.marcou = 1; } moverBoneco(arrasta.id, p.x+arrasta.dx, p.z+arrasta.dz); arrasta.alt = achar(arrasta.id).y; return; }
      if (arrasta?.move === 'p' && !arrasta.clique) { const p = cena.noPlano(x,y,arrasta.alt); if (!p) return; if (!arrasta.marcou) { marco(); arrasta.marcou = 1; } const dx = prende(p.x-arrasta.p0.x), dz = prende(p.z-arrasta.p0.z); fazer(arrasta.de.map(([i,a,b]) => { const o = achar(i); return [o.t?'p':'b', { ...o, x:+(a+dx).toFixed(3), z:+(b+dz).toFixed(3), ...(o.t ? {} : { q:(o.q||0)+1 }) }]; })); return; }
      if (ferr === 'peca' && !dedos.size) { const l = lugar(x,y); if (!l) return; const q = CATALOGO[tipo].encaixa && encaixe(tipo, l.h); cena.mostrarFantasma(q ? q.N.filter(n => n.t === tipo || n.t === 'batente') : [pecaEm(l)]); } });
  });
  const solta = e => { dedos.delete(e?.pointerId); if (!dedos.size) setTimeout(() => cena.ctl.enabled = true); const a = arrasta; arrasta = null; if (a?.move === 'b' && !a.clique) enviarMv(a.id, true); if (inicioTraco && e?.type === 'pointerup') { const p = cena.noPlano(e.clientX,e.clientY,piso*2.96), L = p ? desenho(inicioTraco, { x:prende(p.x), z:prende(p.z) }) : []; inicioTraco = null; cena.mostrarFantasma([]); if (L.length) { marco(); fazer(L.map(q => ['p',q])); } return; } if (!a?.clique || e?.type !== 'pointerup' || !mapa) return; clique(e, a.h); };
  addEventListener('pointerup', solta); addEventListener('pointercancel', solta);
  addEventListener('keydown', e => { if (!mapa || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !['range','checkbox','color'].includes(e.target.type) || $('dlg').open) return; const m = papel === 'mestre', k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && m) { if (k === 'z') { e.preventDefault(); e.shiftKey ? voltar(refaz,desfaz) : voltar(desfaz,refaz); } else if (k === 'y') { e.preventDefault(); voltar(refaz,desfaz); } else if (k === 'd') { e.preventDefault(); duplicar(); } return; } if (k === 'escape') { usar('mover'); escolher([]); } else if (m && (k === 'delete' || k === 'backspace')) apagarSel(); else if (m && k === 'r') { girar(e.shiftKey ? -G90/6 : G90/2); } else if ('wasd'.includes(k) || k.startsWith('arrow')) { teclas.add(k); if (!tAnda) anda(); } });
  addEventListener('keyup', e => teclas.delete(e.key.toLowerCase())); addEventListener('blur', () => teclas.clear());
}
const teclas = new Set(); let tAnda = 0; function anda() { tAnda = teclas.size && mapa ? requestAnimationFrame(anda) : 0; if (!tAnda) return; const c = cena.cam, a = cena.ctl.target, v = Math.max(.06, c.position.distanceTo(a)*.012), f = a.clone().sub(c.position).setY(0).normalize(), t = (x,y) => (teclas.has(x)||teclas.has(y)?1:0), fr = t('w','arrowup')-t('s','arrowdown'), ld = t('d','arrowright')-t('a','arrowleft'), dx = (f.x*fr-f.z*ld)*v, dz = (f.z*fr+f.x*ld)*v; a.x += dx; a.z += dz; c.position.x += dx; c.position.z += dz; cena.acorda(); }
function clique(e, h) {
  const x = e.clientX, y = e.clientY, m = papel === 'mestre';
  if (ferr === 'peca') { const l = lugar(x,y); if (!l) return; marco(); const q = CATALOGO[tipo].encaixa && encaixe(tipo, l.h); if (q) fazer([['-p', q.tira], ...q.N.map(n => ['p',n])]); else fazer([['p', pecaEm(l)]]); return; }
  if (ferr === 'boneco') { const l = lugar(x,y); if (!l) return; marco(); const b = { ...bonecoNovo, i:novoId(), x:+l.x.toFixed(2), y:+l.y.toFixed(2), z:+l.z.toFixed(2), r:0 }; fazer([['b', b]]); usar('mover'); escolher([b.i]); return; }
  if (ferr === 'apagar') { let q = cena.acha(x,y); const r = q?.q !== 'boneco' && q?.ponto && (!q.id || achar(q.id)?.t === 'piso') && fina(q.ponto); if (r) q = { q:'peca', id:r.i }; if (q?.id) { marco(); fazer([[q.q === 'boneco' ? '-b' : '-p', q.id]]); } return; }
  if (ferr === 'ponto') { const q = cena.acha(x,y,{ bonecos:false, plano:piso*2.96 }); if (q) { const p = q.ponto; cena.ponto(p.x,p.y,p.z,'#ff4a5a'); rede?.ordem({ a:'ponto', x:p.x, y:p.y, z:p.z }); } return; }
  if (!m) { if (h?.q === 'peca') { const p = achar(h.id); if (p && CATALOGO[p.t].abre) { if (papel === 'solo') fazer([['p',{ ...p, ab:p.ab?0:1 }]]); else if (p.tr) avisar('Está trancada.'); else if (!trava) rede?.mandar({ k:'porta', i:p.i }); return; } } if (e.detail > 1 || dois(e)) { const q = cena.acha(x,y,{ bonecos:false }); if (q) { const p = q.ponto; cena.ponto(p.x,p.y,p.z); rede?.mandar({ k:'ponto', x:p.x, y:p.y, z:p.z }); } } return; }
  if (!h?.id) { if (sel.length) escolher([]); return; } if (h.q === 'peca' && !editar) return; escolher(e.shiftKey ? sel.includes(h.id) ? sel.filter(i => i !== h.id) : [...sel, h.id] : [h.id]);
}
/* círculo, sangue e afins são finos: clicar no meio já escolhe */
const fina = p => mapa.pecas.find(o => ['ritual','sangue','mato','correntes'].includes(o.t) && Math.abs(o.y-p.y) < .4 && Math.hypot(o.x-p.x, o.z-p.z) < (o.t === 'ritual' ? 1.6 : .75)*(o.s?.[0] || 1));
let ult = 0; const dois = () => { const n = performance.now(), r = n-ult < 350; ult = n; return r; };
function moverBoneco(i, x, z) { const o = achar(i), y = cena.chaoEm(x,z,o.y), dx = x-o.x, dz = z-o.z, b = { ...o, x:+x.toFixed(2), y:+y.toFixed(2), z:+z.toFixed(2), q:(o.q||0)+1 }; if (Math.hypot(dx,dz) > .04) b.r = +Math.atan2(dx,dz).toFixed(2); aplicar(mapa, ['b',b]); if (papel === 'mestre') salvar(); enviarMv(i); }
function enviarMv(i, ja) { const n = performance.now(); if (!rede || !ja && n-ultMv < 130) return; ultMv = n; const b = achar(i); if (!b || papel === 'mestre' && (mapa.id !== noAr || b.o)) return; const m = { i, x:b.x, y:b.y, z:b.z, r:b.r||0, q:b.q||0 }; rede.priv ? rede.ordem({ a:'mv', ...m }) : rede.mandar({ k:'mv', ...m }, ja ? 1 : 0); }

/* ================= PAINEL DO EDITOR ================= */
$('abas').onclick = e => { const b = e.target.closest('[data-a]'); if (b) { aba = b.dataset.a; usar('mover'); pintarAba(); } };
function pintarAba() { document.querySelectorAll('#abas button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.a === aba))); for (const a of ['Construir','Bonecos','Clima','Sessao']) $('ab'+a).hidden = a !== aba; ({ Construir:abaConstruir, Bonecos:abaBonecos, Clima:abaClima, Sessao:abaSessao })[aba](); }
let grupo = 'casa'; const minis = {};
/* miniaturas das peças, desenhadas uma vez num canto escondido do próprio motor */
function mini(t) { if (minis[t]) return minis[t]; const G = cena.geos(t); if (!G) return ''; return minis[t] = cena.miniatura(t); }
function abaConstruir() {
  const c = $('abConstruir'), f = el('div', null, 'fer'); for (const [k,n] of [['mover','Mover'],['parede','Parede'],['comodo','Cômodo'],['piso','Piso'],['apagar','Apagar'],['ponto','Apontar']]) f.append(bt(n, () => usar(ferr === k ? 'mover' : k), null, { 'data-f':k }));
  const an = el('select'); ['Térreo','1º andar','2º andar'].forEach((n,i) => an.append(el('option',n,null,{ value:i }))); an.value = piso; an.onchange = () => { piso = +an.value; cena.malha.position.y = piso*2.96+.01; corte(piso ? null : corAtual.v); }; const gd = el('select'); [['Livre',0],['25 cm',.25],['50 cm',.5],['1 metro',1]].forEach(([n,v]) => gd.append(el('option',n,null,{ value:v }))); gd.value = passo; gd.onchange = () => { passo = +gd.value; porL('grade', passo); };
  const gs = el('select'); GRUPOS.forEach(([k,n]) => gs.append(el('option',n,null,{ value:k }))); gs.value = grupo; const g = el('div', null, 'gr'), pinta = () => g.replaceChildren(...Object.entries(CATALOGO).filter(([,q]) => q.c === grupo).map(([t,q]) => { const b = bt(null, () => ferr === 'peca' && tipo === t ? usar('mover') : usar('peca', t), 'pc', { 'data-t':t }), i = el('i'); i.style.backgroundImage = `url(${mini(t)})`; b.append(i, el('span', q.n)); return b; })); gs.onchange = () => { grupo = gs.value; pinta(); }; pinta(); if (!cena.pacPecas) cena.modelos().then(() => { if (aba === 'Construir' && editar) { pinta(); marcarFerr(); } });
  const a2 = li(lbl('Andar', an), lbl('Encaixe', gd)); a2.querySelectorAll('.lbl').forEach(l => l.classList.add('es')); c.replaceChildren(f, li(bt('Desfazer', () => voltar(desfaz,refaz), 'es'), bt('Refazer', () => voltar(refaz,desfaz), 'es')), a2, lbl('Peças', gs), g); marcarFerr();
}
/* ---------- bonecos ---------- */
function abaBonecos() {
  const c = $('abBonecos'), linha = (p, meuP) => { const r = el('div', null, 'cel'), i = el('i'), d = el('div'); i.style.backgroundImage = `url(${verImg(p.g)})`; d.append(el('b', p.n)); if (meuP) d.append(el('div', p.v ? 'Frente e verso' : 'Só frente', 'nota')); const b = el('div', null, null, { style:'display:grid;gap:4px' }); b.append(bt('Colocar', () => { const { i, em, ...q } = p; bonecoNovo = q; usar('boneco'); })); if (meuP) b.append(bt('Mudar', () => fichaBoneco(p))); r.append(i, d, b); return r; };
  const L = [...elenco].sort((a,b) => a.em-b.em);
  c.replaceChildren(bt('Novo boneco (frente e verso)', () => fichaBoneco({}), 'forte'), bt('Adicionar vários PNG de uma vez', () => arquivo('image/*', true, varios)), el('p','Seus bonecos','sub'), ...(L.length ? L.map(p => linha(p,true)) : [el('p','Use PNG de corpo inteiro com fundo transparente. Não tem limite de quantidade.','nota')]), el('p','Já prontos no site','sub'), ...ELENCO.map(([n,a,cor]) => linha({ n, g:`p/${a}.webp`, b:1, c:cor, j:1, e: n === 'Mike' ? .7 : 1 })), linha({ n:'Pessoa sem imagem', c:'#8a8296' }));
  Promise.all(L.map(p => carregarImgs([p]))).then(() => c.querySelectorAll('.cel i').forEach((i,k) => { if (L[k]) i.style.backgroundImage = `url(${verImg(L[k].g)})`; }));
}
const CORES = ['#c9952b','#e0182f','#8a3ff0','#2f57e8','#38a169','#efe3cc','#d05a9a','#5c6470'];
/* vários de uma vez: "Brian frente.png" e "Brian verso.png" viram um boneco só */
async function varios(F) { const G = new Map(); let ruins = 0; for (const f of F) { const n = f.name.replace(/\.[^.]+$/,''), v = /(verso|costas|tr[aá]s|back)/i.test(n), k = n.replace(/[\s_-]*(frente|front|verso|costas|tr[aá]s|back)[\s_-]*/i,' ').replace(/[_-]+/g,' ').trim() || n; carga('Preparando ' + f.name, .5); try { const id = await lerPng(f), g = G.get(k.toLowerCase()) || { n:k.slice(0,24) }; g[v ? 'v' : 'g'] = id; G.set(k.toLowerCase(), g); } catch { ruins++; } } for (const g of G.values()) { if (!g.g) { g.g = g.v; delete g.v; } const p = { i:novoId(), em:Date.now()+elenco.length, c:CORES[elenco.length%CORES.length], e:1, ...g }; elenco.push(p); await guardar('gente', p.i, p).catch(() => {}); } carga(null); abaBonecos(); avisar(`${G.size} ${G.size === 1 ? 'boneco adicionado' : 'bonecos adicionados'}` + (ruins ? `. ${ruins} imagem não abriu.` : '.')); }
function fichaBoneco(p, noMapa) {
  const d = $('dlg'), q = { c:CORES[elenco.length%CORES.length], e:1, ...p }, f = el('form', null, null, { method:'dialog' }), n = el('input', null, null, { type:'text', maxLength:24, required:true, value:q.n||'', placeholder:'Nome' }), c = el('input', null, null, { type:'color', value:q.c }), e = el('p','','erro',{ role:'alert' }), fv = el('div', null, 'fv');
  for (const [k,t] of [['g','Frente'],['v','Verso']]) { const b = bt('Escolher PNG: ' + t.toLowerCase(), () => arquivo('image/*', false, async ([a]) => { try { q[k] = await lerPng(a); if (k === 'g') delete q.b; pinta(); if (!n.value) n.value = a.name.replace(/\.[^.]+$/,'').slice(0,24); } catch (x) { e.textContent = x.message; } }), null, { 'aria-label':t }), pinta = () => { const u = verImg(q[k]); b.classList.toggle('tem', !!u); b.style.backgroundImage = u ? `url(${u})` : ''; }; pinta(); const l = el('div', null, 'lbl'); l.append(t, b); if (k === 'v') l.append(bt('Tirar verso', () => { delete q.v; pinta(); })); fv.append(l); }
  const L = li(bt('Cancelar', () => d.close(), 'es'), el('button', noMapa ? 'Trocar' : 'Salvar', 'es forte', { type:'submit' })); f.append(el('h2', p.i ? 'Mudar boneco' : 'Novo boneco'), fv, lbl('Nome', n), li(el('span','Cor da base','nota es'), c), lbl('Tamanho', faixa(.3,4,.05,q.e, v => q.e = v)), chk('Personagem de jogador (alguém pode escolher)', q.j, v => q.j = v?1:0), e, L); if (p.i && !noMapa) f.append(bt('Apagar da lista', async () => { elenco = elenco.filter(x => x.i !== p.i); await apagarDe('gente', p.i); d.close(); abaBonecos(); }));
  f.onsubmit = async v => { v.preventDefault(); if (!q.g) { e.textContent = 'Escolha a imagem da frente.'; return; } q.n = n.value.trim(); q.c = c.value; d.close(); if (noMapa) { marco(); const o = achar(p.i); fazer([['b', { ...o, ...q, x:o.x, y:o.y, z:o.z, r:o.r, q:(o.q||0)+1 }]]); pintarProp(); return; } if (!q.i) { q.i = novoId(); q.em = Date.now(); elenco.push(q); } else elenco = elenco.map(x => x.i === q.i ? q : x); await guardar('gente', q.i, q).catch(() => avisar('Não consegui guardar o boneco neste aparelho.')); abaBonecos(); };
  d.replaceChildren(f); d.showModal(); if (p.i) carregarImgs([q]).then(() => fv.querySelectorAll('button[aria-label]').forEach((b,i) => { const u = verImg(q[i ? 'v' : 'g']); if (u) { b.classList.add('tem'); b.style.backgroundImage = `url(${u})`; } }));
}
/* ---------- clima ---------- */
let correHora = 0; const HH = h => String(Math.floor(h)%24).padStart(2,'0') + ':' + String(Math.floor(h%1*60)).padStart(2,'0');
function abaClima() {
  const c = $('abClima'), k = mapa.clima, por = o => { fazer([['c', { ...mapa.clima, ...o }]]); }, h = el('b', HH(k.hora), null, { id:'hora' }), hf = faixa(0,23.75,.25,k.hora, v => { por({ hora:v }); h.textContent = HH(v); }), hora = v => () => { por({ hora:v }); hf.value = v; h.textContent = HH(v); };
  const ch = faixa(0,1,.05,k.chuva, v => por({ chuva:v })), nv = faixa(0,1,.05,k.nevoa, v => por({ nevoa:v })), chove = v => () => { por({ chuva:v }); ch.value = v; }, tem = el('label', null, 'chk'); tem.append(...chk('Tempestade: raios sozinhos', mapa.clima.raios, v => { por({ raios:v?1:0 }); }).childNodes);
  c.replaceChildren(li(el('p','Horário','sub es'), h), el('div', null, 'fer'), hf, chk('O tempo passa sozinho (1 minuto = 1 hora)', correHora, v => correHora = v), el('p','Chuva','sub'), li(bt('Sem chuva', chove(0), 'es'), bt('Garoa', chove(.3), 'es'), bt('Forte', chove(1), 'es')), ch, tem, bt('Soltar um raio agora', raio), el('p','Neblina','sub'), nv); c.children[1].append(bt('Manhã', hora(7.5)), bt('Tarde', hora(15)), bt('Pôr do sol', hora(18.25)), bt('Noite', hora(21)), bt('Madrugada', hora(2)));
}
const raio = () => { cena.raio(); if (rede && mapa.id === noAr) rede.ordem({ a:'raio' }); };
setInterval(() => { if (papel !== 'mestre' || !mapa) return; if (correHora) { fazer([['c', { ...mapa.clima, hora:(mapa.clima.hora+1/30)%24 }]]); if (editar && aba === 'Clima' && $('hora')) $('hora').textContent = HH(mapa.clima.hora); } if (mapa.clima.raios && Math.random() < .2) raio(); }, 2000);
/* ---------- sessão ---------- */
function abaSessao() {
  const c = $('abSessao'), n = el('input', null, null, { type:'text', value:mapa.nome, maxLength:40 }), F = []; n.onchange = () => { mapa.nome = n.value.trim() || 'Mapa'; salvar(); pintarBarra(); }; F.push(lbl('Nome do mapa', n)); const s = el('select'); for (const m of mapas.values()) s.append(el('option', m.nome + (m.id === noAr ? ' (no ar)' : ''), null, { value:m.id })); s.value = mapa.id; s.onchange = async () => { await tirarFoto(); await mostrar(mapas.get(s.value)); mostrarTudo(); }; F.push(lbl(rede ? 'Mapa na sua tela (os jogadores só trocam quando você levar)' : 'Trocar de mapa', s));
  if (rede) { F.push(chk('Travar o movimento dos jogadores', trava, v => { trava = v; vivo(); }), el('p','Jogadores','sub'), ...(gente.size ? [...gente.values()].map(g => el('p', g.nome + ': ' + (mapas.get(noAr).bonecos.find(b => b.i === g.b)?.n || 'assistindo'))) : [el('p','Ninguém entrou ainda.','nota')]), bt('Copiar link dos jogadores', copiarLink)); } else F.push(bt('Abrir sessão com este mapa', () => abrirSessao(mapa), 'forte'));
  F.push(bt('Testar sozinho como jogador', async () => { if (rede) return avisar('Feche a sessão antes de testar sozinho.'); await tirarFoto(); voltaMestre = true; solo(mapa); }), bt('Baixar cópia do mapa e dos bonecos', baixar), el('p', `${mapa.pecas.length} peças e ${mapa.bonecos.length} bonecos neste mapa.`, 'nota')); c.replaceChildren(...F);
}
const copiarLink = async () => { const u = location.origin + location.pathname + location.hash; try { await navigator.clipboard.writeText(u); avisar('Link copiado.'); } catch { avisar(u, 9000); } };

/* ---------- créditos ---------- */
function creditos() { const L = [['Generic Sedan Car','Márcio Meireles','generic-sedan-car-58c33766470d46e7b2aed542650494e5'],['Hospital Bed','Ansh_Singla','hospital-bed-0e974ea6eb9a4c069c56f152ae5162a4'],['Commercial Fridge','Sean Thomas','commercial-fridge-2174e1e4f1f24f1a95aa110ee060f473'],['Plastic Chair','Jazavac','plastic-chair-be3d5131e634424e89ffd57ebb19804e'],['Pool Table Traditional','fizyman','pool-table-traditional-e0b938c0c2e74eb794a49ebde2543977'],['Waiting Room Chairs','Connor Wassall','waiting-room-chairs-fd6f2c8d76ef4a1a8b932516284d50b0'],['Yamaha YZF-R1 Race','dragos12_','yamaha-yzf-r1-race-8a020dc63e3e41139a4d5eea651bdcbc'],['Mango Tree','stealth86','mango-tree-4b186052228d43d8b3fbb63213677de8'],['Pub Interior','Kidney_02','pub-interior-a6534141c33343b382dd23d519c3de73'],['Kidman Room','Veterock','kidman-room-907ac12c61744803b22a49efd74ec40a'],['Duplex House','jimbogies','duplex-house-9bce4b9490ce43b18900e2e99e8ebe66'],['Old Kitchen','Orlando Vallés','old-kitchen-the-grandmas-kitchen-9cf1f9177c554799bc09bbc8a77efe76'],['Seven Stars, Brick Lane','artfletch','seven-stars-brick-lane-9a16438ddcd34a51a9e3b04e0ab04be7']], u = el('ul', null, null, { style:'padding-left:20px;margin:0' }); for (const [n,a,s] of L) { const i = el('li'); i.append(el('a', n, null, { href:'https://sketchfab.com/3d-models/' + s, target:'_blank', rel:'noopener', style:'color:#cdb4ff' }), ', de ' + a); u.append(i); } folha(volta(inicio), el('h1','Créditos'), el('p','Modelos do Sketchfab, sob licença CC BY 4.0. Foram reduzidos e adaptados para este site.','nota'), u); }

inicio();
