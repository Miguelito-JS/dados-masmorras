/* Conexão ao vivo do mapa: mesmos servidores e mesma proteção da mesa de dados, em canal separado.
   O mestre assina tudo que manda; os jogadores só obedecem se a assinatura bater. */
const te = new TextEncoder(), td = new TextDecoder(), ECDSA = { name:'ECDSA', hash:'SHA-256' };
export const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i+8192)); return btoa(s); }, de64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const uid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(36).padStart(2,'0')).join('');
const fluxo = async (u, C) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new C('gzip'))).arrayBuffer());
export const apertar = async o => b64(await fluxo(te.encode(JSON.stringify(o)), CompressionStream)), abrir = async s => JSON.parse(td.decode(await fluxo(de64(s), DecompressionStream)));
const SERVIDORES = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

export class Rede {
  constructor({ mesa, pub, priv, ao }) { Object.assign(this, { mesa, priv, ao, id: uid(), cs: [], vistos: new Set(), partes: new Map(), seq: 0 }); this.pub = crypto.subtle.importKey('raw', de64(pub), { name:'ECDSA', namedCurve:'P-256' }, false, ['verify']); }
  get ligado() { return this.cs.some(c => c.connected); }
  async ligar() {
    if (!window.mqtt) throw new Error('A conexão não carregou. Recarregue a página.');
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('mapa|' + this.mesa))); this.topico = 'mapamasmorras/' + [...h.slice(0,12)].map(b => b.toString(16).padStart(2,'0')).join('');
    this.chave = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', te.encode('chavemapa|' + this.mesa)), 'AES-GCM', false, ['encrypt','decrypt']);
    for (const url of window.SERVIDORES_TESTE || SERVIDORES) { const c = mqtt.connect(url, { clientId: 'mm' + uid().slice(0,16), reconnectPeriod: 1500, connectTimeout: 9000, keepalive: 40 }); this.cs.push(c); c.on('connect', () => { c.subscribe(this.topico, { qos: 1 }, e => { if (!e) this.ao('ligou'); }); if (this.pedaco || this.pedacoS) c.subscribe(this.topico+'/arq', { qos:1 }); }); c.on('close', () => this.ao('caiu')); c.on('error', () => {}); c.on('message', (t,b) => { if (t.endsWith('/arq')) { if (this.pedaco || this.pedacoS) this.abrirPedaco(new Uint8Array(b)); return; } this.fila = (this.fila || Promise.resolve()).then(() => this.chegou(b)).catch(e => console.error(e)); }); }
    this.volta = () => { if (!document.hidden) this.cs.forEach(c => { if (!c.connected && !c.disconnecting) c.reconnect(); }); }; document.addEventListener('visibilitychange', this.volta);
  }
  desligar() { this.cs.forEach(c => c.end(true)); this.cs = []; document.removeEventListener('visibilitychange', this.volta); }
  async mandar(m, qos = 0) { if (!this.chave) return; const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, this.chave, te.encode(JSON.stringify({ ...m, de: this.id, n: uid() })))), s = b64(iv) + '.' + b64(c); this.cs.forEach(k => { if (k.connected) k.publish(this.topico, s, { qos }); }); }
  /* arquivo grande em pedaços, cifrado, pela mesma conexão do jogo: quem precisa escuta um canal à parte e um envio serve para todos */
  async enviarPedacos(id, blob, quais, aviso = () => true) {
    const P = 61440, tot = Math.ceil(blob.size/P), L = (quais || [...Array(tot).keys()]).filter(i => i >= 0 && i < tot), c = this.cs.filter(k => k.connected); if (!c.length) return; let k = 0;
    const um = async () => { while (k < L.length && aviso()) { const i = L[k++], d = new Uint8Array(await blob.slice(i*P,(i+1)*P).arrayBuffer()), u = new Uint8Array(24+d.length), v = new DataView(u.buffer), iv = crypto.getRandomValues(new Uint8Array(12)); v.setUint32(0,i); v.setUint32(4,tot); u.set(te.encode(id.slice(1,17)),8); u.set(d,24); const x = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, this.chave, u)), o = new Uint8Array(12+x.length); o.set(iv); o.set(x,12); await Promise.race([Promise.any(c.map(q => new Promise((ok,no) => q.publish(this.topico+'/arq', o, { qos:1 }, e => e ? no(e) : ok())))).catch(() => {}), new Promise(ok => setTimeout(ok, 6000))]); } };
    await Promise.all([um(),um(),um(),um()]);
  }
  ouvirSons(f) { this.pedacoS = f; this.ouvirPedacos(this.pedaco); }
  ouvirPedacos(f) { this.pedaco = f; f ||= this.pedacoS; this.cs.forEach(c => { if (c.connected) f ? c.subscribe(this.topico+'/arq', { qos:1 }) : c.unsubscribe(this.topico+'/arq'); }); }
  async abrirPedaco(b) { try { const u = new Uint8Array(await crypto.subtle.decrypt({ name:'AES-GCM', iv:b.subarray(0,12) }, this.chave, b.subarray(12))), v = new DataView(u.buffer); const a = [td.decode(u.subarray(8,24)), v.getUint32(0), v.getUint32(4), u.slice(24)]; this.pedaco?.(...a); this.pedacoS?.(...a); } catch {} }
  /* só o mestre: em fila, para sair na ordem */
  ordem(a) { if (!this.priv) return; const c = JSON.stringify({ ...a, em: Date.now(), q: ++this.seq, s: this.id }); return this.saida = (this.saida || Promise.resolve()).then(async () => this.mandar({ k:'m', c, s: b64(new Uint8Array(await crypto.subtle.sign(ECDSA, this.priv, te.encode(c)))) }, 1)).catch(e => console.error(e)); }
  async grande(a, o) { const t = await apertar(o), id = uid(), P = t.match(/.{1,40000}/gs); for (let i = 0; i < P.length; i++) await this.ordem({ a:'parte', id, i, t: P.length, d: P[i], x: a }); }
  async chegou(buf) {
    let m; try { const t = td.decode(buf); if (t.length > 120000) return; const [a,b] = t.split('.'); m = JSON.parse(td.decode(await crypto.subtle.decrypt({ name:'AES-GCM', iv: de64(a) }, this.chave, de64(b)))); } catch { return; }
    if (m.de === this.id || typeof m.de !== 'string' || this.vistos.has(m.n)) return; this.vistos.add(m.n); if (this.vistos.size > 4000) this.vistos = new Set([...this.vistos].slice(-1500));
    if (m.k !== 'm') return this.ao(m.k, m);
    if (typeof m.c !== 'string' || !await crypto.subtle.verify(ECDSA, await this.pub, de64(m.s), te.encode(m.c))) return;
    const a = JSON.parse(m.c); if (a.s !== m.de) return; if (this.mestre && a.s !== this.mestre && a.em < this.mestreEm) return; this.mestre = a.s; this.mestreEm = Math.max(this.mestreEm || 0, a.em);
    if (a.a !== 'parte') return this.ao('m:' + a.a, a);
    let p = this.partes.get(a.id); if (!p) { this.partes.set(a.id, p = []); if (this.partes.size > 4) this.partes.delete(this.partes.keys().next().value); } p[a.i] = a.d; if (p.filter(x => x).length === a.t) { this.partes.delete(a.id); this.ao('m:' + a.x, await abrir(p.join(''))); }
  }
}
