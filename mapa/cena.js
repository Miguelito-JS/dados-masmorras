/* Motor 3D do mapa: junta tudo em poucos blocos de desenho para rodar em celular e PC fraco. */
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CATALOGO, pintarTexturas } from './pecas.js?v=4';
import { Chao } from './andar.js?v=13';
import { acharAberturas, soltasNaRegiao, montarVao, movimento } from './aberturas.js?v=6';
import { acharFolhas, acharJanelas, cabeNaFolha } from './folhas.js?v=2';

const NADA = new Set(['porta','sangue','ritual','mato','lampada','alarme','neon','batente','quadro','fita','vela','telhado','correntes','som']);
const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z), TUDO = 1e6;
/* hora: céu, luz do céu, força, sol ou lua, força, densidade da névoa */
const HORAS = [[0,0x0d111f,0x5a689c,2.3,0xa4b6ea,1.9,.011],[5,0x171a2c,0x5e699a,2.2,0x9cace0,1.8,.011],[6.5,0x8a6a62,0x9a8790,1.7,0xffb27e,1.7,.009],[9,0xa9b6bd,0xaab8c4,1.7,0xffeacb,2.3,.005],[13,0xb4c2ca,0xb9c6d0,1.9,0xfff4e0,2.6,.004],[16.5,0xb3a48f,0xb0a596,1.6,0xffd9a0,2.3,.005],[18.2,0x7a4a42,0x80656e,1.7,0xff8a4c,1.6,.008],[19.5,0x1a1628,0x5f5f90,2.1,0xa0a8dc,1.7,.01],[24,0x0d111f,0x5a689c,2.3,0xa4b6ea,1.9,.011]];

const ZEN = [[0,0x04060d],[5,0x0a1026],[6.5,0x3d4870],[9,0x3f76b0],[13,0x4584c4],[16.5,0x4d6f9c],[18.2,0x372f5c],[19.5,0x0b0f22],[24,0x04060d]];

export class Cena {
  constructor(tela, { alta = false, modo = 'auto', aviso = () => {}, pesado = () => {} } = {}) {
    this.tela = tela; this.alta = alta; this.modo = modo; this.aviso = aviso; this.pesado = pesado; this.ruim = 0;
    const r = this.r = new T.WebGLRenderer({ canvas: tela, antialias: alta, powerPreference: 'high-performance' });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    r.shadowMap.enabled = alta; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    this.prMax = Math.min(devicePixelRatio || 1, alta ? modo === 'alta' ? 2 : 1.75 : modo === 'baixa' ? 1 : 1.25); this.pr = Math.min(this.prMax, alta ? 1.5 : 1);
    this.s = new T.Scene(); this.s.background = new T.Color(); this.s.fog = new T.Fog(0, .01, 0); this.nvT = 0;
    this.cam = new T.PerspectiveCamera(48, 1, .15, 900); this.cam.position.set(12,14,16);
    const c = this.ctl = new OrbitControls(this.cam, tela); c.enableDamping = true; c.dampingFactor = .085; c.maxPolarAngle = 3.02; c.minPolarAngle = .1; c.minDistance = 1.5; c.maxDistance = 160; c.zoomToCursor = true; c.screenSpacePanning = false;
    c.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.ROTATE, RIGHT: T.MOUSE.PAN }; c.addEventListener('change', () => this.acorda());
    this.nada = new T.DataTexture(new Uint8Array([255,255,255,255]),1,1); this.nada.needsUpdate = true; this.u = { uCorte: { value: TUDO }, uAlvo: { value: V() }, uLz: { value: 1 }, uT: { value: 0 }, uNeve: { value: 0 }, uMolha: { value: 0 }, uTetoF: { value: this.nada }, uCT: { value: V(0,-999,0) } };
    this.hemi = new T.HemisphereLight(0xffffff, 0x2a2420, 1); this.sol = new T.DirectionalLight(0xffffff, 1); this.s.add(this.hemi, this.sol, this.sol.target);
    if (alta) { this.sol.castShadow = true; const q = this.sol.shadow; q.mapSize.set(2048,2048); Object.assign(q.camera, { left:-42, right:42, top:42, bottom:-42, near:1, far:170 }); q.bias = -.0006; q.normalBias = .05; }
    this.nLuz = alta ? 8 : 4; this.pontos = Array.from({ length: this.nLuz }, () => { const l = new T.PointLight(0xffffff, 0, 8, 1.6); this.s.add(l); return l; });
    this.focos = []; this.luzesBase = []; this.tipos = {}; this.pecas = new Map(); this.bonecos = new Map(); this.imgs = {}; this.blocos = []; this.pacotes = {}; this.eMestre = false; this.selec = new Set();
    const px = pintarTexturas(alta ? 256 : 128); this.arrP = this.vetor(px.d, px.N, px.L); this.matP = this.material(true, 0, this.arrP);
    this.chao = new T.Mesh(new T.PlaneGeometry(400,400).rotateX(-Math.PI/2), this.matP); this.chao.position.y = -.1; this.chao.receiveShadow = true; this.vestirChao(); this.s.add(this.chao);
    this.malha = new T.GridHelper(80, 80, 0x8a3ff0, 0x4a3a66); this.malha.material.transparent = true; this.malha.material.opacity = .35; this.malha.visible = false; this.s.add(this.malha);
    this.marcas = new T.Group(); this.s.add(this.marcas); this.fantasma = new T.Group(); this.s.add(this.fantasma);
    this.lancador = new T.Raycaster(); this.vel = 1; this.viva = .5; this.calma = 1; this.andar = V(); this.ceu(); this.chuva(); this.velocidade(1); this.clima({ hora: 21, chuva: 0, nevoa: .3 });
    this.quadros = 5; this.t0 = performance.now(); this.media = 16; this.conta = 0;
    this.ajustar(); addEventListener('resize', () => this.medir()); (this.olho = new ResizeObserver(() => this.medir())).observe(tela.parentElement);
    this.vivo = true; const volta = t => { if (!this.vivo) return; requestAnimationFrame(volta); if (!document.hidden && !this.pausa && !window.foraDeVista) this.passo(t); }; requestAnimationFrame(volta);
  }
  velocidade(v) { this.vel = Math.max(.2, Math.min(4, v)); const c = this.ctl; c.rotateSpeed = .85*Math.pow(this.vel,.75); c.panSpeed = this.vel; c.zoomSpeed = .9*Math.pow(this.vel,.8); }
  girarPor(m) { this.modoGiro = m; this.ctl.mouseButtons.LEFT = m === 'olhar' ? null : T.MOUSE.ROTATE; }
  acorda(n = 3) { this.quadros = Math.max(this.quadros, n); }
  modoQ(m) { this.modo = m; this.prMax = Math.min(devicePixelRatio || 1, this.alta ? m === 'alta' ? 2 : 1.75 : m === 'baixa' ? 1 : 1.25); this.pr = Math.min(this.pr, this.prMax); this.medir(); }
  fechar() { this.vivo = false; this.morto = true; this.olho.disconnect(); this.ctl.dispose(); this.s.traverse(o => o.geometry?.dispose()); this.r.dispose(); this.r.forceContextLoss(); for (const t in CATALOGO) { delete CATALOGO[t].gs; delete CATALOGO[t].cx3; } }
  medir() { this.redim = true; this.acorda(); }
  ajustar() { this.redim = false; if (this.morto) return; const p = this.tela.parentElement, w = p.clientWidth || 1, h = p.clientHeight || 1; const novo = [w,h,this.pr].join(); if (novo === this.tamA) return; this.tamA = novo; this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false); this.cam.aspect = w/h; this.cam.updateProjectionMatrix(); this.acorda(); }

  /* ---------- material único: todas as texturas numa pilha só ---------- */
  vetor(d, N, L) { const t = new T.DataArrayTexture(d, N, N, L); t.format = T.RGBAFormat; t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = this.alta ? 4 : 1; t.needsUpdate = true; return t; }
  material(proc, g, arr) {
    const o = { side: T.DoubleSide, transparent: g === 2, depthWrite: g !== 2 }, m = this.alta ? new T.MeshStandardMaterial({ ...o, roughness: .72, metalness: 0 }) : new T.MeshLambertMaterial(o);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u, { tArr: { value: arr } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aCor; attribute vec2 aLe;
${proc ? '#ifdef USE_INSTANCING\nattribute float iTex;\n#endif' : 'attribute vec2 aUv;'}
#ifdef USE_INSTANCING
attribute vec3 iCor;
#endif
varying vec4 vC; varying vec2 vU; varying float vE; flat varying float vL; varying vec3 vW; varying float vCima;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 w4 = vec4(transformed, 1.); vC = vec4(pow(aCor.rgb, vec3(2.2)), aCor.a); vL = aLe.x; vE = aLe.y / 255.;
${proc ? `vec3 esc = vec3(1.);
#ifdef USE_INSTANCING
esc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vC.rgb *= mix(vec3(1.), iCor, aCor.a); if (iTex < -1.5) { vE *= .04; vC.rgb *= .5; } else if (aCor.a > .5 && iTex >= 0. && vL > .5) vL = iTex;
#endif
vec3 pp = position * esc, an = abs(normal); vU = (an.y > .6 ? pp.xz : an.x > an.z ? pp.zy : pp.xy) * .5; vC.a = 1.;` : `vU = aUv;
#ifdef USE_INSTANCING
vC.rgb *= iCor;
#endif`}
#ifdef USE_INSTANCING
w4 = instanceMatrix * w4;
#endif
vW = (modelMatrix * w4).xyz; vec3 nW = normal;
#ifdef USE_INSTANCING
nW = mat3(instanceMatrix) * nW;
#endif
vCima = normalize(nW).y;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray tArr; uniform float uCorte, uNeve, uMolha, uLz; uniform vec3 uAlvo, uCT; uniform sampler2D uTetoF; varying float vCima;
varying vec4 vC; varying vec2 vU; varying float vE; flat varying float vL; varying vec3 vW;`)
      .replace('#include <map_fragment>', `if (vW.y > uCorte && distance(vW.xz, uAlvo.xz) < 70.) discard;
vec4 tx = texture(tArr, vec3(vU, floor(vL + .5))); ${g === 1 ? 'if (tx.a < .45) discard;' : ''}
diffuseColor.rgb = tx.rgb * vC.rgb; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, .74);
${g === 2 ? '' : `if (uNeve + uMolha > .01 && vE < .05) { vec2 tt = vec2((vW.x-uCT.x)/64.+.5, .5-(vW.z-uCT.z)/64.); float fora = 1.; if (uCT.y > 0. && min(tt.x,tt.y) > 0. && max(tt.x,tt.y) < 1.) fora = smoothstep(uCT.y-texture2D(uTetoF,tt).r*60.-.75, uCT.y-texture2D(uTetoF,tt).r*60.-.25, vW.y); diffuseColor.rgb *= 1.-uMolha*fora*.38*smoothstep(-.2,.7,vCima); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.85,.92), clamp(uNeve*1.5,0.,1.)*fora*smoothstep(.35,.8,vCima+(tx.g-.6)*.6)); }`} ${g === 2 ? 'diffuseColor.a = tx.a * vC.a;' : ''}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vE * 1.6 * (vE > .97 ? uLz : 1.);');
      if (this.alta) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float hh = tx.g * ${proc ? '.035' : '.012'}; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 R1 = cross(dy, normal), R2 = cross(normal, dx); float de = dot(dx, R1) * faceDirection; vec3 gr = sign(de) * (dFdx(hh) * R1 + dFdy(hh) * R2); normal = normalize(abs(de) * normal - gr * smoothstep(40., 8., length(vViewPosition))); }`);
    };
    m.customProgramCacheKey = () => 'mapa' + proc + g + this.alta; return m;
  }
  vestirChao() { const g = this.chao.geometry, n = g.attributes.position.count; g.setAttribute('aCor', new T.BufferAttribute(new Uint8Array(n*4).map((_,i) => [74,68,60,0][i%4]), 4, true)); g.setAttribute('aLe', new T.BufferAttribute(new Uint8Array(n*2).map((_,i) => i%2 ? 0 : 9), 2)); }

  /* ---------- pacotes (.bin) ---------- */
  async pacote(url, prog = () => {}) {
    const r = await fetch(url); if (!r.ok) throw new Error('Não consegui baixar o mapa'); const tot = +r.headers.get('content-length') || 0, L = r.body.getReader(), P = []; let q = 0;
    for (;;) { const { done, value } = await L.read(); if (done) break; P.push(value); q += value.length; if (tot) prog(Math.min(.8, q/tot*.8)); }
    const b = new Uint8Array(await new Blob(P).arrayBuffer()), gz = async u => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (String.fromCharCode(...b.subarray(0,4)) !== 'MASM') throw new Error('Arquivo de mapa estragado');
    let o = 8 + new DataView(b.buffer).getUint32(4, true); const cab = JSON.parse(new TextDecoder().decode(await gz(b.subarray(8,o)))), geo = await gz(b.subarray(o, o += cab.geo)); prog(.85);
    const N = Math.min(cab.tam, this.alta ? 512 : 256), teto = this.r.getContext().getParameter(0x88FF) || 256, n = Math.min(teto, cab.tex.length + 1), d = new Uint8Array(N*N*4*n); d.fill(255, 0, N*N*4);
    const c = new OffscreenCanvasOuNao(N), pos = []; for (const t of cab.tex) { pos.push([o,t]); o += t; }
    for (let i = 0; i < pos.length && i+1 < n; i++) { const bm = await createImageBitmap(new Blob([b.subarray(pos[i][0], pos[i][0]+pos[i][1])], { type: 'image/webp' })); c.x.clearRect(0,0,N,N); c.x.drawImage(bm,0,0,N,N); bm.close(); d.set(c.x.getImageData(0,0,N,N).data, (i+1)*N*N*4); if (i%12 === 0) { prog(.85 + i/pos.length*.15); await new Promise(k => setTimeout(k)); } }
    const arr = this.vetor(d, N, n), mats = [0,1,2].map(g => this.material(false, g, arr)), B = geo.buffer;
    const blocos = cab.b.map(q => {
      const g = new T.BufferGeometry(), p = new Uint16Array(B, q.p[0], q.v*3), P3 = new Float32Array(q.v*3), uv = new Uint16Array(B, q.uv[0], q.v*2), U = new Float32Array(q.v*2);
      for (let i = 0; i < p.length; i++) { const k = i%3; P3[i] = q.mi[k] + p[i]/65535*(q.ma[k]-q.mi[k]); } for (let i = 0; i < uv.length; i++) U[i] = q.um + uv[i]/65535*q.us;
      g.setAttribute('position', new T.BufferAttribute(P3,3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(B, q.nr[0], q.v*4),4,true)); g.setAttribute('aUv', new T.BufferAttribute(U,2)); g.setAttribute('aCor', new T.BufferAttribute(new Uint8Array(B, q.c[0], q.v*4),4,true)); const l0 = new Uint8Array(B, q.l[0], q.v*2); if (cab.v >= 2) { const l = new Uint16Array(q.v*2); for (let i = 0; i < l0.length; i += 2) { const k = l0[i] | (l0[i+1] & 7) << 8; l[i] = k < n ? k : 0; l[i+1] = (l0[i+1] >> 3)*8.226; } g.setAttribute('aLe', new T.BufferAttribute(l,2)); } else g.setAttribute('aLe', new T.BufferAttribute(l0,2));
      g.setIndex(new T.BufferAttribute(q.w === 2 ? new Uint16Array(B, q.ix[0], q.i) : new Uint32Array(B, q.ix[0], q.i),1)); /* triângulo virado ao contrário da própria luz fica preto: desvira */
      const X = g.index.array, NR = g.attributes.normal.array; for (let i = 0; i < X.length; i += 3) { const a = X[i]*3, b = X[i+1]*3, d = X[i+2]*3, ux = P3[b]-P3[a], uy = P3[b+1]-P3[a+1], uz = P3[b+2]-P3[a+2], vx = P3[d]-P3[a], vy = P3[d+1]-P3[a+1], vz = P3[d+2]-P3[a+2], na = X[i]*4, nb = X[i+1]*4, nd = X[i+2]*4; if ((uy*vz-uz*vy)*(NR[na]+NR[nb]+NR[nd])+(uz*vx-ux*vz)*(NR[na+1]+NR[nb+1]+NR[nd+1])+(ux*vy-uy*vx)*(NR[na+2]+NR[nb+2]+NR[nd+2]) < 0) { const t = X[i+1]; X[i+1] = X[i+2]; X[i+2] = t; } }
      g.computeBoundingSphere(); return { n: q.n, g: q.g, geo: g };
    });
    prog(1); return { blocos, mats, arr, luzes: cab.luzes, obj: cab.obj || [] };
  }
  async base(b, prog) {
    if (this.baseId === (b?.id || '')) return; this.baseId = b?.id || '';
    for (const q of this.partes?.values() || []) [...q.geos, ...(q.resto||[])].forEach(g => g.geo.dispose()); this.partes?.clear(); for (const L of this.assados?.values() || []) for (const m of L) { this.s.remove(m); m.geometry.dispose(); } this.assados?.clear(); for (const g of this.soltos?.values() || []) g.removeFromParent(); this.soltos?.clear(); for (const m of this.blocos) { this.s.remove(m); m.geometry.dispose(); } this.blocos = []; this.objs = []; this.luzesBase = []; this.pacBase?.arr.dispose(); this.pacBase?.mats.forEach(m => m.dispose()); this.pacBase = null; this.chao.visible = !b; this.esquece('base'); this.mudou();
    if (!b) return; const id = b.id, p = await this.pacote(b.arq, prog); if (this.baseId !== id) { p.arr.dispose(); return; }
    this.pacBase = p; for (const q of p.blocos) { const m = new T.Mesh(q.geo, p.mats[q.g]); m.castShadow = q.g !== 2 && q.n !== 'fundo'; m.receiveShadow = true; m.userData.base = 1; m.userData.longe = q.n === 'fundo'; m.renderOrder = q.g === 2 ? 2 : 0; m.matrixAutoUpdate = false; this.s.add(m); this.blocos.push(m); } this.objs = p.obj; this.esquece('base'); this.sujo('solto');
    /* junta luzes coladas e iguala a força */
    for (const l of p.luzes) if (!this.luzesBase.some(k => Math.hypot(k.x-l[0], k.y-l[1], k.z-l[2]) < 1.6)) this.luzesBase.push({ x:l[0], y:l[1], z:l[2], cor: new T.Color(l[3],l[4],l[5]), al: l[1] > 4 ? 13 : 7.5, f: l[1] > 4 ? 5 : 2.4, rua: l[1] > 4 });
    this.mudou();
  }
  async modelos() { return this.pModelos ||= this.pacote('mapa/pecas.bin?v=1').then(p => { this.pacPecas = p; for (const t in CATALOGO) if (CATALOGO[t].modelo && this.tipos[t]) this.refazer(t); return p; }).catch(e => { this.pModelos = null; this.aviso('Algumas peças não carregaram. Recarregue a página.'); }); }

  /* ---------- peças ---------- */
  geos(t) { const c = CATALOGO[t]; if (!c) return null; if (c.modelo) { if (!this.pacPecas) { this.modelos(); return null; } if (!c.gs) { c.gs = this.pacPecas.blocos.filter(b => b.n === c.modelo).map(b => ({ geo: b.geo, mat: this.pacPecas.mats[b.g] })); for (const v of c.mv || []) if (v.corta) { v.gs = []; c.gs = c.gs.map(({ geo, mat }) => { const I = geo.index, P = geo.attributes.position, D = [], F = [], meio = (t,f) => (P[f](I.getX(t))+P[f](I.getX(t+1))+P[f](I.getX(t+2)))/3; for (let t = 0; t < I.count; t += 3) (v.corta(meio(t,'getX'),meio(t,'getY'),meio(t,'getZ')) ? D : F).push(I.getX(t),I.getX(t+1),I.getX(t+2)); const faz = L => { const g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(L); return { geo:g, mat }; }; if (D.length) v.gs.push(faz(D)); return F.length ? faz(F) : null; }).filter(Boolean); } } return c.gs; } return c.gs ||= [{ geo: c.f(), mat: this.matP }]; }
  /* móvel com portas e gavetas: k diz qual folha é; sem k é o corpo */
  inteira(t) { const G = this.geos(t), mv = CATALOGO[t]?.mv; if (!G || !mv) return G; return [...G, ...mv.flatMap((v,k) => (v.gs ||= [{ geo: v.f(), mat: this.matP }]).map(q => ({ ...q, k })))]; }
  matrizF(p, v, a, m) { this.matriz(p, m); if (a <= 0) return m; const s = a*a*(3-2*a), M = this.mF1 ||= new T.Matrix4(), N = this.mF2 ||= new T.Matrix4(); if (v.anda) return m.multiply(M.makeTranslation(0,0,v.anda*s)); m.multiply(M.makeTranslation(...v.piv)).multiply(N.makeRotationAxis(V(+(v.e === 0),+(v.e === 1),+(v.e === 2)), v.ang*s)); return m.multiply(M.makeTranslation(-v.piv[0],-v.piv[1],-v.piv[2])); }
  andarFolhas(dt) { if (!this.vivasF?.size) return; const m4 = new T.Matrix4(); for (const t of [...this.vivasF]) { const q = this.tipos[t], mv = CATALOGO[t].mv; let mexe = false; if (q) { const feitos = new Set(); for (const m of q.ms) { const k = m.userData.k; if (k === undefined) continue; let mudou = false; q.L.forEach((p,i) => { const c = p.i+':'+k, quer = (p.fo||0)>>k&1; let a = this.abF.get(c) ?? quer; if (a === quer && !feitos.has(c)) return; if (!feitos.has(c)) { feitos.add(c); a = quer ? Math.min(1, a+dt*2.4) : Math.max(0, a-dt*2.4); this.abF.set(c, a); } if (a !== quer) mexe = true; m.setMatrixAt(i, this.matrizF(p, mv[k], a, m4)); mudou = true; }); if (mudou) { m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; m.boundingBox = null; } } } if (!mexe) this.vivasF.delete(t); if (this.alta) this.sombraV = true; this.acorda(); } }
  caixaTipo(t) { const g = this.inteira(t); if (!g) return new T.Box3(V(-.5,0,-.5), V(.5,1,.5)); const c = CATALOGO[t]; if (!c.cx3) { c.cx3 = new T.Box3(); g.forEach(q => { q.geo.computeBoundingBox(); c.cx3.union(q.geo.boundingBox); }); } return c.cx3; }
  caixaP(p) { if (p.t !== 'solto') return this.caixaTipo(p.t); const m = p.m, o = p.o0; return new T.Box3(V(m[0]-o[0],m[1]-o[1],m[2]-o[2]), V(m[3]-o[0],m[4]-o[1],m[5]-o[2])); }
  /* a folha de uma porta, de fábrica ou solta do mapa, no formato que o andar entende */
  folha(p) { return p.t === 'porta' ? { x:p.x, y:p.y, z:p.z, r:p.r, s:p.s } : { x:p.x, y:p.y, z:p.z, l:p.d[2]*(p.s?.[0]||1), r:(p.r||0)+Math.atan2(-p.d[1],p.d[0])+(p.fe !== undefined ? p.ab === 2 ? 0 : p.fe : 0) }; }
  meioPorta(p) { const f = this.folha(p), l = (f.l || .9)/2; return { x:p.x+Math.cos(f.r||0)*l, z:p.z-Math.sin(f.r||0)*l }; }
  /* fe = quanto gira para fechar; 0 é como veio no arquivo (entreaberta), 1 é aberta de vez */
  giroDe(p) { if (p.esc) return p.ab === 1 ? 1.4*(p.sg||1) : 0; if (p.fe === undefined) return p.ab ? -1.75*(p.sg||1) : 0; if (p.desl) return p.ab === 2 ? 0 : p.fe; if (p.ab === 2) return 0; if (p.ab !== 1) return p.fe; const s = p.sg || (Math.abs(p.fe) < .035 ? 1 : -Math.sign(p.fe)); return !p.sg && Math.abs(p.fe) > 1.1 ? 0 : p.fe+s*1.75; }
  ehPorta(p) { return p.t === 'porta' || p.t === 'solto' && !!p.porta && !p.v; }
  /* o mesmo objeto tem sempre o mesmo nome, em qualquer aparelho e mesmo importando de novo */
  idObj(m) { let h = 7; for (const v of m) h = (h*31+Math.round(v*100)+100003)%2147483647; return 'o'+h.toString(36); }
  /* espaço livre na frente de um lado do móvel */
  folga(q, e, s) { const S = this.pisos(), x = (q[0]+q[3])/2, z = (q[2]+q[5])/2, b = e ? (q[5]-q[2])/2 : (q[3]-q[0])/2, D = []; for (const h of [.3,.55,.8]) { const y = q[1]+(q[4]-q[1])*h; let d = .12; for (; d < 2.4; d += .1) { const [k,c] = S.casa(Math.floor((x+(e ? 0 : s*(b+d)))/.1), Math.floor((z+(e ? s*(b+d) : 0))/.1)); let bate = false; for (let i = k.ini[c]; i < k.ini[c+1]; i++) if (k.s[i*2] < y && k.s[i*2+1] > y) { bate = true; break; } if (bate) break; } D.push(d); } return D.sort((a,b) => a-b)[1]; }

  /* ---------- partes soltas do mapa importado ---------- */
  /* junta os triângulos perto da caixa em cascas (pedaços que não se encostam) */
  cascas(b, folga) {
    const S = this.pisos().perto3(b[0]-folga, b[2]-folga, b[3]+folga, b[5]+folga), B = this.pisos().trechos.B, pai = [], acha = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; }, V3 = new Map(), T3 = [];
    S.forEach((C,k) => { const { pos:P, idx:X } = B[k]; for (const t of C) { if (X[t] === X[t+1]) continue; const v = [0,1,2].map(n => { const a = X[t+n]*3, ch = Math.round(P[a]*250)+','+Math.round(P[a+1]*250)+','+Math.round(P[a+2]*250); let i = V3.get(ch); if (i === undefined) { V3.set(ch, i = pai.length); pai.push(i); } return i; }); const r = acha(v[0]); pai[acha(v[1])] = r; pai[acha(v[2])] = r; T3.push(k, t, v[0]); } });
    const R = new Map(); for (let i = 0; i < T3.length; i += 3) { const n = acha(T3[i+2]); let c = R.get(n); if (!c) R.set(n, c = { t:[], b:[1e9,1e9,1e9,-1e9,-1e9,-1e9] }); c.t.push(T3[i], T3[i+1]); const { pos:P, idx:X } = B[T3[i]]; for (let m = 0; m < 3; m++) { const a = X[T3[i+1]+m]*3; for (let e = 0; e < 3; e++) { c.b[e] = Math.min(c.b[e], P[a+e]); c.b[e+3] = Math.max(c.b[e+3], P[a+e]); } } } return [...R.values()];
  }
  /* o que foi clicado: devolve a caixa da parte que dá para soltar, ou null se está grudada em coisa grande */
  parteEm(h, porta) {
    const p = h.ponto, L = this.cascas([p.x,p.y,p.z,p.x,p.y,p.z], 2.6), k = this.blocos.filter(b => !b.userData.longe).indexOf(h.obj), alvo = L.find(c => { for (let i = 0; i < c.t.length; i += 2) if (c.t[i] === k && c.t[i+1] === h.face*3) return true; return false; }); if (!alvo) return null;
    const tam = b => [b[3]-b[0], b[4]-b[1], b[5]-b[2]], une = (a,b) => a.map((v,i) => i < 3 ? Math.min(v,b[i]) : Math.max(v,b[i])), dentro = (a,b,f) => [0,1,2].every(i => a[i] >= b[i]-f[i] && a[i+3] <= b[i+3]+f[i]), toca = (a,b,f) => [0,1,2].every(i => a[i] <= b[i+3]+f && a[i+3] >= b[i]-f); let b = alvo.b.slice(); const usadas = new Set([alvo]);
    if (porta) {
      /* clicou no trinco ou numa almofada: sobe para a folha que a contém */
      let [x,y,z] = tam(b); if (y < 1.5) { const f = L.filter(c => { const [a,h2,d] = tam(c.b); return h2 > 1.5 && h2 < 3.4 && Math.max(a,d) < 2.6 && Math.max(a,d) > .4 && Math.min(a,d) < .3 && toca(c.b, b, .06); }).sort((a,c) => a.t.length-c.t.length)[0]; if (!f) return null; b = f.b.slice(); [x,y,z] = tam(b); usadas.add(f); }
      if (y > 3.4 || Math.max(x,z) > 2.8 || Math.max(x,z) < .35 || Math.min(x,z) > .7) return null; const fo = x > z ? [.02,.03,.13] : [.13,.03,.02]; let trinco = null; const base = b.slice(); for (const c of L) if (!usadas.has(c) && dentro(c.b, base, fo)) { b = une(b, c.b); const w = tam(c.b); if (Math.max(...w) < .35 && c.b[1]-base[1] > .6 && c.b[1]-base[1] < 1.4) trinco = c.b; }
      const e = x > z ? 0 : 2, meio = (base[e]+base[e+3])/2, naFrente = trinco ? (trinco[e]+trinco[e+3])/2 > meio : true; return { m:b.map(v => +v.toFixed(3)), e, inicio:naFrente };
    }
    if (tam(b).some((v,i) => v > (i === 1 ? 2.6 : 3.2))) return null;
    /* móvel: leva as partes pequenas que encostam nele, sem puxar piso, parede, tapete nem o vizinho */
    for (let volta = 0, mudou = true; mudou && volta < 6; volta++) { mudou = false; for (const c of L) { if (usadas.has(c) || !toca(c.b, b, .02)) continue; const [x,y,z] = tam(c.b), n = une(b, c.b), [a,h2,d] = tam(n), fino = y < .035 && Math.max(x,z) > .7, sobra = [0,2].reduce((s,i) => s+Math.max(0, b[i]-c.b[i])+Math.max(0, c.b[i+3]-b[i+3]), 0); if (fino || a > 3 || d > 3 || h2 > 2.4 || y > 2.45 || sobra > Math.max(.5, Math.min(tam(b)[0],tam(b)[2])*.7)) continue; b = n; usadas.add(c); mudou = true; } }
    return { m:b.map(v => +v.toFixed(3)) };
  }
  /* objeto com nome no arquivo que contém o ponto clicado: o menor ganha */
  objEm(p) { let m = null; (this.objs || []).forEach(([n,b,porta],i) => { if (porta || [p.x,p.y,p.z].some((v,k) => v < b[k]-.03 || v > b[k+3]+.03)) return; const V3 = (b[3]-b[0])*(b[4]-b[1])*(b[5]-b[2]); if (!m || V3 < m.v) m = { i:this.idObj(b).slice(1), n, m:b, v:V3 }; }); return m; }
  /* procura as folhas de porta do mapa inteiro: em pé, finas, do tamanho de porta e com lugar para pisar dos dois lados */
  async acharPortas(prog = () => {}) {
    const S = this.pisos(); if (!S.trechos) S.separar(); const Q = new Map(), LA = 3.2, G = 5, O = (this.objs||[]).map(o => o[1]), lim = O.length > 20 ? [Math.min(...O.map(b => b[0]))-35, Math.min(...O.map(b => b[2]))-35, Math.max(...O.map(b => b[3]))+35, Math.max(...O.map(b => b[5]))+35] : [-1e9,-1e9,1e9,1e9]; for (const n of S.trechos.q.keys()) { const i = Math.round(n/65536), j = n-i*65536; const x = i*LA, z = j*LA; if (x > lim[0] && x < lim[2] && z > lim[1] && z < lim[3]) Q.set(Math.floor(i/G)+','+Math.floor(j/G), 1); }
    /* com o mapa inteiro de volta no lugar, para medir certo */ this.inteiro = this.parado = true; this.refazerSoltos(); try { return await this.procurar(prog, S, Q, LA, G); } finally { this.inteiro = this.parado = false; this.refazerSoltos(); }
  }
  async procurar(prog, S, Q, LA, G) {
    const soltas = [], janelas = [], folhas = [], R = [], tam = b => [b[3]-b[0], b[4]-b[1], b[5]-b[2]], junto = (a,b) => [0,1,2].every(i => a[i] < b[i+3]+.05 && a[i+3] > b[i]-.05) && Math.abs(a[1]-b[1]) < .5, por = (b, tr) => { const [x,,z] = tam(b), e = x > z ? 0 : 2, cx = (b[0]+b[3])/2, cz = (b[2]+b[5])/2, y = b[1]+.1; for (const s of [-1,1]) if (![.4,.6].some(d => { const px = cx+(e ? s*d : 0), pz = cz+(e ? 0 : s*d), h = S.pisa(px,pz,y,[]); return h !== null && S.topo(...S.casa(Math.floor(px/.1),Math.floor(pz/.1)), y) >= 0; })) return; if (!R.some(q => junto(q.m,b))) R.push({ m:b, e, tr }); };
    for (const [n,b,p] of this.objs || []) if (p === 1) por(b.slice(), /trancad|fechad|lock/i.test(n) ? 1 : 0); let k = 0, ult = performance.now();
    for (const n of Q.keys()) { const [i,j] = n.split(',').map(Number), a = [i*G*LA,0,j*G*LA,(i+1)*G*LA,0,(j+1)*G*LA]; const Lc = this.cascas(a, 1.5); soltas.push(...soltasNaRegiao(this, Lc, b => { const x = (b[0]+b[3])/2, z = (b[2]+b[5])/2; return x >= a[0] && x < a[3] && z >= a[2] && z < a[5]; })); const Lg = this.cascas(a, 5.2); janelas.push(...acharJanelas(this, Lg, (x,z) => x >= a[0] && x < a[3] && z >= a[2] && z < a[5])); folhas.push(...acharFolhas(this, Lg, (x,z) => x >= a[0] && x < a[3] && z >= a[2] && z < a[5]).filter(f => !folhas.some(o => Math.hypot(o.c[0]-f.c[0],o.c[1]-f.c[1]) < .35 && Math.abs(o.m[1]-f.m[1]) < .4))); if (++k && performance.now()-ult > 120) { ult = performance.now(); prog(k/Q.size); await new Promise(q => setTimeout(q)); } }
    /* armários, gavetas, geladeira, forno, tampas e janela */
    const V = acharAberturas(this, (q,e) => this.folga(q,e,1) >= this.folga(q,e,-1) ? 1 : -1); V.push(...soltas.filter(a => !V.some(b => [0,1,2].every(i => a.m[i] < b.m[i+3]-.02 && a.m[i+3] > b.m[i]+.02)) && ![...R, ...folhas].some(b => [0,1,2].every(i => a.m[i] < b.m[i+3]+.05 && a.m[i+3] > b.m[i]-.05)))); V.push(...janelas.filter(j => ![...V, ...folhas].some(b => [0,1,2].every(i => j.m[i] < b.m[i+3]-.01 && j.m[i+3] > b.m[i]+.01)))); this.vaos = V;
    /* fecha a caixa com trinco e almofadas */
    return folhas.concat(R.filter(r => !folhas.some(f => [0,1,2].every(i => f.m[i] < r.m[i+3]+.1 && f.m[i+3] > r.m[i]-.1))).map(({ m, e, tr:tranca }) => { const f = e ? [.13,.02,.02] : [.02,.02,.13]; let b = m.slice(), tr = null; for (const c of this.cascas(m, .3)) if ([0,1,2].every(i => c.b[i] >= m[i]-f[i] && c.b[i+3] <= m[i+3]+f[i])) { const w = tam(c.b); b = b.map((v,i) => i < 3 ? Math.min(v,c.b[i]) : Math.max(v,c.b[i])); if (Math.max(...w) < .35 && c.b[1]-m[1] > .6 && c.b[1]-m[1] < 1.4) tr = c.b; } return { m:b.map(v => +v.toFixed(3)), e, inicio: tr ? (tr[e]+tr[e+3])/2 > (m[e]+m[e+3])/2 : true, tr:tranca }; }));
  }
  /* depois de abrir, dá para passar? se atrás tem parede, era enfeite */
  vaza(p) { if (p.q) return true; const m = p.m, x = (m[0]+m[3])/2, z = (m[2]+m[5])/2, S = this.pisos(), e = m[3]-m[0] >= m[5]-m[2], y = m[1]+.1; for (const s of [-1,1]) { const a = { x:x+(e ? 0 : s*.45), z:z+(e ? s*.45 : 0) }, h = S.pisa(a.x,a.z,y,[]); if (h === null) continue; let q = h, ok = true; for (let i = 1; i <= 11 && ok; i++) { q = S.pisa(a.x+(x*2-2*a.x)*i/11, a.z+(z*2-2*a.z)*i/11, q, []); ok = q !== null; } if (ok) return true; } return false; }
  /* metade clicada de uma janela: moldura fina em pé que contém o ponto */
  folhaJanela(h) { const p = h.ponto, L = this.cascas([p.x,p.y,p.z,p.x,p.y,p.z], 1.6).map(c => c.b), tam = b => [b[3]-b[0],b[4]-b[1],b[5]-b[2]], perto = L.filter(b => { const [x,y,z] = tam(b), w = Math.max(x,z), f = Math.min(x,z); return y > .35 && y < 2.6 && w > .4 && w < 3.4 && f < .13 && [p.x,p.y,p.z].every((v,i) => v > b[i]-.12 && v < b[i+3]+.12); }).sort((a,b) => tam(b)[1]*Math.max(tam(b)[0],tam(b)[2])-tam(a)[1]*Math.max(tam(a)[0],tam(a)[2]))[0]; if (!perto) return null; const b = perto, e = tam(b)[0] > tam(b)[2] ? 2 : 0, U = e ? 0 : 2, meio = (b[U]+b[U+3])/2, q = [p.x,p.y,p.z][U] > meio, m = b.slice(); if (q) m[U] = meio-.02; else m[U+3] = meio+.02; m[e] = b[e]-.02; m[e+3] = b[e+3]+.02; const s = this.cam.position.getComponent(e) > (b[e]+b[e+3])/2 ? 1 : -1; return { m:m.map(v => +v.toFixed(3)), v:{ e, s, f:+((b[e]+b[e+3])/2).toFixed(3), d:0, k:'correr', dir: q ? 0 : 1 } }; }
  /* tira do mapa o que está solto e monta cada parte com vida própria */
  /* fundo escuro atrás das portas que no arquivo são coladas na parede */
  vaosEscuros(P) { const L = P.filter(p => p.esc && p.x === p.o0[0] && p.z === p.o0[2] && !(p.r||0)), k = L.map(p => p.i).join(); if (k === this.escK) return; this.escK = k; if (this.escM) { this.s.remove(this.escM); this.escM.geometry.dispose(); this.escM.material.dispose(); this.escM = null; } if (!L.length) return;
    const V3 = []; for (const { esc:[x,z,nx,nz,w,y0,y1] } of L) { const dx = nz*w/2, dz = -nx*w/2, a = [x-dx,y0,z-dz], b = [x+dx,y0,z+dz], c = [x+dx,y1,z+dz], d = [x-dx,y1,z-dz]; V3.push(...a,...b,...c,...a,...c,...d); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(V3,3)); this.escM = new T.Mesh(g, new T.MeshBasicMaterial({ color:0x050407, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 })); this.escM.matrixAutoUpdate = false; this.s.add(this.escM); }
  refazerSoltos() {
    const P = this.inteiro ? [] : [...this.pecas.values()].filter(p => p.t === 'solto'), ch = p => (p.v ? 'v' : '')+p.m.join(), quer = new Map(P.map(p => [ch(p), p])), Bl = this.blocos.filter(b => !b.userData.longe); this.partes ||= new Map(); this.soltos ||= new Map(); if (!Bl.length) return false;
    let mexeu = false; const sujos = new Set(); this.vaosEscuros(P); const limpa = q => this.pisos().limparArea(q.m[0]-.7,q.m[2]-.7,q.m[3]+.7,q.m[5]+.7), novas = [...quer].filter(([k]) => !this.partes.has(k)), bate = (a,b) => [0,1,2].every(i => a[i] < b[i+3] && a[i+3] > b[i]);
    /* saiu alguma, ou entrou uma porta num móvel que já estava solto: monta tudo de novo, na ordem certa */
    if ([...this.partes.keys()].some(k => !quer.has(k)) || novas.some(([,p]) => p.v && [...this.partes.values()].some(q => !q.vao && bate(q.m,p.m)))) { for (const q of [...this.partes.values()].reverse()) { for (const [n,t,a,b,c] of q.volta) { const X = Bl[n].geometry.index; X.array[t] = a; X.array[t+1] = b; X.array[t+2] = c; sujos.add(X); } [...q.geos, ...(q.resto||[])].forEach(g => g.geo.dispose()); limpa(q); } this.partes.clear(); for (const g of this.soltos.values()) g.removeFromParent(); this.soltos.clear(); mexeu = true; }
    const falta = [...quer].filter(([k]) => !this.partes.has(k)).sort((a,b) => (b[1].v ? 1 : 0)-(a[1].v ? 1 : 0));
    for (const [k,p] of falta) { const m = p.m; let q; if (p.v) { q = montarVao(p, Bl, this.pisos().perto3(m[0],m[2],m[3],m[5]), this.pacBase.mats, [...this.partes.values()].filter(q => q.vao && q.pol && [0,1,2].every(i => q.m[i] < m[i+3]+3 && q.m[i+3] > m[i]-3))) || { m, volta:[], geos:[], resto:[] }; q.vao = true; for (const [n,t] of q.volta) { const X = Bl[n].geometry.index; X.array[t+1] = X.array[t+2] = X.array[t]; sujos.add(X); } }
      else { q = { m, volta:[], geos:[] }; const G = new Map(), o = p.o0; for (const c of this.cascas(m, .3)) if ([0,1,2].every(i => c.b[i] >= m[i]-.05 && c.b[i+3] <= m[i+3]+.05) && (p.q ? cabeNaFolha(c, this.pisos().trechos.B, p.q) : [0,1,2].every(i => c.b[i] >= m[i]-.03 && c.b[i+3] <= m[i+3]+.03))) for (let i = 0; i < c.t.length; i += 2) { const n = c.t[i], t = c.t[i+1], X = Bl[n].geometry.index, v = [X.array[t],X.array[t+1],X.array[t+2]]; q.volta.push([n,t,...v]); X.array[t+1] = X.array[t+2] = X.array[t]; sujos.add(X); let g = G.get(Bl[n].material); if (!g) G.set(Bl[n].material, g = []); g.push([n,v]); }
        for (const [mat,L] of G) { const N = L.length*3, geo = new T.BufferGeometry(), A = Bl[L[0][0]].geometry.attributes; for (const nome of ['position','normal','aUv','aCor','aLe']) { const z = A[nome].itemSize, d = new (nome === 'aLe' ? Uint16Array : A[nome].array.constructor)(N*z); let i = 0; for (const [n,v] of L) { const s = Bl[n].geometry.attributes[nome].array; for (const w of v) for (let e = 0; e < z; e++) d[i++] = s[w*z+e] - (nome === 'position' ? o[e] : 0); } geo.setAttribute(nome, new T.BufferAttribute(d, z, A[nome].normalized)); } geo.setIndex([...Array(N).keys()]); geo.computeBoundingSphere(); q.geos.push({ geo, mat }); } }
      this.partes.set(k, q); limpa(q); mexeu = true; }
    sujos.forEach(X => X.needsUpdate = true);
    for (const [i,g] of this.soltos) { const q = this.partes.get(g.userData.k); if (q?.novo) { g.removeFromParent(); this.soltos.delete(i); } } for (const q of this.partes.values()) q.novo = false;
    const vivos = new Set(P.map(p => p.i)); for (const [i,g] of this.soltos) if (!vivos.has(i) || g.userData.k !== ch(this.pecas.get(i))) { g.removeFromParent(); this.soltos.delete(i); }
    const malhas = (g, L) => { for (const q of L) { const m = new T.Mesh(q.geo, q.mat); m.castShadow = m.receiveShadow = true; if (q.mat.transparent) m.renderOrder = 2; g.add(m); } };
    for (const p of P.sort((a,b) => (a.v ? 1 : 0)-(b.v ? 1 : 0))) { let g = this.soltos.get(p.i); const k = ch(p), q = this.partes.get(k); if (!g) { g = new T.Group(); g.userData = { i:p.i, k, novo:true }; if (p.v) { malhas(g, q.resto); const f = g.userData.f = new T.Group(); f.userData.i = p.i; malhas(f, q.geos); g.add(f); g.userData.a = 0; } else malhas(g, q.geos); this.soltos.set(p.i, g); } const u = g.userData; u.sig = [p.x,p.y,p.z,p.r||0,p.ab||0,p.fora||0,p.o||0,p.s,JSON.stringify(p.v||0)].join();
      g.visible = !(p.fora || p.o && !this.eMestre); if (p.v) { const d = this.soltos.get(p.dono), D = d && this.pecas.get(p.dono), pai = d || this.s; if (g.parent !== pai) pai.add(g); g.position.set(p.o0[0]-(D ? D.o0[0] : 0), p.o0[1]-(D ? D.o0[1] : 0), p.o0[2]-(D ? D.o0[2] : 0)); u.mov = movimento(p); u.quer = p.ab ? 1 : 0; if (u.novo) { u.a = u.quer; u.novo = false; } this.posVao(g); continue; }
      if (!g.parent) this.s.add(g); u.alvo = V(p.x+(p.desl && p.ab === 1 ? p.desl[0] : 0),p.y,p.z+(p.desl && p.ab === 1 ? p.desl[1] : 0)); u.giro = (p.r||0)+this.giroDe(p); u.lento = p.desl ? 3.2 : 0; g.scale.set(...(p.s||[1,1,1])); if (u.novo) { u.novo = false; g.position.copy(u.alvo); g.rotation.y = u.giro; } }
    if (mexeu) { this.listaP = null; this.assaTudo = true; } this.acorda(30); return mexeu;
  }
  posVao(g) { const { f, mov:m, a } = g.userData, k = a*a*(3-2*a); f.quaternion.setFromAxisAngle(m.eixo.lengthSq() ? m.eixo : V(0,1,0), m.ang*k); f.position.copy(m.piv).sub(m.piv.clone().applyQuaternion(f.quaternion)).addScaledVector(m.anda, k); }
  aVista(g) { for (; g; g = g.parent) if (!g.visible) return false; return true; }
  /* portas giram e objetos deslizam até o lugar */
  /* o que está parado vira poucos blocos únicos por região; só o que se mexe é desenhado à parte */
  assar() {
    this.assados ||= new Map(); if (!this.soltos?.size && !this.assados.size) return; const sujas = this.sujasA ||= new Set(), cel = u => u.cel ??= (q => Math.floor((q[0]+q[3])/2/24)+','+Math.floor((q[2]+q[5])/2/24))(this.partes.get(u.k)?.m || [0,0,0,0,0,0]), vis = (g,v) => { for (const k of g.children) if (k.isMesh) k.visible = v; const f = g.userData.f; if (f) for (const k of f.children) k.visible = v; };
    for (const g of this.soltos.values()) { const u = g.userData; let vivo = u.i === this.naMao || (u.f ? u.a !== u.quer : g.position.distanceToSquared(u.alvo) > 1e-6 || Math.abs(u.giro-g.rotation.y) > 1e-3); if (!vivo && u.f && g.parent !== this.s && g.parent) vivo = !!g.parent.userData.vivo; const sg = (u.sig||'')+(g.parent !== this.s ? g.parent?.userData.sig||'' : ''); if (u.vivo === vivo && u.sigA === sg) continue; u.vivo = vivo; u.sigA = sg; vis(g, vivo); sujas.add(cel(u)); }
    if (this.assaTudo) { this.assaTudo = false; for (const k of this.assados.keys()) sujas.add(k); for (const g of this.soltos.values()) sujas.add(cel(g.userData)); } if (!sujas.size) return;
    const por = new Map(); for (const g of this.soltos.values()) { const c = cel(g.userData); if (!sujas.has(c) || g.userData.vivo || !this.aVista(g)) continue; g.updateWorldMatrix(true, true); if (!por.has(c)) por.set(c, new Map()); const M = por.get(c), poe = k => { if (!M.has(k.material)) M.set(k.material, []); M.get(k.material).push(k); }; for (const k of g.children) if (k.isMesh) poe(k); g.userData.f?.children.forEach(poe); }
    const nm = new T.Matrix3(), v = V(); for (const c of sujas) { for (const m of this.assados.get(c) || []) { this.s.remove(m); m.geometry.dispose(); } this.assados.delete(c); const M = por.get(c); if (!M) continue; const L = []; for (const [mat,K] of M) { let n = 0, ni = 0; for (const k of K) { n += k.geometry.attributes.position.count; ni += k.geometry.index.count; } const P = new Float32Array(n*3), N = new Int8Array(n*4), U = new Float32Array(n*2), C = new Uint8Array(n*4), E = new Uint16Array(n*2), I = new Uint32Array(ni); let o = 0, oi = 0; for (const k of K) { const A = k.geometry.attributes, q = A.position.count, p = A.position.array, no = A.normal.array, x = k.geometry.index.array; nm.getNormalMatrix(k.matrixWorld); for (let i = 0; i < q; i++) { v.set(p[i*3],p[i*3+1],p[i*3+2]).applyMatrix4(k.matrixWorld); P[(o+i)*3] = v.x; P[(o+i)*3+1] = v.y; P[(o+i)*3+2] = v.z; v.set(no[i*4],no[i*4+1],no[i*4+2]).applyMatrix3(nm).normalize(); N[(o+i)*4] = v.x*127; N[(o+i)*4+1] = v.y*127; N[(o+i)*4+2] = v.z*127; } U.set(A.aUv.array, o*2); C.set(A.aCor.array, o*4); E.set(A.aLe.array, o*2); for (let i = 0; i < x.length; i++) I[oi+i] = x[i]+o; o += q; oi += x.length; }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P,3)); g.setAttribute('normal', new T.BufferAttribute(N,4,true)); g.setAttribute('aUv', new T.BufferAttribute(U,2)); g.setAttribute('aCor', new T.BufferAttribute(C,4,true)); g.setAttribute('aLe', new T.BufferAttribute(E,2)); g.setIndex(new T.BufferAttribute(I,1)); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); m.castShadow = !mat.transparent; m.receiveShadow = true; m.matrixAutoUpdate = false; if (mat.transparent) m.renderOrder = 2; this.s.add(m); L.push(m); } this.assados.set(c, L); }
    sujas.clear(); if (this.alta) this.sombraV = true; this.acorda();
  }
  andarSoltos(dt) { for (const g of this.soltos?.values() || []) { const u = g.userData; if (u.f) { if (u.a !== u.quer) { u.a = u.quer > u.a ? Math.min(1, u.a+dt*2.2) : Math.max(0, u.a-dt*2.2); this.posVao(g); this.acorda(); if (this.alta) this.sombraV = true; } continue; } const d = g.position.distanceToSquared(u.alvo), a = u.giro-g.rotation.y; if (d < 1e-6 && Math.abs(a) < 1e-3) continue; const k = 1-Math.exp(-dt*(this.naMao === u.i ? 22 : u.lento || 9)); g.position.lerp(u.alvo, k); g.rotation.y += a*k; if (Math.abs(a) < 2e-3) g.rotation.y = u.giro; if (g.position.distanceToSquared(u.alvo) < 2e-6) g.position.copy(u.alvo); this.acorda(); if (this.alta) this.sombraV = true; } }
  segurar(i) { const p = this.pecas.get(i || this.naMao); this.naMao = i || null; if (p) this.esquece('solto', p); }
  matriz(p, m = new T.Matrix4()) { if (p.v) { const D = this.pecas.get(p.dono); m.makeTranslation(...p.o0); return D ? m.premultiply(new T.Matrix4().makeTranslation(-D.o0[0],-D.o0[1],-D.o0[2])).premultiply(this.matriz(D)) : m; } const s = p.s || [1,1,1]; return m.compose(V(p.x+(p.desl && p.ab === 1 ? p.desl[0] : 0),p.y,p.z+(p.desl && p.ab === 1 ? p.desl[1] : 0)), new T.Quaternion().setFromAxisAngle(V(0,1,0), (p.r||0) + (p.t === 'porta' ? (p.ab ? -1.75 : 0) : this.giroDe(p))), V(...s)); }
  trocar(pecas) { this.abF?.clear(); this.esquece('tudo'); const ts = new Set(Object.keys(this.tipos)); this.pecas = new Map(pecas.map(p => [p.i,p])); for (const p of pecas) ts.add(p.t); ts.add('solto'); ts.forEach(t => this.sujo(t)); }
  por(p) { const a = this.pecas.get(p.i); this.esquece(p.t, a, p); if (a && a.t !== p.t) this.sujo(a.t); this.pecas.set(p.i,p); this.sujo(p.t); }
  tirar(i) { const a = this.pecas.get(i); if (a) { this.esquece(a.t, a); this.pecas.delete(i); this.sujo(a.t); } }
  sujo(t) { (this.sujos ||= new Set()).add(t); this.acorda(); }
  refazer(t) {
    if (t === 'solto') return this.refazerSoltos();
    const L = [...this.pecas.values()].filter(p => p.t === t && (t !== 'som' || this.eMestre && this.verSom)), G = this.inteira(t); if (!G) { this.tipos[t] ||= { ms: [], L }; return; }
    let q = this.tipos[t]; if (!q || !q.ms.length || q.cap < L.length || q.cap > L.length*4+32) { q?.ms.forEach(m => { this.s.remove(m); m.geometry.dispose(); m.dispose(); });
      const cap = Math.max(8, Math.ceil(L.length*1.5)); q = this.tipos[t] = { cap, ms: G.map(g => { const geo = new T.BufferGeometry(); for (const k in g.geo.attributes) geo.setAttribute(k, g.geo.attributes[k]); geo.setIndex(g.geo.index); geo.boundingSphere = g.geo.boundingSphere; geo.setAttribute('iCor', new T.InstancedBufferAttribute(new Float32Array(cap*3),3)); geo.setAttribute('iTex', new T.InstancedBufferAttribute(new Float32Array(cap),1)); const m = new T.InstancedMesh(geo, g.mat, cap); m.castShadow = m.receiveShadow = true; m.userData.t = t; m.userData.k = g.k; this.s.add(m); return m; }) }; }
    q.L = L; const m4 = new T.Matrix4(), c = new T.Color(), cat = CATALOGO[t];
    for (const m of q.ms) { m.count = L.length; const C = m.geometry.attributes.iCor, X = m.geometry.attributes.iTex; const fk = m.userData.k; L.forEach((p,i) => { if (fk === undefined) m.setMatrixAt(i, this.matriz(p,m4)); else { const ch = p.i+':'+fk, quer = (p.fo||0)>>fk&1; if (!(this.abF ||= new Map()).has(ch)) this.abF.set(ch, quer); const a = this.abF.get(ch); if (a !== quer) (this.vivasF ||= new Set()).add(t); m.setMatrixAt(i, this.matrizF(p, cat.mv[fk], a, m4)); } c.set(p.c || cat.cor || '#ffffff'); if (p.o && this.eMestre) c.lerp(new T.Color(.55,.12,1), .7); C.setXYZ(i,c.r,c.g,c.b); X.setX(i, p.ap && cat.luz ? -2 : p.a ?? cat.ac ?? -1); }); m.instanceMatrix.needsUpdate = C.needsUpdate = X.needsUpdate = true; m.boundingSphere = null; m.boundingBox = null; m.visible = L.length > 0; }
  }
  mudou() { this.r.shadowMap.needsUpdate = true; this.velhoTeto = true; this.acorda(4); this.focosVelhos = true; }
  juntarFocos() {
    this.focosVelhos = false; this.focos = [...this.luzesBase]; const v = V();
    for (const p of this.pecas.values()) { const l = CATALOGO[p.t]?.luz; if (!l || p.ap) continue; v.set(l[4]||0, l[3], 0).applyMatrix4(this.matriz(p)); this.focos.push({ x:v.x, y:v.y, z:v.z, cor: new T.Color(l[0]), al: l[1], f: l[2], pisca: p.pi, rua: p.t === 'poste' }); }
  }
  luzes() {
    const a = this.ctl.target, b = V().lerpVectors(a, this.cam.position, .15), L = [...this.focos]; for (const t of this.bonecos.values()) if (t.d.l && (t.g.visible || t.d.i === this.pp?.i)) L.push({ b:'t'+t.d.i, x:t.g.position.x, y:t.g.position.y+1.5, z:t.g.position.z, cor: new T.Color('#ffe3b0'), al: 9, f: 3.6, d: -6 });
    for (const l of L) l.q = Math.hypot(l.x-b.x, (l.y-b.y)*1.5, l.z-b.z) + (l.d||0) + (l.y > this.u.uCorte.value + 1.5 ? 12 : 0); L.sort((x,y) => x.q-y.q); const quer = L.filter(l => l.q <= 60).slice(0, this.nLuz), ch = l => l.b || l.x.toFixed(1)+l.y.toFixed(1)+l.z.toFixed(1), tem = new Set(this.pontos.map(p => p.userData.k)), fila = quer.filter(l => !tem.has(ch(l))), vale = new Map(quer.map(l => [ch(l),l])), k = this.semPasso ? 1 : .14;
    this.pontos.forEach(p => { if (p.userData.f !== undefined) p.intensity = p.userData.f; let l = vale.get(p.userData.k); if (!l && (p.intensity < .06 || k === 1) && fila.length) { l = fila.shift(); p.userData.k = ch(l); p.intensity = k === 1 ? 1 : 0; } p.userData.l = l || null; const f = l ? l.f*3.2*(l.rua ? this.noite : 1) : 0; if (l) { p.position.set(l.x,l.y,l.z); p.color.copy(l.cor); p.distance = l.al; } if (Math.abs(p.intensity-f) > .02) { p.intensity += (f-p.intensity)*k; this.acorda(); } else { p.intensity = f; if (!l) p.userData.k = null; } p.userData.f = p.intensity; });
  }

  /* ---------- bonecos: PNG em pé, de corpo inteiro ou busto ---------- */
  boneco(d, rede) {
    let b = this.bonecos.get(d.i); const img = g => this.imgs[g] || (g?.startsWith?.('p/') ? g : ''), src = img(d.g), verso = img(d.v);
    if (!b) { const g = new T.Group(); b = { g, d: {}, mo: { value:1 }, alvo: V(d.x,d.y,d.z) }; g.position.copy(b.alvo); g.userData.b = d.i; this.bonecos.set(d.i,b); this.s.add(g); }
    const chave = [d.g, src.length, d.v, verso.length, d.c, d.n, d.e, d.b, d.o && this.eMestre, d.f, this.deita(d), this.deita(d) && d.mo === 0 ? '' : d.ol].join('|'); if (b.chave !== chave) { b.chave = chave; this.vestir(b, d, src, verso); }
    b.d = { ...d }; b.mo.value = Number.isFinite(d.mo) ? Math.max(0, Math.min(2, d.mo)) : 1; this.anel(b); b.alvo.set(d.x,d.y,d.z); b.rem = rede ? Math.max(.6, b.g.position.distanceTo(b.alvo)/.15) : 0; b.g.visible = d.y < this.u.uCorte.value && d.i !== this.pp?.i; this.acorda(30);
  }
  /* boneco vivo: pés parados, peito e cabeça sobem e descem em 2 s e o tronco balança */
  respira(m, h, id, ol, mo, ch) { let f = 0; for (const c of String(id)) f = (f*31+c.charCodeAt(0))%997; const F = { value:f/997*2 }; m.onBeforeCompile = s => { s.uniforms.uT = this.u.uT; s.uniforms.uF = F; s.uniforms.uH = { value:h }; s.uniforms.uM = mo; if (ol) this.pisca(s, m, ol); s.vertexShader = 'uniform float uT, uF, uH, uM;\n' + s.vertexShader.replace('#include <begin_vertex>', ch ? `#include <begin_vertex>
transformed.z *= 1.+.11*uM*(.5+.5*sin((uT+uF)*3.14159265))*smoothstep(.02,.09,position.z);` : `#include <begin_vertex>
float tr = (uT+uF)*3.14159265, va = uv.y, alto = clamp((va-.42)/.52,0.,1.), peito = clamp((va-.28)/.64,0.,1.), braco = smoothstep(.3,.85,abs(uv.x*2.-1.))*smoothstep(.36,.56,va)*(1.-smoothstep(.74,.86,va));
transformed.x += uM*uH*2.6*(.0041*alto*cos(2.*tr-3.05)+.0009*peito*cos(tr+.14));
transformed.y -= uM*uH*2.6*(.0021*peito*cos(tr+2.84)+.0015*braco*cos(2.*tr));`); }; m.customProgramCacheKey = () => (ol ? 'pisca' : 'respira')+(ch ? 'D' : ''); if (ol) m.userData.uL = { value:1 }; return m; }
  /* piscar: o próprio desenho do olho se achata até virar um risco e a pele de cima desce junto; 0,2 s, de tempos em tempos */
  pisca(s, m, ol) { s.uniforms.uL = m.userData.uL; s.uniforms.uO = { value: new T.Vector4(ol[0],ol[1],ol[2],ol[3]) }; s.uniforms.uR = { value: new T.Vector2(ol[4],ol[5]) }; s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float uT, uF, uL; uniform vec4 uO; uniform vec2 uR;
float fecha(float t) { float n = floor(t/3.6), d = t-n*3.6-.2-fract(sin(n*12.9898+uF*78.2)*4375.5)*2.7; return smoothstep(0.,.07,d)*(1.-smoothstep(.11,.24,d)); }
void palpebra(inout vec2 uv, vec2 o, float f, inout vec4 pele) { if (o.x < 0.) return; vec2 q = (uv-o)/uR; float s = f*(1.-smoothstep(.55,1.25,abs(q.x))); if (s < .01 || q.y < -1. || q.y > 1.3) return; float c = 1.-1.72*s; uv.y = o.y+uR.y*(q.y < c ? -1.+(q.y+1.)*2./(c+1.) : 1.+(q.y-c)*.3/(1.3-c));
pele = vec4((texture2D(map, o+uR*vec2(-.4,-1.8), 1.).rgb+texture2D(map, o+uR*vec2(.1,-2.), 1.).rgb+texture2D(map, o+uR*vec2(.45,-1.8), 1.).rgb)/3.*(.86-.16*smoothstep(-.3,.9,q.y)), .72*smoothstep(c+.02,c+.3,q.y)*(1.-smoothstep(.35,1.05,length(q)))*smoothstep(.1,.6,f)); }
void main() {`).replace('#include <map_fragment>', `vec2 uvP = vMapUv; vec4 pele = vec4(0.); if (uL > .5) { float fe = fecha(uT+uF*7.3); if (fe > .01) { palpebra(uvP, uO.xy, fe, pele); palpebra(uvP, uO.zw, fe, pele); } } vec4 tx = texture2D(map, uvP); tx.rgb = mix(tx.rgb, pele.rgb, pele.a); diffuseColor *= tx;`); }
  /* corpo deitado: o desenho vira um relevo baixo encostado no chão, com a sombra da própria silhueta. 1 barriga para cima, 2 de bruços */
  deita(d) { return d.b ? 0 : d.ch === 2 ? d.v ? 2 : 1 : d.ch ? 1 : 0; }
  /* quem está deitado não mostra a base de peça, só quando está escolhido */
  anel(b) { const v = !b.deitado || this.selec.has(b.d.i); for (const m of b.base || []) m.visible = v; }
  corpo(im, w, h) {
    const K = 112/Math.max(im.width, im.height), F = 8, W = Math.max(2, Math.round(im.width*K)), H = Math.max(2, Math.round(im.height*K)), X = W+2*F, Y = H+2*F, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently:true }); c.width = X; c.height = Y; x.imageSmoothingQuality = 'high'; x.drawImage(im, F, F, W, H); const I = x.getImageData(0,0,X,Y), D = new Float32Array(X*Y), A = new Float32Array(X*Y);
    for (let i = 0; i < D.length; i++) { A[i] = I.data[i*4+3]/255; D[i] = A[i] > .35 ? 1e4 : 0; } const q = (i, j, v) => { if (D[j]+v < D[i]) D[i] = D[j]+v; };
    for (let j = 1; j < Y-1; j++) for (let i = 1; i < X-1; i++) { const k = j*X+i; q(k,k-1,1); q(k,k-X,1); q(k,k-X-1,1.414); q(k,k-X+1,1.414); } for (let j = Y-2; j > 0; j--) for (let i = X-2; i > 0; i--) { const k = j*X+i; q(k,k+1,1); q(k,k+X,1); q(k,k+X+1,1.414); q(k,k+X-1,1.414); }
    const borra = (S, n) => { for (let v = 0; v < n; v++) { const O = S.slice(); for (let j = 1; j < Y-1; j++) for (let i = 1; i < X-1; i++) { const k = j*X+i; S[k] = (O[k]*2+O[k-1]+O[k+1]+O[k-X]+O[k+X])/6; } } return S; }, R = 9.5, passo = Math.max(w/W, h/H), Z = new Float32Array(X*Y); for (let i = 0; i < Z.length; i++) { const u = 1-Math.min(1, D[i]/R); Z[i] = D[i] > 0 ? Math.sqrt(1-u*u)*R*.8*passo : 0; } borra(Z, 3);
    const g = new T.PlaneGeometry(w, h, W, H), P = g.attributes.position; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const a = j+F, b = i+F, k = a*X+b; P.setZ(j*(W+1)+i, (Z[k]+Z[k-1]+Z[k-X]+Z[k-X-1])/4); } g.computeVertexNormals();
    borra(A, 9); for (let i = 0; i < A.length; i++) { I.data[i*4] = I.data[i*4+1] = I.data[i*4+2] = 0; I.data[i*4+3] = Math.min(1, A[i]*1.15)*165; } x.putImageData(I,0,0); const t = new T.CanvasTexture(c), so = new T.Mesh(new T.PlaneGeometry(w*X/W, h*Y/H), new T.MeshBasicMaterial({ map:t, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 })); so.raycast = () => {}; return { g, so };
  }
  vestir(b, d, src, verso) {
    const deita = this.deita(d); if (deita === 2) [src, verso] = [verso, '']; else if (deita) verso = ''; const g = b.g, velha = d.g ? b.fig : null, vez = b.vez = (b.vez||0)+1, larga = m => { g.remove(m); m.geometry?.dispose(); m.material?.dispose(); m.customDepthMaterial?.dispose(); }; g.children.slice().forEach(m => { if (m === velha) return; g.remove(m); m.geometry?.dispose(); if (!m.userData.fixo) m.material?.map?.dispose(); m.material?.dispose(); });
    const e = d.e || 1, cor = new T.Color(d.c || '#8a3ff0'), chato = (a,z,c,y,o = {}) => { const m = new T.Mesh(new T.RingGeometry(a*e,z*e,44).rotateX(-Math.PI/2), new T.MeshBasicMaterial({ color:c, transparent:true, side:T.DoubleSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2, ...o })); m.position.y = y; m.renderOrder = 1; return m; }, an = chato(.415,.46,cor,.03), br = chato(.35,.415,0xe9e6e2,.031,{ opacity:.95 });
    this.texS ||= (() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64; const q = x.createRadialGradient(32,32,2,32,32,31); q.addColorStop(0,'#000d'); q.addColorStop(.5,'#0008'); q.addColorStop(1,'#0000'); x.fillStyle = q; x.fillRect(0,0,64,64); return new T.CanvasTexture(c); })(); const so = new T.Mesh(new T.PlaneGeometry(.72*e,.6*e).rotateX(-Math.PI/2), new T.MeshBasicMaterial({ map:this.texS, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 })); so.position.y = .02; so.userData.fixo = 1; if (!deita) g.add(so); else { so.geometry.dispose(); so.material.dispose(); } g.add(br, an); b.an = an;
    const bico = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-.075*e,.032,.44*e, .075*e,.032,.44*e, 0,.032,.63*e],3)), new T.MeshBasicMaterial({ color:0xe9e6e2, side:T.DoubleSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 })); b.bico = bico; g.add(bico); b.base = [an, br, bico]; b.deitado = deita; if (!velha) { b.frente?.dispose(); b.tras?.dispose(); b.frente = b.tras = null; b.fig = null; b.fy = undefined; } /* a figura antiga fica até a nova carregar: trocar de pose ou tamanho não pisca */
    const opac = d.o ? .45 : 1;
    if (d.b) { const c = new T.Mesh(new T.CylinderGeometry(.13*e,.26*e,.72*e,16), new T.MeshLambertMaterial({ color: 0x241d2b })); c.position.y = .43*e; g.add(c); }
    if (src) new T.TextureLoader().load(src, t => { if (b.vez !== vez || this.bonecos.get(d.i) !== b) { t.dispose(); return; } if (b.fig) larga(b.fig); b.frente?.dispose(); b.tras?.dispose(); b.tras = null; b.wt = undefined; b.fy = undefined; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const h = (d.b ? 1.05 : 1.8)*e*(d.f||1), w = h*t.image.width/t.image.height, cp = deita ? this.corpo(t.image, w, h) : null, m = new T.Mesh(cp ? cp.g : new T.PlaneGeometry(w,h,6,16), this.respira(new T.MeshBasicMaterial({ map: t, side: T.DoubleSide, alphaTest: d.o ? 0 : .35, transparent: !cp || !!d.o, opacity: opac }), h, d.i, deita && (d.mo === 0 || deita === 2) ? null : d.ol, b.mo, !!cp)); if (b.sob) { g.remove(b.sob); b.sob.geometry.dispose(); b.sob.material.map.dispose(); b.sob.material.dispose(); b.sob = null; } b.chao = !!cp; if (cp) { m.rotation.set(-Math.PI/2, d.r||0, 0, 'YXZ'); b.sob = cp.so; cp.so.rotation.copy(m.rotation); cp.so.position.y = .012; g.add(cp.so); } else m.rotation.order = 'XYZ'; if (this.alta) { m.castShadow = true; m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: t, alphaTest: .5, side: T.DoubleSide }); this.r.shadowMap.needsUpdate = true; } m.position.y = cp ? .015 : h/2 + (d.b ? .72*e : .03*e); b.fig = m; b.frente = t; g.add(m); this.corBonecos(); if (verso) new T.TextureLoader().load(verso, q => { if (b.fig !== m) { q.dispose(); return; } q.colorSpace = T.SRGBColorSpace; q.anisotropy = 4; b.tras = q; b.wt = m.geometry.parameters.height*q.image.width/q.image.height/w; this.acorda(); }); this.acorda(); }, undefined, () => {});
    else if (!velha) { const c = new T.Mesh(new T.CapsuleGeometry(.2*e,.9*e,4,12), new T.MeshLambertMaterial({ color: cor.clone().multiplyScalar(.6), transparent: !!d.o, opacity: opac })), k = new T.Mesh(new T.SphereGeometry(.17*e,14,10), new T.MeshLambertMaterial({ color: cor, transparent: !!d.o, opacity: opac })); c.position.y = .72*e; k.position.y = 1.55*e; g.add(c,k); }
    if (d.n) { const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = '700 34px "Alegreya Sans",sans-serif'; c.width = Math.ceil(x.measureText(d.n).width)+28; c.height = 48; x.font = '700 34px "Alegreya Sans",sans-serif'; x.fillStyle = '#0a0610cc'; x.beginPath(); x.roundRect(0,0,c.width,48,14); x.fill(); x.fillStyle = '#f5f1fb'; x.textBaseline = 'middle'; x.fillText(d.n,14,25); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, sizeAttenuation: false })); s.scale.set(c.width/48*.032,.032,1); s.position.y = (deita ? .62 : d.b || !d.f ? 2.12 : .32+1.8*d.f)*e; s.renderOrder = 9; s.raycast = () => {}; g.add(s); b.nome = s; }
    this.anel(b);
  }
  tirarBoneco(i) { const b = this.bonecos.get(i); if (b) { this.s.remove(b.g); this.bonecos.delete(i); this.acorda(); } }
  corBonecos() { const k = .72 + .28*(this.dia||0); for (const b of this.bonecos.values()) b.fig?.material.color.setScalar(k); }

  /* ---------- clima ---------- */
  /* o alvo é o que o mestre pediu; a cena chega nele aos poucos, sem salto */
  clima(c, ja) {
    this.cl = c; this.clarear = !!c.claro; const n = (k, p = 0) => Number.isFinite(c[k]) ? c[k] : p; this.alvo = { hora: ((n('hora',21)%24)+24)%24, chuva: n('chuva'), nevoa: n('nevoa',.2), nuvem: n('nuvem', n('chuva')*.8), neve: n('neve'), areia: n('areia'), vento: n('vento',.2), tomF: n('tomF'), agua: n('agua'), nvM: n('nvM',.5), nvB: n('nvB',.45), nvF: c.nvC ? 1 : 0 }; this.nvA = Math.max(0, Math.min(90, n('nvA'))); if (c.nvC) (this.nvC ||= new T.Color()).set(c.nvC); this.luzM = c.luz|0; this.passaH = n('vel');
    if (c.tom) (this.tom ||= new T.Color()).set(c.tom); if (!this.at || ja) { this.at = { ...this.alvo }; this.u.uNeve.value = this.at.neve; this.u.uMolha.value = this.at.chuva; } this.at.agua ??= 0; for (const q of ['nvM','nvB','nvF']) this.at[q] ??= this.alvo[q]; this.mudando = true; this.aplicarClima(); this.acorda(4);
  }
  andarClima(dt) {
    if (this.passaH) this.alvo.hora = (this.alvo.hora + this.passaH*dt/60)%24; else if (!this.mudando) return; const k = 1-Math.exp(-dt*1.5); let resta = 0;
    for (const q in this.alvo) { let d = this.alvo[q]-this.at[q]; if (q === 'hora') { if (d > 12) d -= 24; if (d < -12) d += 24; this.at.hora = (this.at.hora + d*(1-Math.exp(-dt*(Math.abs(d) > 1 ? 1.5 : 3))) + 24)%24; } else if (q === 'agua') this.at.agua += Math.sign(d)*Math.min(Math.abs(d), dt*.045); else this.at[q] += d*k; resta = Math.max(resta, Math.abs(d)); }
    const U = this.u; U.uNeve.value += (this.at.neve-U.uNeve.value)*(1-Math.exp(-dt*.35)); U.uMolha.value += (this.at.chuva-U.uMolha.value)*(1-Math.exp(-dt*(this.at.chuva > U.uMolha.value ? .6 : .12))); this.mudando = resta > .002 || Math.abs(this.at.neve-U.uNeve.value) > .004 || Math.abs(this.at.chuva-U.uMolha.value) > .004; if (!this.mudando) { this.at = { ...this.alvo }; } this.aplicarClima(); this.acorda();
  }
  /* a densidade vai na parte quebrada de near e o relógio da névoa na parte inteira; far leva a altura e o movimento */
  porNevoa(dt) { const M = this.at?.nvM || 0; this.nvT = (this.nvT + dt*(4+M*34)) % 1024; this.s.fog.near = Math.floor(this.nvT) + Math.min(.999, this.nvD || 0); }
  aplicarClima() {
    const c = this.at, h = c.hora, i = HORAS.findIndex(x => x[0] > h) - 1, A = HORAS[i], B = HORAS[i+1], k = (h-A[0])/(B[0]-A[0]), kk = k*k*(3-2*k), mix = n => new T.Color(A[n]).lerp(new T.Color(B[n]),kk), num = n => A[n]+(B[n]-A[n])*kk, fecha = Math.min(1, Math.max(c.chuva*.8, c.nuvem*.75, c.neve*.6, c.areia*.8)), dia = Math.max(0, Math.min(1, h < 12 ? (h-5.2)/2 : (19.3-h)/2));
    this.dia = dia; this.noite = 1-Math.max(0, Math.min(1, dia*1.6-.35))*(1-fecha*.5); const ceu = mix(1), escuro = 1-dia; ceu.lerp(new T.Color(0x59636d).lerp(new T.Color(0x0e121b), escuro), fecha*.85); if (c.neve > 0) ceu.lerp(new T.Color(0xaab4c0).lerp(new T.Color(0x232a3a), escuro), c.neve*.5); if (c.areia > 0) ceu.lerp(new T.Color(0xa67844).lerp(new T.Color(0x2c1e12), escuro), c.areia*.9);
    if (this.tom && c.tomF > 0) ceu.lerp(this.tom.clone().multiplyScalar(.25+.6*dia), c.tomF*.6);
    /* névoa: até 1 é a de sempre; dali em diante fecha de verdade. A cor escolhida pinta a névoa e, quando ela é geral, também o céu */
    const nv = c.nevoa, corN = this.corN ||= new T.Color(); corN.copy(ceu); if (this.nvC && c.nvF > 0) corN.lerp((this.nvK ||= new T.Color()).copy(this.nvC).multiplyScalar(c.nvB*(.55+.9*dia)), c.nvF); else if (nv > .5) corN.lerp((this.nvK ||= new T.Color()).set(0x8d969e).multiplyScalar(c.nvB*(.42+.9*dia)), Math.min(1,(nv-.5)*1.4)); if (!this.nvA) ceu.lerp(corN, Math.min(1, nv*1.1));
    this.s.background.copy(ceu); this.s.fog.color.copy(corN); this.nvD = num(6)*(.35 + Math.min(1,nv)*3.6) + (nv > 1 ? .012*(nv-1) + .085*(nv-1)*(nv-1) : 0) + c.chuva*.004 + c.neve*.009 + c.areia*.034; this.s.fog.far = this.nvA + 100*Math.round(c.nvM*10); this.porNevoa(0);
    this.hemi.color.copy(mix(2)); this.hemi.intensity = this.hemiB = num(3)*(1-fecha*.15)*(this.cl.amb || 1); this.sol.color.copy(mix(4)); this.sol.intensity = this.solF = num(5)*(1-fecha*.75); if (this.tom && c.tomF > 0) { this.hemi.color.lerp(this.tom, c.tomF*.55); this.sol.color.lerp(this.tom, c.tomF*.45); }
    const eSol = h > 6 && h < 18.5, a = (eSol ? (h-6)/12.5 : ((h+5.5)%24)/11.5)*Math.PI; this.astro = V(Math.cos(a)*.95, Math.sin(a), .38).normalize(); this.dir = V(this.astro.x, Math.max(.32, this.astro.y), this.astro.z).normalize(); this.claro = num(3); this.corBonecos();
    if (!this.dirS || this.dirS.angleTo(this.dir) > .025) { this.dirS = this.dir.clone(); this.solEm = null; this.r.shadowMap.needsUpdate = true; }
    const Z = this.matCeu.uniforms, zi = ZEN.findIndex(x => x[0] > h) - 1, zA = ZEN[zi], zB = ZEN[zi+1]; Z.uZ.value.set(zA[1]).lerp(new T.Color(zB[1]), (h-zA[0])/(zB[0]-zA[0])).lerp(ceu, Math.max(fecha*.8, Math.min(1, c.areia*1.15))); Z.uH.value.copy(ceu); Z.uSol.value.copy(this.astro); Z.uDia.value = dia; Z.uLua.value = eSol ? 0 : 1; Z.uNuv.value = Math.min(1, Math.max(c.nuvem, c.chuva*.9, c.neve*.8))*(1-c.areia); Z.uLimpo.value = Math.max(0, 1-fecha*1.15-c.nevoa*.5); Z.uVento.value = .3+c.vento;
    this.alagar(c.agua||0);
    const modo = c.neve > .02 && c.neve >= Math.max(c.chuva,c.areia) ? 1 : c.areia > .02 && c.areia >= c.chuva ? 2 : 0, f = [c.chuva,c.neve,c.areia][modo], G = this.gotas, W = G.material.uniforms; G.visible = f > .02; G.geometry.instanceCount = Math.floor(this.nGota*Math.min(1,f)*(modo === 1 ? .8 : 1)); W.uModo.value = modo; W.uVento.value = c.vento; W.uCor.value.copy(ceu).lerp(new T.Color([0xaebcd6,0xf4f7ff,0xd9a868][modo]), modo ? .75 : .4);
  }
  /* água subindo no chão: um espelho escuro que cobre o piso todo e acompanha a câmera */
  alagar(h) {
    if (h < .01) { if (this.lago) this.lago.visible = false; return; }
    if (!this.lago) { const m = new T.ShaderMaterial({ transparent:true, depthWrite:false, side:T.DoubleSide, fog:false, uniforms:{ uT:this.u.uT, uF:{ value:new T.Color() }, uD:{ value:0 }, uP:{ value:Array.from({ length:4 }, () => V(0,-99,0)) }, uQ:{ value:Array.from({ length:4 }, () => new T.Color(0)) } }, vertexShader:'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader:`uniform float uT,uD; uniform vec3 uF; uniform vec3 uP[4]; uniform vec3 uQ[4]; varying vec3 vW;
float h2(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.2); return fract(p.x*p.y); } float no(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float on(vec2 p){ return no(p*1.3+vec2(uT*.5,uT*.2))*.5+no(p*2.9-vec2(uT*.4,uT*.7))*.32+no(p*7.+uT*.9)*.18; }
void main(){ vec2 p=vW.xz; float e=.06, a=on(p), hx=on(p+vec2(e,0.))-a, hz=on(p+vec2(0.,e))-a; vec3 n=normalize(vec3(-hx*3.2,1.,-hz*3.2)), v=normalize(cameraPosition-vW), r=reflect(-v,n); float fr=pow(1.-max(0.,dot(n,v)),3.);
vec3 c=mix(vec3(.018,.03,.026),uF*.5+vec3(.02,.035,.035),.25+fr*.6);
for(int i=0;i<4;i++){ vec3 l=uP[i]-vW; float d=length(l); l/=d; c+=uQ[i]*(pow(max(0.,dot(r,l)),70.)*1.6+max(0.,dot(n,l))*.035)/(1.+d*d*.09); }
gl_FragColor=vec4(c,.74+fr*.2);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }); this.lago = new T.Mesh(new T.PlaneGeometry(260,260).rotateX(-Math.PI/2), m); this.lago.renderOrder = 4; this.lago.raycast = () => {}; this.lago.frustumCulled = false; this.s.add(this.lago); }
    this.lago.visible = true; this.lago.position.y = h; this.acorda();
  }
  /* de onde a pessoa escuta: os olhos dela, o boneco dela ou o ponto que está olhando */
  ouvido(meu) { const o = V(); if (this.pp || this.cam.fov === 64) return o.copy(this.cam.position); const b = meu && this.bonecos.get(meu); if (b) return o.copy(b.g.position).setY(b.g.position.y+1.5); o.copy(this.ctl.target); if (this.cam.position.distanceTo(o) < 5) return o.copy(this.cam.position); o.y += 1.4; return o; }
  /* onde a chuva é medida: na câmera de quem olha de cima; no ponto olhado só quando o teto está cortado, porque aí a pessoa está olhando lá dentro */
  ouvidoChuva(meu, o) { if (this.pp || this.cam.fov === 64 || meu && this.bonecos.get(meu)) return o; const c = this.cam.position; return this.u.uCorte.value < 50 && c.y > this.u.uCorte.value ? o : V().copy(c); }
  /* bate em alguma coisa nesse caminho? */
  tapa(o, d, max) { const n = d.clone().normalize(); if (this.blocos.length && this.pisos().raio(o, n, max)) return true; const L = this.lancadorS ||= new T.Raycaster(); L.set(o, n); L.far = max; for (const t of ['parede','laje','telhado','piso','muro','porta']) for (const m of this.tipos[t]?.ms || []) if (m.count && L.intersectObject(m,false).length) return true; if (this.soltos?.size && max < 30) { const S = [...this.soltos.values()].filter(g => g.visible && this.pecas.get(g.userData.i)?.porta); if (S.length && L.intersectObjects(S, true).length) return true; } return false; }
  /* quanto do lado de fora chega ali, 0 a 1: sorteia caminhos para cima e para os lados, poucos por vez */
  escuta(meu) {
    const o = this.ouvido(meu), R = this.raiosS ||= (() => { const L = [[0,1,0,3]]; for (let i = 0; i < 6; i++) L.push([Math.cos(i*1.047)*.62,.78,Math.sin(i*1.047)*.62,1.2]); for (let i = 0; i < 8; i++) L.push([Math.cos(i*.785+.3)*.98,.17,Math.sin(i*.785+.3)*.98,.55]); return L.map(([x,y,z,p]) => ({ d:V(x,y,z), p, v:1 })); })();
    const oc = this.ouvidoChuva(meu, o), longe = !this.ouviu || this.ouviu.distanceTo(oc) > 2.5, n = longe ? R.length : 3; this.ouviu = oc.clone(); for (let i = 0; i < n; i++) { const r = R[this.iS = ((this.iS||0)+1)%R.length]; r.v = this.tapa(oc, r.d, 26) ? 0 : 1; } let ci = 0, ct = 0, la = 0, lt = 0; R.forEach((r,i) => { if (i < 7) { ci += r.v*r.p; ct += r.p; } else { la += r.v*r.p; lt += r.p; } }); /* quem manda é o que tem em cima da cabeça: fio, galho e muro do lado não abafam a chuva de quem está na rua */ const U = Math.max(0, Math.min(1, (ci/ct-.2)/.35)), fora = U*U*(3-2*U), aberto = fora*(.88+.12*la/lt) + (1-fora)*la/lt*.4;
    const L = []; for (const p of this.pecas.values()) { if (p.t !== 'som' || !p.so || p.ap) continue; const d = V(p.x-o.x, p.y+.4-o.y, p.z-o.z), q = d.length(), al = p.al || 9; if (q > al) continue; const k = this.tapasS ||= new Map(), c = k.get(p.i) || { n:0, b:0 }; if (--c.n <= 0) { c.n = 5; c.b = q > .6 && this.tapa(o, d, q-.35) ? 1 : 0; k.set(p.i, c); } const f = this.frente(), a = Math.atan2(d.x, d.z)-f; L.push({ i:p.i, id:p.so, v:(p.vo ?? .8)*Math.pow(1-q/al, 1.35)*(c.b ? .42 : 1), corte:c.b ? 750 : 20000, lado:-Math.sin(a)*Math.min(.75, q/4) }); }
    return { aberto, chuva: this.at?.chuva || 0, agua: this.at?.agua || 0, lugares: L };
  }
  ceu() {
    this.matCeu = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { uZ:{ value:new T.Color() }, uH:{ value:new T.Color() }, uSol:{ value:V(0,1,0) }, uDia:{ value:0 }, uLua:{ value:1 }, uNuv:{ value:0 }, uLimpo:{ value:1 }, uVento:{ value:.3 }, uRaio:{ value:0 }, uRA:{ value:0 }, uTc:{ value:0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uZ,uH,uSol; uniform float uDia,uLua,uNuv,uLimpo,uVento,uRaio,uRA,uTc; varying vec3 vD;
float h2(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.2); return fract(p.x*p.y); } float no(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float nv(vec2 p){ return no(p)*.55+no(p*2.1+7.)*.28+no(p*4.3+3.)*.17; }
void main(){ vec3 d=normalize(vD); float e=max(0.,d.y); vec3 c=mix(uH,uZ,smoothstep(0.,.55,pow(e,.75))); float s=max(0.,dot(d,uSol));
if(uLua<.5){ c+=vec3(1.,.72,.42)*pow(s,7.)*.32*uLimpo*(1.-.5*uSol.y); c+=vec3(1.,.93,.8)*(smoothstep(.9990,.9996,s)*3.+pow(s,220.)*.7)*uLimpo; }
else { float disco=smoothstep(.99925,.9995,s); c+=(vec3(.86,.9,1.)*disco*(.75+.25*no(d.xy*90.))*1.3+vec3(.35,.45,.8)*pow(s,60.)*.28)*uLimpo; vec2 g=vec2(atan(d.z,d.x)*38.,d.y*52.), id=floor(g); float r=h2(id+3.); c+=vec3(.8,.88,1.)*step(.93,r)*smoothstep(.16,.0,length(fract(g)-.5-(vec2(h2(id),h2(id+9.))-.5)*.6))*(.55+.45*sin(uTc*(1.+r*3.)+r*60.))*(1.-uDia)*uLimpo*smoothstep(.04,.3,d.y)*(1.-disco); }
if(d.y>.015){ vec2 p=d.xz/(d.y+.16)*1.25+vec2(uTc*.012*uVento,uTc*.005*uVento); float n=nv(p+nv(p*.7+uTc*.006)*.5), q=smoothstep(.72-uNuv*.55,1.0-uNuv*.38,n)*smoothstep(.015,.2,d.y); vec3 cn=mix(uH*.9,mix(uH*1.25+.015,mix(uH*1.5+.05,vec3(1.,.97,.93)*.85,uDia*uDia*uDia),uDia*(1.-uNuv*.75)),.35+.65*n); cn+=vec3(1.,.6,.35)*pow(s,5.)*.25*uLimpo*(1.-uLua); cn+=uRaio*vec3(.5,.55,.8)*n; c=mix(c,cn,q*.88); }
if(uRaio>.02&&d.y>0.){ float a=atan(d.z,d.x)-uRA; a=abs(mod(a+3.1416,6.2832)-3.1416); float z=(no(vec2(d.y*14.,uRA*9.))-.5)*.16+(no(vec2(d.y*46.,uRA*5.))-.5)*.05, a2=mod(atan(d.z,d.x)-uRA+3.1416,6.2832)-3.1416; float b=abs(a2-z); c+=vec3(.8,.86,1.)*uRaio*(smoothstep(.006,.0,b)*3.+exp(-b*38.)*.55)*smoothstep(.55,.42,d.y); }
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }); this.domo = new T.Mesh(new T.SphereGeometry(700,40,24), this.matCeu); this.domo.renderOrder = -10; this.domo.frustumCulled = false; this.s.add(this.domo);
  }
  chuva() {
    const n = this.nGota = this.alta ? 9000 : 2600, g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1,0,0, 1,0,0, 1,1,0, -1,1,0],3)); g.setIndex([0,1,2,0,2,3]); const a = new Float32Array(n*4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('aG', new T.InstancedBufferAttribute(a,4));
    this.teto = new T.WebGLRenderTarget(512,512,{ depthTexture: new T.DepthTexture(512,512), minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.camTeto = new T.OrthographicCamera(-32,32,32,-32,0,60); this.camTeto.up.set(0,0,-1);
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: this.u.uT, uC: { value: V() }, uTeto: { value: this.teto.depthTexture }, uCT: { value: V() }, uCor: { value: new T.Color(.6,.65,.75) }, uModo: { value: 0 }, uVento: { value: .2 } },
      vertexShader: `attribute vec4 aG; uniform float uT; uniform vec3 uC, uCT; uniform sampler2D uTeto; uniform float uModo, uVento; varying float vA; varying vec2 vQ;
void main(){ const float S=36.; vec2 b=aG.xy; if(uModo>1.5) b.x+=uT*(.32+aG.w*.3)*(.5+uVento); else if(uModo>.5) b+=vec2(uT*.045*uVento+sin(uT*.7+aG.w*30.)*.012,cos(uT*.55+aG.z*40.)*.012); vec2 q=(mod(b-uC.xz/S,1.)-.5)*S+uC.xz; float v=uModo>1.5?.0:uModo>.5?1.1+aG.w*.9:15.+aG.w*6., H=uModo>1.5?6.:20.; float y=uC.y-3.+mod(aG.z*H-uT*v,H)+(uModo>1.5?sin(uT*2.+aG.w*40.)*.25+2.2:0.); vQ=position.xy;
vec2 t=vec2((q.x-uCT.x)/64.+.5,.5-(q.y-uCT.z)/64.); float topo=uCT.y-texture2D(uTeto,t).r*60.; vec3 p=vec3(q.x-(uModo<.5?(y-uC.y)*(.05+.22*uVento):0.),y,q.y); vec3 lado=normalize(cross(vec3(0.,1.,0.),cameraPosition-p)); if(uModo>1.5) p+=vec3(1.4*(.4+uVento),0.,0.)*position.y+vec3(0.,1.,0.)*position.x*.008; else if(uModo>.5) p+=(lado*position.x+vec3(0.,1.,0.)*(position.y*2.-1.))*(.02+.022*aG.w); else p+=lado*position.x*.007+vec3(-.62*(.05+.22*uVento),.62,0.)*position.y;
vA=(y<topo-.05?0.:1.)*(uModo>.5?1.:1.-position.y*.7)*smoothstep(18.,8.,distance(q,uC.xz)); if(vA<=0.){gl_Position=vec4(2.,2.,2.,1.);return;} gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'uniform vec3 uCor; uniform float uModo; varying float vA; varying vec2 vQ; void main(){ float a=.42; if(uModo>1.5) a=.34*sin(vQ.y*3.14); else if(uModo>.5) a=.85*smoothstep(1.,.2,length(vec2(vQ.x,vQ.y*2.-1.))); gl_FragColor=vec4(uCor,vA*a); }' });
    this.gotas = new T.Mesh(g,m); this.gotas.frustumCulled = false; this.gotas.renderOrder = 5; this.gotas.visible = false; this.s.add(this.gotas);
  }
  verTeto() { /* olha de cima para saber onde tem telhado: ali não chove */
    this.velhoTeto = false; const a = this.ctl.target, c = this.camTeto; c.position.set(a.x, 45, a.z); c.lookAt(a.x,0,a.z); c.updateMatrixWorld(); this.gotas.material.uniforms.uCT.value.copy(c.position); const k = this.u.uCorte.value, f = this.gotas.visible, fg = this.s.background; this.u.uCorte.value = TUDO; this.u.uTetoF.value = this.nada; if (this.trilhaG) this.trilhaG.visible = false; this.gotas.visible = this.domo.visible = this.marcas.visible = this.fantasma.visible = false; const bs = [...this.bonecos.values()].filter(b => b.g.visible); bs.forEach(b => b.g.visible = false);
    const s = this.r.shadowMap.needsUpdate; this.r.shadowMap.needsUpdate = false; this.r.setRenderTarget(this.teto); this.r.clear(); this.r.render(this.s, c); this.r.setRenderTarget(null); this.r.shadowMap.needsUpdate = s; this.u.uCorte.value = k; this.gotas.visible = f; if (this.trilhaG) this.trilhaG.visible = true; this.domo.visible = this.marcas.visible = this.fantasma.visible = true; this.u.uTetoF.value = this.teto.depthTexture; this.u.uCT.value.copy(c.position); bs.forEach(b => b.g.visible = true); this.s.background = fg;
  }
  raio() { this.clarao = performance.now(); this.matCeu.uniforms.uRA.value = Math.atan2(this.ctl.target.z-this.cam.position.z, this.ctl.target.x-this.cam.position.x)+(Math.random()-.5)*1.1; this.acorda(60); }

  /* ---------- corte dos andares ---------- */
  corte(y) { this.u.uCorte.value = y ?? TUDO; for (const b of this.bonecos.values()) b.g.visible = b.d.y < this.u.uCorte.value; this.velhoTeto = true; this.acorda(); }

  /* ---------- toque e clique ---------- */
  mirar(x, y) { const q = this.tela.getBoundingClientRect(); this.lancador.setFromCamera(new T.Vector2((x-q.left)/q.width*2-1, 1-(y-q.top)/q.height*2), this.cam); return this.lancador; }
  valem(h) { const c = this.u.uCorte.value, a = this.u.uAlvo.value; return !(h.point.y > c && Math.hypot(h.point.x-a.x, h.point.z-a.z) < 70); }
  acha(x, y, { bonecos = true, pecas = true, base = true, plano = 0, meu = null } = {}) {
    const L = this.mirar(x,y); let m = null; for (const i of meu || []) { const eu = this.bonecos.get(i); if (!eu?.g.visible) continue; const h = L.intersectObject(eu.g, true)[0]; if (h) return { d: h.distance, ponto: h.point, q: 'boneco', id: i }; } const olha = (h,f) => { for (const q of h) if (this.valem(q)) { if (!m || q.distance < m.d) m = { d: q.distance, ponto: q.point, normal: q.face?.normal, ...f(q) }; break; } };
    if (bonecos) olha(L.intersectObjects([...this.bonecos.values()].filter(b => b.g.visible).map(b => b.g), true), q => { let g = q.object; while (!g.userData.b) g = g.parent; return { q: 'boneco', id: g.userData.b }; });
    if (pecas) for (const t in this.tipos) for (const k of this.tipos[t].ms) if (k.visible && k.count) olha(L.intersectObject(k,false), q => ({ q: 'peca', id: this.tipos[t].L[q.instanceId]?.i, k: k.userData.k }));
    if (pecas && this.soltos?.size) olha(L.intersectObjects([...this.soltos.values()].filter(g => this.aVista(g) && g.userData.i !== this.naMao), true), q => ({ q: 'peca', id: q.object.parent.userData.i }));
    if (base && this.blocos.length) { const c = this.u.uCorte.value, a = this.u.uAlvo.value, h = this.pisos().raio(L.ray.origin, L.ray.direction, m ? m.d : 600, c > 1e5 ? null : (x,y,z) => !(y > c && Math.hypot(x-a.x,z-a.z) < 70)); if (h && (!m || h.t < m.d)) m = { d:h.t, ponto:V(h.x,h.y,h.z), normal:V(h.nx,h.ny,h.nz).normalize(), q:'base', obj:this.blocos.filter(b => !b.userData.longe)[h.bloco], face:h.face }; }
    if (!m) { const p = L.ray.intersectPlane(new T.Plane(V(0,1,0), -plano), V()); if (p && p.distanceTo(this.cam.position) < 400) m = { d: 0, ponto: p, q: 'chao' }; } return m;
  }
  naTela(b) { const q = this.tela.getBoundingClientRect(), v = V(b.x,b.y,b.z).project(this.cam); return [q.left+(v.x+1)/2*q.width, q.top+(1-v.y)/2*q.height]; }
  noPlano(x, y, alt) { return this.mirar(x,y).ray.intersectPlane(new T.Plane(V(0,1,0), -alt), V()); }
  chaoEm(x, z, y) { const L = this.lancador, y0 = Math.min(y+1.1, this.u.uCorte.value); L.set(V(x,y0,z), V(0,-1,0)); L.far = 30; let m = this.blocos.length ? -1e9 : 0; const O = []; for (const g of this.soltos?.values() || []) if (this.aVista(g) && g.userData.i !== this.naMao && !this.pecas.get(g.userData.i)?.v) O.push(...g.children.filter(k => k.isMesh)); for (const t in this.tipos) if (['piso','laje','escada','tapete','caixa','altar'].includes(t)) O.push(...this.tipos[t].ms.filter(k => k.count)); if (this.blocos.length) { const h = this.pisos().raio(L.ray.origin, L.ray.direction, 30); if (h) m = h.y; } if (O.length) for (const h of L.intersectObjects(O,false)) { m = Math.max(m, h.point.y); break; } L.far = Infinity; return m < -1e8 ? y : m; }

  /* quem não segura ninguém em pé nem barra a passagem */
  pisos() { return this.solo ||= new Chao({ plano: () => !this.blocos.length,
    base: () => this.blocos.filter(b => !b.userData.longe).map(b => ({ pos:b.geometry.attributes.position.array, idx:b.geometry.index.array })),
    pecas: () => this.listaP ||= [...this.pecas.values()].flatMap(p => { if (NADA.has(p.t) || p.t === 'solto' && (p.porta && !p.v || p.fora || p.i === this.naMao || p.dono && (p.dono === this.naMao || this.pecas.get(p.dono)?.fora) || !this.partes?.has((p.v ? 'v' : '')+p.m.join()))) return []; const M = this.matriz(p), cx = this.caixaP(p).clone().applyMatrix4(M); return ((p.t === 'solto' ? (q => p.v ? [...q.geos, ...q.resto] : q.geos)(this.partes.get((p.v ? 'v' : '')+p.m.join())) : this.inteira(p.t)) || []).map(({ geo:g }) => ({ pos:g.attributes.position.array, idx:g.index?.array || [...Array(g.attributes.position.count).keys()], m:M.elements, cx:[cx.min.x,cx.min.z,cx.max.x,cx.max.z] })); }),
    portas: () => this.fechadas ||= [...this.pecas.values()].filter(p => this.ehPorta(p) && p.ab !== 1 && !p.fora).map(p => this.folha(p)) }); }
  /* só a área das peças que mudaram é recalculada */
  esquece(t, ...P) { this.fechadas = null; if (t === 'porta') return; this.listaP = null; if (t === 'base' || t === 'tudo') return this.solo?.limpar(t === 'base'); for (const p of P) if (p && !(p.t === 'solto' && p.i === this.naMao)) { const b = this.caixaP(p).clone().applyMatrix4(this.matriz(p)); this.solo?.limparArea(b.min.x, b.min.z, b.max.x, b.max.z); } }
  pisa(x, z, y) { return this.pisos().pisa(x, z, y); }
  piso(x, z, y) { return this.pisos().piso(x, z, y); }
  segue(a, x, z) { return this.pisos().segue(a, x, z); }
  passa(a, x, z) { return this.pisos().passa(a, x, z); }
  olhos(i, mover) { /* entra (id) ou sai (null) da primeira pessoa */
    const v = this.bonecos.get(this.pp?.i); if (v) v.g.visible = v.d.y < this.u.uCorte.value; this.pp = i ? { i, mover } : null; this.voo = null; this.imp?.set(0,0,0); this.andar.set(0,0,0); this.oX = this.oY = 0; this.cam.fov = i ? 64 : 48; this.cam.near = i ? .07 : .15; this.cam.updateProjectionMatrix(); this.ctl.enabled = !i; if (i) { const b = this.bonecos.get(i), r = b.d.r || 0; b.g.visible = false; this.cam.position.copy(b.g.position); this.cam.position.y += (b.deitado ? .35 : 1.62)*(b.d.e||1); this.ctl.target.copy(this.cam.position).add(V(Math.sin(r)*4,0,Math.cos(r)*4)); } this.acorda(20);
  }
  temBoneco() { const M = this.mTB ||= new T.Matrix4(), F = this.fTB ||= new T.Frustum(), e = this.eTB ||= new T.Sphere(); F.setFromProjectionMatrix(M.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)); for (const b of this.bonecos.values()) if (b.fig && b.g.visible) { e.center.copy(b.g.position); e.center.y += 1; e.radius = 1.6; if (F.intersectsSphere(e)) return true; } return false; }
  lente(f) { if (this.cam.fov === f || this.pp) return; this.cam.fov = f; this.cam.near = f === 64 ? .07 : .15; this.cam.updateProjectionMatrix(); this.acorda(9); }
  frente() { const a = this.ctl.target, c = this.cam.position; return Math.atan2(a.x-c.x, a.z-c.z); }
  andarPP(dt) {
    const p = this.pp, b = this.bonecos.get(p.i); if (!b) return; b.g.visible = false; const q = this.rumo, v = this.andar, alvo = V(), g = this.frente(); if (q && (q.f || q.l)) { const h = Math.hypot(q.f,q.l), k = (this.corre ? 5.2 : 2.7)*Math.min(1,h)/h; alvo.set(Math.sin(g)*q.f-Math.cos(g)*q.l, 0, Math.cos(g)*q.f+Math.sin(g)*q.l).multiplyScalar(k); } v.lerp(alvo, 1-Math.exp(-dt*10)); if (v.lengthSq() < 1e-3) v.set(0,0,0); p.mover(v.x*dt, v.z*dt, g);
    this.pisos().adianta(b.d.x, b.d.z); const vel = v.length(), o = b.g.position; p.fase = (p.fase||0)+vel*dt*2.6; p.bal = (p.bal||0)+(Math.min(1,vel/2.5)-(p.bal||0))*(1-Math.exp(-dt*8)); const sy = p.y = p.y === undefined || Math.abs(o.y-p.y) > 1.2 ? o.y : p.y+(o.y-p.y)*(1-Math.exp(-dt*11)), s = V(o.x, sy+(b.deitado ? .35 : 1.62)*(b.d.e||1)+Math.sin(p.fase*2)*.028*p.bal*(this.eMestre ? Math.min(1,this.viva) : .5), o.z), d = this.ctl.target.clone().sub(this.cam.position); this.cam.position.copy(s); this.ctl.target.copy(s).add(d); this.acorda();
  }

  /* ---------- caminho andando: portas = as que podem ser abertas ---------- */
  caminho(a, b, portas = new Set(), limite) { if (Math.hypot(a.x-b.x,a.z-b.z) > 120) return null; return this.pisos().caminho(a, b, [...this.pecas.values()].filter(p => this.ehPorta(p) && p.ab !== 1 && !p.fora && !portas.has(p.i)).map(p => this.folha(p)), limite); }
  trilha(L) { if (this.trilhaG) { this.s.remove(this.trilhaG); this.trilhaG.traverse(o => o.geometry?.dispose()); this.trilhaG = null; this.acorda(); } if (!L.length) return; const g = this.trilhaG = new T.Group(); this.matTr ||= new T.LineDashedMaterial({ color:0xffd27a, dashSize:.22, gapSize:.16, transparent:true, opacity:.85, depthTest:false }); for (const P of L) { const l = new T.Line(new T.BufferGeometry().setFromPoints(P.map(p => V(p.x,p.y+.06,p.z))), this.matTr); l.computeLineDistances(); l.renderOrder = 7; g.add(l); } this.s.add(g); this.acorda(); }

  /* ---------- marcas ---------- */
  contorno() {
    this.marcas.children.slice().forEach(m => { if (m.userData.sel) { this.marcas.remove(m); m.geometry.dispose(); } });
    for (const i of this.selec) { const p = this.pecas.get(i); if (!p) continue; const b = this.caixaP(p), g = new T.BoxGeometry(...b.getSize(V()).addScalar(.03).toArray()), c = b.getCenter(V()), e = new T.LineSegments(new T.EdgesGeometry(g), new T.LineBasicMaterial({ color: 0xffd27a, depthTest: false })); e.geometry.translate(c.x,c.y,c.z); e.applyMatrix4(this.matriz(p)); e.renderOrder = 8; e.userData.sel = 1; this.marcas.add(e); }
    for (const [i,b] of this.bonecos) if (b.an) this.anel(b), b.an.material.color.set(this.selec.has(i) ? '#ffd27a' : b.d.c || '#8a3ff0'); this.acorda();
  }
  regua(a, b) { if (this.fita) { this.s.remove(this.fita); this.fita.geometry.dispose(); this.fita = null; this.acorda(); } if (!a) return; const g = new T.BufferGeometry().setFromPoints([a.clone().setY(a.y+.08), b.clone().setY(b.y+.08)]); this.fita = new T.Line(g, this.matR ||= new T.LineBasicMaterial({ color:0xffd27a, depthTest:false })); this.fita.renderOrder = 9; this.s.add(this.fita); this.acorda(); }
  ponto(x, y, z, cor = '#ffd27a') { const m = new T.Mesh(new T.RingGeometry(.42,.5,36).rotateX(-Math.PI/2), new T.MeshBasicMaterial({ color: cor, transparent: true, depthTest: false, side: T.DoubleSide })); m.position.set(x,y+.05,z); m.renderOrder = 8; m.userData.ate = performance.now()+2600; this.marcas.add(m); this.acorda(170); }
  mostrarFantasma(L) { this.fantasma.children.slice().forEach(m => { this.fantasma.remove(m); if (m.userData.cx) m.geometry.dispose(); }); this.matF ||= new T.MeshBasicMaterial({ color: 0xb68cff, transparent: true, opacity: .45, depthWrite: false });
    for (const p of L) { const G = this.inteira(p.t); if (G) for (const q of G) { const m = new T.Mesh(q.geo, this.matF); m.matrixAutoUpdate = false; m.matrix.copy(this.matriz(p)); this.fantasma.add(m); } } this.acorda(); }
  irPara(alvo, pos, t = 700) { this.voo = { a0: this.ctl.target.clone(), p0: this.cam.position.clone(), a1: V(...alvo), p1: V(...pos), t0: performance.now(), t }; this.acorda(60); }
  foto(w = 320, h = 180) { if (this.redim) this.ajustar(); this.preparar(); this.domo.position.copy(this.cam.position); this.r.render(this.s, this.cam); const c = document.createElement('canvas'); c.width = w; c.height = h; const k = this.tela, e = Math.max(w/k.width, h/k.height); c.getContext('2d').drawImage(k, (w-k.width*e)/2, (h-k.height*e)/2, k.width*e, k.height*e); return c.toDataURL('image/jpeg', .7); }

  /* miniatura de uma peça para o painel */
  miniatura(t) {
    const G = this.inteira(t); if (!G) return ''; const e = this.estudio ||= (() => { const s = new T.Scene(), r = new T.WebGLRenderTarget(132,108,{ samples: 4, colorSpace: T.SRGBColorSpace }), c = new T.PerspectiveCamera(28,132/108,.05,80), l = new T.DirectionalLight(0xfff2e0,3.2); l.position.set(3,6,5); s.add(new T.HemisphereLight(0xc4c8ff,0x5a4a40,2.6), l); const k = document.createElement('canvas'); k.width = 132; k.height = 108; return { s, r, c, k }; })(), cat = CATALOGO[t], g = new T.Group(), s = cat.s ? new T.Vector3(...cat.s.map((v,i) => i === 1 ? v : Math.min(v,2.2))) : V(1,1,1);
    const n = 1, C = new T.Color(cat.cor || '#ffffff'); for (const q of G) { const o = new T.BufferGeometry(); for (const a in q.geo.attributes) o.setAttribute(a, q.geo.attributes[a]); o.setIndex(q.geo.index); o.setAttribute('iCor', new T.InstancedBufferAttribute(new Float32Array([C.r,C.g,C.b]),3)); o.setAttribute('iTex', new T.InstancedBufferAttribute(new Float32Array([cat.ac ?? -1]),1)); const m = new T.InstancedMesh(o, q.mat, n); m.setMatrixAt(0, new T.Matrix4().makeScale(s.x,s.y,s.z)); m.frustumCulled = false; g.add(m); }
    const b = this.caixaTipo(t).clone(); b.min.multiply(s); b.max.multiply(s); const m = b.getCenter(V()), d = b.getSize(V()).length()*1.02; e.c.position.set(m.x+d*1.05, m.y+d*.95, m.z+d*1.5); e.c.lookAt(m); e.s.add(g); const k = this.u.uCorte.value, ex = this.r.toneMappingExposure; this.u.uCorte.value = TUDO; this.r.setRenderTarget(e.r); this.r.setClearColor(0,0); this.r.clear(); this.r.render(e.s, e.c); const B = new Uint8Array(132*108*4); this.r.readRenderTargetPixels(e.r,0,0,132,108,B); this.r.setRenderTarget(null); this.u.uCorte.value = k; this.r.toneMappingExposure = ex; e.s.remove(g);
    const x = e.k.getContext('2d'), I = x.createImageData(132,108); for (let y = 0; y < 108; y++) for (let i = 0; i < 132*4; i++) { const v = B[(107-y)*528+i]; I.data[y*528+i] = i%4 === 3 ? v : Math.min(255, Math.pow(v/255, 1/2.2)*255); } x.putImageData(I,0,0); g.children.forEach(q => q.dispose()); return e.k.toDataURL();
  }

  /* ---------- desenho ---------- */
  preparar() {
    if (this.sujos?.size) { const s = this.sujos; this.sujos = null; let m = false; s.forEach(t => { if (this.refazer(t) !== false) m = true; }); if (m) this.mudou(); if (this.selec.size) this.contorno(); }
    const a = this.ctl.target; this.u.uAlvo.value.copy(a); if (this.focosVelhos) this.juntarFocos(); this.luzes();
    if (!this.solEm || Math.hypot(this.solEm.x-a.x, this.solEm.z-a.z) > 12 || this.r.shadowMap.needsUpdate) { this.solEm = a.clone(); this.sol.target.position.copy(a); this.sol.position.copy(a).addScaledVector(this.dir, 80); this.sol.target.updateMatrixWorld(); if (this.alta) this.r.shadowMap.needsUpdate = true; }
    const g = this.gotas; if (g.visible || this.u.uNeve.value + this.u.uMolha.value > .01) { g.material.uniforms.uC.value.set(a.x*.6+this.cam.position.x*.4, a.y, a.z*.6+this.cam.position.z*.4); if (this.velhoTeto || Math.hypot(this.camTeto.position.x-a.x, this.camTeto.position.z-a.z) > 10) this.verTeto(); }
  }
  passo(t) {
    if (this.parado) { this.t0 = t; return; }
    const dt = Math.min(.1, (t-this.t0)/1000), chove = this.gotas.visible; if (!this.alta && dt < .0145) return; if (this.seg) { const k = 1-Math.exp(-dt*5); this.cam.position.lerp(this.seg.p, k); this.ctl.target.lerp(this.seg.a, k); this.acorda(); } this.virar(dt); this.ctl.update(); this.passear(dt); this.andarClima(dt);
    if (this.desenhou) { this.custo = (this.custo||16)*.8+Math.min(400,t-this.desenhou)*.2; this.desenhou = 0; }
    if (this.quadros <= 0 && this.viva <= 0 && !chove && !(this.at?.nevoa > .4 && this.at.nvM > .05) && !this.sujos?.size) { /* só a respiração: poucos quadros, e menos ainda em aparelho fraco */ if (t-(this.ultResp||0) < Math.max(this.alta ? 32 : 40, this.custo > 24 ? this.custo*4 : 0) || !this.temBoneco()) { this.dtResp = (this.dtResp||0)+dt; this.t0 = t; return; } this.u.uT.value += this.dtResp||0; } this.dtResp = 0; this.ultResp = t; this.desenhou = t; this.t0 = t; this.quadros--; this.u.uT.value = (this.u.uT.value + dt) % 1000;
    if (this.voo) { const v = this.voo, k = Math.min(1,(performance.now()-v.t0)/v.t), e = k*k*(3-2*k); this.ctl.target.lerpVectors(v.a0,v.a1,e); this.cam.position.lerpVectors(v.p0,v.p1,e); this.acorda(); if (k === 1) this.voo = null; }
    if (this.redim) this.ajustar(); this.preparar(); this.andarSoltos(dt); this.andarFolhas(dt); this.porNevoa(dt); this.assar(); const giro = Math.atan2(this.cam.position.x-this.ctl.target.x, this.cam.position.z-this.ctl.target.z);
    for (const b of this.bonecos.values()) { const p = b.g.position; if (p.distanceToSquared(b.alvo) > 1e-5) { const de = p.clone(), dd = p.distanceTo(b.alvo); if (b.rem && dd < 4) p.lerp(b.alvo, Math.min(1, b.rem*dt/dd)); else p.lerp(b.alvo, 1-Math.exp(-dt*16)); b.an2 = (b.an2||0)*.8+Math.hypot(p.x-de.x,p.z-de.z)/Math.max(dt,.004)*.2; this.acorda(); if (this.alta && b.g.visible) this.sombraV = true; } const az = Math.atan2(this.cam.position.x-p.x, this.cam.position.z-p.z), dr = b.d.r || 0; if (b.bico) b.bico.rotation.y = dr; if (b.an2 > .02 && p.distanceToSquared(b.alvo) <= 1e-5) b.an2 *= .8; if (b.fig && b.chao) { b.fig.rotation.y = dr; b.sob.rotation.y = dr; } else if (b.fig) { b.fy ??= b.fig.position.y; const pa = Math.min(1,(b.an2||0)/1.6); b.fase = (b.fase||0)+Math.min(4,b.an2||0)*dt*3.1; b.fig.position.y = b.fy+Math.abs(Math.sin(b.fase))*.075*pa*b.mo.value; b.fig.rotation.z = Math.sin(b.fase)*.04*pa*b.mo.value; if (pa > .02) this.acorda(); b.fig.rotation.y = giro; const vira = b.tras && Math.cos(az-dr) < 0, q = vira ? b.tras : b.frente; if (b.fig.material.map !== q) { b.fig.material.map = q; if (b.fig.material.userData.uL) b.fig.material.userData.uL.value = q === b.tras ? 0 : 1; b.fig.scale.x = vira ? b.wt : 1; if (b.fig.customDepthMaterial) b.fig.customDepthMaterial.map = q; } } }
    const n = performance.now(); if (this.sombraV && n-(this.sombraT||0) > 70) { this.sombraV = false; this.sombraT = n; this.r.shadowMap.needsUpdate = true; } if (this.sombraV) this.acorda(); for (const m of this.marcas.children.slice()) if (m.userData.ate) { const k = (m.userData.ate-n)/2600; if (k <= 0) { this.marcas.remove(m); m.geometry.dispose(); m.material.dispose(); } else { m.material.opacity = k; m.scale.setScalar(1 + ((1-k)*4 % 1)*1.4); } }
    let q = 0; if (this.clarao) { const s = n-this.clarao; q = s < 90 ? 1 : s < 170 ? .15 : s < 260 ? .8 : Math.max(0, .5-(s-260)/900); if (s > 750) this.clarao = 0; else this.acorda(); } this.sol.intensity = this.solF + q*7; this.r.toneMappingExposure = (this.expo = (this.expo ?? 1.15)+((this.clarear ? 2.6 : 1.15 + .5*(this.dia||0))-(this.expo ?? 1.15))*(1-Math.exp(-dt*6))) + q*.5;
    this.pontos.forEach((p,i) => { if (p.userData.l?.pisca) { p.intensity = (p.userData.f ?? 0)*(Math.sin(n*.013+i)*Math.sin(n*.031) > .45 ? .15 : 1); this.acorda(); } });
    /* energia da base: 1 pisca, 2 apagada, 3 emergência vermelha */
    if (this.luzM || this.lzA !== undefined) { const M = this.luzM, w = n*.001, z = M === 1 ? (Math.sin(w*2.1)*Math.sin(w*5.3+1) > .12 || Math.sin(w*23)*Math.sin(w*3.7) > .35 ? (Math.sin(w*47) > -.6 ? 1 : .45) : .03) : M === 2 ? 0 : M === 3 ? .12+.88*Math.pow(.5+.5*Math.sin(w*3.4),2) : 1; this.lzA = M ? z : undefined; this.u.uLz.value = z; const E = this.verm ||= new T.Color(1,.05,.03); for (const p of this.pontos) if (p.userData.l && !p.userData.l.b) { p.intensity = (p.userData.f ?? 0)*z; if (M === 3) p.color.copy(E); } this.hemi.intensity = this.hemiB*(M ? .3+.35*z : 1); this.acorda(); }
    if (this.lago?.visible) { const L = this.pontos.filter(p => p.intensity > .05).slice(0,4), W = this.lago.material.uniforms; W.uF.value.copy(this.s.fog.color); for (let i = 0; i < 4; i++) { const p = L[i]; if (p) { W.uP.value[i].copy(p.position); W.uQ.value[i].copy(p.color).multiplyScalar(p.intensity*.16); } else W.uQ.value[i].setRGB(0,0,0); } this.lago.position.x = this.ctl.target.x; this.lago.position.z = this.ctl.target.z; this.acorda(2); }
    this.domo.position.copy(this.cam.position); this.matCeu.uniforms.uTc.value = (this.matCeu.uniforms.uTc.value+dt)%3600; this.matCeu.uniforms.uRaio.value = q; const sai = this.balanco(dt); this.r.render(this.s, this.cam); sai?.(); this.regular(dt*1000);
  }
  /* câmera viva: um respiro leve, como câmera na mão; para enquanto alguém arrasta alguma coisa */
  balanco(dt) {
    this.calma += ((this.quieta ? 0 : 1)-this.calma)*(1-Math.exp(-dt*(this.quieta ? 9 : 1.6))); const f = this.viva*this.calma; if (f < .01) return null; const t = this.tV = (this.tV || 0)+dt, m = this.cam, q = m.quaternion.clone(); m.rotateY(Math.sin(t*6.28319/3.5)*.007*f); m.rotateX(Math.sin(t*6.28319/2.89+1.1)*.0028*f); m.updateMatrixWorld(); return () => m.quaternion.copy(q);
  }
  /* virar a cabeça: a câmera fica parada e só o olhar gira */
  olhar(dx, dy) { const s = .0027*Math.pow(this.vel,.6); this.oY = (this.oY||0)-dx*s; this.oX = (this.oX||0)-dy*s; this.voo = null; this.acorda(12); }
  virar(dt) {
    const c = this.cam, a = this.ctl.target; if (Math.abs(this.oY||0)+Math.abs(this.oX||0) > 1e-5) { const k = 1-Math.exp(-dt*24), y = this.oY*k, x = this.oX*k; this.oY -= y; this.oX -= x; const s = new T.Spherical().setFromVector3(a.clone().sub(c.position)); s.theta += y; s.phi = Math.max(.12, Math.min(3.02, s.phi-x)); a.copy(c.position).add(V().setFromSpherical(s)); this.acorda(); }
    if (this.imp?.lengthSq() > 1e-6) { const m = this.imp.clone().multiplyScalar(1-Math.exp(-dt*11)); this.imp.sub(m); a.add(m); c.position.add(m); this.acorda(); }
  }
  /* rolar voa na direção do ponteiro, sem travar num ponto */
  voar(x, y, passos) { this.ancorar(); const d = Math.max(2.2, Math.min(50, this.cam.position.distanceTo(this.ctl.target))), v = this.mirar(x,y).ray.direction.clone().multiplyScalar(-passos*d*.13*this.vel); if (this.cam.position.y + v.y + (this.imp?.y||0) < -4) v.y = 0; (this.imp ||= V()).add(v); this.voo = null; this.acorda(20); }
  /* perto do chão (na rua ou dentro de casa) a câmera se comporta como uma cabeça: olha em volta e anda devagar */
  verPerto() { const c = this.cam.position; return this.perto = c.y-this.chaoEm(c.x, c.z, c.y-1.1) < 3.2; }
  /* pinça do celular: voa para onde os dedos estão, sem limite, atravessando porta e telhado */
  pinca(x, y, r) { if (this.pp) return; this.ancorar(); const c = this.cam.position, alt = c.y-(this.nivel||0), d = this.perto ? 3.4 : Math.max(3.4, Math.min(90, Math.max(c.distanceTo(this.ctl.target), alt*1.1))), v = this.mirar(x,y).ray.direction.clone().multiplyScalar(Math.log(r)*d), y0 = c.y+(this.imp?.y||0), chao = (this.nivel||0)+1.3; if (v.y < 0 && y0+v.y < chao) { v.y = Math.min(0, chao-y0); /* chegou no chão: levanta o olhar aos poucos */ const i = this.ctl.target.clone().sub(c).normalize().y; if (i < -.1 && r > 1) this.oX = (this.oX||0)+Math.min(.09, -i*.2); } if (y0+v.y > 150) return; (this.imp ||= V()).add(v); this.voo = null; this.acorda(20); }
  /* dois toques: a câmera vai até ali, na altura dos olhos, olhando para o mesmo lado */
  chegar(p, n) { const c = this.cam.position, f = p.clone().sub(c).setY(0); if (f.lengthSq() < .01) f.copy(this.ctl.target).sub(c).setY(0); f.normalize(); const o = p.clone(), pe = !n || n.y > .5; if (!pe) { o.addScaledVector(f, -1.1); o.y = this.chaoEm(o.x, o.z, p.y-1); } this.imp?.set(0,0,0); this.oX = this.oY = 0; this.irPara([o.x+f.x*3, o.y+1.4, o.z+f.z*3], [o.x, o.y+1.6, o.z], 800); }
  /* o ponto de apoio volta para o chão que está na frente, sem mudar a vista */
  ancorar() { if (this.pp) return; const c = this.cam.position, a = this.ctl.target, d = a.clone().sub(c).normalize(), n = d.y < -.06 ? (c.y-(this.nivel||0))/-d.y : 14; a.copy(c).addScaledVector(d, Math.max(2.5, Math.min(28, n > 0 ? n : 8))); }
  /* andar com o teclado: acelera e freia macio, igual em qualquer monitor */
  passear(dt) {
    if (this.pp) return this.andarPP(dt); const q = this.rumo, v = this.andar, c = this.cam, a = this.ctl.target, k = 1-Math.exp(-dt*7), alvo = V(); if (q && (q.f || q.l || q.s)) { const F = a.clone().sub(c.position).setY(0).normalize(), n = this.vel*(this.corre ? 2.8 : 1)*(this.perto ? 2.6 : Math.max(3.5, c.position.distanceTo(a)*.62)); alvo.set(F.x*q.f-F.z*q.l, q.s*.7, F.z*q.f+F.x*q.l).multiplyScalar(n); } v.lerp(alvo, k); if (v.lengthSq() < 1e-4) { v.set(0,0,0); return; } const m = v.clone().multiplyScalar(dt); a.add(m); c.position.add(m); this.acorda();
  }
  /* se o aparelho não acompanha, baixa a nitidez sozinho; se sobra, sobe */
  regular(ms) { if (ms > 95) return; this.media += (ms-this.media)*.08; if (++this.conta < 45) return; this.conta = 0; const meta = this.alta ? 23 : 27, a = this.pr; const piso = this.modo === 'alta' ? Math.min(.9, this.prMax) : .55; if (this.media > meta) { if (this.pr <= piso+.01 && this.alta && this.modo === 'auto' && this.media > 34) { if (++this.ruim > 3) { this.ruim = 0; this.pesado(); return; } } this.pr = Math.max(piso, this.pr-.15); this.sobe = performance.now()+25000; } else if (this.media < (this.alta ? 18 : 20) && this.pr < this.prMax && performance.now() > (this.sobe || 0)) this.pr = Math.min(this.prMax, this.pr+.05); if (this.pr !== a) this.medir(); }
}
/* névoa com altura e movimento, igual em todos os materiais da cena */
T.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vFogP;
#endif`;
T.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogDepth = -mvPosition.z; vFogP = (inverse(viewMatrix)*vec4(mvPosition.xyz,1.)).xyz;
#endif`;
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogP; uniform float fogNear, fogFar;
float nevoa() {
  float D = fract(fogNear), a = floor(fogNear)*.0061359231, mv = floor(fogFar*.01)*.1, H = mod(fogFar,100.); vec3 p = vFogP, d = p-cameraPosition; float L = length(d);
  vec2 q = mix(p.xz, cameraPosition.xz, H > .01 ? .12 : .3); float n = sin(q.x*.55+a+sin(q.y*.4-a*2.)*1.3)*sin(q.y*.62-a+sin(q.x*.33+a)*1.5)+.5*sin(q.x*1.35-a*2.+q.y*.7)*sin(q.y*1.6+a*3.); n *= mv;
  if (H < .01) { float x = D*L*(1.+n*.28*smoothstep(.02,.08,D)); return 1.-exp(-x*x); }
  float k = 2.2/H, y0 = max(cameraPosition.y,0.), y1 = max(p.y,0.), e0 = exp(-k*y0), e1 = exp(-k*y1), dy = y1-y0, m = abs(dy)*k < .01 ? e0 : (e0-e1)/(k*dy);
  return 1.-exp(-D*4.2*L*m*(1.+n*.75));
}
#endif`;
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(nevoa(),0.,1.));
#endif`;
class OffscreenCanvasOuNao { constructor(N) { const c = document.createElement('canvas'); c.width = c.height = N; this.x = c.getContext('2d', { willReadFrequently: true }); } }
