/* Catálogo de peças do editor. Cada peça é montada aqui com formas simples e texturas geradas no aparelho,
   por isso não pesa no download. As que têm "modelo" vêm do pacote pecas.bin. Medidas em metros, origem no chão. */
import * as T from 'three';

/* camadas de textura */
export const ACAB = ['Liso','Reboco','Madeira','Tijolo','Concreto','Azulejo','Metal','Tecido','Asfalto','Terra','Telha','Taco'];
const LI=0,RE=1,MA=2,TI=3,CO=4,AZ=5,ME=6,TE=7,AS=8,GR=9,TL=10,TA=11;

/* texturas sem emenda, em tons de cinza claros: a cor vem da peça */
export function pintarTexturas(N = 256) {
  const L = ACAB.length, d = new Uint8Array(N*N*4*L);
  const rnd = s => { let a = s*7919+13; return () => (a = Math.imul(a ^ a>>>15, 2246822519) + 0x6D2B79F5 | 0, ((a ^ a>>>13)>>>0)/4294967296); };
  const ruido = (sem, cel) => { const r = rnd(sem), g = Float32Array.from({length:cel*cel}, r); return (x,y) => { x*=cel; y*=cel; const i=Math.floor(x), j=Math.floor(y), s=t=>t*t*(3-2*t), a=s(x-i), b=s(y-j), G=(p,q)=>g[((q%cel+cel)%cel)*cel+((p%cel+cel)%cel)]; return (G(i,j)*(1-a)+G(i+1,j)*a)*(1-b)+(G(i,j+1)*(1-a)+G(i+1,j+1)*a)*b; }; };
  const a = ruido(1,4), b = ruido(2,9), c = ruido(3,24), f = ruido(4,96), fio = ruido(5,64), sorte = ruido(6,32);
  const G = (x,y) => a(x,y)*.45+b(x,y)*.3+c(x,y)*.17+f(x,y)*.08;
  const casa = (i,j,k) => { const s = Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453; return s-Math.floor(s); };
  const pinta = [
    (x,y) => .93+f(x,y)*.07,
    (x,y) => { const g=G(x,y), m=Math.max(0,.47-g)*2.4, r=Math.abs(b(x+.13,y+.4)-.5)<.012 && a(x,y)>.5 ? .22 : 0; return .98-m-r-f(x,y)*.12; },
    (x,y) => { const t=Math.floor(y*8), u=y*8-t, v=casa(t,0,1); return (u<.05||u>.97 ? .28 : .68+v*.22+(fio(x*.12+v,y*3)-.5)*.42)-Math.max(0,.4-G(x,y))*1.1; },
    (x,y) => { const l=Math.floor(y*24), o=l%2*.5, X=x*8+o, i=Math.floor(X)%8, u=X-Math.floor(X), v=y*24-l; return u<.05||v<.16 ? .42+f(x,y)*.2 : .62+casa(i,l,2)*.3+(f(x,y)-.5)*.3-Math.max(0,.45-G(x,y)); },
    (x,y) => .5+G(x,y)*.7-(f(x,y)>.8?.12:0),
    (x,y) => { const X=x*10,Y=y*10,u=X%1,v=Y%1; return u<.05||v<.05 ? .4 : .86+casa(Math.floor(X),Math.floor(Y),3)*.1-Math.max(0,.42-G(x,y))*1.3; },
    (x,y) => .8+(fio(x*.2,y*2)-.5)*.2-Math.max(0,.5-G(x,y))*1.3,
    (x,y) => .72+((Math.sin(x*402)*Math.sin(y*402))*.12)+(G(x,y)-.5)*.35,
    (x,y) => .5+(f(x,y)-.5)*.5+(sorte(x,y)>.93?.25:0)-Math.max(0,.44-G(x,y))*1.2,
    (x,y) => .35+G(x,y)*.6+(f(x,y)-.5)*.5,
    (x,y) => { const l=Math.floor(y*10), X=x*12+l%2*.5, u=X-Math.floor(X), v=y*10-l; return (.45+Math.sin(u*3.1416)*.4)*(v<.12?.45:1)*(.75+casa(Math.floor(X)%12,l,5)*.3); },
    (x,y) => { const X=Math.floor(x*4), Y=Math.floor(y*4), h=(X+Y)%2, u=h?x*4-X:y*4-Y, t=Math.floor(u*4), w=u*4-t; return (w<.05?.35:.66+casa(X*4+t,Y,6)*.24)+(fio(h?x*4:x*.3,h?y*.3:y*4)-.5)*.2; },
  ];
  for (let l=0;l<L;l++) for (let j=0;j<N;j++) for (let i=0;i<N;i++) { const k=(l*N*N+j*N+i)*4, v=Math.max(20,Math.min(255,pinta[l](i/N,j/N)*255)); d[k]=v; d[k+1]=v; d[k+2]=v; d[k+3]=255; }
  return { d, N, L };
}

/* montador de geometria */
class Molde {
  constructor() { this.p=[]; this.n=[]; this.c=[]; this.l=[]; this.i=[]; }
  por(g, lay, cor, o = {}) {
    const [x=0,y=0,z=0]=o.em||[], m=new T.Matrix4().compose(new T.Vector3(x,y,z), new T.Quaternion().setFromEuler(new T.Euler(...(o.g||[0,0,0]))), new T.Vector3(1,1,1));
    g.applyMatrix4(m); const P=g.attributes.position, N=g.attributes.normal, b=this.p.length/3, h=[(cor>>16&255),(cor>>8&255),cor&255];
    for (let q=0;q<P.count;q++) { this.p.push(P.getX(q),P.getY(q),P.getZ(q)); this.n.push(N.getX(q),N.getY(q),N.getZ(q)); this.c.push(...h, o.t?255:0); this.l.push(lay,(o.luz||0)*255); }
    const I=g.index ? g.index.array : [...Array(P.count).keys()]; for (const q of I) this.i.push(q+b); return this;
  }
  cx(w,h,d,x,y,z,lay,cor,o={}) { return this.por(new T.BoxGeometry(w,h,d), lay, cor, { ...o, em:[x,y+h/2,z] }); }
  cl(r,R,h,x,y,z,lay,cor,o={}) { return this.por(new T.CylinderGeometry(r,R,h,o.s||10,1,!!o.oco), lay, cor, { ...o, em:[x,y+h/2,z] }); }
  bo(r,x,y,z,lay,cor,o={}) { return this.por(o.bruto ? new T.IcosahedronGeometry(r,o.bruto-1) : new T.SphereGeometry(r,12,8), lay, cor, { ...o, em:[x,y,z] }); }
  fim() { const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(this.p,3)); g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3)); g.setAttribute('aCor',new T.BufferAttribute(new Uint8Array(this.c),4,true)); g.setAttribute('aLe',new T.BufferAttribute(new Uint8Array(this.l),2)); g.setIndex(this.i); return g; }
}
const M = f => () => { const m=new Molde(); f(m); return m.fim(); };
const pes = (m,w,d,h,e,lay,cor,o) => { for (const a of [-1,1]) for (const b of [-1,1]) m.cx(e,h,e,a*(w/2-e/2),0,b*(d/2-e/2),lay,cor,o); };
const T1={t:1};
const manchaChao = (m,R,cor,sem,y=.015) => { const g=new T.CircleGeometry(R,40); const P=g.attributes.position; for (let i=1;i<P.count;i++) { const a=(i-1)/40*6.2832, k=.62+.2*Math.sin(a*3+sem)+.14*Math.sin(a*7+sem*2)+.1*Math.sin(a*13+sem); P.setXY(i,Math.cos(a)*R*k,Math.sin(a)*R*k); } m.por(g,LI,cor,{g:[-Math.PI/2,0,0],em:[0,y,0]}); };
const arvore = (seca) => M(m => {
  const r=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(seca?77:4711), cor=0x4a3c30;
  const galho=(x,y,z,dx,dy,dz,L,R,n)=>{ const d=new T.Vector3(dx,dy,dz).normalize(), q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d), e=new T.Euler().setFromQuaternion(q), f=d.clone().multiplyScalar(L);
    m.por(new T.CylinderGeometry(R*.62,R,L,n>2?8:5,1,true),MA,cor,{g:[e.x,e.y,e.z],em:[x+f.x/2,y+f.y/2,z+f.z/2]}); x+=f.x;y+=f.y;z+=f.z;
    if (n>0) for (let i=0,k=n>2?4:3;i<k;i++) { const a=i/k*6.283+r()*1.4, ab=.55+r()*.5; galho(x,y,z,d.x+Math.cos(a)*ab,d.y*.8+.15+r()*.3,d.z+Math.sin(a)*ab,L*(.6+r()*.16),R*.58,n-1); }
    else if (!seca) m.bo(.55+r()*.35,x,y,z,GR,[0x34462a,0x2c3d25,0x3d4f2d][r()*3|0],{bruto:2,t:1}); };
  galho(0,0,0,.05,1,.03,seca?1.7:1.6,.2,3);
});

/* móveis que abrem: o corpo é oco e cada porta ou gaveta (mv) se mexe sozinha.
   piv: ponto da dobradiça, e: eixo do giro (0 deitado, 1 em pé, 2 de frente), ang: quanto gira, anda: quanto a gaveta sai */
const oco = (m,w,h,d,x,y,z,ac,cor,o={}) => { const e=o.e||.025; m.cx(w,h,.02,x,y,z-d/2+.01,ac,cor,T1); for (const s of [-1,1]) m.cx(e,h,d,x+s*(w/2-e/2),y,z,ac,cor,T1); m.cx(w-e*2,e,d-.02,x,y,z+.01,ac,cor,T1); if (!o.aberto) m.cx(w-e*2,e,d-.02,x,y+h-e,z+.01,ac,cor,T1); for (const q of o.p||[]) m.cx(w-e*2,.018,d-.05,x,q,z-.005,ac,o.cp||0xb8b8b8,T1); };
const folhaP = (f, piv, e, ang) => ({ f:M(f), piv, e, ang }), gav = (w,h,x,y,z,p,ac,cor,pux=.12,cp=0xb09a5a) => ({ f:M(m=>{ m.cx(w,h,.03,x,y,z,ac,cor,T1); m.cx(pux,.025,.03,x,y+h*.55,z+.027,ME,cp); m.cx(w-.05,.012,p,x,y+.02,z-p/2,MA,0x8d7356); for (const s of [-1,1]) m.cx(.012,h*.68,p,x+s*(w/2-.03),y+.02,z-p/2,MA,0x9a7f60); m.cx(w-.05,h*.68,.012,x,y+.02,z-p+.006,MA,0x9a7f60); }), anda:p*.76 });
/* luz: [cor, alcance em metros, força, altura] */
export const CATALOGO = {
  /* parte do mapa importado que o mestre soltou: porta que abre ou objeto que muda de lugar */
  solto:    { n:'Objeto do mapa', c:'_' , f:() => new T.BufferGeometry() },
  /* construção */
  parede:   { n:'Parede', c:'casa', f:M(m=>m.cx(1,1,.16,0,0,0,RE,0xffffff,T1)), cor:'#9d978c', ac:RE, estica:1, s:[2,2.8,1] },
  piso:     { n:'Piso', c:'casa', f:M(m=>m.cx(1,.08,1,0,-.06,0,TA,0xffffff,T1)), cor:'#7b5a42', ac:TA, estica:1, s:[3,1,3] },
  laje:     { n:'Laje / teto', c:'casa', f:M(m=>m.cx(1,.16,1,0,0,0,CO,0xffffff,T1)), cor:'#77736d', ac:CO, estica:1, s:[4,1,4], alto:2.8 },
  telhado:  { n:'Telhado', c:'casa', f:M(m=>{ const a=.42,l=.5/Math.cos(a); for (const s of [-1,1]) m.por(new T.BoxGeometry(1.06,.05,l+.06),TL,0xffffff,{t:1,g:[s*a,0,0],em:[0,Math.tan(a)*.25+.02,s*.25]}); const h=Math.tan(a)*.5, sh=new T.Shape([new T.Vector2(-.5,0),new T.Vector2(.5,0),new T.Vector2(0,h)]); for (const x of [-.48,.46]) m.por(new T.ExtrudeGeometry(sh,{depth:.02,bevelEnabled:false}),RE,0x8d867b,{g:[0,Math.PI/2,0],em:[x,0,0]}); }), cor:'#7a4334', ac:TL, estica:1, s:[4.4,3.4,4.4], alto:2.8 },
  porta:    { n:'Porta', c:'casa', abre:1, encaixa:1, larg:.96, topo:2.1, f:M(m=>{ m.cx(.9,2.04,.05,.45,0,0,MA,0xffffff,T1); for (const y of [.25,1.15]) m.cx(.62,.65,.07,.45,y,0,MA,0xd8d8d8,T1); m.bo(.035,.82,1.02,.06,ME,0xb09a5a); m.bo(.035,.82,1.02,-.06,ME,0xb09a5a); }), cor:'#5d3a28' },
  batente:  { n:'Batente', c:'', f:M(m=>{ for (const s of [-1,1]) m.cx(.05,2.1,.2,s*.475,0,0,MA,0xffffff,T1); m.cx(1,.05,.2,0,2.06,0,MA,0xffffff,T1); }), cor:'#4a2f22' },
  janela:   { n:'Janela', c:'casa', encaixa:1, larg:1.2, base:.95, topo:2.1, f:M(m=>{ for (const s of [-1,1]) m.cx(.06,1.15,.2,s*.57,.95,0,MA,0xffffff,T1); for (const y of [.95,2.05]) m.cx(1.2,.06,.22,0,y,0,MA,0xffffff,T1); m.cx(.04,1.1,.05,0,.98,0,MA,0xffffff,T1); m.cx(1.08,.04,.05,0,1.5,0,MA,0xffffff,T1); m.cx(1.08,1.05,.02,0,1,0,LI,0x1b2633); }), cor:'#5a5148' },
  escada:   { n:'Escada', c:'casa', f:M(m=>{ for (let i=0;i<14;i++) m.cx(1,2.8/14*(i+1),.26,0,0,1.82-i*.26,MA,0xffffff,T1); }), cor:'#6b4a35' },
  coluna:   { n:'Coluna', c:'casa', f:M(m=>m.cx(.3,2.8,.3,0,0,0,CO,0xffffff,T1)), cor:'#8a867e', ac:CO, estica:1 },
  grade:    { n:'Grade', c:'casa', f:M(m=>{ for (let i=0;i<=12;i++) m.cx(.025,1.7,.025,-1+i/6,.1,0,ME,0xffffff,T1); for (const y of [.18,1.55]) m.cx(2.04,.05,.05,0,y,0,ME,0xffffff,T1); }), cor:'#4b4a4d', ac:ME },
  /* móveis */
  mesa:     { n:'Mesa', c:'moveis', f:M(m=>{ m.cx(1.5,.05,.85,0,.72,0,MA,0xffffff,T1); m.cx(1.36,.08,.7,0,.64,0,MA,0xc8c8c8,T1); pes(m,1.4,.76,.66,.07,MA,0xd0d0d0,T1); }), cor:'#6d4a33' },
  cadeira:  { n:'Cadeira', c:'moveis', f:M(m=>{ m.cx(.42,.04,.42,0,.43,0,MA,0xffffff,T1); pes(m,.42,.42,.44,.04,MA,0xd0d0d0,T1); for (const s of [-1,1]) m.cx(.04,.5,.04,s*.19,.46,-.19,MA,0xd0d0d0,T1); for (const y of [.6,.74,.88]) m.cx(.38,.07,.02,0,y,-.19,MA,0xffffff,T1); }), cor:'#5f3f2c' },
  sofa:     { n:'Sofá', c:'moveis', f:M(m=>{ m.cx(1.9,.3,.85,0,.1,0,TE,0xffffff,T1); for (const s of [-1,1]) { m.cx(.2,.56,.85,s*.92,.08,0,TE,0xe0e0e0,T1); m.cx(.78,.16,.66,s*.4,.38,.06,TE,0xf2f2f2,T1); m.cx(.78,.42,.16,s*.4,.52,-.27,TE,0xeaeaea,{t:1,g:[-.12,0,0]}); } m.cx(1.9,.72,.2,0,.12,-.38,TE,0xdcdcdc,T1); }), cor:'#5b3b3a' },
  cama:     { n:'Cama', c:'moveis', f:M(m=>{ m.cx(1.4,.22,2,0,.12,0,MA,0x5d4130); m.cx(1.36,.2,1.94,0,.34,0,TE,0xcfc8ba); m.cx(1.42,.1,1.3,0,.47,.34,TE,0xffffff,T1); m.cx(1.44,.32,.04,0,.24,.99,TE,0xffffff,T1); for (const s of [-1,1]) m.cx(.56,.13,.36,s*.33,.53,-.74,TE,0xd9d3c6); m.cx(1.46,1,.07,0,0,-1.02,MA,0x553a2a); }), cor:'#6c4a4a' },
  guarda:   { n:'Guarda-roupa', c:'moveis', f:M(m=>{ oco(m,1.5,2.05,.55,0,.05,0,MA,0xffffff,{p:[1.72]}); m.cx(.025,1.66,.5,0,.07,0,MA,0xc8c8c8,T1); m.cx(1.45,.06,.02,0,.05,.264,MA,0xffffff,T1); m.cx(1.45,.07,.02,0,2.03,.264,MA,0xffffff,T1); for (const s of [-1,1]) m.cx(.68,.02,.02,s*.37,1.62,0,ME,0x8a8a8c); [[-.6,0x3a3f4a],[-.5,0x5a4a3c],[-.4,0x2e2b2f],[-.22,0x6b6255],[.2,0x4a2a2c],[.32,0x39402f]].forEach(([x,c],i)=>{ m.cx(.05,.78+i%3*.1,.34,x,.82-i%3*.1,0,TE,c); m.cx(.012,.05,.012,x,1.6,0,ME,0x8a8a8c); }); m.cx(.46,.12,.34,.36,.075,0,TE,0x6a6152); }), cor:'#5a3c2b', mv:[-1,1].map(s=>folhaP(m=>{ m.cx(.71,1.9,.03,s*.37,.13,.29,MA,0xdedede,T1); m.cx(.025,.2,.03,s*.06,1,.32,ME,0xb09a5a); },[s*.725,0,.275],1,s*1.85)) },
  estante:  { n:'Estante com livros', c:'moveis', f:M(m=>{ m.cx(1.1,1.95,.03,0,0,-.14,MA,0xb0b0b0,T1); for (const s of [-1,1]) m.cx(.04,1.95,.32,s*.55,0,0,MA,0xffffff,T1); for (let y=0;y<6;y++) m.cx(1.1,.035,.32,0,y*.38+.02,0,MA,0xffffff,T1); const K=[0x5a2224,0x2d3a30,0x3a3550,0x6b5434,0x2b2a2c,0x70624c]; for (let y=0;y<5;y++) for (let x=-.5,i=0;x<.46;i++) { const w=.03+((i*7+y*5)%5)*.009, h=.2+((i*3+y*11)%6)*.02; if ((i+y*3)%9) m.cx(w-.003,h,.2,x+w/2,y*.38+.055,-.01,LI,K[(i*5+y)%6]); x+=w; } }), cor:'#543826' },
  comoda:   { n:'Cômoda', c:'moveis', f:M(m=>oco(m,1,.85,.45,0,.05,0,MA,0xffffff,{p:[.35,.615]})), cor:'#62432e', mv:[0,1,2].map(i=>gav(.92,.24,0,.1+i*.265,.23,.38,MA,0xdcdcdc,.14)) },
  escrivan: { n:'Escrivaninha', c:'moveis', f:M(m=>{ m.cx(1.4,.05,.65,0,.74,0,MA,0xffffff,T1); oco(m,.38,.7,.58,-.48,.04,0,MA,0xe0e0e0,{p:[.28,.5]}); oco(m,.38,.7,.58,.48,.04,0,MA,0xe0e0e0,{p:[.38]}); m.cx(.3,.01,.21,-.15,.79,.05,LI,0xc9bd9f,{g:[0,.2,0]}); m.cx(.3,.01,.21,.12,.79,-.03,LI,0xb8ab8c,{g:[0,-.35,0]}); }), cor:'#55382a', mv:[0,1,2].map(i=>gav(.34,.2,-.48,.07+i*.22,.295,.48,MA,0xd4d4d4)).concat(folhaP(m=>{ m.cx(.34,.64,.025,.48,.07,.295,MA,0xd4d4d4,T1); m.cx(.02,.1,.03,.34,.38,.32,ME,0xb09a5a); },[.655,0,.285],1,1.85)) },
  tapete:   { n:'Tapete', c:'moveis', f:M(m=>{ m.cx(2.2,.012,1.5,0,.022,0,TE,0xffffff,T1); m.cx(1.9,.014,1.2,0,.023,0,TE,0xb0b0b0,T1); m.cx(1.7,.016,1,0,.024,0,TE,0xffffff,T1); }), cor:'#5e2a2c', estica:1 },
  quadro:   { n:'Quadro', c:'moveis', alto:1.4, f:M(m=>{ m.cx(.55,.7,.03,0,0,0,MA,0x4a3222); m.cx(.45,.6,.035,0,.05,.002,LI,0xffffff,T1); }), cor:'#3e4038' },
  tv:       { n:'TV de tubo', c:'moveis', f:M(m=>{ m.cx(.8,.45,.45,0,0,0,MA,0x4d3525); m.cx(.62,.5,.46,0,.46,0,LI,0x232226); m.cx(.44,.36,.02,-.05,.54,.23,LI,0x9fc2d8,{luz:.75}); m.cx(.06,.3,.02,.24,.57,.23,ME,0x77736d); }), luz:['#9fc7e8',4.5,1.6,.8] },
  /* cozinha e banheiro */
  geladeira:{ n:'Geladeira', c:'cozinha', f:M(m=>{ oco(m,.68,1.7,.65,0,.04,0,ME,0xffffff,{e:.04,p:[1.19]}); m.cx(.6,1.62,.01,0,.08,-.3,LI,0xd8dcdc); for (const y of [.42,.8]) m.cx(.6,.012,.5,0,y,-.02,LI,0xc4ccce); m.cx(.56,.16,.44,0,.09,-.02,LI,0xb4bcbe); for (const [x,y,h,c] of [[-.18,.812,.2,0x3c5a3a],[-.08,.812,.16,0x7a3a2a],[.14,.432,.12,0xc9c0a8],[-.1,.432,.09,0x8a6a3a]]) m.cl(.035,.04,h,x,y,.02,LI,c); m.cx(.3,.08,.2,0,1.21,0,LI,0xaebfc8); }), cor:'#b9b6a8', mv:[[.06,1.12,.75],[1.2,.5,1.3]].map(([y,h,p])=>folhaP(m=>{ m.cx(.66,h,.04,0,y,.345,ME,0xf2f2f2,T1); m.cx(.58,h-.08,.01,0,y+.04,.322,LI,0xd4d8d8); m.cx(.03,p<1?.28:.24,.04,-.27,p,.38,ME,0x8a8a8a); },[.33,0,.33],1,1.85)) },
  fogao:    { n:'Fogão', c:'cozinha', f:M(m=>{ oco(m,.6,.86,.6,0,.03,0,ME,0xffffff); m.cx(.56,.22,.02,0,.04,.29,ME,0xe8e8e8,T1); m.cx(.56,.2,.02,0,.68,.29,ME,0xe8e8e8,T1); for (const s of [-1,1]) m.cx(.055,.42,.02,s*.255,.26,.29,ME,0xe8e8e8,T1); m.cx(.5,.4,.01,0,.27,-.26,LI,0x1b1b1d); m.cx(.5,.012,.52,0,.27,0,LI,0x1b1b1d); m.cx(.5,.012,.5,0,.45,0,ME,0x77777a); for (const a of [-1,1]) for (const b of [-1,1]) m.cl(.09,.09,.02,a*.15,.89,b*.15,ME,0x222224); for (let i=0;i<5;i++) m.bo(.022,-.2+i*.1,.81,.31,LI,0x2a2a2a); m.cx(.6,.4,.02,0,.9,-.29,ME,0xe0e0e0,T1); }), cor:'#aaa79c', mv:[folhaP(m=>{ m.cx(.47,.42,.03,0,.26,.315,ME,0xf0f0f0,T1); m.cx(.36,.24,.01,0,.31,.332,LI,0x18181b); m.cx(.42,.025,.03,0,.62,.35,ME,0x9a9a9a); },[0,.26,.305],0,1.45)] },
  pia:      { n:'Pia', c:'cozinha', f:M(m=>{ oco(m,1.3,.82,.55,0,0,0,MA,0xffffff,{p:[.36]}); for (const x of [-.215,.215]) m.cx(.02,.78,.5,x,.02,0,MA,0xd0d0d0,T1); m.cx(1.25,.05,.02,0,.02,.264,MA,0xffffff,T1); m.cx(1.25,.06,.02,0,.75,.264,MA,0xffffff,T1); m.cx(1.36,.05,.6,0,.82,0,CO,0xa9a59b); m.cx(.5,.02,.36,.2,.865,.03,ME,0x55565a); m.cl(.015,.015,.26,.2,.86,-.2,ME,0xb5b5b5); m.cx(.025,.025,.18,.2,1.1,-.12,ME,0xb5b5b5); m.cl(.05,.06,.18,-.45,.03,0,LI,0x3a5a44); m.cx(.2,.14,.2,.42,.03,0,LI,0x6d5a3c); }), cor:'#6c5a47', mv:[[-.43,-1],[0,-1],[.43,1]].map(([x,s])=>folhaP(m=>{ m.cx(.4,.68,.022,x,.07,.286,MA,0xe0e0e0,T1); m.cx(.02,.09,.025,x-s*.16,.52,.306,ME,0xb5b5b5); },[x+s*.2,0,.276],1,s*1.85)) },
  vaso:     { n:'Vaso sanitário', c:'cozinha', f:M(m=>{ m.cl(.2,.14,.38,0,0,.08,LI,0xcfcabb,{s:16}); m.cl(.23,.21,.05,0,.38,.08,LI,0xdad5c6,{s:16}); m.cx(.42,.36,.18,0,.4,-.22,LI,0xd2cdbe); }) },
  box:      { n:'Banheira', c:'cozinha', f:M(m=>{ m.cx(1.6,.08,.75,0,.04,0,LI,0xbdb8aa); for (const s of [-1,1]) { m.cx(1.6,.5,.07,0,.06,s*.34,LI,0xcac5b7); m.cx(.07,.5,.75,s*.77,.06,0,LI,0xcac5b7); } m.cx(1.44,.02,.6,0,.33,0,LI,0xffffff,T1); }), cor:'#3b2024' },
  /* rua */
  poste:    { n:'Poste de luz', c:'rua', f:M(m=>{ m.cl(.09,.15,6.4,0,0,0,CO,0x8b877f); m.cx(1.5,.06,.06,.7,6.1,0,ME,0x5c5c60); m.cx(.5,.1,.2,1.35,6.02,0,ME,0x55565a); m.cx(.4,.03,.15,1.35,6,0,LI,0xffc98a,{luz:1}); }), luz:['#ffb163',13,5,5.8,1.35] },
  arvore:   { n:'Árvore', c:'rua', f:arvore(false), cor:'#8a9a78' },
  arvseca:  { n:'Árvore seca', c:'rua', f:arvore(true) },
  mato:     { n:'Mato', c:'rua', f:M(m=>{ for (let i=0;i<46;i++) { const a=i*2.4, r=Math.sqrt(i/46)*.75, h=.18+(i*37%17)/17*.4; m.por(new T.ConeGeometry(.022,h,3,1,true),GR,0xffffff,{t:1,g:[Math.sin(i)*.35,i,Math.cos(i*3)*.35],em:[Math.cos(a)*r,h/2,Math.sin(a)*r]}); } }), cor:'#6f8250' },
  muro:     { n:'Muro', c:'rua', f:M(m=>{ m.cx(1,1,.2,0,0,0,TI,0xffffff,T1); m.cx(1.02,.05,.28,0,1,0,CO,0xa09c94); }), cor:'#8d5946', ac:TI, estica:1, s:[3,2,1] },
  carro:    { n:'Carro', c:'rua', modelo:'carro' },
  moto:     { n:'Moto', c:'rua', modelo:'moto' },
  lixo:     { n:'Sacos de lixo', c:'rua', f:M(m=>{ m.bo(.3,0,.24,0,TE,0x1c1c20,{bruto:2}); m.bo(.24,.4,.2,.12,TE,0x222227,{bruto:2}); m.bo(.22,.12,.18,.38,TE,0x18181b,{bruto:2}); }) },
  cone:     { n:'Cone', c:'rua', f:M(m=>{ m.cx(.36,.03,.36,0,0,0,LI,0x2a2a2a); m.cl(.03,.14,.6,0,.03,0,LI,0xc2491c); m.cl(.075,.1,.12,0,.28,0,LI,0xd9d4c8); }) },
  fita:     { n:'Fita da polícia', c:'rua', f:M(m=>{ for (const s of [-1,1]) m.cl(.03,.03,1.1,s*1.5,0,0,ME,0x55565a); m.cx(3,.09,.01,0,.86,0,LI,0xd8ad1a); for (let i=0;i<10;i++) m.cx(.12,.09,.014,-1.35+i*.3,.86,0,LI,0x141414,{g:[0,0,.5]}); }) },
  /* bar e hospital */
  sinuca:   { n:'Mesa de sinuca', c:'lugares', modelo:'sinuca' },
  cadplast: { n:'Cadeira de plástico', c:'lugares', modelo:'cadeira_plast' },
  mesaplast:{ n:'Mesa de plástico', c:'lugares', f:M(m=>{ m.cx(.8,.04,.8,0,.7,0,LI,0xffffff,T1); m.cx(.7,.06,.7,0,.65,0,LI,0xe0e0e0,T1); pes(m,.74,.74,.68,.06,LI,0xe6e6e6,T1); }), cor:'#a32a24' },
  balcao:   { n:'Balcão', c:'lugares', f:M(m=>{ m.cx(1,1,.55,0,0,0,MA,0xffffff,T1); m.cx(1,.06,.72,0,1,.04,MA,0x9a9a9a,T1); m.cx(1,.05,.04,0,.18,.33,ME,0xa08a50); }), cor:'#5b3a27', estica:1, s:[2.4,1,1] },
  freezer:  { n:'Geladeira de bar', c:'lugares', modelo:'geladeira', luz:['#cfe6ff',4,1.5,1.4], mv:[{ /* a porta de vidro sai do próprio modelo */ corta:(x,y,z) => z < -.345 && y > .325 && y < 1.795, piv:[-.39,0,-.35], e:1, ang:1.85 }] },
  maca:     { n:'Maca', c:'lugares', modelo:'maca' },
  espera:   { n:'Cadeiras de espera', c:'lugares', modelo:'cadeiras_espera' },
  arquivo:  { n:'Arquivo de aço', c:'lugares', f:M(m=>oco(m,.48,1.32,.6,0,.02,0,ME,0xffffff,{p:[.36,.675,.99]})), cor:'#66706a', mv:[0,1,2,3].map(i=>({ ...gav(.43,.28,0,.07+i*.315,.305,.54,ME,0xe4e4e4,.12,0x2c2c2e), f:M(m=>{ m.cx(.43,.28,.03,0,.07+i*.315,.305,ME,0xe4e4e4,T1); m.cx(.12,.03,.03,0,.17+i*.315,.33,ME,0x2c2c2e); m.cx(.16,.05,.006,0,.25+i*.315,.323,LI,0xd8cfb2); m.cx(.39,.012,.54,0,.085+i*.315,.03,ME,0x6a706c); for (const s of [-1,1]) m.cx(.01,.16,.54,s*.19,.085+i*.315,.03,ME,0x767c78); m.cx(.39,.16,.01,0,.085+i*.315,-.235,ME,0x767c78); for (let k=0;k<9;k++) m.cx(.34,.19+(k*5+i)%3*.012,.012,0,.1+i*.315,.24-k*.05,LI,[0xc2a878,0xb79c69,0xcbb78c][(k+i)%3]); }) })) },
  caixa:    { n:'Caixote', c:'lugares', f:M(m=>{ oco(m,.7,.56,.7,0,0,0,MA,0xffffff,{aberto:1}); m.cx(.65,.555,.02,0,0,.34,MA,0xffffff,T1); m.cx(.64,.16,.64,0,.025,0,GR,0x8a7648); for (const s of [-1,1]) for (const y of [0,.46]) { m.cx(.74,.08,.03,0,y,s*.355,MA,0xc0c0c0,T1); m.cx(.03,.08,.74,s*.355,y,0,MA,0xc0c0c0,T1); } }), cor:'#7b5b3e', mv:[folhaP(m=>{ for (let i=0;i<4;i++) m.cx(.74,.03,.18,0,.56,-.28+i*.187,MA,0xf0f0f0,T1); for (const s of [-1,1]) m.cx(.07,.02,.72,s*.27,.588,0,MA,0xc0c0c0,T1); },[0,.56,-.37],0,-1.9)] },
  barril:   { n:'Barril', c:'lugares', f:M(m=>{ m.cl(.29,.29,.88,0,0,0,ME,0xffffff,{t:1,s:16}); for (const y of [.02,.3,.58,.84]) m.cl(.305,.305,.03,0,y,0,ME,0xc0c0c0,{t:1,s:16}); }), cor:'#5a3a30' },
  /* terror */
  altar:    { n:'Altar', c:'terror', f:M(m=>{ m.cx(1.7,.12,.95,0,0,0,CO,0x6d6a66); m.cx(1.3,.75,.65,0,.12,0,CO,0x5d5a57); m.cx(1.6,.12,.85,0,.87,0,CO,0x76726d); manchaChao(m,.36,0x4a0508,1,.995); m.cx(.05,.42,.05,0,1,-.25,ME,0x8a7440); m.cx(.24,.05,.05,0,1.24,-.25,ME,0x8a7440); }) },
  ritual:   { n:'Círculo de ritual', c:'terror', f:M(m=>{ for (const [r,w] of [[1.6,.05],[1.42,.025],[.62,.03]]) m.por(new T.RingGeometry(r-w,r,56),LI,0xffffff,{t:1,luz:.9,g:[-Math.PI/2,0,0],em:[0,.02,0]}); for (let i=0;i<5;i++) { const a=i*4*Math.PI/5+Math.PI/2, b=(i+1)*4*Math.PI/5+Math.PI/2, x=(Math.cos(a)+Math.cos(b))*.71, z=-(Math.sin(a)+Math.sin(b))*.71, L=Math.hypot(Math.cos(a)-Math.cos(b),Math.sin(a)-Math.sin(b))*1.42; m.cx(L,.006,.035,x,.018,z,LI,0xffffff,{t:1,luz:.9,g:[0,Math.atan2(Math.sin(a)-Math.sin(b),Math.cos(a)-Math.cos(b)),0]}); } }), cor:'#c0182a', luz:['#ff2a35',5,2.2,.5] },
  sangue:   { n:'Poça de sangue', c:'terror', f:M(m=>{ manchaChao(m,.8,0x3a0407,2); for (let i=0;i<7;i++) m.por(new T.CircleGeometry(.04+i%3*.03,10),LI,0x45060a,{g:[-Math.PI/2,0,0],em:[Math.cos(i*2.1)*(.75+i*.07),.014,Math.sin(i*2.1)*(.75+i*.06)]}); }) },
  tumulo:   { n:'Túmulo', c:'terror', f:M(m=>{ m.cx(.95,.28,2,0,0,0,CO,0x6f6c67); m.cx(1.05,.08,2.1,0,.28,0,CO,0x807c76); m.cx(.75,.9,.12,0,.3,-.95,CO,0x77736e); m.cx(.08,.55,.08,0,1.2,-.95,CO,0x77736e); m.cx(.36,.08,.08,0,1.48,-.95,CO,0x77736e); }) },
  caixao:   { n:'Caixão', c:'terror', f:M(m=>{ oco(m,.7,.42,1.95,0,.1,0,MA,0xffffff,{aberto:1,e:.035}); m.cx(.64,.39,.03,0,.1,.955,MA,0xffffff,T1); m.cx(.6,.05,1.86,0,.13,0,TE,0x5a1a20); for (const s of [-1,1]) m.cx(.02,.34,1.86,s*.3,.15,0,TE,0x6a2026); m.cx(.44,.09,.3,0,.17,-.74,TE,0x7a2a30); }), cor:'#3b241a', mv:[folhaP(m=>{ m.cx(.76,.07,2.02,0,.52,0,MA,0xd0d0d0,T1); m.cx(.05,.02,.7,0,.59,-.3,ME,0xa08a50); m.cx(.35,.02,.05,0,.59,-.42,ME,0xa08a50); },[-.38,.52,0],2,1.9)] },
  correntes:{ n:'Correntes', c:'terror', alto:1.2, f:M(m=>{ for (const x of [-.3,.3]) for (let i=0;i<11;i++) m.por(new T.TorusGeometry(.045,.012,5,8),ME,0x6a5f58,{g:[0,i%2*Math.PI/2,0],em:[x,1.5-i*.075,0]}); for (const x of [-.3,.3]) m.por(new T.TorusGeometry(.08,.018,6,12),ME,0x5a4d45,{em:[x,.62,0]}); }) },
  /* som preso num lugar: quem chega perto escuta. Só o mestre vê a peça, com o editor aberto */
  som:      { n:'Som no lugar', c:'luzes', f:M(m=>{ m.cl(.16,.2,.06,0,0,0,LI,0x1b1424); m.cx(.34,.46,.2,0,.12,0,LI,0x2c2140); m.por(new T.CylinderGeometry(.12,.12,.04,18),LI,0xb68cff,{g:[Math.PI/2,0,0],em:[0,.31,.11],luz:.5}); m.por(new T.CylinderGeometry(.05,.05,.05,14),LI,0x1b1424,{g:[Math.PI/2,0,0],em:[0,.31,.12]}); for (const r of [.5,.62]) m.por(new T.TorusGeometry(r,.012,5,40),LI,0xb68cff,{g:[Math.PI/2,0,0],em:[0,.03,0],luz:.6}); }) },
  /* luzes */
  lampada:  { n:'Lâmpada pendurada', c:'luzes', alto:2.1, f:M(m=>{ m.cl(.008,.008,.6,0,.12,0,LI,0x151515); m.cl(.03,.03,.07,0,.08,0,LI,0x222222); m.bo(.055,0,.04,0,LI,0xffffff,{t:1,luz:1}); }), cor:'#ffd9a0', luz:['#ffc27d',8,3,0] },
  abajur:   { n:'Abajur', c:'luzes', f:M(m=>{ m.cl(.1,.12,.03,0,0,0,MA,0x4a3222); m.cl(.015,.015,.35,0,.03,0,ME,0x8a7440); m.cl(.1,.17,.22,0,.34,0,TE,0xffffff,{t:1,luz:.7,oco:1,s:16}); }), cor:'#ffd9a0', luz:['#ffb870',6,2.2,.5] },
  vela:     { n:'Velas', c:'luzes', f:M(m=>{ for (const [x,z,h] of [[0,0,.2],[.1,.05,.13],[-.07,.09,.09]]) { m.cl(.025,.03,h,x,0,z,LI,0xd9ccb0); m.por(new T.ConeGeometry(.013,.05,6),LI,0xffc566,{luz:.94,em:[x,h+.03,z]}); } }), luz:['#ff9a44',4.5,1.7,.35] },
  fogueira: { n:'Fogueira', c:'luzes', f:M(m=>{ for (let i=0;i<9;i++) m.bo(.11,Math.cos(i*.7)*.45,.06,Math.sin(i*.7)*.45,CO,0x5a5753,{bruto:1}); for (let i=0;i<5;i++) m.por(new T.CylinderGeometry(.05,.05,.7,6),MA,0x3a281c,{g:[1.1,i*1.256,0],em:[Math.sin(i*1.256)*.13,.16,Math.cos(i*1.256)*.13]}); for (let i=0;i<6;i++) m.por(new T.ConeGeometry(.09,.36+i%3*.12,6),LI,[0xff7a1e,0xffb03a,0xff5a14][i%3],{luz:.94,em:[Math.cos(i)*.1,.32,Math.sin(i*2)*.1]}); }), luz:['#ff7a2a',9,4.5,.8] },
  alarme:   { n:'Luz vermelha', c:'luzes', alto:2.4, f:M(m=>{ m.cx(.2,.05,.14,0,0,0,ME,0x55565a); m.cl(.05,.06,.1,0,.05,0,LI,0xff2a2a,{luz:1}); }), luz:['#ff1a1a',8,3.2,0] },
  neon:     { n:'Luminária fria', c:'luzes', alto:2.6, f:M(m=>{ m.cx(1.2,.07,.14,0,.02,0,ME,0xb0b0ac); m.cl(.02,.02,1.1,0,-.55,0,LI,0xdff2ff,{luz:1,g:[0,0,Math.PI/2]}); }), luz:['#cfe8ff',8,2.8,-.1] },
};
export const GRUPOS = [['casa','Construção'],['moveis','Móveis'],['cozinha','Cozinha e banheiro'],['rua','Rua'],['lugares','Bar, hospital, base'],['terror','Terror'],['luzes','Luzes e som']];
