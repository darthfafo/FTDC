// IA rival: explora secuencias de jugadas de su turno y se queda con la mejor.
// No hace trampa: antes de pensar borra lo que no podría ver (ver `ocultar`).

import { CARTAS } from './cartas.ts';
import { acciones, aplicar, ataqueDe, clonar, mezclar, vidaDe, CARRILES, type Accion, type Criatura, type Estado, type Lado } from './motor.ts';

export type Nivel = 'facil' | 'normal';

export function ocultar(s: Estado, yo: Lado): Estado {
  const v = clonar(s);
  const rival = v.jugadores[yo === 0 ? 1 : 0];
  rival.mano = rival.mano.map((_, i) => ({ uid: -1 - i, carta: 'chispa' }));
  rival.mazo = rival.mazo.map(() => 'chispa');
  for (const l of rival.carriles) l.trampa = null;
  // Sabe qué le queda en el mazo, pero no el orden.
  v.azar = s.turno * 7919 + yo;
  v.jugadores[yo].mazo.sort();
  mezclar(v, v.jugadores[yo].mazo);
  return v;
}

function valor(c: Criatura): number {
  const k = CARTAS[c.carta];
  return 1 + ataqueDe(c) + vidaDe(c) * 0.75 + (k.coraza ?? 0) * 1.5 + (k.arrollar ? 0.5 : 0) + (k.evoluciona ? 0.8 : 0) - (c.dormida ? 1 : 0);
}

// Puntaje del tablero tal como queda al pasarle el turno al rival.
function evaluar(s: Estado, yo: Lado): number {
  const el: Lado = yo === 0 ? 1 : 0;
  if (s.ganador === yo) return 10000;
  if (s.ganador === el) return -10000;
  const J = s.jugadores[yo], R = s.jugadores[el];
  let p = 0, amenaza = 0, presion = 0;
  for (const i of CARRILES) {
    const a = J.carriles[i].criatura, b = R.carriles[i].criatura;
    const t = J.carriles[i].trampa && CARTAS[J.carriles[i].trampa!];
    if (a) p += valor(a);
    if (b) p -= valor(b);
    if (a && !b) presion += ataqueDe(a);
    if (b && !a && !b.dormida) amenaza += ataqueDe(b);
    if (a && b) {
      // Quién saldría ganando si se atacan.
      if (ataqueDe(b) >= vidaDe(a) && !b.dormida) p -= valor(a) * 0.35;
      if (ataqueDe(a) >= vidaDe(b)) p += valor(b) * 0.3;
    }
    if (t) p += 1 + t.costo + (t.disparo === 'ataca' ? (b ? 1 : 0) : (b ? -0.5 : 0.8));
  }
  p += presion * 0.5 - amenaza * 0.7;
  if (amenaza >= J.vida) p -= 60;
  if (presion >= R.vida) p += 8;
  const urgencia = (v: number) => v + 12 * (1 - 1 / (1 + Math.max(0, 10 - v) / 10)) * -1;
  p += urgencia(J.vida) * 0.8 - urgencia(R.vida) * 0.8;
  p += Math.min(J.mano.length, 6) * 1.3 - Math.min(R.mano.length, 6) * 0.9;
  return p;
}

export function pensar(real: Estado, nivel: Nivel = 'normal', rnd: () => number = Math.random): Accion {
  const yo = real.activo, el: Lado = yo === 0 ? 1 : 0;
  const trampaRival = real.jugadores[el].carriles.map((l) => l.trampa !== null);
  const ancho = nivel === 'normal' ? 14 : 1;
  const ruido = nivel === 'normal' ? 0 : 20;

  interface Nodo { s: Estado; primera: Accion | null; riesgo: number; puntos: number }
  const inicio = ocultar(real, yo);
  let haz: Nodo[] = [{ s: inicio, primera: null, riesgo: 0, puntos: -Infinity }];
  let mejor: { a: Accion; puntos: number } = { a: { t: 'fin' }, puntos: evaluar(inicio, yo) + rnd() * ruido };

  for (let paso = 0; paso < 14 && haz.length; paso++) {
    const hijos = new Map<string, Nodo>();
    for (const n of haz) for (const a of acciones(n.s)) {
      if (a.t === 'fin') continue;
      const { estado } = aplicar(n.s, a);
      let riesgo = n.riesgo;
      // Las trampas boca abajo se ven: atacar o entrar ahí tiene un costo esperado.
      const atacante = a.t === 'atacar' && n.s.jugadores[yo].carriles[a.carril].criatura;
      if (atacante && trampaRival[a.carril]) riesgo += 0.8 + valor(atacante) * 0.15;
      if (a.t === 'jugar' && a.carril !== undefined && trampaRival[a.carril]) riesgo += 0.6;
      const puntos = evaluar(estado, yo) - riesgo + rnd() * ruido;
      const primera = n.primera ?? a;
      if (puntos > mejor.puntos + 1e-9) mejor = { a: primera, puntos };
      const j = estado.jugadores;
      const clave = JSON.stringify([j[0].vida, j[1].vida, j[yo].energia, j[0].carriles, j[1].carriles, j[yo].mano.map((c) => c.carta).sort()]);
      const previo = hijos.get(clave);
      if (estado.ganador === null && (!previo || previo.puntos < puntos)) hijos.set(clave, { s: estado, primera, riesgo, puntos });
    }
    haz = [...hijos.values()].sort((x, y) => y.puntos - x.puntos).slice(0, ancho);
  }
  return mejor.a;
}
