/* Motor 3D do mapa: junta tudo em poucos blocos de desenho para rodar em celular e PC fraco. */
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CATALOGO, pintarTexturas } from './pecas.js?v=1';

const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z), TUDO = 1e6;
/* hora: céu, luz do céu, força, sol ou lua, força, densidade da névoa */
const HORAS = [[0,0x0d111f,0x5a689c,2.3,0xa4b6ea,1.9,.011],[5,0x171a2c,0x5e699a,2.2,0x9cace0,1.8,.011],[6.5,0x8a6a62,0x9a8790,1.7,0xffb27e,1.7,.009],[9,0xa9b6bd,0xaab8c4,1.7,0xffeacb,2.3,.005],[13,0xb4c2ca,0xb9c6d0,1.9,0xfff4e0,2.6,.004],[16.5,0xb3a48f,0xb0a596,1.6,0xffd9a0,2.3,.005],[18.2,0x7a4a42,0x80656e,1.7,0xff8a4c,1.6,.008],[19.5,0x1a1628,0x5f5f90,2.1,0xa0a8dc,1.7,.01],[24,0x0d111f,0x5a689c,2.3,0xa4b6ea,1.9,.011]];

export class Cena {
  constructor(tela, { alta = false, aviso = () => {} } = {}) {
    this.tela = tela; this.alta = alta; this.aviso = aviso;
    const r = this.r = new T.WebGLRenderer({ canvas: tela, antialias: alta, powerPreference: 'high-performance' });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
    r.shadowMap.enabled = alta; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    this.prMax = Math.min(devicePixelRatio || 1, alta ? 1.75 : 1.25); this.pr = Math.min(this.prMax, alta ? 1.5 : 1);
    this.s = new T.Scene(); this.s.background = new T.Color(); this.s.fog = new T.FogExp2(0, .01);
    this.cam = new T.PerspectiveCamera(48, 1, .15, 900); this.cam.position.set(12,14,16);
    const c = this.ctl = new OrbitControls(this.cam, tela); c.enableDamping = true; c.dampingFactor = .12; c.maxPolarAngle = 1.53; c.minDistance = 1.5; c.maxDistance = 160; c.zoomToCursor = true; c.screenSpacePanning = false;
    c.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.ROTATE, RIGHT: T.MOUSE.PAN }; c.addEventListener('change', () => this.acorda());
    this.u = { uCorte: { value: TUDO }, uAlvo: { value: V() }, uT: { value: 0 } };
    this.hemi = new T.HemisphereLight(0xffffff, 0x2a2420, 1); this.sol = new T.DirectionalLight(0xffffff, 1); this.s.add(this.hemi, this.sol, this.sol.target);
    if (alta) { this.sol.castShadow = true; const q = this.sol.shadow; q.mapSize.set(2048,2048); Object.assign(q.camera, { left:-42, right:42, top:42, bottom:-42, near:1, far:170 }); q.bias = -.0006; q.normalBias = .05; }
    this.nLuz = alta ? 8 : 4; this.pontos = Array.from({ length: this.nLuz }, () => { const l = new T.PointLight(0xffffff, 0, 8, 1.6); this.s.add(l); return l; });
    this.focos = []; this.luzesBase = []; this.tipos = {}; this.pecas = new Map(); this.bonecos = new Map(); this.imgs = {}; this.blocos = []; this.pacotes = {}; this.eMestre = false; this.selec = new Set();
    const px = pintarTexturas(alta ? 256 : 128); this.arrP = this.vetor(px.d, px.N, px.L); this.matP = this.material(true, 0, this.arrP);
    this.chao = new T.Mesh(new T.PlaneGeometry(400,400).rotateX(-Math.PI/2), this.matP); this.chao.position.y = -.1; this.chao.receiveShadow = true; this.vestirChao(); this.s.add(this.chao);
    this.malha = new T.GridHelper(80, 80, 0x8a3ff0, 0x4a3a66); this.malha.material.transparent = true; this.malha.material.opacity = .35; this.malha.visible = false; this.s.add(this.malha);
    this.marcas = new T.Group(); this.s.add(this.marcas); this.fantasma = new T.Group(); this.s.add(this.fantasma);
    this.lancador = new T.Raycaster(); this.chuva(); this.clima({ hora: 21, chuva: 0, nevoa: .3 });
    this.quadros = 5; this.t0 = performance.now(); this.media = 16; this.conta = 0;
    this.medir(); addEventListener('resize', () => this.medir()); new ResizeObserver(() => this.medir()).observe(tela.parentElement);
    this.vivo = true; const volta = t => { if (!this.vivo) return; requestAnimationFrame(volta); if (!document.hidden) this.passo(t); }; requestAnimationFrame(volta);
  }
  acorda(n = 3) { this.quadros = Math.max(this.quadros, n); }
  medir() { const p = this.tela.parentElement, w = p.clientWidth || 1, h = p.clientHeight || 1; this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false); this.cam.aspect = w/h; this.cam.updateProjectionMatrix(); this.acorda(); }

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
varying vec4 vC; varying vec2 vU; varying float vE; flat varying float vL; varying vec3 vW;`)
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
vW = (modelMatrix * w4).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray tArr; uniform float uCorte; uniform vec3 uAlvo;
varying vec4 vC; varying vec2 vU; varying float vE; flat varying float vL; varying vec3 vW;`)
      .replace('#include <map_fragment>', `if (vW.y > uCorte && distance(vW.xz, uAlvo.xz) < 70.) discard;
vec4 tx = texture(tArr, vec3(vU, floor(vL + .5))); ${g === 1 ? 'if (tx.a < .45) discard;' : ''}
diffuseColor.rgb = tx.rgb * vC.rgb; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, .74); ${g === 2 ? 'diffuseColor.a = tx.a * vC.a;' : ''}`)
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
    const N = Math.min(cab.tam, this.alta ? 512 : 256), n = cab.tex.length + 1, d = new Uint8Array(N*N*4*n); d.fill(255, 0, N*N*4);
    const c = new OffscreenCanvasOuNao(N), pos = []; for (const t of cab.tex) { pos.push([o,t]); o += t; }
    for (let i = 0; i < pos.length; i++) { const bm = await createImageBitmap(new Blob([b.subarray(pos[i][0], pos[i][0]+pos[i][1])], { type: 'image/webp' })); c.x.clearRect(0,0,N,N); c.x.drawImage(bm,0,0,N,N); bm.close(); d.set(c.x.getImageData(0,0,N,N).data, (i+1)*N*N*4); if (i%12 === 0) { prog(.85 + i/pos.length*.15); await new Promise(k => setTimeout(k)); } }
    const arr = this.vetor(d, N, n), mats = [0,1,2].map(g => this.material(false, g, arr)), B = geo.buffer;
    const blocos = cab.b.map(q => {
      const g = new T.BufferGeometry(), p = new Uint16Array(B, q.p[0], q.v*3), P3 = new Float32Array(q.v*3), uv = new Uint16Array(B, q.uv[0], q.v*2), U = new Float32Array(q.v*2);
      for (let i = 0; i < p.length; i++) { const k = i%3; P3[i] = q.mi[k] + p[i]/65535*(q.ma[k]-q.mi[k]); } for (let i = 0; i < uv.length; i++) U[i] = q.um + uv[i]/65535*q.us;
      g.setAttribute('position', new T.BufferAttribute(P3,3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(B, q.nr[0], q.v*4),4,true)); g.setAttribute('aUv', new T.BufferAttribute(U,2)); g.setAttribute('aCor', new T.BufferAttribute(new Uint8Array(B, q.c[0], q.v*4),4,true)); g.setAttribute('aLe', new T.BufferAttribute(new Uint8Array(B, q.l[0], q.v*2),2));
      g.setIndex(new T.BufferAttribute(q.w === 2 ? new Uint16Array(B, q.ix[0], q.i) : new Uint32Array(B, q.ix[0], q.i),1)); g.computeBoundingSphere(); return { n: q.n, g: q.g, geo: g };
    });
    prog(1); return { blocos, mats, arr, luzes: cab.luzes };
  }
  async base(b, prog) {
    if (this.baseId === (b?.id || '')) return; this.baseId = b?.id || '';
    for (const m of this.blocos) { this.s.remove(m); m.geometry.dispose(); } this.blocos = []; this.luzesBase = []; this.pacBase?.arr.dispose(); this.pacBase?.mats.forEach(m => m.dispose()); this.pacBase = null; this.chao.visible = !b; this.mudou();
    if (!b) return; const id = b.id, p = await this.pacote(b.arq, prog); if (this.baseId !== id) { p.arr.dispose(); return; }
    this.pacBase = p; for (const q of p.blocos) { const m = new T.Mesh(q.geo, p.mats[q.g]); m.castShadow = q.g !== 2 && q.n !== 'fundo'; m.receiveShadow = true; m.userData.base = 1; m.userData.longe = q.n === 'fundo'; m.renderOrder = q.g === 2 ? 2 : 0; m.matrixAutoUpdate = false; this.s.add(m); this.blocos.push(m); }
    /* junta luzes coladas e iguala a força */
    for (const l of p.luzes) if (!this.luzesBase.some(k => Math.hypot(k.x-l[0], k.y-l[1], k.z-l[2]) < 1.6)) this.luzesBase.push({ x:l[0], y:l[1], z:l[2], cor: new T.Color(l[3],l[4],l[5]), al: l[1] > 4 ? 13 : 7.5, f: l[1] > 4 ? 5 : 2.4 });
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
  mudou() { this.r.shadowMap.needsUpdate = true; this.velhoTeto = true; this.acorda(4); this.focosVelhos = true; }
  juntarFocos() {
    this.focosVelhos = false; this.focos = [...this.luzesBase]; const v = V();
    for (const p of this.pecas.values()) { const l = CATALOGO[p.t]?.luz; if (!l || p.ap) continue; v.set(l[4]||0, l[3], 0).applyMatrix4(this.matriz(p)); this.focos.push({ x:v.x, y:v.y, z:v.z, cor: new T.Color(l[0]), al: l[1], f: l[2], pisca: p.pi }); }
  }
  luzes() {
    const a = this.ctl.target, b = V().lerpVectors(a, this.cam.position, .15), L = [...this.focos]; for (const t of this.bonecos.values()) if (t.d.l && t.g.visible) L.push({ x:t.g.position.x, y:t.g.position.y+1.5, z:t.g.position.z, cor: new T.Color('#ffe3b0'), al: 9, f: 3.6, d: -6 });
    for (const l of L) l.q = Math.hypot(l.x-b.x, (l.y-b.y)*1.5, l.z-b.z) + (l.d||0) + (l.y > this.u.uCorte.value + 1.5 ? 12 : 0); L.sort((x,y) => x.q-y.q);
    this.pontos.forEach((p,i) => { const l = L[i]; if (!l || l.q > 60) { p.intensity = 0; p.userData.l = null; return; } p.position.set(l.x,l.y,l.z); p.color.copy(l.cor); p.distance = l.al; p.userData.l = l; p.intensity = l.f*3.2; });
  }

  /* ---------- bonecos: PNG em pé, de corpo inteiro ou busto ---------- */
  boneco(d) {
    let b = this.bonecos.get(d.i); const img = g => this.imgs[g] || (g?.startsWith?.('p/') ? g : ''), src = img(d.g), verso = img(d.v);
    if (!b) { const g = new T.Group(); b = { g, d: {}, alvo: V(d.x,d.y,d.z) }; g.position.copy(b.alvo); g.userData.b = d.i; this.bonecos.set(d.i,b); this.s.add(g); }
    const chave = [d.g, src.length, d.v, verso.length, d.c, d.n, d.e, d.b, d.o && this.eMestre].join('|'); if (b.chave !== chave) { b.chave = chave; this.vestir(b, d, src, verso); }
    b.d = { ...d }; b.alvo.set(d.x,d.y,d.z); b.g.visible = d.y < this.u.uCorte.value; this.acorda(30);
  }
  vestir(b, d, src, verso) {
    const g = b.g; g.children.slice().forEach(m => { g.remove(m); m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); });
    const e = d.e || 1, cor = new T.Color(d.c || '#8a3ff0'), pe = new T.Mesh(new T.CylinderGeometry(.36*e,.4*e,.07*e,28), new T.MeshLambertMaterial({ color: 0x17131c })), an = new T.Mesh(new T.TorusGeometry(.37*e,.028*e,6,32).rotateX(Math.PI/2), new T.MeshBasicMaterial({ color: cor })); pe.position.y = .035*e; an.position.y = .07*e; g.add(pe, an); b.an = an; const bico = new T.Mesh(new T.ConeGeometry(.09*e,.2*e,3).rotateX(Math.PI/2).translate(0,.06*e,.5*e), an.material); b.bico = bico; g.add(bico); b.frente?.dispose(); b.tras?.dispose(); b.frente = b.tras = null;
    const opac = d.o ? .45 : 1;
    if (d.b) { const c = new T.Mesh(new T.CylinderGeometry(.13*e,.26*e,.72*e,16), new T.MeshLambertMaterial({ color: 0x241d2b })); c.position.y = .43*e; g.add(c); }
    b.fig = null; if (src) new T.TextureLoader().load(src, t => { if (b.chave.split('|')[0] !== String(d.g) || !this.bonecos.has(d.i)) { t.dispose(); return; } t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const h = (d.b ? 1.05 : 1.8)*e, w = h*t.image.width/t.image.height, m = new T.Mesh(new T.PlaneGeometry(w,h), new T.MeshBasicMaterial({ map: t, side: T.DoubleSide, alphaTest: d.o ? 0 : .35, transparent: true, opacity: opac, fog: false })); m.position.y = h/2 + (d.b ? .72*e : .07*e); b.fig = m; b.frente = t; g.add(m); this.corBonecos(); if (verso) new T.TextureLoader().load(verso, q => { if (b.fig !== m) { q.dispose(); return; } q.colorSpace = T.SRGBColorSpace; q.anisotropy = 4; b.tras = q; b.wt = m.geometry.parameters.height*q.image.width/q.image.height/w; this.acorda(); }); this.acorda(); }, undefined, () => {});
    else { const c = new T.Mesh(new T.CapsuleGeometry(.2*e,.9*e,4,12), new T.MeshLambertMaterial({ color: cor.clone().multiplyScalar(.6), transparent: !!d.o, opacity: opac })), k = new T.Mesh(new T.SphereGeometry(.17*e,14,10), new T.MeshLambertMaterial({ color: cor, transparent: !!d.o, opacity: opac })); c.position.y = .72*e; k.position.y = 1.55*e; g.add(c,k); }
    if (d.n) { const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = '700 34px "Alegreya Sans",sans-serif'; c.width = Math.ceil(x.measureText(d.n).width)+28; c.height = 48; x.font = '700 34px "Alegreya Sans",sans-serif'; x.fillStyle = '#0a0610cc'; x.beginPath(); x.roundRect(0,0,c.width,48,14); x.fill(); x.fillStyle = '#f5f1fb'; x.textBaseline = 'middle'; x.fillText(d.n,14,25); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, sizeAttenuation: false })); s.scale.set(c.width/48*.032,.032,1); s.position.y = 2.12*e; s.renderOrder = 9; s.raycast = () => {}; g.add(s); b.nome = s; }
  }
  tirarBoneco(i) { const b = this.bonecos.get(i); if (b) { this.s.remove(b.g); this.bonecos.delete(i); this.acorda(); } }
  corBonecos() { const k = .72 + .28*(this.dia||0); for (const b of this.bonecos.values()) b.fig?.material.color.setScalar(k); }

  /* ---------- clima ---------- */
  clima(c) {
    this.cl = c; const h = ((c.hora%24)+24)%24, i = HORAS.findIndex(x => x[0] > h) - 1, A = HORAS[i], B = HORAS[i+1], k = (h-A[0])/(B[0]-A[0]), mix = n => new T.Color(A[n]).lerp(new T.Color(B[n]),k), num = n => A[n]+(B[n]-A[n])*k, cinza = Math.min(1, c.chuva*.75);
    const ceu = mix(1), dia = Math.max(0, Math.min(1, h < 12 ? (h-5.2)/2 : (19.3-h)/2)); this.dia = dia; ceu.lerp(new T.Color(0x3c434b).lerp(new T.Color(0x0b0e15), 1-dia), cinza); this.s.background.copy(ceu); this.s.fog.color.copy(ceu); this.s.fog.density = num(6)*(.35 + c.nevoa*3.4) + c.chuva*.004;
    this.hemi.color.copy(mix(2)); this.hemi.intensity = num(3)*(1-cinza*.2); this.sol.color.copy(mix(4)); this.sol.intensity = this.solF = num(5)*(1-cinza*.7);
    const a = ((h > 6 && h < 18.5 ? (h-6)/12.5 : ((h+5.5)%24)/11.5))*Math.PI; this.dir = V(Math.cos(a)*.9, Math.max(.45, Math.sin(a)*1.1), .45).normalize(); this.claro = num(3); this.corBonecos();
    this.gotas.visible = c.chuva > 0; this.gotas.geometry.instanceCount = Math.floor(this.nGota*Math.min(1,c.chuva)); this.gotas.material.uniforms.uCor.value.copy(ceu).lerp(new T.Color(0xaebcd6), .4); this.mudou();
  }
  chuva() {
    const n = this.nGota = this.alta ? 9000 : 2600, g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1,0,0, 1,0,0, 1,1,0, -1,1,0],3)); g.setIndex([0,1,2,0,2,3]); const a = new Float32Array(n*4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('aG', new T.InstancedBufferAttribute(a,4));
    this.teto = new T.WebGLRenderTarget(512,512,{ depthTexture: new T.DepthTexture(512,512), minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.camTeto = new T.OrthographicCamera(-32,32,32,-32,0,60); this.camTeto.up.set(0,0,-1);
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: this.u.uT, uC: { value: V() }, uTeto: { value: this.teto.depthTexture }, uCT: { value: V() }, uCor: { value: new T.Color(.6,.65,.75) } },
      vertexShader: `attribute vec4 aG; uniform float uT; uniform vec3 uC, uCT; uniform sampler2D uTeto; varying float vA;
void main(){ const float S=36.; vec2 q=(mod(aG.xy-uC.xz/S,1.)-.5)*S+uC.xz; float v=15.+aG.w*6., H=20.; float y=uC.y-3.+mod(aG.z*H-uT*v,H);
vec2 t=vec2((q.x-uCT.x)/64.+.5,.5-(q.y-uCT.z)/64.); float topo=uCT.y-texture2D(uTeto,t).r*60.; vec3 p=vec3(q.x+y*.06,y,q.y); vec3 lado=normalize(cross(vec3(0.,1.,0.),cameraPosition-p)); p+=lado*position.x*.007+vec3(.04,.62,0.)*position.y;
vA=(y<topo-.05?0.:1.)*(1.-position.y*.7)*smoothstep(18.,8.,distance(q,uC.xz)); if(vA<=0.){gl_Position=vec4(2.,2.,2.,1.);return;} gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'uniform vec3 uCor; varying float vA; void main(){ gl_FragColor=vec4(uCor,vA*.42); }' });
    this.gotas = new T.Mesh(g,m); this.gotas.frustumCulled = false; this.gotas.renderOrder = 5; this.gotas.visible = false; this.s.add(this.gotas);
  }
  verTeto() { /* olha de cima para saber onde tem telhado: ali não chove */
    this.velhoTeto = false; const a = this.ctl.target, c = this.camTeto; c.position.set(a.x, 45, a.z); c.lookAt(a.x,0,a.z); c.updateMatrixWorld(); this.gotas.material.uniforms.uCT.value.copy(c.position); const k = this.u.uCorte.value, f = this.gotas.visible, fg = this.s.background; this.u.uCorte.value = TUDO; this.gotas.visible = this.marcas.visible = this.fantasma.visible = false; const bs = [...this.bonecos.values()].filter(b => b.g.visible); bs.forEach(b => b.g.visible = false);
    const s = this.r.shadowMap.needsUpdate; this.r.shadowMap.needsUpdate = false; this.r.setRenderTarget(this.teto); this.r.clear(); this.r.render(this.s, c); this.r.setRenderTarget(null); this.r.shadowMap.needsUpdate = s; this.u.uCorte.value = k; this.gotas.visible = f; this.marcas.visible = this.fantasma.visible = true; bs.forEach(b => b.g.visible = true); this.s.background = fg;
  }
  raio() { this.clarao = performance.now(); this.acorda(60); }

  /* ---------- corte dos andares ---------- */
  corte(y) { this.u.uCorte.value = y ?? TUDO; for (const b of this.bonecos.values()) b.g.visible = b.d.y < this.u.uCorte.value; this.velhoTeto = true; this.acorda(); }

  /* ---------- toque e clique ---------- */
  mirar(x, y) { const q = this.tela.getBoundingClientRect(); this.lancador.setFromCamera(new T.Vector2((x-q.left)/q.width*2-1, 1-(y-q.top)/q.height*2), this.cam); return this.lancador; }
  valem(h) { const c = this.u.uCorte.value, a = this.u.uAlvo.value; return !(h.point.y > c && Math.hypot(h.point.x-a.x, h.point.z-a.z) < 70); }
  acha(x, y, { bonecos = true, pecas = true, base = true, plano = 0, meu = null } = {}) {
    const L = this.mirar(x,y); let m = null; const eu = meu && this.bonecos.get(meu); if (eu?.g.visible) { const h = L.intersectObject(eu.g, true)[0]; if (h) return { d: h.distance, ponto: h.point, q: 'boneco', id: meu }; } const olha = (h,f) => { for (const q of h) if (this.valem(q)) { if (!m || q.distance < m.d) m = { d: q.distance, ponto: q.point, normal: q.face?.normal, ...f(q) }; break; } };
    if (bonecos) olha(L.intersectObjects([...this.bonecos.values()].filter(b => b.g.visible).map(b => b.g), true), q => { let g = q.object; while (!g.userData.b) g = g.parent; return { q: 'boneco', id: g.userData.b }; });
    if (pecas) for (const t in this.tipos) for (const k of this.tipos[t].ms) if (k.visible && k.count) olha(L.intersectObject(k,false), q => ({ q: 'peca', id: this.tipos[t].L[q.instanceId]?.i }));
    if (base && this.blocos.length) olha(L.intersectObjects(this.blocos.filter(b => !b.userData.longe), false), () => ({ q: 'base' }));
    if (!m) { const p = L.ray.intersectPlane(new T.Plane(V(0,1,0), -plano), V()); if (p && p.distanceTo(this.cam.position) < 400) m = { d: 0, ponto: p, q: 'chao' }; } return m;
  }
  noPlano(x, y, alt) { return this.mirar(x,y).ray.intersectPlane(new T.Plane(V(0,1,0), -alt), V()); }
  chaoEm(x, z, y) { const L = this.lancador; L.set(V(x, Math.min(y+1.1, this.u.uCorte.value), z), V(0,-1,0)); L.far = 30; let m = this.blocos.length ? -1e9 : 0; const O = [...this.blocos.filter(b => !b.userData.longe)]; for (const t in this.tipos) if (['piso','laje','escada','tapete','caixa','altar'].includes(t)) O.push(...this.tipos[t].ms.filter(k => k.count)); for (const h of L.intersectObjects(O,false)) { m = Math.max(m, h.point.y); break; } L.far = Infinity; return m < -1e8 ? y : m; }

  /* ---------- marcas ---------- */
  contorno() {
    this.marcas.children.slice().forEach(m => { if (m.userData.sel) { this.marcas.remove(m); m.geometry.dispose(); } });
    for (const i of this.selec) { const p = this.pecas.get(i); if (!p) continue; const b = this.caixaTipo(p.t), g = new T.BoxGeometry(...b.getSize(V()).addScalar(.03).toArray()), c = b.getCenter(V()), e = new T.LineSegments(new T.EdgesGeometry(g), new T.LineBasicMaterial({ color: 0xffd27a, depthTest: false })); e.geometry.translate(c.x,c.y,c.z); e.applyMatrix4(this.matriz(p)); e.renderOrder = 8; e.userData.sel = 1; this.marcas.add(e); }
    for (const [i,b] of this.bonecos) if (b.an) b.an.material.color.set(this.selec.has(i) ? '#ffd27a' : b.d.c || '#8a3ff0'); this.acorda();
  }
  ponto(x, y, z, cor = '#ffd27a') { const m = new T.Mesh(new T.RingGeometry(.42,.5,36).rotateX(-Math.PI/2), new T.MeshBasicMaterial({ color: cor, transparent: true, depthTest: false, side: T.DoubleSide })); m.position.set(x,y+.05,z); m.renderOrder = 8; m.userData.ate = performance.now()+2600; this.marcas.add(m); this.acorda(170); }
  mostrarFantasma(L) { this.fantasma.children.slice().forEach(m => { this.fantasma.remove(m); if (m.userData.cx) m.geometry.dispose(); }); this.matF ||= new T.MeshBasicMaterial({ color: 0xb68cff, transparent: true, opacity: .45, depthWrite: false });
    for (const p of L) { const G = this.geos(p.t); if (G) for (const q of G) { const m = new T.Mesh(q.geo, this.matF); m.matrixAutoUpdate = false; m.matrix.copy(this.matriz(p)); this.fantasma.add(m); } } this.acorda(); }
  irPara(alvo, pos, t = 700) { this.voo = { a0: this.ctl.target.clone(), p0: this.cam.position.clone(), a1: V(...alvo), p1: V(...pos), t0: performance.now(), t }; this.acorda(60); }
  foto(w = 320, h = 180) { this.preparar(); this.r.render(this.s, this.cam); const c = document.createElement('canvas'); c.width = w; c.height = h; const k = this.tela, e = Math.max(w/k.width, h/k.height); c.getContext('2d').drawImage(k, (w-k.width*e)/2, (h-k.height*e)/2, k.width*e, k.height*e); return c.toDataURL('image/jpeg', .7); }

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
    const g = this.gotas; if (g.visible) { g.material.uniforms.uC.value.set(a.x*.6+this.cam.position.x*.4, a.y, a.z*.6+this.cam.position.z*.4); if (this.velhoTeto || Math.hypot(this.camTeto.position.x-a.x, this.camTeto.position.z-a.z) > 10) this.verTeto(); }
  }
  passo(t) {
    const dt = Math.min(.1, (t-this.t0)/1000), chove = this.gotas.visible; if ((!this.alta || this.lento) && dt < .024) return; this.ctl.update();
    if (this.quadros <= 0 && !chove && !this.sujos?.size) { this.t0 = t; return; } this.t0 = t; this.quadros--; this.u.uT.value = (this.u.uT.value + dt) % 1000;
    if (this.voo) { const v = this.voo, k = Math.min(1,(performance.now()-v.t0)/v.t), e = k*k*(3-2*k); this.ctl.target.lerpVectors(v.a0,v.a1,e); this.cam.position.lerpVectors(v.p0,v.p1,e); this.acorda(); if (k === 1) this.voo = null; }
    this.preparar(); const giro = Math.atan2(this.cam.position.x-this.ctl.target.x, this.cam.position.z-this.ctl.target.z);
    for (const b of this.bonecos.values()) { const p = b.g.position; if (p.distanceToSquared(b.alvo) > 1e-5) { p.lerp(b.alvo, 1-Math.exp(-dt*12)); this.acorda(); } const az = Math.atan2(this.cam.position.x-p.x, this.cam.position.z-p.z), dr = b.d.r || 0; if (b.bico) b.bico.rotation.y = dr; if (b.fig) { b.fig.rotation.y = giro; const vira = b.tras && Math.cos(az-dr) < 0, q = vira ? b.tras : b.frente; if (b.fig.material.map !== q) { b.fig.material.map = q; b.fig.scale.x = vira ? b.wt : 1; } } }
    const n = performance.now(); for (const m of this.marcas.children.slice()) if (m.userData.ate) { const k = (m.userData.ate-n)/2600; if (k <= 0) { this.marcas.remove(m); m.geometry.dispose(); m.material.dispose(); } else { m.material.opacity = k; m.scale.setScalar(1 + ((1-k)*4 % 1)*1.4); } }
    let q = 0; if (this.clarao) { const s = n-this.clarao; q = s < 90 ? 1 : s < 170 ? .15 : s < 260 ? .8 : Math.max(0, .5-(s-260)/900); if (s > 750) this.clarao = 0; else this.acorda(); } this.sol.intensity = this.solF + q*7; this.r.toneMappingExposure = (this.clarear ? 2.6 : 1.15 + .5*(this.dia||0)) + q*.5;
    this.pontos.forEach((p,i) => { if (p.userData.l?.pisca) { p.intensity = p.userData.l.f*3.2*(Math.sin(n*.013+i)*Math.sin(n*.031) > .45 ? .15 : 1); this.acorda(); } });
    this.r.render(this.s, this.cam); this.regular(dt*1000);
  }
  /* se o aparelho não acompanha, baixa a nitidez sozinho; se sobra, sobe */
  regular(ms) { if (ms > 95) return; this.media += (ms-this.media)*.08; if (++this.conta < 45) return; this.conta = 0; const meta = this.alta ? 24 : 40, a = this.pr; if (this.media > meta) this.pr = Math.max(.55, this.pr-.15); else if (this.media < (this.alta ? 18 : 36) && this.pr < this.prMax) this.pr = Math.min(this.prMax, this.pr+.05); if (this.pr !== a) this.medir(); }
}
class OffscreenCanvasOuNao { constructor(N) { const c = document.createElement('canvas'); c.width = c.height = N; this.x = c.getContext('2d', { willReadFrequently: true }); } }
