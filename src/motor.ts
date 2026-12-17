// Motor de reglas: no sabe nada de la pantalla ni de la IA.
// El estado es JSON puro y el azar sale de una semilla, así que una partida
// se puede guardar, repetir o validar en un servidor.

import { CARTAS, MAZOS, type Efecto, type Faccion } from './cartas.ts';

export type Lado = 0 | 1;
export interface Criatura {
  uid: number;
  carta: string;
  base: string; // a qué carta vuelve si la rebotan
  dano: number;
  extra: number; // cambios de ataque permanentes
  extraTurno: number;
  reciente: boolean;
  agotada: boolean;
  dormida: number;
  turnos: number; // turnos propios sobrevividos
}
export interface EnMano { uid: number; carta: string }
export interface Carril { criatura: Criatura | null; trampa: string | null }
export interface Jugador {
  faccion: Faccion;
  vida: number;
  energia: number;
  energiaMax: number;
  mazo: string[];
  mano: EnMano[];
  descarte: string[];
  carriles: Carril[];
  fatiga: number;
}
export interface Estado {
  azar: number;
  turno: number;
  activo: Lado;
  ganador: Lado | null;
  jugadores: [Jugador, Jugador];
  prox: number;
}
export interface Objetivo { p: Lado; carril: number } // carril -1: el jugador
export type Accion =
  | { t: 'jugar'; uid: number; carril?: number; objetivo?: Objetivo }
  | { t: 'atacar'; carril: number }
  | { t: 'fin' };

export interface Evento {
  k: 'turno' | 'roba' | 'quema' | 'fatiga' | 'hechizo' | 'entra' | 'coloca' | 'ataca' | 'trampa' | 'dano' | 'muere' | 'rebota' | 'evoluciona' | 'cura' | 'potencia' | 'debilita' | 'duerme' | 'gana';
  p: Lado;
  carril?: number;
  carta?: string;
  n?: number;
  foto: Estado | null; // tablero en ese instante, para animar
}

export const VIDA = 20;
export const ENERGIA_MAX = 8;
export const MANO_MAX = 8;
export const CARRILES = [0, 1, 2];

const otro = (p: Lado): Lado => (p === 0 ? 1 : 0);

export function clonar(s: Estado): Estado {
  const j = (x: Jugador): Jugador => ({
    ...x,
    mazo: x.mazo.slice(),
    mano: x.mano.slice(),
    descarte: x.descarte.slice(),
    carriles: x.carriles.map((c) => ({ criatura: c.criatura && { ...c.criatura }, trampa: c.trampa })),
  });
  return { ...s, jugadores: [j(s.jugadores[0]), j(s.jugadores[1])] };
}

// mulberry32
function azar(s: Estado): number {
  s.azar = (s.azar + 0x6d2b79f5) | 0;
  let t = Math.imul(s.azar ^ (s.azar >>> 15), 1 | s.azar);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function mezclar<T>(s: Estado, xs: T[]): void {
  for (let i = xs.length - 1; i > 0; i--) {
    const k = Math.floor(azar(s) * (i + 1));
    [xs[i], xs[k]] = [xs[k], xs[i]];
  }
}

export const ataqueDe = (c: Criatura) => Math.max(0, CARTAS[c.carta].ataque! + c.extra + c.extraTurno);
export const vidaDe = (c: Criatura) => CARTAS[c.carta].vida! - c.dano;
export const puedeAtacar = (c: Criatura) => !c.agotada && !c.reciente && !c.dormida && ataqueDe(c) > 0;

export function nuevaPartida(semilla: number, facciones: [Faccion, Faccion]): Estado {
  const jugador = (faccion: Faccion): Jugador => ({
    faccion, vida: VIDA, energia: 0, energiaMax: 0,
    mazo: MAZOS[faccion].slice(), mano: [], descarte: [],
    carriles: CARRILES.map(() => ({ criatura: null, trampa: null })), fatiga: 0,
  });
  const s: Estado = { azar: semilla | 0, turno: 0, activo: 0, ganador: null, jugadores: [jugador(facciones[0]), jugador(facciones[1])], prox: 1 };
  for (const j of s.jugadores) mezclar(s, j.mazo);
  s.activo = azar(s) < 0.5 ? 0 : 1;
  const m = new Mesa(s, false);
  m.robar(s.activo, 4);
  m.robar(otro(s.activo), 5);
  m.empezarTurno();
  return s;
}

export function acciones(s: Estado): Accion[] {
  if (s.ganador !== null) return [];
  const yo = s.activo, el = otro(yo);
  const J = s.jugadores[yo], R = s.jugadores[el];
  const r: Accion[] = [];
  for (const { uid, carta } of J.mano) {
    const c = CARTAS[carta];
    if (c.costo > J.energia) continue;
    if (c.tipo === 'criatura') for (const carril of CARRILES) r.push({ t: 'jugar', uid, carril });
    else if (c.tipo === 'trampa') { for (const carril of CARRILES) if (!J.carriles[carril].trampa) r.push({ t: 'jugar', uid, carril }); }
    else if (!c.objetivo) r.push({ t: 'jugar', uid });
    else {
      const p = c.objetivo === 'criaturaPropia' ? yo : el;
      const lado = p === yo ? J : R;
      for (const carril of CARRILES) if (lado.carriles[carril].criatura) r.push({ t: 'jugar', uid, objetivo: { p, carril } });
      if (c.objetivo === 'enemigo') r.push({ t: 'jugar', uid, objetivo: { p, carril: -1 } });
    }
  }
  for (const carril of CARRILES) {
    const c = J.carriles[carril].criatura;
    if (c && puedeAtacar(c)) r.push({ t: 'atacar', carril });
  }
  r.push({ t: 'fin' });
  return r;
}

const igual = (a: Accion, b: Accion) => {
  if (a.t !== b.t) return false;
  if (a.t === 'fin') return true;
  if (a.t === 'atacar') return a.carril === (b as typeof a).carril;
  const o = b as typeof a;
  return a.uid === o.uid && a.carril === o.carril && a.objetivo?.p === o.objetivo?.p && a.objetivo?.carril === o.objetivo?.carril;
};
export const esLegal = (s: Estado, a: Accion) => acciones(s).some((x) => igual(x, a));

// No modifica el estado recibido. Con `fotos`, cada evento lleva el tablero de ese momento.
export function aplicar(previo: Estado, a: Accion, fotos = false): { estado: Estado; eventos: Evento[] } {
  if (!esLegal(previo, a)) throw new Error(`Jugada ilegal: ${JSON.stringify(a)}`);
  const s = clonar(previo);
  const m = new Mesa(s, fotos);
  if (a.t === 'fin') m.terminarTurno();
  else if (a.t === 'atacar') m.atacar(a.carril);
  else m.jugar(a.uid, a.carril, a.objetivo);
  return { estado: s, eventos: m.eventos };
}

class Mesa {
  s: Estado;
  fotos: boolean;
  eventos: Evento[] = [];
  constructor(s: Estado, fotos: boolean) { this.s = s; this.fotos = fotos; }

  emitir(k: Evento['k'], p: Lado, mas: Partial<Evento> = {}) {
    this.eventos.push({ k, p, ...mas, foto: this.fotos ? clonar(this.s) : null });
  }
  criatura(o: Objetivo) { return o.carril < 0 ? null : this.s.jugadores[o.p].carriles[o.carril].criatura; }

  robar(p: Lado, n: number) {
    const j = this.s.jugadores[p];
    for (let i = 0; i < n && this.s.ganador === null; i++) {
      const carta = j.mazo.pop();
      if (!carta) {
        j.fatiga++;
        this.emitir('fatiga', p, { n: j.fatiga });
        this.danarJugador(p, j.fatiga);
      } else this.aMano(p, carta, 'roba');
    }
  }

  aMano(p: Lado, carta: string, k?: 'roba') {
    const j = this.s.jugadores[p];
    if (j.mano.length >= MANO_MAX) {
      j.descarte.push(carta);
      this.emitir('quema', p, { carta });
    } else {
      j.mano.push({ uid: this.s.prox++, carta });
      if (k) this.emitir(k, p);
    }
  }

  empezarTurno() {
    const s = this.s, p = s.activo, j = s.jugadores[p];
    s.turno++;
    j.energiaMax = Math.min(ENERGIA_MAX, j.energiaMax + 1);
    j.energia = j.energiaMax;
    for (const { criatura: c } of j.carriles) if (c) { c.reciente = false; c.agotada = false; c.turnos++; }
    this.emitir('turno', p);
    for (const carril of CARRILES) this.revisarEvolucion({ p, carril }, 'sobrevive');
    if (s.turno > 1) this.robar(p, 1);
  }

  terminarTurno() {
    const s = this.s;
    for (const { criatura: c } of s.jugadores[s.activo].carriles) if (c) {
      c.extraTurno = 0;
      if (c.dormida) c.dormida--;
    }
    s.activo = otro(s.activo);
    this.empezarTurno();
  }

  jugar(uid: number, carril?: number, objetivo?: Objetivo) {
    const p = this.s.activo, j = this.s.jugadores[p];
    const i = j.mano.findIndex((c) => c.uid === uid);
    const id = j.mano[i].carta, c = CARTAS[id];
    j.mano.splice(i, 1);
    j.energia -= c.costo;
    if (c.tipo === 'trampa') {
      j.carriles[carril!].trampa = id;
      this.emitir('coloca', p, { carril });
    } else if (c.tipo === 'hechizo') {
      j.descarte.push(id);
      this.emitir('hechizo', p, { carta: id });
      this.efectos(c.efectos!, p, objetivo ?? null);
    } else {
      const l = j.carriles[carril!];
      if (l.criatura) j.descarte.push(l.criatura.base);
      l.criatura = { uid, carta: id, base: id, dano: 0, extra: 0, extraTurno: 0, reciente: !c.veloz, agotada: false, dormida: 0, turnos: 0 };
      this.emitir('entra', p, { carril, carta: id });
      if (c.alEntrar) this.efectos(c.alEntrar, p, { p: otro(p), carril: carril! });
      this.dispararTrampa('entra', { p, carril: carril! });
    }
  }

  // Devuelve true si la criatura que la activó ya no puede seguir.
  dispararTrampa(cuando: 'entra' | 'ataca', quien: Objetivo): boolean {
    const p = otro(quien.p), l = this.s.jugadores[p].carriles[quien.carril];
    const antes = this.criatura(quien);
    if (!antes || this.s.ganador !== null || !l.trampa || CARTAS[l.trampa].disparo !== cuando) return false;
    const id = l.trampa;
    l.trampa = null;
    this.s.jugadores[p].descarte.push(id);
    this.emitir('trampa', p, { carril: quien.carril, carta: id });
    this.efectos(CARTAS[id].efectos!, p, quien);
    return this.criatura(quien)?.uid !== antes.uid;
  }

  atacar(carril: number) {
    const p = this.s.activo, el = otro(p);
    const A: Objetivo = { p, carril }, D: Objetivo = { p: el, carril };
    const a = this.criatura(A)!;
    a.agotada = true;
    if (this.dispararTrampa('ataca', A)) return;
    this.emitir('ataca', p, { carril });
    const d = this.criatura(D), fuerza = ataqueDe(a);
    if (!d) {
      this.danarJugador(el, fuerza);
      if (fuerza > 0) this.revisarEvolucion(A, 'golpea');
      return;
    }
    const hecho = Math.max(0, fuerza - (CARTAS[d.carta].coraza ?? 0));
    const sobra = hecho - vidaDe(d);
    const contra = ataqueDe(d);
    this.danarCriatura(D, fuerza);
    this.danarCriatura(A, contra);
    const murioD = this.limpiar(D), murioA = this.limpiar(A);
    if (murioD && sobra > 0 && CARTAS[a.carta].arrollar) this.danarJugador(el, sobra);
    if (!murioA) { if (murioD) this.revisarEvolucion(A, 'derrota'); this.revisarEvolucion(A, 'combate'); }
    if (!murioD) { if (murioA) this.revisarEvolucion(D, 'derrota'); this.revisarEvolucion(D, 'combate'); }
  }

  efectos(xs: Efecto[], duenio: Lado, o: Objetivo | null) {
    for (const x of xs) {
      if (this.s.ganador !== null) return;
      const c = o && this.criatura(o);
      switch (x.e) {
        case 'dano':
          if (o && o.carril < 0) this.danarJugador(o.p, x.nJugador ?? x.n);
          else if (o && c) { this.danarCriatura(o, x.n); this.limpiar(o); }
          break;
        case 'danoRival': this.danarJugador(otro(duenio), x.n); break;
        case 'rebotar':
          if (o && c) {
            this.emitir('rebota', o.p, { carril: o.carril, carta: c.carta });
            this.s.jugadores[o.p].carriles[o.carril].criatura = null;
            this.aMano(o.p, c.base);
          }
          break;
        case 'potenciar':
          if (o && c) {
            c.extraTurno += x.ataque;
            if (x.veloz) c.reciente = false;
            this.emitir('potencia', o.p, { carril: o.carril, n: x.ataque });
          }
          break;
        case 'potenciarOtras': {
          // "Otras" es todo menos la criatura recién entrada, que está frente al objetivo.
          for (const carril of CARRILES) {
            const b = this.criatura({ p: duenio, carril });
            if (b && carril !== o?.carril) { b.extra += x.ataque; this.emitir('potencia', duenio, { carril, n: x.ataque }); }
          }
          break;
        }
        case 'debilitar':
          if (o && c) { c.extra -= x.n; this.emitir('debilita', o.p, { carril: o.carril, n: x.n }); }
          break;
        case 'dormir':
          // Dura hasta el final del próximo turno del dueño, sin contar el que está en curso.
          if (o && c) { c.dormida = this.s.activo === o.p ? 2 : 1; this.emitir('duerme', o.p, { carril: o.carril }); }
          break;
        case 'curar': {
          const j = this.s.jugadores[duenio], antes = j.vida;
          j.vida = Math.min(VIDA, j.vida + x.n);
          this.emitir('cura', duenio, { n: j.vida - antes });
          break;
        }
        case 'robar': this.robar(duenio, x.n); break;
      }
    }
  }

  danarJugador(p: Lado, n: number) {
    const s = this.s;
    if (n <= 0 || s.ganador !== null) return;
    s.jugadores[p].vida = Math.max(0, s.jugadores[p].vida - n);
    this.emitir('dano', p, { carril: -1, n });
    if (s.jugadores[p].vida === 0) { s.ganador = otro(p); this.emitir('gana', s.ganador); }
  }

  danarCriatura(o: Objetivo, n: number) {
    const c = this.criatura(o)!;
    const real = Math.max(0, n - (CARTAS[c.carta].coraza ?? 0));
    c.dano += real;
    if (n > 0) this.emitir('dano', o.p, { carril: o.carril, n: real });
  }

  limpiar(o: Objetivo): boolean {
    const c = this.criatura(o);
    if (!c || vidaDe(c) > 0) return false;
    this.emitir('muere', o.p, { carril: o.carril, carta: c.carta });
    this.s.jugadores[o.p].carriles[o.carril].criatura = null;
    this.s.jugadores[o.p].descarte.push(c.base);
    return true;
  }

  revisarEvolucion(o: Objetivo, motivo: string) {
    const c = this.criatura(o), ev = c && CARTAS[c.carta].evoluciona;
    if (!c || !ev || this.s.ganador !== null || ev.condicion !== motivo) return;
    if (motivo === 'sobrevive' && c.turnos < ev.n) return;
    c.carta = ev.a;
    c.dano = 0;
    this.emitir('evoluciona', o.p, { carril: o.carril, carta: ev.a });
    const al = CARTAS[ev.a].alEvolucionar;
    if (al) this.efectos(al, o.p, { p: otro(o.p), carril: o.carril });
  }
}
