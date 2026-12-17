// IA contra IA. Uso: npm run simular -- 500
import { CARTAS, MAZOS, type Faccion } from '../src/cartas.ts';
import { aplicar, nuevaPartida, type Lado } from '../src/motor.ts';
import { pensar, type Nivel } from '../src/ia.ts';

export function partida(semilla: number, f: [Faccion, Faccion], niveles: [Nivel, Nivel] = ['normal', 'normal']) {
  let s = nuevaPartida(semilla, f), n = semilla;
  const rnd = () => ((n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
  const primero = s.activo;
  const jugadas: [Lado, string][] = [], evoluciones: string[] = [], trampas: string[] = [];
  for (let i = 0; s.ganador === null; i++) {
    if (i > 2000) throw new Error(`La partida ${semilla} no termina`);
    const a = pensar(s, niveles[s.activo], rnd);
    if (a.t === 'jugar') jugadas.push([s.activo, s.jugadores[s.activo].mano.find((c) => c.uid === a.uid)!.carta]);
    const r = aplicar(s, a);
    for (const e of r.eventos) { if (e.k === 'evoluciona') evoluciones.push(e.carta!); if (e.k === 'trampa') trampas.push(e.carta!); }
    s = r.estado;
  }
  return { s, primero, jugadas, evoluciones, trampas };
}

if (import.meta.main) {
  const N = Number(process.argv[2] ?? 300);
  const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(0)}%` : '-');
  let brasa = 0, primero = 0, turnos: number[] = [], evos = 0, tramp = 0;
  const uso: Record<string, { n: number; g: number }> = {};
  for (let i = 0; i < N; i++) {
    const f: [Faccion, Faccion] = i % 2 ? ['brasa', 'marea'] : ['marea', 'brasa'];
    const r = partida(i + 1, f);
    if (f[r.s.ganador!] === 'brasa') brasa++;
    if (r.s.ganador === r.primero) primero++;
    turnos.push(r.s.turno); evos += r.evoluciones.length; tramp += r.trampas.length;
    for (const [p, c] of r.jugadas) { const u = (uso[c] ??= { n: 0, g: 0 }); u.n++; if (p === r.s.ganador) u.g++; }
  }
  turnos.sort((a, b) => a - b);
  console.log(`${N} partidas. Gana Brasa: ${pct(brasa, N)}. Gana quien empieza: ${pct(primero, N)}.`);
  console.log(`Turnos (sumando ambos): mediana ${turnos[N >> 1]}, 10% ${turnos[Math.floor(N * 0.1)]}, 90% ${turnos[Math.floor(N * 0.9)]}. Por partida: ${(evos / N).toFixed(1)} evoluciones, ${(tramp / N).toFixed(1)} trampas activadas.`);
  for (const f of ['brasa', 'marea'] as Faccion[]) {
    console.log(f);
    for (const id of new Set(MAZOS[f])) console.log(`  ${CARTAS[id].nombre.padEnd(20)} jugada ${((uso[id]?.n ?? 0) / N).toFixed(2)}/partida, gana ${pct(uso[id]?.g ?? 0, uso[id]?.n ?? 0)}`);
  }
}
