// Las cartas son datos. Para agregar una, sumala a CARTAS y a MAZOS:
// el motor, la IA y el texto de la carta salen de estos campos.

export type Faccion = 'brasa' | 'marea';

export type Efecto =
  | { e: 'dano'; n: number; nJugador?: number } // al objetivo
  | { e: 'danoRival'; n: number }
  | { e: 'rebotar' } // el objetivo vuelve a la mano de su dueño
  | { e: 'potenciar'; ataque: number; veloz?: boolean } // al objetivo, este turno
  | { e: 'potenciarOtras'; ataque: number }
  | { e: 'debilitar'; n: number }
  | { e: 'dormir' }
  | { e: 'curar'; n: number } // a tu jugador
  | { e: 'robar'; n: number };

export type Condicion = 'sobrevive' | 'derrota' | 'golpea' | 'combate';

export interface Carta {
  id: string;
  nombre: string;
  faccion: Faccion;
  tipo: 'criatura' | 'hechizo' | 'trampa';
  costo: number;
  ataque?: number;
  vida?: number;
  veloz?: boolean;
  arrollar?: boolean;
  coraza?: number;
  evoluciona?: { condicion: Condicion; n: number; a: string };
  esEvolucion?: boolean;
  alEntrar?: Efecto[]; // objetivo: la criatura de enfrente
  alEvolucionar?: Efecto[]; // objetivo: la criatura de enfrente
  objetivo?: 'enemigo' | 'criaturaEnemiga' | 'criaturaPropia'; // hechizos
  disparo?: 'entra' | 'ataca'; // trampas; objetivo: la criatura que la activó
  efectos?: Efecto[]; // hechizos y trampas
}

const lista: Carta[] = [
  // Brasa: agresiva, gana tempo destruyendo.
  { id: 'chispa', nombre: 'Chispa', faccion: 'brasa', tipo: 'criatura', costo: 1, ataque: 1, vida: 1, veloz: true, evoluciona: { condicion: 'golpea', n: 1, a: 'llamarada' } },
  { id: 'llamarada', nombre: 'Llamarada', faccion: 'brasa', tipo: 'criatura', costo: 1, ataque: 3, vida: 2, veloz: true, esEvolucion: true },
  { id: 'zorro', nombre: 'Zorro de ceniza', faccion: 'brasa', tipo: 'criatura', costo: 2, ataque: 3, vida: 2, evoluciona: { condicion: 'derrota', n: 1, a: 'zorro2' } },
  { id: 'zorro2', nombre: 'Zorro incandescente', faccion: 'brasa', tipo: 'criatura', costo: 2, ataque: 4, vida: 4, esEvolucion: true },
  { id: 'salamandra', nombre: 'Salamandra', faccion: 'brasa', tipo: 'criatura', costo: 3, ataque: 3, vida: 3, evoluciona: { condicion: 'sobrevive', n: 1, a: 'salamandra2' } },
  { id: 'salamandra2', nombre: 'Salamandra ígnea', faccion: 'brasa', tipo: 'criatura', costo: 3, ataque: 4, vida: 4, esEvolucion: true, alEvolucionar: [{ e: 'danoRival', n: 1 }] },
  { id: 'herrero', nombre: 'Herrero de lava', faccion: 'brasa', tipo: 'criatura', costo: 3, ataque: 2, vida: 4, alEntrar: [{ e: 'potenciarOtras', ataque: 1 }] },
  { id: 'toro', nombre: 'Toro de brasa', faccion: 'brasa', tipo: 'criatura', costo: 4, ataque: 4, vida: 3, arrollar: true, evoluciona: { condicion: 'derrota', n: 1, a: 'toro2' } },
  { id: 'toro2', nombre: 'Toro volcánico', faccion: 'brasa', tipo: 'criatura', costo: 4, ataque: 6, vida: 5, arrollar: true, esEvolucion: true },
  { id: 'dragon', nombre: 'Dragón de escoria', faccion: 'brasa', tipo: 'criatura', costo: 6, ataque: 5, vida: 5, alEntrar: [{ e: 'dano', n: 3 }] },
  { id: 'flecha', nombre: 'Flecha de fuego', faccion: 'brasa', tipo: 'hechizo', costo: 2, objetivo: 'enemigo', efectos: [{ e: 'dano', n: 3, nJugador: 2 }] },
  { id: 'furia', nombre: 'Furia', faccion: 'brasa', tipo: 'hechizo', costo: 1, objetivo: 'criaturaPropia', efectos: [{ e: 'potenciar', ataque: 2, veloz: true }] },
  { id: 'suelo', nombre: 'Suelo ardiente', faccion: 'brasa', tipo: 'trampa', costo: 1, disparo: 'entra', efectos: [{ e: 'dano', n: 2 }] },
  { id: 'contragolpe', nombre: 'Contragolpe', faccion: 'brasa', tipo: 'trampa', costo: 2, disparo: 'ataca', efectos: [{ e: 'dano', n: 4 }] },

  // Marea: resiste, roba cartas y crece hasta ser imparable.
  { id: 'medusa', nombre: 'Medusa', faccion: 'marea', tipo: 'criatura', costo: 1, ataque: 1, vida: 2, evoluciona: { condicion: 'sobrevive', n: 1, a: 'medusa2' } },
  { id: 'medusa2', nombre: 'Medusa lunar', faccion: 'marea', tipo: 'criatura', costo: 1, ataque: 2, vida: 4, esEvolucion: true },
  { id: 'cangrejo', nombre: 'Cangrejo centinela', faccion: 'marea', tipo: 'criatura', costo: 2, ataque: 1, vida: 3, coraza: 1, evoluciona: { condicion: 'combate', n: 1, a: 'cangrejo2' } },
  { id: 'cangrejo2', nombre: 'Cangrejo coloso', faccion: 'marea', tipo: 'criatura', costo: 2, ataque: 3, vida: 5, coraza: 1, esEvolucion: true },
  { id: 'sirena', nombre: 'Sirena', faccion: 'marea', tipo: 'criatura', costo: 3, ataque: 2, vida: 4, alEntrar: [{ e: 'robar', n: 1 }] },
  { id: 'tiburon', nombre: 'Tiburón', faccion: 'marea', tipo: 'criatura', costo: 4, ataque: 4, vida: 4, evoluciona: { condicion: 'derrota', n: 1, a: 'tiburon2' } },
  { id: 'tiburon2', nombre: 'Megalodón', faccion: 'marea', tipo: 'criatura', costo: 4, ataque: 6, vida: 6, arrollar: true, esEvolucion: true },
  { id: 'tortuga', nombre: 'Tortuga antigua', faccion: 'marea', tipo: 'criatura', costo: 5, ataque: 2, vida: 7, evoluciona: { condicion: 'sobrevive', n: 2, a: 'tortuga2' } },
  { id: 'tortuga2', nombre: 'Tortuga isla', faccion: 'marea', tipo: 'criatura', costo: 5, ataque: 5, vida: 9, esEvolucion: true, alEvolucionar: [{ e: 'curar', n: 3 }] },
  { id: 'kraken', nombre: 'Kraken', faccion: 'marea', tipo: 'criatura', costo: 7, ataque: 6, vida: 7, alEntrar: [{ e: 'rebotar' }] },
  { id: 'ola', nombre: 'Ola', faccion: 'marea', tipo: 'hechizo', costo: 2, objetivo: 'criaturaEnemiga', efectos: [{ e: 'rebotar' }] },
  { id: 'bajamar', nombre: 'Bajamar', faccion: 'marea', tipo: 'hechizo', costo: 2, efectos: [{ e: 'curar', n: 4 }, { e: 'robar', n: 1 }] },
  { id: 'remolino', nombre: 'Remolino', faccion: 'marea', tipo: 'trampa', costo: 2, disparo: 'ataca', efectos: [{ e: 'rebotar' }] },
  { id: 'algas', nombre: 'Red de algas', faccion: 'marea', tipo: 'trampa', costo: 1, disparo: 'entra', efectos: [{ e: 'debilitar', n: 1 }, { e: 'dormir' }] },
];

export const CARTAS: Record<string, Carta> = Object.fromEntries(lista.map((c) => [c.id, c]));

const dos = (ids: string[]) => ids.flatMap((i) => [i, i]);
export const MAZOS: Record<Faccion, string[]> = {
  brasa: dos(['chispa', 'zorro', 'salamandra', 'herrero', 'toro', 'dragon', 'flecha', 'furia', 'suelo', 'contragolpe']),
  marea: dos(['medusa', 'cangrejo', 'sirena', 'tiburon', 'tortuga', 'kraken', 'ola', 'bajamar', 'remolino', 'algas']),
};

const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;

// `obj` es cómo se nombra al objetivo según de dónde viene el efecto.
function textoEfecto(x: Efecto, obj: string): string {
  switch (x.e) {
    case 'dano': return `${x.n} de daño a ${obj}${x.nJugador ? `, o ${x.nJugador} al rival` : ''}`;
    case 'danoRival': return `${x.n} de daño al rival`;
    case 'rebotar': return `${obj} vuelve a la mano`;
    case 'potenciar': return `${obj} gana +${x.ataque} de ataque${x.veloz ? ' y Veloz' : ''} este turno`;
    case 'potenciarOtras': return `tus otras criaturas ganan +${x.ataque} de ataque`;
    case 'debilitar': return `${obj} pierde ${x.n} de ataque`;
    case 'dormir': return 'no ataca en su próximo turno';
    case 'curar': return `recuperás ${x.n} de vida`;
    case 'robar': return `robás ${plural(x.n, 'carta', 'cartas')}`;
  }
}

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function textoDe(c: Carta): string {
  const t: string[] = [];
  const claves = [c.veloz && 'Veloz', c.arrollar && 'Arrollar', c.coraza && `Coraza ${c.coraza}`].filter(Boolean);
  if (claves.length) t.push(claves.join(', ') + '.');
  if (c.alEntrar) t.push(`Al entrar: ${c.alEntrar.map((x) => textoEfecto(x, 'la criatura de enfrente')).join(' y ')}.`);
  if (c.alEvolucionar) t.push(`Al evolucionar: ${c.alEvolucionar.map((x) => textoEfecto(x, 'la criatura de enfrente')).join(' y ')}.`);
  if (c.tipo === 'hechizo') {
    const obj = c.objetivo === 'criaturaPropia' ? 'una criatura tuya' : 'una criatura enemiga';
    t.push(mayuscula(c.efectos!.map((x) => textoEfecto(x, obj)).join(' y ')) + '.');
  }
  if (c.tipo === 'trampa') {
    const cuando = c.disparo === 'entra' ? 'Cuando entra una criatura enemiga en este carril' : 'Cuando una criatura enemiga ataca por este carril';
    t.push(`${cuando}: ${c.efectos!.map((x) => textoEfecto(x, 'esa criatura')).join(' y ')}.`);
  }
  if (c.evoluciona) {
    const { condicion, n, a } = c.evoluciona;
    const cond = {
      sobrevive: `sobrevive ${plural(n, 'turno', 'turnos')}`,
      derrota: 'destruye una criatura en combate',
      golpea: 'daña al rival',
      combate: 'sobrevive a un combate',
    }[condicion];
    const f = CARTAS[a];
    const suma = f.arrollar && !c.arrollar ? ', Arrollar' : '';
    const al = f.alEvolucionar ? `, y entonces ${f.alEvolucionar.map((x) => textoEfecto(x, 'la criatura de enfrente')).join(' y ').replace(/^(\d)/, 'hace $1')}` : '';
    t.push(`Si ${cond}, evoluciona a ${f.nombre} (${f.ataque}/${f.vida}${suma})${al}.`);
  }
  return t.join(' ');
}
