/* Motor 3D do mapa: junta tudo em poucos blocos de desenho para rodar em celular e PC fraco. */
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CATALOGO, pintarTexturas } from './pecas.js?v=1';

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
    this.s = new T.Scene(); this.s.background = new T.Color(); this.s.fog = new T.FogExp2(0, .01);
    this.cam = new T.PerspectiveCamera(48, 1, .15, 900); this.cam.position.set(12,14,16);
    const c = this.ctl = new OrbitControls(this.cam, tela); c.enableDamping = true; c.dampingFactor = .085; c.maxPolarAngle = 3.02; c.minPolarAngle = .1; c.minDistance = 1.5; c.maxDistance = 160; c.zoomToCursor = true; c.screenSpacePanning = false;
    c.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.ROTATE, RIGHT: T.MOUSE.PAN }; c.addEventListener('change', () => this.acorda());
    this.nada = new T.DataTexture(new Uint8Array([255,255,255,255]),1,1); this.nada.needsUpdate = true; this.u = { uCorte: { value: TUDO }, uAlvo: { value: V() }, uT: { value: 0 }, uNeve: { value: 0 }, uMolha: { value: 0 }, uTetoF: { value: this.nada }, uCT: { value: V(0,-999,0) } };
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
    this.vivo = true; const volta = t => { if (!this.vivo) return; requestAnimationFrame(volta); if (!document.hidden) this.passo(t); }; requestAnimationFrame(volta);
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
esc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vC.rgb *= mix(vec3(1.), iCor, aCor.a); if (aCor.a > .5 && iTex >= 0. && vL > .5) vL = iTex;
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
precision highp sampler2DArray; uniform sampler2DArray tArr; uniform float uCorte, uNeve, uMolha; uniform vec3 uAlvo, uCT; uniform sampler2D uTetoF; varying float vCima;
varying vec4 vC; varying vec2 vU; varying float vE; flat varying float vL; varying vec3 vW;`)
      .replace('#include <map_fragment>', `if (vW.y > uCorte && distance(vW.xz, uAlvo.xz) < 70.) discard;
vec4 tx = texture(tArr, vec3(vU, floor(vL + .5))); ${g === 1 ? 'if (tx.a < .45) discard;' : ''}
diffuseColor.rgb = tx.rgb * vC.rgb; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, .74);
${g === 2 ? '' : `if (uNeve + uMolha > .01 && vE < .05) { vec2 tt = vec2((vW.x-uCT.x)/64.+.5, .5-(vW.z-uCT.z)/64.); float fora = 1.; if (uCT.y > 0. && min(tt.x,tt.y) > 0. && max(tt.x,tt.y) < 1.) fora = smoothstep(uCT.y-texture2D(uTetoF,tt).r*60.-.75, uCT.y-texture2D(uTetoF,tt).r*60.-.25, vW.y); diffuseColor.rgb *= 1.-uMolha*fora*.38*smoothstep(-.2,.7,vCima); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.85,.92), clamp(uNeve*1.5,0.,1.)*fora*smoothstep(.35,.8,vCima+(tx.g-.6)*.6)); }`} ${g === 2 ? 'diffuseColor.a = tx.a * vC.a;' : ''}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vE * 1.6;');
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
    prog(1); return { blocos, mats, arr, luzes: cab.luzes };
  }
  async base(b, prog) {
    if (this.baseId === (b?.id || '')) return; this.baseId = b?.id || '';
    for (const m of this.blocos) { this.s.remove(m); m.geometry.dispose(); } this.blocos = []; this.luzesBase = []; this.pacBase?.arr.dispose(); this.pacBase?.mats.forEach(m => m.dispose()); this.pacBase = null; this.chao.visible = !b; this.mudou();
    if (!b) return; const id = b.id, p = await this.pacote(b.arq, prog); if (this.baseId !== id) { p.arr.dispose(); return; }
    this.pacBase = p; for (const q of p.blocos) { const m = new T.Mesh(q.geo, p.mats[q.g]); m.castShadow = q.g !== 2 && q.n !== 'fundo'; m.receiveShadow = true; m.userData.base = 1; m.userData.longe = q.n === 'fundo'; m.renderOrder = q.g === 2 ? 2 : 0; m.matrixAutoUpdate = false; this.s.add(m); this.blocos.push(m); }
    /* junta luzes coladas e iguala a força */
    for (const l of p.luzes) if (!this.luzesBase.some(k => Math.hypot(k.x-l[0], k.y-l[1], k.z-l[2]) < 1.6)) this.luzesBase.push({ x:l[0], y:l[1], z:l[2], cor: new T.Color(l[3],l[4],l[5]), al: l[1] > 4 ? 13 : 7.5, f: l[1] > 4 ? 5 : 2.4, rua: l[1] > 4 });
    this.mudou();
  }
  async modelos() { return this.pModelos ||= this.pacote('mapa/pecas.bin?v=1').then(p => { this.pacPecas = p; for (const t in CATALOGO) if (CATALOGO[t].modelo && this.tipos[t]) this.refazer(t); return p; }).catch(e => { this.pModelos = null; this.aviso('Algumas peças não carregaram. Recarregue a página.'); }); }

  /* ---------- peças ---------- */
  geos(t) { const c = CATALOGO[t]; if (!c) return null; if (c.modelo) { if (!this.pacPecas) { this.modelos(); return null; } return c.gs ||= this.pacPecas.blocos.filter(b => b.n === c.modelo).map(b => ({ geo: b.geo, mat: this.pacPecas.mats[b.g] })); } return c.gs ||= [{ geo: c.f(), mat: this.matP }]; }
  caixaTipo(t) { const g = this.geos(t); if (!g) return new T.Box3(V(-.5,0,-.5), V(.5,1,.5)); const c = CATALOGO[t]; if (!c.cx3) { c.cx3 = new T.Box3(); g.forEach(q => { q.geo.computeBoundingBox(); c.cx3.union(q.geo.boundingBox); }); } return c.cx3; }
  matriz(p, m = new T.Matrix4()) { const s = p.s || [1,1,1]; return m.compose(V(p.x,p.y,p.z), new T.Quaternion().setFromAxisAngle(V(0,1,0), (p.r||0) + (p.ab ? -1.75 : 0)), V(...s)); }
  trocar(pecas) { const ts = new Set(Object.keys(this.tipos)); this.pecas = new Map(pecas.map(p => [p.i,p])); for (const p of pecas) ts.add(p.t); ts.forEach(t => this.sujo(t)); }
  por(p) { const a = this.pecas.get(p.i); if (a && a.t !== p.t) this.sujo(a.t); this.pecas.set(p.i,p); this.sujo(p.t); }
  tirar(i) { const a = this.pecas.get(i); if (a) { this.pecas.delete(i); this.sujo(a.t); } }
  sujo(t) { (this.sujos ||= new Set()).add(t); this.acorda(); }
  refazer(t) {
    const L = [...this.pecas.values()].filter(p => p.t === t), G = this.geos(t); if (!G) { this.tipos[t] ||= { ms: [], L }; return; }
    let q = this.tipos[t]; if (!q || !q.ms.length || q.cap < L.length || q.cap > L.length*4+32) { q?.ms.forEach(m => { this.s.remove(m); m.geometry.dispose(); m.dispose(); });
      const cap = Math.max(8, Math.ceil(L.length*1.5)); q = this.tipos[t] = { cap, ms: G.map(g => { const geo = new T.BufferGeometry(); for (const k in g.geo.attributes) geo.setAttribute(k, g.geo.attributes[k]); geo.setIndex(g.geo.index); geo.boundingSphere = g.geo.boundingSphere; geo.setAttribute('iCor', new T.InstancedBufferAttribute(new Float32Array(cap*3),3)); geo.setAttribute('iTex', new T.InstancedBufferAttribute(new Float32Array(cap),1)); const m = new T.InstancedMesh(geo, g.mat, cap); m.castShadow = m.receiveShadow = true; m.userData.t = t; this.s.add(m); return m; }) }; }
    q.L = L; const m4 = new T.Matrix4(), c = new T.Color(), cat = CATALOGO[t];
    for (const m of q.ms) { m.count = L.length; const C = m.geometry.attributes.iCor, X = m.geometry.attributes.iTex; L.forEach((p,i) => { m.setMatrixAt(i, this.matriz(p,m4)); c.set(p.c || cat.cor || '#ffffff'); if (p.o && this.eMestre) c.lerp(new T.Color(.55,.12,1), .7); C.setXYZ(i,c.r,c.g,c.b); X.setX(i, p.a ?? cat.ac ?? -1); }); m.instanceMatrix.needsUpdate = C.needsUpdate = X.needsUpdate = true; m.boundingSphere = null; m.boundingBox = null; m.visible = L.length > 0; }
  }
  mudou() { this.r.shadowMap.needsUpdate = true; this.velhoTeto = true; this.gradeP = null; this.acorda(4); this.focosVelhos = true; }
  juntarFocos() {
    this.focosVelhos = false; this.focos = [...this.luzesBase]; const v = V();
    for (const p of this.pecas.values()) { const l = CATALOGO[p.t]?.luz; if (!l || p.ap) continue; v.set(l[4]||0, l[3], 0).applyMatrix4(this.matriz(p)); this.focos.push({ x:v.x, y:v.y, z:v.z, cor: new T.Color(l[0]), al: l[1], f: l[2], pisca: p.pi, rua: p.t === 'poste' }); }
  }
  luzes() {
    const a = this.ctl.target, b = V().lerpVectors(a, this.cam.position, .15), L = [...this.focos]; for (const t of this.bonecos.values()) if (t.d.l && (t.g.visible || t.d.i === this.pp?.i)) L.push({ b:'t'+t.d.i, x:t.g.position.x, y:t.g.position.y+1.5, z:t.g.position.z, cor: new T.Color('#ffe3b0'), al: 9, f: 3.6, d: -6 });
    for (const l of L) l.q = Math.hypot(l.x-b.x, (l.y-b.y)*1.5, l.z-b.z) + (l.d||0) + (l.y > this.u.uCorte.value + 1.5 ? 12 : 0); L.sort((x,y) => x.q-y.q); const quer = L.filter(l => l.q <= 60).slice(0, this.nLuz), ch = l => l.b || l.x.toFixed(1)+l.y.toFixed(1)+l.z.toFixed(1), tem = new Set(this.pontos.map(p => p.userData.k)), fila = quer.filter(l => !tem.has(ch(l))), vale = new Map(quer.map(l => [ch(l),l])), k = this.semPasso ? 1 : .14;
    this.pontos.forEach(p => { let l = vale.get(p.userData.k); if (!l && (p.intensity < .06 || k === 1) && fila.length) { l = fila.shift(); p.userData.k = ch(l); p.intensity = k === 1 ? 1 : 0; } p.userData.l = l || null; const f = l ? l.f*3.2*(l.rua ? this.noite : 1) : 0; if (l) { p.position.set(l.x,l.y,l.z); p.color.copy(l.cor); p.distance = l.al; } if (Math.abs(p.intensity-f) > .02) { p.intensity += (f-p.intensity)*k; this.acorda(); } else { p.intensity = f; if (!l) p.userData.k = null; } p.userData.f = p.intensity; });
  }

  /* ---------- bonecos: PNG em pé, de corpo inteiro ou busto ---------- */
  boneco(d, rede) {
    let b = this.bonecos.get(d.i); const img = g => this.imgs[g] || (g?.startsWith?.('p/') ? g : ''), src = img(d.g), verso = img(d.v);
    if (!b) { const g = new T.Group(); b = { g, d: {}, alvo: V(d.x,d.y,d.z) }; g.position.copy(b.alvo); g.userData.b = d.i; this.bonecos.set(d.i,b); this.s.add(g); }
    const chave = [d.g, src.length, d.v, verso.length, d.c, d.n, d.e, d.b, d.o && this.eMestre].join('|'); if (b.chave !== chave) { b.chave = chave; this.vestir(b, d, src, verso); }
    b.d = { ...d }; b.alvo.set(d.x,d.y,d.z); b.rem = rede ? Math.max(.6, b.g.position.distanceTo(b.alvo)/.15) : 0; b.g.visible = d.y < this.u.uCorte.value && d.i !== this.pp?.i; this.acorda(30);
  }
  vestir(b, d, src, verso) {
    const g = b.g; g.children.slice().forEach(m => { g.remove(m); m.geometry?.dispose(); if (!m.userData.fixo) m.material?.map?.dispose(); m.material?.dispose(); });
    const e = d.e || 1, cor = new T.Color(d.c || '#8a3ff0'), chato = (a,z,c,y,o = {}) => { const m = new T.Mesh(new T.RingGeometry(a*e,z*e,44).rotateX(-Math.PI/2), new T.MeshBasicMaterial({ color:c, transparent:true, side:T.DoubleSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2, ...o })); m.position.y = y; m.renderOrder = 1; return m; }, an = chato(.415,.46,cor,.03), br = chato(.35,.415,0xe9e6e2,.031,{ opacity:.95 });
    this.texS ||= (() => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64; const q = x.createRadialGradient(32,32,2,32,32,31); q.addColorStop(0,'#000d'); q.addColorStop(.5,'#0008'); q.addColorStop(1,'#0000'); x.fillStyle = q; x.fillRect(0,0,64,64); return new T.CanvasTexture(c); })(); const so = new T.Mesh(new T.PlaneGeometry(.72*e,.6*e).rotateX(-Math.PI/2), new T.MeshBasicMaterial({ map:this.texS, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 })); so.position.y = .02; so.userData.fixo = 1; g.add(so, br, an); b.an = an;
    const bico = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-.075*e,.032,.44*e, .075*e,.032,.44*e, 0,.032,.63*e],3)), new T.MeshBasicMaterial({ color:0xe9e6e2, side:T.DoubleSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 })); b.bico = bico; g.add(bico); b.frente?.dispose(); b.tras?.dispose(); b.frente = b.tras = null;
    const opac = d.o ? .45 : 1;
    if (d.b) { const c = new T.Mesh(new T.CylinderGeometry(.13*e,.26*e,.72*e,16), new T.MeshLambertMaterial({ color: 0x241d2b })); c.position.y = .43*e; g.add(c); }
    b.fig = null; b.fy = undefined; if (src) new T.TextureLoader().load(src, t => { if (b.chave.split('|')[0] !== String(d.g) || !this.bonecos.has(d.i)) { t.dispose(); return; } t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const h = (d.b ? 1.05 : 1.8)*e, w = h*t.image.width/t.image.height, m = new T.Mesh(new T.PlaneGeometry(w,h), new T.MeshBasicMaterial({ map: t, side: T.DoubleSide, alphaTest: d.o ? 0 : .35, transparent: true, opacity: opac })); if (this.alta) { m.castShadow = true; m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: t, alphaTest: .5, side: T.DoubleSide }); this.r.shadowMap.needsUpdate = true; } m.position.y = h/2 + (d.b ? .72*e : .03*e); b.fig = m; b.frente = t; g.add(m); this.corBonecos(); if (verso) new T.TextureLoader().load(verso, q => { if (b.fig !== m) { q.dispose(); return; } q.colorSpace = T.SRGBColorSpace; q.anisotropy = 4; b.tras = q; b.wt = m.geometry.parameters.height*q.image.width/q.image.height/w; this.acorda(); }); this.acorda(); }, undefined, () => {});
    else { const c = new T.Mesh(new T.CapsuleGeometry(.2*e,.9*e,4,12), new T.MeshLambertMaterial({ color: cor.clone().multiplyScalar(.6), transparent: !!d.o, opacity: opac })), k = new T.Mesh(new T.SphereGeometry(.17*e,14,10), new T.MeshLambertMaterial({ color: cor, transparent: !!d.o, opacity: opac })); c.position.y = .72*e; k.position.y = 1.55*e; g.add(c,k); }
    if (d.n) { const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = '700 34px "Alegreya Sans",sans-serif'; c.width = Math.ceil(x.measureText(d.n).width)+28; c.height = 48; x.font = '700 34px "Alegreya Sans",sans-serif'; x.fillStyle = '#0a0610cc'; x.beginPath(); x.roundRect(0,0,c.width,48,14); x.fill(); x.fillStyle = '#f5f1fb'; x.textBaseline = 'middle'; x.fillText(d.n,14,25); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, sizeAttenuation: false })); s.scale.set(c.width/48*.032,.032,1); s.position.y = 2.12*e; s.renderOrder = 9; s.raycast = () => {}; g.add(s); b.nome = s; }
  }
  tirarBoneco(i) { const b = this.bonecos.get(i); if (b) { this.s.remove(b.g); this.bonecos.delete(i); this.acorda(); } }
  corBonecos() { const k = .72 + .28*(this.dia||0); for (const b of this.bonecos.values()) b.fig?.material.color.setScalar(k); }

  /* ---------- clima ---------- */
  /* o alvo é o que o mestre pediu; a cena chega nele aos poucos, sem salto */
  clima(c, ja) {
    this.cl = c; const n = (k, p = 0) => Number.isFinite(c[k]) ? c[k] : p; this.alvo = { hora: ((n('hora',21)%24)+24)%24, chuva: n('chuva'), nevoa: n('nevoa',.2), nuvem: n('nuvem', n('chuva')*.8), neve: n('neve'), areia: n('areia'), vento: n('vento',.2), tomF: n('tomF') }; this.passaH = n('vel');
    if (c.tom) (this.tom ||= new T.Color()).set(c.tom); if (!this.at || ja) { this.at = { ...this.alvo }; this.u.uNeve.value = this.at.neve; this.u.uMolha.value = this.at.chuva; } this.mudando = true; this.aplicarClima(); this.acorda(4);
  }
  andarClima(dt) {
    if (this.passaH) this.alvo.hora = (this.alvo.hora + this.passaH*dt/60)%24; else if (!this.mudando) return; const k = 1-Math.exp(-dt*1.5); let resta = 0;
    for (const q in this.alvo) { let d = this.alvo[q]-this.at[q]; if (q === 'hora') { if (d > 12) d -= 24; if (d < -12) d += 24; this.at.hora = (this.at.hora + d*(1-Math.exp(-dt*(Math.abs(d) > 1 ? 1.5 : 3))) + 24)%24; } else this.at[q] += d*k; resta = Math.max(resta, Math.abs(d)); }
    const U = this.u; U.uNeve.value += (this.at.neve-U.uNeve.value)*(1-Math.exp(-dt*.35)); U.uMolha.value += (this.at.chuva-U.uMolha.value)*(1-Math.exp(-dt*(this.at.chuva > U.uMolha.value ? .6 : .12))); this.mudando = resta > .002 || Math.abs(this.at.neve-U.uNeve.value) > .004 || Math.abs(this.at.chuva-U.uMolha.value) > .004; if (!this.mudando) { this.at = { ...this.alvo }; } this.aplicarClima(); this.acorda();
  }
  aplicarClima() {
    const c = this.at, h = c.hora, i = HORAS.findIndex(x => x[0] > h) - 1, A = HORAS[i], B = HORAS[i+1], k = (h-A[0])/(B[0]-A[0]), kk = k*k*(3-2*k), mix = n => new T.Color(A[n]).lerp(new T.Color(B[n]),kk), num = n => A[n]+(B[n]-A[n])*kk, fecha = Math.min(1, Math.max(c.chuva*.8, c.nuvem*.75, c.neve*.6, c.areia*.8)), dia = Math.max(0, Math.min(1, h < 12 ? (h-5.2)/2 : (19.3-h)/2));
    this.dia = dia; this.noite = 1-Math.max(0, Math.min(1, dia*1.6-.35))*(1-fecha*.5); const ceu = mix(1), escuro = 1-dia; ceu.lerp(new T.Color(0x59636d).lerp(new T.Color(0x0e121b), escuro), fecha*.85); if (c.neve > 0) ceu.lerp(new T.Color(0xaab4c0).lerp(new T.Color(0x232a3a), escuro), c.neve*.5); if (c.areia > 0) ceu.lerp(new T.Color(0xa67844).lerp(new T.Color(0x2c1e12), escuro), c.areia*.9);
    if (this.tom && c.tomF > 0) ceu.lerp(this.tom.clone().multiplyScalar(.25+.6*dia), c.tomF*.6);
    this.s.background.copy(ceu); this.s.fog.color.copy(ceu); this.s.fog.density = num(6)*(.35 + c.nevoa*3.6) + c.chuva*.004 + c.neve*.009 + c.areia*.034;
    this.hemi.color.copy(mix(2)); this.hemi.intensity = num(3)*(1-fecha*.15); this.sol.color.copy(mix(4)); this.sol.intensity = this.solF = num(5)*(1-fecha*.75); if (this.tom && c.tomF > 0) { this.hemi.color.lerp(this.tom, c.tomF*.55); this.sol.color.lerp(this.tom, c.tomF*.45); }
    const eSol = h > 6 && h < 18.5, a = (eSol ? (h-6)/12.5 : ((h+5.5)%24)/11.5)*Math.PI; this.astro = V(Math.cos(a)*.95, Math.sin(a), .38).normalize(); this.dir = V(this.astro.x, Math.max(.32, this.astro.y), this.astro.z).normalize(); this.claro = num(3); this.corBonecos();
    if (!this.dirS || this.dirS.angleTo(this.dir) > .025) { this.dirS = this.dir.clone(); this.solEm = null; this.r.shadowMap.needsUpdate = true; }
    const Z = this.matCeu.uniforms, zi = ZEN.findIndex(x => x[0] > h) - 1, zA = ZEN[zi], zB = ZEN[zi+1]; Z.uZ.value.set(zA[1]).lerp(new T.Color(zB[1]), (h-zA[0])/(zB[0]-zA[0])).lerp(ceu, Math.max(fecha*.8, Math.min(1, c.areia*1.15))); Z.uH.value.copy(ceu); Z.uSol.value.copy(this.astro); Z.uDia.value = dia; Z.uLua.value = eSol ? 0 : 1; Z.uNuv.value = Math.min(1, Math.max(c.nuvem, c.chuva*.9, c.neve*.8))*(1-c.areia); Z.uLimpo.value = Math.max(0, 1-fecha*1.15-c.nevoa*.5); Z.uVento.value = .3+c.vento;
    const modo = c.neve > .02 && c.neve >= Math.max(c.chuva,c.areia) ? 1 : c.areia > .02 && c.areia >= c.chuva ? 2 : 0, f = [c.chuva,c.neve,c.areia][modo], G = this.gotas, W = G.material.uniforms; G.visible = f > .02; G.geometry.instanceCount = Math.floor(this.nGota*Math.min(1,f)*(modo === 1 ? .8 : 1)); W.uModo.value = modo; W.uVento.value = c.vento; W.uCor.value.copy(ceu).lerp(new T.Color([0xaebcd6,0xf4f7ff,0xd9a868][modo]), modo ? .75 : .4);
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
    if (pecas) for (const t in this.tipos) for (const k of this.tipos[t].ms) if (k.visible && k.count) olha(L.intersectObject(k,false), q => ({ q: 'peca', id: this.tipos[t].L[q.instanceId]?.i }));
    if (base && this.blocos.length) olha(L.intersectObjects(this.blocos.filter(b => !b.userData.longe), false), () => ({ q: 'base' }));
    if (!m) { const p = L.ray.intersectPlane(new T.Plane(V(0,1,0), -plano), V()); if (p && p.distanceTo(this.cam.position) < 400) m = { d: 0, ponto: p, q: 'chao' }; } return m;
  }
  noPlano(x, y, alt) { return this.mirar(x,y).ray.intersectPlane(new T.Plane(V(0,1,0), -alt), V()); }
  chaoEm(x, z, y) { const L = this.lancador; L.set(V(x, Math.min(y+1.1, this.u.uCorte.value), z), V(0,-1,0)); L.far = 30; let m = this.blocos.length ? -1e9 : 0; const O = [...this.blocos.filter(b => !b.userData.longe)]; for (const t in this.tipos) if (['piso','laje','escada','tapete','caixa','altar'].includes(t)) O.push(...this.tipos[t].ms.filter(k => k.count)); for (const h of L.intersectObjects(O,false)) { m = Math.max(m, h.point.y); break; } L.far = Infinity; return m < -1e8 ? y : m; }

  fatia(cx, cz, y0, lado, portas, raio) {
    const N = 192, cel = lado/N;
    const rt = this.rtC ||= new T.WebGLRenderTarget(N,N,{ minFilter:T.NearestFilter, magFilter:T.NearestFilter }), cam = this.camC ||= new T.OrthographicCamera(), mat = this.matC ||= new T.MeshBasicMaterial({ color:0xffffff, side:T.DoubleSide, fog:false, toneMapped:false }), alto = 1.5, fundo = .4;
    cam.left = -lado/2; cam.right = lado/2; cam.top = lado/2; cam.bottom = -lado/2; cam.near = 0; cam.far = alto-fundo; cam.position.set(cx,y0+alto,cz); cam.up.set(0,0,-1); cam.lookAt(cx,y0,cz); cam.updateMatrixWorld(true);
    const some = [this.chao,this.domo,this.gotas,this.malha,this.marcas,this.fantasma,this.fita,this.trilhaG].filter(o => o?.visible), baixos = new Set(['piso','tapete','sangue','ritual','laje','telhado','mato','lampada','alarme','neon','batente','quadro','fita','vela']); for (const m of this.blocos) if (m.userData.longe && m.visible) some.push(m); for (const t in this.tipos) if (baixos.has(t)) this.tipos[t].ms.forEach(m => m.visible && some.push(m)); for (const q of this.bonecos.values()) if (q.g.visible) some.push(q.g); some.forEach(o => o.visible = false);
    const tirei = []; for (const m of this.tipos.porta?.ms || []) this.tipos.porta.L.forEach((p,i) => { if (portas.has(p.i)) { const k = new T.Matrix4(); m.getMatrixAt(i,k); tirei.push([m,i,k]); m.setMatrixAt(i, new T.Matrix4().makeScale(0,0,0)); m.instanceMatrix.needsUpdate = true; } });
    const bg = this.s.background, fg = this.s.fog, sm = this.r.shadowMap.needsUpdate, tm = this.r.toneMapping, G = new Uint8Array(N*N), px = new Uint8Array(N*N*4); this.s.background = null; this.s.fog = null; this.s.overrideMaterial = mat; this.r.shadowMap.needsUpdate = false; this.r.toneMapping = T.NoToneMapping; this.r.setRenderTarget(rt); this.r.setClearColor(0,1);
    for (const [sx,sy] of [[.16,0],[0,.16]]) { cam.updateProjectionMatrix(); cam.projectionMatrix.multiply(new T.Matrix4().set(1,0,sx,sx*.55, 0,1,sy,sy*.55, 0,0,1,0, 0,0,0,1)); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); this.r.clear(); this.r.render(this.s, cam); this.r.readRenderTargetPixels(rt,0,0,N,N,px); for (let i = 0; i < G.length; i++) if (px[i*4] > 40) G[i] = 1; }
    this.r.setRenderTarget(null); this.s.background = bg; this.s.fog = fg; this.s.overrideMaterial = null; this.r.shadowMap.needsUpdate = sm; this.r.toneMapping = tm; some.forEach(o => o.visible = true); tirei.forEach(([m,i,k]) => { m.setMatrixAt(i,k); m.instanceMatrix.needsUpdate = true; });
    const R = Math.max(1, Math.round(raio/cel)), B = new Uint8Array(N*N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (G[y*N+x]) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i*i+j*j <= R*R+.5) { const X = x+i, Y = y+j; if (X >= 0 && Y >= 0 && X < N && Y < N) B[Y*N+X] = 1; } return B;
  }
  /* primeira pessoa: o lugar está livre? a grade em volta é refeita só quando a pessoa sai dela, muda de altura ou algo no mapa muda */
  livre(x, z, y) { let g = this.gradeP; if (!g || Math.abs(x-g.x) > 7 || Math.abs(z-g.z) > 7 || Math.abs(y-g.y) > .3) g = this.gradeP = { x, z, y, B: this.fatia(x, z, y, 22, new Set(), .17) }; const N = 192, e = 22/N, i = Math.floor((x-g.x)/e+N/2), j = Math.floor((g.z-z)/e+N/2); return !g.B[j*N+i]; }
  olhos(i, mover) { /* entra (id) ou sai (null) da primeira pessoa */
    const v = this.bonecos.get(this.pp?.i); if (v) v.g.visible = v.d.y < this.u.uCorte.value; this.pp = i ? { i, mover } : null; this.gradeP = null; this.voo = null; this.imp?.set(0,0,0); this.andar.set(0,0,0); this.oX = this.oY = 0; this.cam.fov = i ? 64 : 48; this.cam.near = i ? .07 : .15; this.cam.updateProjectionMatrix(); this.ctl.enabled = !i; if (i) { const b = this.bonecos.get(i), r = b.d.r || 0; b.g.visible = false; this.cam.position.copy(b.g.position); this.cam.position.y += 1.62*(b.d.e||1); this.ctl.target.copy(this.cam.position).add(V(Math.sin(r)*4,0,Math.cos(r)*4)); } this.acorda(20);
  }
  frente() { const a = this.ctl.target, c = this.cam.position; return Math.atan2(a.x-c.x, a.z-c.z); }
  andarPP(dt) {
    const p = this.pp, b = this.bonecos.get(p.i); if (!b) return; b.g.visible = false; const q = this.rumo, v = this.andar, alvo = V(), g = this.frente(); if (q && (q.f || q.l)) { const h = Math.hypot(q.f,q.l), k = (this.corre ? 5.2 : 2.7)*Math.min(1,h)/h; alvo.set(Math.sin(g)*q.f-Math.cos(g)*q.l, 0, Math.cos(g)*q.f+Math.sin(g)*q.l).multiplyScalar(k); } v.lerp(alvo, 1-Math.exp(-dt*10)); if (v.lengthSq() < 1e-3) v.set(0,0,0); p.mover(v.x*dt, v.z*dt, g);
    const vel = v.length(), o = b.g.position; p.fase = (p.fase||0)+vel*dt*2.6; p.bal = (p.bal||0)+(Math.min(1,vel/2.5)-(p.bal||0))*(1-Math.exp(-dt*8)); const s = V(o.x, o.y+1.62*(b.d.e||1)+Math.sin(p.fase*2)*.028*p.bal*Math.min(1,this.viva), o.z), d = this.ctl.target.clone().sub(this.cam.position); this.cam.position.copy(s); this.ctl.target.copy(s).add(d); this.acorda();
  }

  /* ---------- caminho em volta das paredes ----------
     Desenha de cima só a fatia entre o joelho e o ombro do boneco, inclinada para as paredes aparecerem; o que pinta é obstáculo. */
  caminho(a, b, portas = new Set()) {
    if (Math.abs(a.y-b.y) > 1) return [b]; const N = 192, dist = Math.hypot(a.x-b.x,a.z-b.z), lado = Math.min(90, Math.max(18, dist*1.35+12)), cel = lado/N, cx = (a.x+b.x)/2, cz = (a.z+b.z)/2, y0 = Math.min(a.y,b.y); if (dist > lado) return [b]; const B = this.fatia(cx,cz,y0,lado,portas,.2);
    const cl = p => [Math.max(0,Math.min(N-1,Math.floor((p.x-cx)/cel+N/2))), Math.max(0,Math.min(N-1,Math.floor((cz-p.z)/cel+N/2)))], solto = ([x,y],m) => { for (let k = 0; k <= m; k++) for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) if (Math.max(Math.abs(i),Math.abs(j)) === k) { const X = x+i, Y = y+j; if (X >= 0 && Y >= 0 && X < N && Y < N && !B[Y*N+X]) return [X,Y]; } return null; }, S = solto(cl(a), Math.ceil(.9/cel)), E = solto(cl(b), Math.ceil(1.1/cel)); if (!S || !E) return null;
    const reta = (x,y,X,Y) => { const n = Math.max(Math.abs(X-x),Math.abs(Y-y))*2 || 1; for (let i = 0; i <= n; i++) if (B[Math.round(y+(Y-y)*i/n)*N+Math.round(x+(X-x)*i/n)]) return false; return true; }, mundo = (x,y) => ({ x:cx+(x+.5-N/2)*cel, y:y0, z:cz-(y+.5-N/2)*cel }), certo = cl(b)[0] === E[0] && cl(b)[1] === E[1];
    const fim = certo ? { x:b.x, y:b.y, z:b.z } : mundo(...E); if (reta(...S,...E)) return [fim];
    const cu = new Float32Array(N*N).fill(1e9), de = new Int32Array(N*N).fill(-1), H = [], h = (x,y) => Math.hypot(x-E[0],y-E[1]), poe = (f,i) => { H.push([f,i]); let k = H.length-1; while (k) { const p = k-1>>1; if (H[p][0] <= H[k][0]) break; [H[p],H[k]] = [H[k],H[p]]; k = p; } }, tira = () => { const t = H[0], u = H.pop(); if (H.length) { H[0] = u; let k = 0; for (;;) { let m = k*2+1; if (m >= H.length) break; if (m+1 < H.length && H[m+1][0] < H[m][0]) m++; if (H[k][0] <= H[m][0]) break; [H[m],H[k]] = [H[k],H[m]]; k = m; } } return t; }, s0 = S[1]*N+S[0], e0 = E[1]*N+E[0]; cu[s0] = 0; poe(h(...S), s0);
    while (H.length) { const [f,i] = tira(), x = i%N, y = i/N|0; if (i === e0) break; if (f > cu[i]+h(x,y)+1e-3) continue; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { if (!j && !k) continue; const X = x+k, Y = y+j; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const q = Y*N+X; if (B[q] || j && k && (B[y*N+X] || B[Y*N+x])) continue; const g = cu[i]+(j && k ? 1.4142 : 1); if (g < cu[q]-1e-6) { cu[q] = g; de[q] = i; poe(g+h(X,Y), q); } } }
    if (de[e0] < 0) return null; const P = []; for (let i = e0; i >= 0; i = de[i]) P.push([i%N, i/N|0]); P.reverse(); const O = []; let k = 0; while (k < P.length-1) { let m = P.length-1; while (m > k+1 && !reta(...P[k],...P[m])) m--; O.push(P[m]); k = m; } return [...O.slice(0,-1).map(q => mundo(...q)), fim];
  }
  trilha(L) { if (this.trilhaG) { this.s.remove(this.trilhaG); this.trilhaG.traverse(o => o.geometry?.dispose()); this.trilhaG = null; this.acorda(); } if (!L.length) return; const g = this.trilhaG = new T.Group(); this.matTr ||= new T.LineDashedMaterial({ color:0xffd27a, dashSize:.22, gapSize:.16, transparent:true, opacity:.85, depthTest:false }); for (const P of L) { const l = new T.Line(new T.BufferGeometry().setFromPoints(P.map(p => V(p.x,p.y+.06,p.z))), this.matTr); l.computeLineDistances(); l.renderOrder = 7; g.add(l); } this.s.add(g); this.acorda(); }

  /* ---------- marcas ---------- */
  contorno() {
    this.marcas.children.slice().forEach(m => { if (m.userData.sel) { this.marcas.remove(m); m.geometry.dispose(); } });
    for (const i of this.selec) { const p = this.pecas.get(i); if (!p) continue; const b = this.caixaTipo(p.t), g = new T.BoxGeometry(...b.getSize(V()).addScalar(.03).toArray()), c = b.getCenter(V()), e = new T.LineSegments(new T.EdgesGeometry(g), new T.LineBasicMaterial({ color: 0xffd27a, depthTest: false })); e.geometry.translate(c.x,c.y,c.z); e.applyMatrix4(this.matriz(p)); e.renderOrder = 8; e.userData.sel = 1; this.marcas.add(e); }
    for (const [i,b] of this.bonecos) if (b.an) b.an.material.color.set(this.selec.has(i) ? '#ffd27a' : b.d.c || '#8a3ff0'); this.acorda();
  }
  regua(a, b) { if (this.fita) { this.s.remove(this.fita); this.fita.geometry.dispose(); this.fita = null; this.acorda(); } if (!a) return; const g = new T.BufferGeometry().setFromPoints([a.clone().setY(a.y+.08), b.clone().setY(b.y+.08)]); this.fita = new T.Line(g, this.matR ||= new T.LineBasicMaterial({ color:0xffd27a, depthTest:false })); this.fita.renderOrder = 9; this.s.add(this.fita); this.acorda(); }
  ponto(x, y, z, cor = '#ffd27a') { const m = new T.Mesh(new T.RingGeometry(.42,.5,36).rotateX(-Math.PI/2), new T.MeshBasicMaterial({ color: cor, transparent: true, depthTest: false, side: T.DoubleSide })); m.position.set(x,y+.05,z); m.renderOrder = 8; m.userData.ate = performance.now()+2600; this.marcas.add(m); this.acorda(170); }
  mostrarFantasma(L) { this.fantasma.children.slice().forEach(m => { this.fantasma.remove(m); if (m.userData.cx) m.geometry.dispose(); }); this.matF ||= new T.MeshBasicMaterial({ color: 0xb68cff, transparent: true, opacity: .45, depthWrite: false });
    for (const p of L) { const G = this.geos(p.t); if (G) for (const q of G) { const m = new T.Mesh(q.geo, this.matF); m.matrixAutoUpdate = false; m.matrix.copy(this.matriz(p)); this.fantasma.add(m); } } this.acorda(); }
  irPara(alvo, pos, t = 700) { this.voo = { a0: this.ctl.target.clone(), p0: this.cam.position.clone(), a1: V(...alvo), p1: V(...pos), t0: performance.now(), t }; this.acorda(60); }
  foto(w = 320, h = 180) { if (this.redim) this.ajustar(); this.preparar(); this.domo.position.copy(this.cam.position); this.r.render(this.s, this.cam); const c = document.createElement('canvas'); c.width = w; c.height = h; const k = this.tela, e = Math.max(w/k.width, h/k.height); c.getContext('2d').drawImage(k, (w-k.width*e)/2, (h-k.height*e)/2, k.width*e, k.height*e); return c.toDataURL('image/jpeg', .7); }

  /* miniatura de uma peça para o painel */
  miniatura(t) {
    const G = this.geos(t); if (!G) return ''; const e = this.estudio ||= (() => { const s = new T.Scene(), r = new T.WebGLRenderTarget(132,108,{ samples: 4, colorSpace: T.SRGBColorSpace }), c = new T.PerspectiveCamera(28,132/108,.05,80), l = new T.DirectionalLight(0xfff2e0,3.2); l.position.set(3,6,5); s.add(new T.HemisphereLight(0xc4c8ff,0x5a4a40,2.6), l); const k = document.createElement('canvas'); k.width = 132; k.height = 108; return { s, r, c, k }; })(), cat = CATALOGO[t], g = new T.Group(), s = cat.s ? new T.Vector3(...cat.s.map((v,i) => i === 1 ? v : Math.min(v,2.2))) : V(1,1,1);
    const n = 1, C = new T.Color(cat.cor || '#ffffff'); for (const q of G) { const o = new T.BufferGeometry(); for (const a in q.geo.attributes) o.setAttribute(a, q.geo.attributes[a]); o.setIndex(q.geo.index); o.setAttribute('iCor', new T.InstancedBufferAttribute(new Float32Array([C.r,C.g,C.b]),3)); o.setAttribute('iTex', new T.InstancedBufferAttribute(new Float32Array([cat.ac ?? -1]),1)); const m = new T.InstancedMesh(o, q.mat, n); m.setMatrixAt(0, new T.Matrix4().makeScale(s.x,s.y,s.z)); m.frustumCulled = false; g.add(m); }
    const b = this.caixaTipo(t).clone(); b.min.multiply(s); b.max.multiply(s); const m = b.getCenter(V()), d = b.getSize(V()).length()*1.02; e.c.position.set(m.x+d*1.05, m.y+d*.95, m.z+d*1.5); e.c.lookAt(m); e.s.add(g); const k = this.u.uCorte.value, ex = this.r.toneMappingExposure; this.u.uCorte.value = TUDO; this.r.setRenderTarget(e.r); this.r.setClearColor(0,0); this.r.clear(); this.r.render(e.s, e.c); const B = new Uint8Array(132*108*4); this.r.readRenderTargetPixels(e.r,0,0,132,108,B); this.r.setRenderTarget(null); this.u.uCorte.value = k; this.r.toneMappingExposure = ex; e.s.remove(g);
    const x = e.k.getContext('2d'), I = x.createImageData(132,108); for (let y = 0; y < 108; y++) for (let i = 0; i < 132*4; i++) { const v = B[(107-y)*528+i]; I.data[y*528+i] = i%4 === 3 ? v : Math.min(255, Math.pow(v/255, 1/2.2)*255); } x.putImageData(I,0,0); g.children.forEach(q => q.dispose()); return e.k.toDataURL();
  }

  /* ---------- desenho ---------- */
  preparar() {
    if (this.sujos?.size) { const s = this.sujos; this.sujos = null; s.forEach(t => this.refazer(t)); this.mudou(); if (this.selec.size) this.contorno(); }
    const a = this.ctl.target; this.u.uAlvo.value.copy(a); if (this.focosVelhos) this.juntarFocos(); this.luzes();
    if (!this.solEm || Math.hypot(this.solEm.x-a.x, this.solEm.z-a.z) > 12 || this.r.shadowMap.needsUpdate) { this.solEm = a.clone(); this.sol.target.position.copy(a); this.sol.position.copy(a).addScaledVector(this.dir, 80); this.sol.target.updateMatrixWorld(); if (this.alta) this.r.shadowMap.needsUpdate = true; }
    const g = this.gotas; if (g.visible || this.u.uNeve.value + this.u.uMolha.value > .01) { g.material.uniforms.uC.value.set(a.x*.6+this.cam.position.x*.4, a.y, a.z*.6+this.cam.position.z*.4); if (this.velhoTeto || Math.hypot(this.camTeto.position.x-a.x, this.camTeto.position.z-a.z) > 10) this.verTeto(); }
  }
  passo(t) {
    const dt = Math.min(.1, (t-this.t0)/1000), chove = this.gotas.visible; if (!this.alta && dt < .0145) return; if (this.seg) { const k = 1-Math.exp(-dt*5); this.cam.position.lerp(this.seg.p, k); this.ctl.target.lerp(this.seg.a, k); this.acorda(); } this.virar(dt); this.ctl.update(); this.passear(dt); this.andarClima(dt);
    if (this.quadros <= 0 && this.viva <= 0 && !chove && !this.sujos?.size) { this.t0 = t; return; } this.t0 = t; this.quadros--; this.u.uT.value = (this.u.uT.value + dt) % 1000;
    if (this.voo) { const v = this.voo, k = Math.min(1,(performance.now()-v.t0)/v.t), e = k*k*(3-2*k); this.ctl.target.lerpVectors(v.a0,v.a1,e); this.cam.position.lerpVectors(v.p0,v.p1,e); this.acorda(); if (k === 1) this.voo = null; }
    if (this.redim) this.ajustar(); this.preparar(); const giro = Math.atan2(this.cam.position.x-this.ctl.target.x, this.cam.position.z-this.ctl.target.z);
    for (const b of this.bonecos.values()) { const p = b.g.position; if (p.distanceToSquared(b.alvo) > 1e-5) { const de = p.clone(), dd = p.distanceTo(b.alvo); if (b.rem && dd < 4) p.lerp(b.alvo, Math.min(1, b.rem*dt/dd)); else p.lerp(b.alvo, 1-Math.exp(-dt*16)); b.an2 = (b.an2||0)*.8+Math.hypot(p.x-de.x,p.z-de.z)/Math.max(dt,.004)*.2; this.acorda(); if (this.alta) this.r.shadowMap.needsUpdate = true; } const az = Math.atan2(this.cam.position.x-p.x, this.cam.position.z-p.z), dr = b.d.r || 0; if (b.bico) b.bico.rotation.y = dr; if (b.an2 > .02 && p.distanceToSquared(b.alvo) <= 1e-5) b.an2 *= .8; if (b.fig) { b.fy ??= b.fig.position.y; const pa = Math.min(1,(b.an2||0)/1.6); b.fase = (b.fase||0)+Math.min(4,b.an2||0)*dt*3.1; b.fig.position.y = b.fy+Math.abs(Math.sin(b.fase))*.075*pa; b.fig.rotation.z = Math.sin(b.fase)*.04*pa; if (pa > .02) this.acorda(); b.fig.rotation.y = giro; const vira = b.tras && Math.cos(az-dr) < 0, q = vira ? b.tras : b.frente; if (b.fig.material.map !== q) { b.fig.material.map = q; b.fig.scale.x = vira ? b.wt : 1; if (b.fig.customDepthMaterial) b.fig.customDepthMaterial.map = q; } } }
    const n = performance.now(); for (const m of this.marcas.children.slice()) if (m.userData.ate) { const k = (m.userData.ate-n)/2600; if (k <= 0) { this.marcas.remove(m); m.geometry.dispose(); m.material.dispose(); } else { m.material.opacity = k; m.scale.setScalar(1 + ((1-k)*4 % 1)*1.4); } }
    let q = 0; if (this.clarao) { const s = n-this.clarao; q = s < 90 ? 1 : s < 170 ? .15 : s < 260 ? .8 : Math.max(0, .5-(s-260)/900); if (s > 750) this.clarao = 0; else this.acorda(); } this.sol.intensity = this.solF + q*7; this.r.toneMappingExposure = (this.clarear ? 2.6 : 1.15 + .5*(this.dia||0)) + q*.5;
    this.pontos.forEach((p,i) => { if (p.userData.l?.pisca) { p.intensity = (p.userData.f ?? 0)*(Math.sin(n*.013+i)*Math.sin(n*.031) > .45 ? .15 : 1); this.acorda(); } });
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
  /* o ponto de apoio volta para o chão que está na frente, sem mudar a vista */
  ancorar() { if (this.pp) return; const c = this.cam.position, a = this.ctl.target, d = a.clone().sub(c).normalize(), n = d.y < -.06 ? (c.y-(this.nivel||0))/-d.y : 14; a.copy(c).addScaledVector(d, Math.max(2.5, Math.min(28, n > 0 ? n : 8))); }
  /* andar com o teclado: acelera e freia macio, igual em qualquer monitor */
  passear(dt) {
    if (this.pp) return this.andarPP(dt); const q = this.rumo, v = this.andar, c = this.cam, a = this.ctl.target, k = 1-Math.exp(-dt*7), alvo = V(); if (q && (q.f || q.l || q.s)) { const F = a.clone().sub(c.position).setY(0).normalize(), n = this.vel*(this.corre ? 2.8 : 1)*Math.max(3.5, c.position.distanceTo(a)*.62); alvo.set(F.x*q.f-F.z*q.l, q.s*.7, F.z*q.f+F.x*q.l).multiplyScalar(n); } v.lerp(alvo, k); if (v.lengthSq() < 1e-4) { v.set(0,0,0); return; } const m = v.clone().multiplyScalar(dt); a.add(m); c.position.add(m); this.acorda();
  }
  /* se o aparelho não acompanha, baixa a nitidez sozinho; se sobra, sobe */
  regular(ms) { if (ms > 95) return; this.media += (ms-this.media)*.08; if (++this.conta < 45) return; this.conta = 0; const meta = this.alta ? 23 : 27, a = this.pr; const piso = this.modo === 'alta' ? Math.min(.9, this.prMax) : .55; if (this.media > meta) { if (this.pr <= piso+.01 && this.alta && this.modo === 'auto' && this.media > 34) { if (++this.ruim > 3) { this.ruim = 0; this.pesado(); return; } } this.pr = Math.max(piso, this.pr-.15); this.sobe = performance.now()+25000; } else if (this.media < (this.alta ? 18 : 20) && this.pr < this.prMax && performance.now() > (this.sobe || 0)) this.pr = Math.min(this.prMax, this.pr+.05); if (this.pr !== a) this.medir(); }
}
class OffscreenCanvasOuNao { constructor(N) { const c = document.createElement('canvas'); c.width = c.height = N; this.x = c.getContext('2d', { willReadFrequently: true }); } }
