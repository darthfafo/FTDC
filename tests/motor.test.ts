import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARTAS, MAZOS, textoDe } from '../src/cartas.ts';
import { aplicar, nuevaPartida, acciones, type Accion, type Criatura, type Estado } from '../src/motor.ts';
import { pensar } from '../src/ia.ts';
import { partida } from '../herramientas/simular.ts';

// Mesa vacía: juega el 0, con energía de sobra y la mano indicada.
function mesa(mano: string[] = [], manoRival: string[] = []): Estado {
  const s = nuevaPartida(1, ['brasa', 'marea']);
  s.activo = 0; s.turno = 5;
  s.jugadores.forEach((j, p) => {
    j.energia = j.energiaMax = 8;
    j.mano = (p ? manoRival : mano).map((carta, i) => ({ uid: 100 * (p + 1) + i, carta }));
  });
  return s;
}
let uid = 1000;
function poner(s: Estado, p: 0 | 1, carril: number, carta: string, mas: Partial<Criatura> = {}) {
  s.jugadores[p].carriles[carril].criatura = { uid: uid++, carta, base: carta, dano: 0, extra: 0, extraTurno: 0, reciente: false, agotada: false, dormida: 0, turnos: 0, ...mas };
}
const hacer = (s: Estado, ...as: Accion[]) => as.reduce((x, a) => aplicar(x, a).estado, s);
const cr = (s: Estado, p: 0 | 1, c: number) => s.jugadores[p].carriles[c].criatura;

test('los mazos tienen 20 cartas válidas y todas tienen texto', () => {
  for (const m of Object.values(MAZOS)) { assert.equal(m.length, 20); for (const id of m) assert.ok(CARTAS[id]); }
  for (const c of Object.values(CARTAS)) {
    assert.doesNotMatch(textoDe(c), /undefined|null/);
    if (c.evoluciona) assert.ok(CARTAS[c.evoluciona.a].esEvolucion);
  }
});

test('una criatura recién jugada no ataca, salvo que sea Veloz', () => {
  const s = hacer(mesa(['zorro', 'chispa']), { t: 'jugar', uid: 100, carril: 0 }, { t: 'jugar', uid: 101, carril: 1 });
  assert.deepEqual(acciones(s).filter((a) => a.t === 'atacar'), [{ t: 'atacar', carril: 1 }]);
});

test('atacar un carril vacío daña al rival y hace evolucionar a Chispa', () => {
  const s = mesa(); poner(s, 0, 0, 'chispa');
  const r = hacer(s, { t: 'atacar', carril: 0 });
  assert.equal(r.jugadores[1].vida, 19);
  assert.equal(cr(r, 0, 0)!.carta, 'llamarada');
  assert.equal(cr(s, 0, 0)!.carta, 'chispa', 'el estado original no cambia');
});

test('el combate es simultáneo y destruir hace evolucionar con vida completa', () => {
  const s = mesa(); poner(s, 0, 0, 'zorro'); poner(s, 1, 0, 'medusa');
  const r = hacer(s, { t: 'atacar', carril: 0 });
  assert.equal(cr(r, 1, 0), null);
  assert.equal(cr(r, 0, 0)!.carta, 'zorro2');
  assert.equal(cr(r, 0, 0)!.dano, 0);
});

test('Coraza resta daño y Arrollar pasa el sobrante', () => {
  const s = mesa(); poner(s, 0, 0, 'toro'); poner(s, 1, 0, 'cangrejo', { dano: 2 });
  const r = hacer(s, { t: 'atacar', carril: 0 });
  assert.equal(r.jugadores[1].vida, 18); // 4 - 1 de coraza - 1 de vida
});

test('Contragolpe frena al atacante antes de que pegue', () => {
  const s = mesa(); poner(s, 0, 0, 'zorro'); s.jugadores[1].carriles[0].trampa = 'contragolpe';
  const r = hacer(s, { t: 'atacar', carril: 0 });
  assert.equal(cr(r, 0, 0), null);
  assert.equal(r.jugadores[1].vida, 20);
  assert.equal(r.jugadores[1].carriles[0].trampa, null);
});

test('Remolino devuelve a la mano la forma base', () => {
  const s = mesa(); poner(s, 0, 0, 'zorro2', { base: 'zorro' }); s.jugadores[1].carriles[0].trampa = 'remolino';
  const r = hacer(s, { t: 'atacar', carril: 0 });
  assert.deepEqual(r.jugadores[0].mano.map((c) => c.carta), ['zorro']);
});

test('Red de algas impide atacar un turno, y solo uno', () => {
  let s = mesa(['toro']); s.jugadores[1].carriles[0].trampa = 'algas';
  const ataca = (x: Estado) => acciones(x).some((a) => a.t === 'atacar');
  s = hacer(s, { t: 'jugar', uid: 100, carril: 0 }, { t: 'fin' }, { t: 'fin' });
  assert.equal(ataca(s), false);
  s = hacer(s, { t: 'fin' }, { t: 'fin' });
  assert.equal(ataca(s), true);
});

test('Furia deja atacar a una recién jugada y se va al terminar el turno', () => {
  let s = mesa(['zorro', 'furia']);
  s = hacer(s, { t: 'jugar', uid: 100, carril: 0 }, { t: 'jugar', uid: 101, objetivo: { p: 0, carril: 0 } }, { t: 'atacar', carril: 0 });
  assert.equal(s.jugadores[1].vida, 15);
  assert.equal(cr(hacer(s, { t: 'fin' }), 0, 0)!.extraTurno, 0);
});

test('Herrero potencia a las otras, no a sí mismo', () => {
  const s = mesa(['herrero']); poner(s, 0, 0, 'zorro');
  const r = hacer(s, { t: 'jugar', uid: 100, carril: 1 });
  assert.equal(cr(r, 0, 0)!.extra, 1); assert.equal(cr(r, 0, 1)!.extra, 0);
});

test('sin mazo, robar hace daño creciente', () => {
  const s = mesa(); s.jugadores.forEach((j) => (j.mazo = []));
  const r = hacer(s, { t: 'fin' }, { t: 'fin' }, { t: 'fin' });
  assert.equal(r.jugadores[1].vida, 17); assert.equal(r.jugadores[0].vida, 19);
});

test('se gana al llegar a 0 y ya no hay jugadas', () => {
  const s = mesa(); poner(s, 0, 0, 'toro'); s.jugadores[1].vida = 4;
  const r = hacer(s, { t: 'atacar', carril: 0 });
  assert.equal(r.ganador, 0); assert.deepEqual(acciones(r), []);
});

test('las jugadas ilegales se rechazan', () => {
  const s = mesa(['dragon']); s.jugadores[0].energia = 1;
  assert.throws(() => aplicar(s, { t: 'jugar', uid: 100, carril: 0 }), /ilegal/);
});

test('la IA ve un golpe ganador', () => {
  const s = mesa(['flecha']); s.jugadores[1].vida = 2;
  assert.deepEqual(pensar(s), { t: 'jugar', uid: 100, objetivo: { p: 1, carril: -1 } });
});

test('la IA no espía: lo oculto no cambia su decisión', () => {
  for (let i = 1; i < 30; i++) {
    let s = nuevaPartida(i, ['brasa', 'marea']);
    for (let k = 0; k < 25 && s.ganador === null; k++) s = aplicar(s, pensar(s)).estado;
    if (s.ganador !== null) continue;
    const t = structuredClone(s), r = t.jugadores[t.activo ? 0 : 1];
    r.mano.forEach((c) => (c.carta = 'kraken')); r.mazo.reverse(); t.jugadores[t.activo].mazo.reverse();
    r.carriles.forEach((l) => { if (l.trampa) l.trampa = l.trampa === 'suelo' ? 'contragolpe' : 'suelo'; });
    assert.deepEqual(pensar(t), pensar(s));
  }
});

test('la IA normal le gana con claridad a la fácil', () => {
  let g = 0;
  for (let i = 0; i < 100; i++) {
    const f: ['brasa' | 'marea', 'brasa' | 'marea'] = i % 2 ? ['brasa', 'marea'] : ['marea', 'brasa'];
    if (partida(i + 1, f, ['normal', 'facil']).s.ganador === 0) g++;
  }
  console.log(`normal gana ${g} de 100`);
  assert.ok(g > 60, `${g}`);
});
