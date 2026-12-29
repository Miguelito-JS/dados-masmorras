/* Som da Mesa: chuva que muda conforme o lugar, sons presos em pontos do mapa, sons que repetem para todos e sons soltos pelo mestre.
   Cada aparelho toca o seu, conforme onde o personagem da pessoa está. */
const V = 1;
/* id: [nome, grupo, repete, volume] */
export const SONS = {
  chuva:      ['Chuva', 'Tempo', 1, .8],
  temporal:   ['Temporal', 'Tempo', 1, .8],
  trovao:     ['Trovão perto', 'Tempo', 0, 1],
  trovaolonge:['Trovão longe', 'Tempo', 0, .8],
  vento:      ['Vento', 'Tempo', 1, .7],
  grilos:     ['Grilos à noite', 'Tempo', 1, .7],
  agulha:     ['Agulha pulando no disco', 'Casa da Vó', 1, .8],
  bolero:     ['Bolero da radiola', 'Casa da Vó', 1, .7],
  telefone:   ['Telefone: chama e atende mudo', 'Casa da Vó', 0, .9],
  relogio:    ['Relógio de cozinha', 'Casa da Vó', 1, .9],
  batidas:    ['Batidas na porta', 'Casa da Vó', 0, 1],
  porta:      ['Porta rangendo', 'Casa da Vó', 0, .9],
  sirenes:    ['Sirenes da polícia', 'Tensão', 0, .9],
  coracao:    ['Coração batendo', 'Tensão', 1, .9],
  sussurros:  ['Sussurros', 'Tensão', 0, .9],
  assobio1:   ['Assobio chamando', 'Criaturas', 0, .8],
  assobio2:   ['Assobio de ordem', 'Criaturas', 0, .8],
  caes:       ['Cães se transformando', 'Criaturas', 0, .9],
  cascos:     ['Cascos e asas no corredor', 'Criaturas', 0, 1],
  gerador:    ['Gerador da base', 'Base da Ordem', 1, .7],
  lampada:    ['Lâmpada zumbindo', 'Base da Ordem', 1, .7],
  goteira:    ['Goteira', 'Base da Ordem', 1, .9],
  radio:      ['Rádio chiando', 'Base da Ordem', 1, .7],
  bipe:       ['Alarme baixo (bipe)', 'Base da Ordem', 1, .9],
  alarme:     ['Alarme alto', 'Base da Ordem', 1, .7],
  inundacao:  ['Água invadindo', 'Base da Ordem', 0, 1],
  agua:       ['Água correndo', 'Base da Ordem', 1, .8],
};
export const GRUPOS_SOM = [...new Set(Object.values(SONS).map(s => s[1]))];
export const PADRAO = { m: 'auto', v: 1, f: 0 };

export class Som {
  /* arquivo(id): devolve o Blob de um som do mestre, ou null se ainda não chegou */
  constructor({ arquivo = async () => null, info = () => ({}) } = {}) {
    Object.assign(this, { arquivo, info, buf: new Map(), nos: new Map(), soltos: new Set(), vol: 1, mudo: false, est: { L: [], ch: { ...PADRAO } }, lugares: [], fora: 1, foraA: 1, chuva: 0, agua: 0, duck: 1, ligado: false });
    const acorda = () => { this.gesto = true; if (this.ligado) this.motor(); this.ac?.state === 'suspended' && this.ac.resume().catch(() => {}); };
    for (const e of ['pointerdown','keydown','touchend']) addEventListener(e, acorda, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.ac?.state !== 'running' && this.gesto) this.ac?.resume().catch(() => {}); });
  }
  motor() {
    if (this.ac || !this.gesto) return this.ac; const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; const ac = this.ac = new A({ latencyHint: 'playback' });
    this.geral = ac.createGain(); this.geral.gain.value = this.mudo ? 0 : this.vol; const c = ac.createDynamicsCompressor(); c.threshold.value = -10; c.ratio.value = 5; c.release.value = .3; this.geral.connect(c); c.connect(ac.destination); return ac;
  }
  volume(v, mudo = this.mudo) { this.vol = v; this.mudo = mudo; if (this.ac) this.vai(this.geral.gain, mudo ? 0 : v*v, .08); }
  vai(p, v, s = .25) { p.setTargetAtTime(v, this.ac.currentTime, s); }

  /* baixa e prepara; o que repete ganha uma emenda macia, sem estalo na volta */
  async carregar(id, laco) {
    const ch = id + (laco ? '|l' : ''); if (this.buf.has(ch)) return this.buf.get(ch);
    const p = (async () => { const b = SONS[id] ? await (async () => { const r = await fetch(`mapa/sons/${id}.mp3?v=${V}`); if (!r.ok) throw new Error('som ' + id); return r.arrayBuffer(); })() : await (await this.arquivo(id))?.arrayBuffer(); if (!b) throw new Error('som ainda não chegou'); const a = await new Promise((ok, no) => this.ac.decodeAudioData(b, ok, no)); return laco ? this.emendar(a, id === 'chuva' || id === 'temporal') : a; })();
    this.buf.set(ch, p); p.catch(() => this.buf.delete(ch)); return p;
  }
  emendar(a, pronto) {
    const n = a.length, D = [...Array(a.numberOfChannels).keys()].map(c => a.getChannelData(c)), r = a.sampleRate; let i = 0, f = n-1; const lim = Math.min(n/4, r*.09); while (i < lim && D.every(d => Math.abs(d[i]) < 2e-4)) i++; while (f > n-lim && D.every(d => Math.abs(d[f]) < 2e-4)) f--;
    const m = Math.max(1, Math.min(Math.floor(r*(pronto ? .05 : .012)), Math.floor((f-i)/4))), L = f-i+1-m, o = this.ac.createBuffer(D.length, L, r); D.forEach((d,c) => { const x = o.getChannelData(c); x.set(d.subarray(i, i+L)); for (let k = 0; k < m; k++) { const t = k/m; x[k] = d[i+k]*Math.sqrt(t) + d[i+L+k]*Math.sqrt(1-t); } }); return o;
  }
  /* caminho de um som: fonte > (telefone) > abafador > lado > volume > geral */
  trilho(id, { laco, tel } = {}) {
    const ac = this.ac, f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = .4; g.gain.value = 0; let ent = f;
    if (tel) { const a = ac.createBiquadFilter(), b = ac.createBiquadFilter(), w = ac.createWaveShaper(), c = new Float32Array(257); a.type = 'highpass'; a.frequency.value = 420; b.type = 'peaking'; b.frequency.value = 1700; b.Q.value = .9; b.gain.value = 7; for (let i = 0; i < 257; i++) c[i] = Math.tanh((i/128-1)*2.4)*.8; w.curve = c; a.connect(b); b.connect(w); w.connect(f); ent = a; }
    if (p) { f.connect(p); p.connect(g); } else f.connect(g); g.connect(this.geral); return { id, f, g, p, ent, tel, laco: !!laco, corte: tel ? 3100 : 20000 };
  }
  async ligar(t, aoFim) { try { const b = await this.carregar(t.id, t.laco); if (t.morto) return; const s = t.s = this.ac.createBufferSource(); s.buffer = b; s.loop = t.laco; s.connect(t.ent); s.onended = () => { t.g.disconnect(); aoFim?.(); }; s.start(0, t.laco && t.id !== 'agulha' ? Math.random()*b.duration*.6 : 0); t.dur = b.duration; return true; } catch (e) { t.falhou = performance.now(); return false; } }
  matar(t, s = .25) { if (t.morto) return; t.morto = 1; if (!this.ac) return; this.vai(t.g.gain, 0, s); try { t.s?.stop(this.ac.currentTime + s*6); } catch {} }

  /* ---------- o que o mestre manda ---------- */
  estado(e) { this.est = { L: e?.L || [], ch: { ...PADRAO, ...e?.ch } }; }
  async tocar(id, { v = 1, tel } = {}) { if (!this.motor()) return; const t = this.trilho(id, { tel }); t.v = v; t.nasceu = performance.now(); this.soltos.add(t); this.vai(t.g.gain, v, .01); if (tel) t.f.frequency.value = 3100; if (!await this.ligar(t, () => { this.soltos.delete(t); this.ao?.(); })) { this.soltos.delete(t); return false; } this.ao?.(); return true; }
  parar(id) { for (const t of [...this.soltos]) if (!id || t.id === id) { this.matar(t, .12); this.soltos.delete(t); } this.ao?.(); }
  tocando() { return [...new Set([...this.soltos].map(t => t.id))]; }
  calar() { this.ligado = false; this.parar(); for (const t of this.nos.values()) this.matar(t, .3); this.nos.clear(); this.est = { L: [], ch: { ...PADRAO } }; this.lugares = []; }

  /* ---------- a cada instante: quem devia estar tocando, com que volume ---------- */
  /* cena manda: chuva 0..1, aberto 0..1 (quanto céu a pessoa vê), agua, e os sons presos no mapa já com distância e parede */
  passo({ chuva = 0, aberto = 1, agua = 0, lugares = [] }, dt) {
    if (!this.ligado || !this.motor() || this.ac.state !== 'running') return; const k = 1-Math.exp(-dt*2.4); this.foraA += (aberto-this.foraA)*k; const f = this.foraA, quer = new Map(), ch = this.est.ch;
    const c = ch.m === 'nao' ? 0 : ch.m === 'sempre' ? Math.max(.6, chuva) : chuva;
    if (c > .02) { const forte = Math.max(0, Math.min(1, (c-.55)/.4)), a = ch.f ? 0 : f, base = Math.min(1, .35+c*.65)*ch.v*(ch.f ? .5 : .3+.7*a), corte = ch.f ? 230 : 500*Math.pow(36, Math.pow(a,.8)); quer.set('#chuva', { id: 'chuva', v: base*Math.sqrt(1-forte*.65), corte }); if (forte > .01) quer.set('#temporal', { id: 'temporal', v: base*Math.sqrt(forte)*.9, corte }); }
    if (agua > .03) quer.set('#agua', { id: 'agua', v: Math.min(1, .25+agua)*.8, corte: 9000 });
    for (const l of this.est.L) quer.set('=' + l.s, { id: l.s, v: l.v ?? .7, corte: 20000 });
    for (const l of lugares) if (l.v > .004) quer.set('@' + l.i, l);
    let voz = 1; for (const t of this.soltos) if (t.tel) voz = .4; this.duck += (voz-this.duck)*k;
    for (const [q,t] of this.nos) if (!quer.has(q) || quer.get(q).id !== t.id) { this.matar(t, q === '#chuva' || q === '#temporal' ? (ch.m === 'nao' ? .02 : .25) : .3); this.nos.delete(q); }
    for (const [q,l] of quer) { let t = this.nos.get(q); if (t?.falhou) { if (performance.now()-t.falhou < 2500) continue; this.nos.delete(q); t = null; } if (!t) { t = this.trilho(l.id, { laco: true, tel: this.info(l.id).tel }); this.nos.set(q, t); this.ligar(t); } const alvo = l.v*this.duck; if (Math.abs((t.vA ?? -1)-alvo) > .004) { t.vA = alvo; this.vai(t.g.gain, alvo, t.s ? .14 : .4); } const cr = Math.min(t.corte, l.corte ?? 20000); if (Math.abs((t.cA || 1)-cr) > 20) { t.cA = cr; this.vai(t.f.frequency, cr, .14); } if (t.p && Math.abs((t.pA ?? 9)-(l.lado||0)) > .02) { t.pA = l.lado||0; this.vai(t.p.pan, t.pA, .1); } }
  }
}
