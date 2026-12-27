/* Mapas que já vêm prontos. O mestre abre uma cópia e muda à vontade. */
export const BASES = { bairro: { id:'bairro', nome:'Bairro de Taboão', arq:'mapa/bairro.bin?v=1', mb: 6.8 } };
export const ELENCO = [['Brian','brian','#c9952b'],['Trevor','trevor','#8a5a2b'],['Maki','maki','#efe3cc'],['Emma','emma','#b3161f'],['Manuel','manuel','#5c6470'],['Ângela','angela','#6d35b5'],['Mike','mike2','#a5482a']];
let n = 0; const id = () => 'z' + (n++).toString(36);
const P = (t,x,z,r=0,o={}) => ({ i:id(), t, x, y:o.y||0, z, r:r*Math.PI/180, ...o });
const bonecos = (x,z) => ELENCO.map(([nm,a,c],k) => ({ i:id(), n:nm, g:`p/${a}.webp`, b:1, c, x:x+(k%4)*1.1, y:0, z:z+Math.floor(k/4)*1.1, j:1, e: nm==='Mike'?.7:1 }));
const parede = (x1,z1,x2,z2,o={}) => { const L=Math.hypot(x2-x1,z2-z1); return P('parede',(x1+x2)/2,(z1+z2)/2,-Math.atan2(z2-z1,x2-x1)*180/Math.PI,{ s:[L,2.8,1], ...o }); };
/* parede com vãos: [tipo, posição] */
const comVao = (x1,z1,x2,z2,vaos,o={}) => { const L=Math.hypot(x2-x1,z2-z1), ux=(x2-x1)/L, uz=(z2-z1)/L, g=-Math.atan2(uz,ux)*180/Math.PI, R=[]; let a=0; const at=(d)=>[x1+ux*d,z1+uz*d];
  for (const [t,d,q={}] of vaos) { const w=t==='porta'?1:1.2; if (d-w/2>a) R.push(parede(...at(a),...at(d-w/2),o)); const [cx,cz]=at(d); R.push(P('parede',cx,cz,g,{ s:[w,.7,1], ...o, y:2.1 })); if (t==='janela') { R.push(P('parede',cx,cz,g,{ s:[w,.95,1], ...o })); R.push(P('janela',cx,cz,g)); } else { R.push(P('batente',cx,cz,g)); const [hx,hz]=at(d-.45); R.push(P('porta',hx,hz,g,q)); } a=d+w/2; }
  if (a<L) R.push(parede(...at(a),x2,z2,o)); return R; };
function casa() {
  const c1='#8f9a88', c2='#a39a8a', f={ c:c2 }, L=[];
  L.push(P('piso',0,0,0,{ s:[10,1,8] }), P('piso',3,-2,0,{ s:[3.9,1,3.9], a:5, c:'#a9a79c', y:.015 }));
  L.push(...comVao(-5,4,5,4,[['janela',2.5],['porta',5],['janela',7.8]],f), ...comVao(5,4,5,-4,[['janela',2],['janela',6]],f), ...comVao(5,-4,-5,-4,[['janela',2],['janela',7.5]],f), ...comVao(-5,-4,-5,4,[['janela',4]],f));
  L.push(...comVao(1,-4,1,4,[['porta',2],['porta',6]],{ c:c1 }), ...comVao(1,0,5,0,[],{ c:c1 }));
  L.push(P('laje',0,0,0,{ s:[10.2,1,8.2], y:2.8 }), P('telhado',0,0,0,{ s:[10.8,4,9], y:2.96, c:'#5e362c' }));
  L.push(P('tapete',-2.2,1.6), P('sofa',-2.2,3.3,180), P('tv',-2.2,-.1,0,{ y:.85 }), P('comoda',-2.2,-.15), P('estante',-4.7,1.4,90), P('mesa',-2.6,-2.4), P('cadeira',-2.9,-1.7,180), P('cadeira',-2.2,-3.1), P('cadeira',-1.6,-2.4,-90), P('quadro',.89,1.2,-90,{ y:1.4 }), P('lampada',-2,.4,0,{ y:2.08, pi:1 }));
  L.push(P('cama',3.4,2.6,180), P('guarda',1.5,.45,0,{ x:2.1 }), P('abajur',4.55,3.6,0,{ y:.85 }), P('comoda',4.5,3.6,0,{ s:[.55,1,.8] }), P('sangue',2.1,2.2,30), P('ritual',2.6,-2,0,{ s:[.85,1,.85] }), P('vela',4,-3.4), P('vela',1.5,-3.5), P('correntes',4.85,-2,-90,{ y:1.1 }), P('altar',3,-3.45,0,{ s:[.7,1,.7] }));
  L.push(P('piso',0,8.2,0,{ s:[26,1,3], a:8, c:'#6b6a70', y:-.03 }), P('piso',0,5.9,0,{ s:[26,1,1.6], a:4, c:'#8f8b83' }));
  L.push(P('muro',-7.9,5,0,{ s:[4.2,1.8,1] }), P('muro',7.9,5,0,{ s:[4.2,1.8,1] }), P('grade',-4.7,5), P('grade',-2.6,5), P('grade',4.7,5), P('grade',2.6,5), P('muro',-10,-1,90,{ s:[12,1.8,1] }), P('muro',10,-1,90,{ s:[12,1.8,1] }), P('muro',0,-7,0,{ s:[20,1.8,1] }));
  L.push(P('poste',-6.4,6,-90), P('poste',7,6,-90), P('arvseca',-7.6,1.5), P('arvore',7.8,-4.4), P('tumulo',-7.5,-4.6,15), P('tumulo',-5.6,-5.2,-6), P('lixo',5.6,6), P('carro',-4,8.4,90), P('fita',1.2,5.2,0,{ o:1 }), P('caixa',7.2,1.6,12), P('barril',8.4,1.8));
  for (const [x,z] of [[-8.6,3.4],[-6.4,-1.4],[-8.8,-2.4],[6.4,-6],[8.9,.2],[6.2,3.4],[-3,-5.6],[2,-6]]) L.push(P('mato',x,z,x*40));
  return { nome:'Casa abandonada', base:'', clima:{ hora:21, chuva:.6, nevoa:.35 }, pecas:L, bonecos:bonecos(-1.6,6), cam:[[0,.8,1.5],[7,11,17]] };
}
function bairro() { const L = [["cadplast",44.25,0,-7.55,0],["cadplast",40.46,0,-7.06,0],["cadplast",40.44,0,-11.47,0],["maca",104.8,0,-51,0],["maca",104.8,0,-46.5,0],["maca",104.8,0,-42,0],["maca",104.8,0,-27.5,0],["maca",104.8,0,-24,0],["maca",104.8,0,-20.5,0],["espera",109.2,0,-36,0],["espera",109.2,0,-32.4,0]]; return { nome:'Bairro de Taboão', base:'bairro', clima:{ hora:21, chuva:.7, nevoa:.25 }, pecas:L.map(([t,x,y,z,r]) => P(t,x,z,r,{ y })), bonecos:bonecos(-3,-3), cam:[[0,1,4],[4,15,-16]] }; }
export const PRONTOS = { casa, bairro, vazio: () => ({ nome:'Mapa novo', base:'', clima:{ hora:15, chuva:0, nevoa:.1 }, pecas:[], bonecos:[], cam:[[0,0,0],[9,11,13]] }) };
