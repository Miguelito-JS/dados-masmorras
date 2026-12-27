/* Onde dá para pisar: o mapa vira colunas finas com os trechos sólidos de cada altura.
   Com isso o boneco reconhece degrau, escada, meio-fio, andar de cima, parede e beirada. */
const C = .1, L = 32, LADO = C*L, SOBE = .45, DESCE = 1, ALTO = 1.3, PORBASE = 1 << 16;
const VIZ = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) VIZ.push([i,j,Math.hypot(i,j)]);

const ANEL = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) ANEL.push([i,j]); ANEL.sort((a,b) => Math.hypot(...a)-Math.hypot(...b));

export class Chao {
  /* fonte.base(): [{ pos, idx }] do mapa importado; fonte.pecas(): [{ pos, idx, m, cx:[x0,z0,x1,z1] }]; fonte.portas(): portas fechadas; fonte.plano: tem chão liso em 0 */
  constructor(fonte) { this.f = fonte; this.azul = new Map(); this.trechos = null; }
  limpar(base) { this.azul.clear(); if (base) this.trechos = null; }

  /* algo mudou só nesta área */
  limparArea(x0, z0, x1, z1) { for (let i = Math.floor((x0-.3)/LADO); i <= Math.floor((x1+.3)/LADO); i++) for (let j = Math.floor((z0-.3)/LADO); j <= Math.floor((z1+.3)/LADO); j++) this.azul.delete(i*PORBASE+j); }
  /* triângulos do mapa perto de uma caixa: [bloco, triângulo, ...] sem repetir */
  perto3(x0, z0, x1, z1) { if (!this.trechos) this.separar(); const S = this.trechos.B.map(() => new Set()); for (let i = Math.floor(x0/LADO); i <= Math.floor(x1/LADO); i++) for (let j = Math.floor(z0/LADO); j <= Math.floor(z1/LADO); j++) { const l = this.trechos.q.get(i*PORBASE+j) || []; for (let k = 0; k < l.length; k += 2) S[l[k]].add(l[k+1]); } return S; }
  /* separa os triângulos do mapa por quadra, uma vez só */
  separar() {
    const B = this.f.base(), T = this.trechos = { B, q: new Map() };
    B.forEach((b,k) => { const { pos:P, idx:X } = b; for (let t = 0; t < X.length; t += 3) { const a = X[t]*3, c = X[t+1]*3, d = X[t+2]*3, x0 = Math.floor(Math.min(P[a],P[c],P[d])/LADO), x1 = Math.floor(Math.max(P[a],P[c],P[d])/LADO), z0 = Math.floor(Math.min(P[a+2],P[c+2],P[d+2])/LADO), z1 = Math.floor(Math.max(P[a+2],P[c+2],P[d+2])/LADO);
      if ((x1-x0+1)*(z1-z0+1) > 160000) continue; for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const n = i*PORBASE+j; let l = T.q.get(n); if (!l) T.q.set(n, l = []); l.push(k, t); } } });
  }
  quadra(i, j) {
    const n = i*PORBASE+j; let q = this.azul.get(n); if (q) return q; if (!this.trechos) this.separar();
    const col = new Array(L*L), X0 = i*LADO, Z0 = j*LADO, poe = (c,a,b) => { const s = col[c]; if (!s) { col[c] = [a,b]; return; } let k = 0; while (k < s.length && s[k+1] < a-.08) k += 2; let f = k; while (f < s.length && s[f] <= b+.08) { a = Math.min(a,s[f]); b = Math.max(b,s[f+1]); f += 2; } s.splice(k, f-k, a, b); };
    /* corta o triângulo em cada casa e anota a menor e a maior altura */
    const corta = (P, e, v, menor) => { const R = []; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k+1)%P.length], a = menor ? v-p[e] : p[e]-v, b = menor ? v-q[e] : q[e]-v; if (a >= 0) R.push(p); if (a > 0 && b < 0 || a < 0 && b > 0) { const t = a/(a-b); R.push([p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t, p[2]+(q[2]-p[2])*t]); } } return R; };
    const tri = (ax,ay,az,bx,by,bz,cx,cy,cz) => {
      const x0 = Math.max(0, Math.floor((Math.min(ax,bx,cx)-X0)/C)), x1 = Math.min(L-1, Math.floor((Math.max(ax,bx,cx)-X0)/C)), z0 = Math.max(0, Math.floor((Math.min(az,bz,cz)-Z0)/C)), z1 = Math.min(L-1, Math.floor((Math.max(az,bz,cz)-Z0)/C)); if (x1 < x0 || z1 < z0) return;
      const lo = Math.min(ay,by,cy), hi = Math.max(ay,by,cy); if (x0 === x1 && z0 === z1) return poe(z0*L+x0, lo, hi);
      for (let z = z0; z <= z1; z++) { let F = corta(corta([[ax,ay,az],[bx,by,bz],[cx,cy,cz]], 2, Z0+z*C, false), 2, Z0+(z+1)*C, true); if (!F.length) continue; let m = 1e9, M = -1e9; for (const p of F) { m = Math.min(m,p[0]); M = Math.max(M,p[0]); } const a = Math.max(x0, Math.floor((m-X0)/C)), b = Math.min(x1, Math.floor((M-X0)/C));
        for (let x = a; x <= b; x++) { const G = a === b ? F : corta(corta(F, 0, X0+x*C, false), 0, X0+(x+1)*C, true); if (!G.length) continue; let l = 1e9, h = -1e9; for (const p of G) { l = Math.min(l,p[1]); h = Math.max(h,p[1]); } poe(z*L+x, l, h); } }
    };
    if (this.f.plano()) for (let c = 0; c < L*L; c++) col[c] = [-.1,0];
    const l = this.trechos.q.get(n) || []; for (let k = 0; k < l.length; k += 2) { const { pos:P, idx:X } = this.trechos.B[l[k]], t = l[k+1], a = X[t]*3, b = X[t+1]*3, c = X[t+2]*3; if (a !== b) tri(P[a],P[a+1],P[a+2],P[b],P[b+1],P[b+2],P[c],P[c+1],P[c+2]); }
    for (const { pos:P, idx:X, m:M, cx } of this.f.pecas()) { if (cx[0] > X0+LADO || cx[2] < X0 || cx[1] > Z0+LADO || cx[3] < Z0) continue; const V = new Float32Array(P.length); for (let k = 0; k < P.length; k += 3) { const x = P[k], y = P[k+1], z = P[k+2]; V[k] = M[0]*x+M[4]*y+M[8]*z+M[12]; V[k+1] = M[1]*x+M[5]*y+M[9]*z+M[13]; V[k+2] = M[2]*x+M[6]*y+M[10]*z+M[14]; } for (let t = 0; t < X.length; t += 3) { const a = X[t]*3, b = X[t+1]*3, c = X[t+2]*3; tri(V[a],V[a+1],V[a+2],V[b],V[b+1],V[b+2],V[c],V[c+1],V[c+2]); } }
    /* fresta de um palmo entre dois pisos não derruba ninguém: tapa */
    const novos = []; for (let z = 0; z < L; z++) for (let x = 0; x < L; x++) for (const [i,j,f,g] of [[-1,0,1,0],[-1,0,2,0],[-2,0,1,0],[0,-1,0,1],[0,-1,0,2],[0,-2,0,1]]) { if (x+i < 0 || z+j < 0 || x+f >= L || z+g >= L) continue; const A = col[(z+j)*L+x+i], D = col[(z+g)*L+x+f], c = z*L+x, s = col[c]; if (!A || !D) continue; for (let k = 1; k < A.length; k += 2) for (let m = 1; m < D.length; m += 2) if (Math.abs(A[k]-D[m]) <= .3) { const lo = Math.min(A[k],D[m])-.3, hi = Math.max(A[k],D[m]); let tem = false; if (s) for (let n = 0; n < s.length; n += 2) if (s[n+1] > lo && s[n] < hi+.5) { tem = true; break; } if (!tem) novos.push(c, Math.min(A[k],D[m])); } } for (let k = 0; k < novos.length; k += 2) poe(novos[k], novos[k+1]-.02, novos[k+1]);
    const ini = new Uint32Array(L*L+1); let tot = 0; for (let c = 0; c < L*L; c++) { ini[c] = tot; tot += (col[c]?.length || 0)/2; } ini[L*L] = tot; const s = new Float32Array(tot*2); for (let c = 0; c < L*L; c++) if (col[c]) s.set(col[c], ini[c]*2);
    q = { i, j, n:this.azul.size, ini, s, ok: new Uint8Array(tot) }; if (this.azul.size > 3600) this.azul.clear(); this.azul.set(n, q); return q;
  }
  /* deixa pronto o que está em volta, um pedaço por quadro, para nada travar na hora de pisar */
  adianta(x, z) { if (!this.trechos) return this.separar(); const i = Math.floor(x/LADO), j = Math.floor(z/LADO); for (const [a,b] of ANEL) if (!this.azul.has((i+a)*PORBASE+j+b)) return this.quadra(i+a, j+b); }
  /* raio pelo mapa: caminha de quadra em quadra e só testa os triângulos que estão no caminho */
  raio(o, d, max, vale) {
    if (!this.trechos) this.separar(); const { B, q } = this.trechos; let i = Math.floor(o.x/LADO), j = Math.floor(o.z/LADO), t = 0, m = null; const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1, di = d.x ? Math.abs(LADO/d.x) : 1/0, dj = d.z ? Math.abs(LADO/d.z) : 1/0; let ti = d.x ? ((i+(si > 0 ? 1 : 0))*LADO-o.x)/d.x : 1/0, tj = d.z ? ((j+(sj > 0 ? 1 : 0))*LADO-o.z)/d.z : 1/0;
    for (let n = 0; n < 900 && t <= max; n++) { const l = q.get(i*PORBASE+j), sai = Math.min(ti,tj); if (l) for (let k = 0; k < l.length; k += 2) { const { pos:P, idx:X } = B[l[k]], f = l[k+1], a = X[f]*3, b = X[f+1]*3, c = X[f+2]*3; if (a === b) continue; const e1x = P[b]-P[a], e1y = P[b+1]-P[a+1], e1z = P[b+2]-P[a+2], e2x = P[c]-P[a], e2y = P[c+1]-P[a+1], e2z = P[c+2]-P[a+2], px = d.y*e2z-d.z*e2y, py = d.z*e2x-d.x*e2z, pz = d.x*e2y-d.y*e2x, det = e1x*px+e1y*py+e1z*pz; if (det > -1e-12 && det < 1e-12) continue; const v = 1/det, sx = o.x-P[a], sy = o.y-P[a+1], sz = o.z-P[a+2], u = (sx*px+sy*py+sz*pz)*v; if (u < 0 || u > 1) continue; const qx = sy*e1z-sz*e1y, qy = sz*e1x-sx*e1z, qz = sx*e1y-sy*e1x, w = (d.x*qx+d.y*qy+d.z*qz)*v; if (w < 0 || u+w > 1) continue; const h = (e2x*qx+e2y*qy+e2z*qz)*v; if (h < 1e-4 || h > max || m && h >= m.t) continue; const x = o.x+d.x*h, y = o.y+d.y*h, z = o.z+d.z*h; if (vale && !vale(x,y,z)) continue; m = { t:h, x, y, z, bloco:l[k], face:f/3, nx:e1y*e2z-e1z*e2y, ny:e1z*e2x-e1x*e2z, nz:e1x*e2y-e1y*e2x }; }
      if (m && m.t <= sai || sai === 1/0) break; t = sai; if (ti < tj) { i += si; ti += di; } else { j += sj; tj += dj; } } return m;
  }
  casa(X, Z) { const i = Math.floor(X/L), j = Math.floor(Z/L); return [this.quadra(i,j), (Z-j*L)*L+X-i*L]; }
  /* o trecho onde se pisa vindo da altura y: índice, -1 (tem obstáculo ou beirada), -2 (vazio) */
  topo(q, c, y, desce = DESCE) { let r = -2; for (let k = q.ini[c]; k < q.ini[c+1]; k++) { if (q.s[k*2+1] <= y+SOBE) r = k; else { if (q.s[k*2] < (r < 0 ? y : q.s[r*2+1])+ALTO) return -1; break; } } return r >= 0 && q.s[r*2+1] < y-desce ? -1 : r; }
  /* cabe uma pessoa em pé ali? */
  cabe(X, Z, q, k) { if (q.ok[k]) return q.ok[k] === 1; const h = q.s[k*2+1]; let r = 1; for (const [i,j] of VIZ) { const [p,c] = this.casa(X+i,Z+j); for (let m = p.ini[c]; m < p.ini[c+1]; m++) if (p.s[m*2+1] > h+.52 && p.s[m*2] < h+ALTO) { r = 2; break; } if (r === 2) break; } q.ok[k] = r; return r === 1; }
  porta(x, z, y, P) { for (const p of P) { if (Math.abs(p.y-y) > 1.2) continue; const ux = Math.cos(p.r||0), uz = -Math.sin(p.r||0), l = p.l || .9*(p.s?.[0]||1), t = Math.max(0, Math.min(l, (x-p.x)*ux+(z-p.z)*uz)); if (Math.hypot(p.x+ux*t-x, p.z+uz*t-z) < .2) return true; } return false; }
  /* altura do pé ao pisar em (x,z) vindo de y, ou null se não dá */
  pisa(x, z, y, P = this.f.portas()) { if (this.porta(x,z,y,P)) return null; const X = Math.floor(x/C), Z = Math.floor(z/C), [q,c] = this.casa(X,Z), k = this.topo(q,c,y); if (k === -2) return y; if (k < 0 || !this.cabe(X,Z,q,k)) return null; return q.s[k*2+1]; }
  /* altura do chão sem julgar se cabe */
  piso(x, z, y) { const [q,c] = this.casa(Math.floor(x/C),Math.floor(z/C)); let r = y; for (let k = q.ini[c]; k < q.ini[c+1] && q.s[k*2+1] <= y+SOBE; k++) r = q.s[k*2+1]; return r; }
  /* acompanha o chão de um ponto ao outro, sem pular degrau quando o quadro demora */
  segue(a, x, z) { const n = Math.max(1, Math.ceil(Math.hypot(x-a.x,z-a.z)/.08)); let y = a.y; for (let i = 1; i <= n; i++) y = this.piso(a.x+(x-a.x)*i/n, a.z+(z-a.z)*i/n, y); return y; }
  passa(a, x, z) { const n = Math.max(1, Math.ceil(Math.hypot(x-a.x,z-a.z)/.08)); let y = a.y; for (let i = 1; i <= n && y !== null; i++) y = this.pisa(a.x+(x-a.x)*i/n, a.z+(z-a.z)*i/n, y); return y; }
  perto(p, raio) { const X = Math.floor(p.x/C), Z = Math.floor(p.z/C), R = Math.ceil(raio/C); let m = null; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i,j)*C; if (d > raio || m && d >= m.d) continue; const [q,c] = this.casa(X+i,Z+j), k = this.topo(q,c,p.y+.1,.8); if (k >= 0 && this.cabe(X+i,Z+j,q,k)) m = { X:X+i, Z:Z+j, q, k, h:q.s[k*2+1], d }; } return m; }
  reta(a, b, P) { const d = Math.hypot(b.x-a.x,b.z-a.z), n = Math.ceil(d/.08); let y = a.y; for (let i = 1; i <= n; i++) { y = this.pisa(a.x+(b.x-a.x)*i/n, a.z+(b.z-a.z)*i/n, y, P); if (y === null) return false; } return Math.abs(y-b.y) < .5; }
  /* caminho andando, com escadas e andares; P: portas que não abrem */
  caminho(a, b, P = [], limite = 220000) {
    const S = this.perto(a, .9), E = this.perto(b, 1.1); if (!S || !E) return null; const mundo = n => ({ x:(n.X+.5)*C, y:n.h, z:(n.Z+.5)*C }), fim = E.d < C ? { x:b.x, y:E.h, z:b.z } : mundo(E); if (this.reta({ x:a.x, y:a.y, z:a.z }, fim, P)) return [fim];
    const ch = (X,Z,h) => (X+32768)*4294967296/16+(Z+32768)*4096+Math.max(0,Math.min(4095,Math.round((h+20)*40))), V = new Map(), H = [], est = (X,Z,h) => { const x = Math.abs(X-E.X), z = Math.abs(Z-E.Z); return (Math.max(x,z)+.4142*Math.min(x,z)+Math.abs(h-E.h)*6)*1.15; };
    const poe = n => { H.push(n); let k = H.length-1; while (k) { const p = k-1>>1; if (H[p].f <= H[k].f) break; [H[p],H[k]] = [H[k],H[p]]; k = p; } }, tira = () => { const t = H[0], u = H.pop(); if (H.length) { H[0] = u; let k = 0; for (;;) { let m = k*2+1; if (m >= H.length) break; if (m+1 < H.length && H[m+1].f < H[m].f) m++; if (H[k].f <= H[m].f) break; [H[m],H[k]] = [H[k],H[m]]; k = m; } } return t; };
    const s = { X:S.X, Z:S.Z, h:S.h, g:0, f:est(S.X,S.Z,S.h), de:null }; V.set(ch(S.X,S.Z,S.h), s); poe(s); let achou = null, voltas = 0;
    while (H.length && voltas++ < limite) { const n = tira(); if (n.fora) continue; n.fora = true; if (n.X === E.X && n.Z === E.Z && Math.abs(n.h-E.h) < .3) { achou = n; break; }
      for (const [i,j,w] of VIZ) { const X = n.X+i, Z = n.Z+j, [q,c] = this.casa(X,Z), k = this.topo(q,c,n.h); if (k < 0 || !this.cabe(X,Z,q,k)) continue; const h = q.s[k*2+1]; if (P.length && this.porta((X+.5)*C,(Z+.5)*C,h,P)) continue; const g = n.g+w+Math.abs(h-n.h)*3, id = ch(X,Z,h), v = V.get(id); if (v && v.g <= g+1e-6) continue; if (v) v.fora = true; const o = { X, Z, h, g, f:g+est(X,Z,h), de:n }; V.set(id,o); poe(o); } }
    if (!achou) return null; const T = []; for (let n = achou; n; n = n.de) T.push(mundo(n)); T.reverse(); T[T.length-1] = fim; const O = []; let k = 0; while (k < T.length-1) { let p = 1; while (k+p*2 < T.length && this.reta(T[k],T[k+p*2],P)) p *= 2; let m = Math.min(T.length-1, k+p*2-1); while (m > k+1 && !this.reta(T[k],T[m],P)) m--; O.push(T[m]); k = m; } return O;
  }
}
