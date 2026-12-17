// Pantalla: dibuja el estado, traduce toques en acciones y anima los eventos del motor.
import { CARTAS, MAZOS, textoDe, type Carta, type Faccion } from './cartas.ts';
import { acciones, aplicar, ataqueDe, nuevaPartida, puedeAtacar, vidaDe, CARRILES, ENERGIA_MAX, type Accion, type Criatura, type Estado, type Evento, type Lado } from './motor.ts';
import { pensar, type Nivel } from './ia.ts';
import { arte, figura } from './arte.ts';

const $ = (id: string) => document.getElementById(id)!;
const FACCION = { brasa: { nombre: 'Brasa', lema: 'Ataca rápido y crece destruyendo.', cara: 'dragon' }, marea: { nombre: 'Marea', lema: 'Aguanta, devuelve criaturas y crece con el tiempo.', cara: 'kraken' } };
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Eleccion = { k: 'mano'; uid: number } | { k: 'campo'; p: Lado; carril: number } | { k: 'trampa'; carril: number } | null;
let estado: Estado | null = null;
let nivel: Nivel = 'normal';
let eleccion: Eleccion = null;
let ocupado = false;
let mensaje = '';
let registro: string[] = [];
let marca = { ganadas: 0, perdidas: 0 };
let ronda = 0; // cambia al empezar otra partida: corta animaciones viejas

// --- Guardado ---
const CLAVE = 'brasa-y-marea';
const datos = () => ({ estado, nivel, registro: registro.slice(-60), marca });
function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(datos())); } catch { /* sin almacenamiento */ } }
function cargar(d: any) {
  if (!d) return;
  estado = d.estado ?? null; nivel = d.nivel ?? 'normal'; registro = d.registro ?? []; marca = d.marca ?? marca;
}

// --- Dibujo ---
const enMano = (s: Estado, uid: number) => s.jugadores[0].mano.find((c) => c.uid === uid);
const detalle = (c: Carta) => `<b>${c.nombre}</b>${c.tipo === 'criatura' ? ` ${c.ataque}/${c.vida}` : c.tipo === 'hechizo' ? ', hechizo' : ', trampa'}. ${textoDe(c)}`;

// Acciones posibles con lo que está elegido, según dónde se toque.
function opciones(): Map<string, Accion> {
  const r = new Map<string, Accion>();
  if (!estado || !eleccion || ocupado || estado.activo !== 0) return r;
  for (const a of acciones(estado)) {
    if (a.t === 'atacar' && eleccion.k === 'campo' && eleccion.p === 0 && a.carril === eleccion.carril) { r.set(`1:${a.carril}`, a); r.set('boton', a); }
    if (a.t === 'jugar' && eleccion.k === 'mano' && a.uid === eleccion.uid) {
      if (a.objetivo) r.set(`${a.objetivo.p}:${a.objetivo.carril}`, a);
      else if (a.carril !== undefined) r.set(CARTAS[enMano(estado, a.uid)!.carta].tipo === 'trampa' ? `t:${a.carril}` : `0:${a.carril}`, a);
      else r.set('boton', a);
    }
  }
  return r;
}

function htmlCriatura(c: Criatura, p: Lado, carril: number, blanco: boolean, turnoMio: boolean): string {
  const k = CARTAS[c.carta], atq = ataqueDe(c), lista = p === 0 && turnoMio && puedeAtacar(c);
  const elegida = eleccion?.k === 'campo' && eleccion.p === p && eleccion.carril === carril;
  const jugandoEncima = blanco && p === 0 && eleccion?.k === 'mano' && CARTAS[enMano(estado!, eleccion.uid)?.carta ?? '']?.tipo === 'criatura';
  const cinta = jugandoEncima ? 'Reemplazar' : c.dormida ? 'Dormida' : lista ? 'Lista' : c.reciente && p === 0 ? 'Recién llega' : '';
  const clase = ['hueco criatura', blanco && 'blanco', elegida && 'elegida', lista && 'lista', p === 0 && c.agotada && 'agotada'].filter(Boolean).join(' ');
  return `<button class="${clase}" data-a="campo" data-p="${p}" data-c="${carril}" data-f="${p}:${carril}" aria-label="${p ? 'Rival' : 'Tuya'}: ${k.nombre}, ataque ${atq}, vida ${vidaDe(c)}${cinta ? ', ' + cinta : ''}">
    <span class="dib">${arte(c.carta)}${cinta ? `<span class="cinta">${cinta}</span>` : ''}</span>
    <span class="pie"><span class="num atq ${atq > k.ataque! ? 'sube' : atq < k.ataque! ? 'baja' : ''}">${atq}</span><span class="nom">${k.nombre}</span><span class="num vid ${c.dano ? 'herida' : ''}">${Math.max(0, vidaDe(c))}</span></span></button>`;
}

function htmlLado(s: Estado, p: Lado, ops: Map<string, Accion>): string {
  return CARRILES.map((i) => {
    const l = s.jugadores[p].carriles[i], blanco = ops.has(`${p}:${i}`), blancoT = p === 0 && ops.has(`t:${i}`);
    const campo = l.criatura
      ? htmlCriatura(l.criatura, p, i, blanco, s.activo === 0 && !ocupado)
      : `<button class="hueco vacio ${blanco ? 'blanco' : ''}" data-a="campo" data-p="${p}" data-c="${i}" data-f="${p}:${i}" ${blanco ? '' : 'tabindex="-1"'} aria-label="Carril ${i + 1} ${p ? 'del rival' : 'tuyo'}, vacío">${blanco ? (p ? 'Atacar al rival' : 'Jugar acá') : ''}</button>`;
    const trampa = l.trampa
      ? `<button class="hueco trampa" data-a="trampa" data-p="${p}" data-c="${i}" data-f="t${p}:${i}">${p ? 'Trampa oculta' : CARTAS[l.trampa].nombre}</button>`
      : `<button class="hueco vacio ${blancoT ? 'blanco' : ''}" data-a="trampa" data-p="${p}" data-c="${i}" data-f="t${p}:${i}" ${blancoT ? '' : 'tabindex="-1"'} aria-label="Lugar de trampa ${i + 1} ${p ? 'del rival' : 'tuyo'}, vacío">${blancoT ? 'Colocar acá' : ''}</button>`;
    return `<div class="carril">${p ? trampa + campo : campo + trampa}</div>`;
  }).join('');
}

function htmlBarra(s: Estado, p: Lado, blanco: boolean): string {
  const j = s.jugadores[p];
  const pips = Array.from({ length: ENERGIA_MAX }, (_, i) => `<i class="${i < j.energia ? 'hay' : i < j.energiaMax ? 'gastada' : ''}"></i>`).join('');
  return `<button class="vida ${blanco ? 'blanco' : ''}" data-a="jugador" data-p="${p}" data-f="${p}:-1" aria-label="Vida ${p ? 'del rival' : 'tuya'}: ${j.vida}"><b>${j.vida}</b><span>${p ? 'Rival' : 'Vos'}<br>${FACCION[j.faccion].nombre}</span></button>
    <span class="energia" role="img" aria-label="Energía ${j.energia} de ${j.energiaMax}">${pips}</span>
    <span class="datos">${p ? `<span>Mano ${j.mano.length}</span> <span>Mazo ${j.mazo.length}</span>` : `<span>Energía ${j.energia}</span> <span>Mazo ${j.mazo.length}</span>`}</span>
    ${p ? '<button class="btn sec" data-a="menu" data-f="menu">Menú</button>' : ''}`;
}

function htmlNaipe(uid: number, id: string, s: Estado): string {
  const c = CARTAS[id], cara = c.costo > s.jugadores[0].energia;
  const pie = c.tipo === 'criatura' ? `<span class="num atq">${c.ataque}</span><span class="num vid">${c.vida}</span>` : `<span class="tipo">${c.tipo === 'hechizo' ? 'Hechizo' : 'Trampa'}</span>`;
  return `<button class="naipe ${cara ? 'cara' : ''} ${eleccion?.k === 'mano' && eleccion.uid === uid ? 'elegida' : ''}" data-a="mano" data-u="${uid}" data-f="m${uid}" aria-label="${c.nombre}, cuesta ${c.costo}. ${textoDe(c)}">${arte(id)}<span class="costo">${c.costo}</span><span class="nom">${c.nombre}</span><span class="pie">${pie}</span></button>`;
}

function textoInfo(s: Estado, ops: Map<string, Accion>): string {
  if (eleccion?.k === 'mano') {
    const id = enMano(s, eleccion.uid)?.carta;
    if (id) {
      const c = CARTAS[id];
      const falta = c.costo - s.jugadores[0].energia;
      const pista = ocupado || s.activo !== 0 ? '' : falta > 0 ? ` Te falta ${falta} de energía.` : !ops.size ? ' Ahora no tiene objetivo.' : '';
      return detalle(c) + pista;
    }
  }
  if (eleccion?.k === 'campo') {
    const c = s.jugadores[eleccion.p].carriles[eleccion.carril].criatura;
    if (c) return detalle(CARTAS[c.carta]);
  }
  if (eleccion?.k === 'trampa') {
    const t = s.jugadores[0].carriles[eleccion.carril].trampa;
    if (t) return detalle(CARTAS[t]);
  }
  if (mensaje) return mensaje;
  return s.activo === 0 ? 'Es tu turno. Tocá una carta para ver qué hace, o una criatura lista para atacar.' : 'Juega el rival.';
}

function pintar(s: Estado = estado!) {
  const foco = (document.activeElement as HTMLElement | null)?.dataset?.f;
  const ops = opciones();
  $('barraRival').className = 'barra ' + s.jugadores[1].faccion; $('barraRival').innerHTML = htmlBarra(s, 1, ops.has('1:-1'));
  $('rival').className = 'lado ' + s.jugadores[1].faccion; $('rival').innerHTML = htmlLado(s, 1, ops);
  $('mio').className = 'lado ' + s.jugadores[0].faccion; $('mio').innerHTML = htmlLado(s, 0, ops);
  $('barraMia').className = 'barra ' + s.jugadores[0].faccion; $('barraMia').innerHTML = htmlBarra(s, 0, false);
  const x = $('mano').scrollLeft;
  $('mano').className = s.jugadores[0].faccion; $('mano').innerHTML = s.jugadores[0].mano.map((c) => htmlNaipe(c.uid, c.carta, s)).join('');
  $('mano').scrollLeft = x;
  $('info').innerHTML = textoInfo(s, ops);
  const b = ops.get('boton');
  $('acc').innerHTML = (b ? `<button class="btn" data-a="boton" data-f="boton">${b.t === 'atacar' ? 'Atacar' : 'Jugar'}</button>` : '')
    + `<button class="btn ${b ? 'sec' : ''}" data-a="fin" data-f="fin" ${ocupado || s.activo !== 0 ? 'disabled' : ''}>Terminar turno</button>`;
  if (foco) document.querySelector<HTMLElement>(`[data-f="${foco}"]`)?.focus({ preventScroll: true });
}

// --- Eventos y animación ---
const quien = (p: Lado) => (p === 0 ? 'Vos' : 'El rival');
function narrar(e: Evento): string {
  const c = e.carta ? CARTAS[e.carta].nombre : '', yo = e.p === 0;
  switch (e.k) {
    case 'turno': return yo ? 'Empieza tu turno.' : 'Empieza el turno del rival.';
    case 'hechizo': return `${quien(e.p)} ${yo ? 'jugás' : 'juega'} ${c}.`;
    case 'entra': return `${quien(e.p)} ${yo ? 'jugás' : 'juega'} ${c} en el carril ${e.carril! + 1}.`;
    case 'coloca': return `${quien(e.p)} ${yo ? 'colocás' : 'coloca'} una trampa en el carril ${e.carril! + 1}.`;
    case 'ataca': { const a = e.foto?.jugadores[e.p].carriles[e.carril!].criatura; return `${a ? CARTAS[a.carta].nombre : 'Una criatura'} ataca por el carril ${e.carril! + 1}.`; }
    case 'trampa': return `Se activa la trampa ${c} ${yo ? 'tuya' : 'del rival'}.`;
    case 'dano': return e.carril === -1 ? `${quien(e.p)} ${yo ? 'recibís' : 'recibe'} ${e.n} de daño.` : '';
    case 'muere': return `${c} cae.`;
    case 'rebota': return `${c} vuelve a la mano.`;
    case 'evoluciona': return `¡Evoluciona a ${c}!`;
    case 'cura': return `${quien(e.p)} ${yo ? 'recuperás' : 'recupera'} ${e.n} de vida.`;
    case 'fatiga': return `${quien(e.p)} no ${yo ? 'tenés' : 'tiene'} más mazo.`;
    case 'quema': return `Mano llena: ${c} se descarta.`;
    default: return '';
  }
}

const nodo = (p: Lado, carril: number) => document.querySelector<HTMLElement>(`[data-f="${p}:${carril}"]`);
function mover(el: HTMLElement | null, cuadros: Keyframe[], ms: number) {
  if (el && !quieto) el.animate(cuadros, { duration: ms, easing: 'ease-out', fill: 'forwards' });
}
function flotar(el: HTMLElement | null, texto: string) {
  if (!el) return;
  const r = el.getBoundingClientRect(), d = document.createElement('div');
  d.className = 'flota'; d.textContent = texto;
  d.style.left = `${r.left + r.width / 2}px`; d.style.top = `${r.top + r.height / 2}px`;
  document.body.append(d);
  mover(d, [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0, transform: 'translate(-50%,-130%)' }], 900);
  setTimeout(() => d.remove(), 900);
}
async function avisar(html: string, ms: number, corto = false) {
  const a = $('aviso');
  a.innerHTML = `<div class="${corto ? 'corto' : ''}">${html}</div>`; a.hidden = false;
  mover(a.firstElementChild as HTMLElement, [{ transform: 'scale(.8)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 160);
  await esperar(ms);
  a.hidden = true;
}
const avisoCarta = (id: string, titulo: string, ms: number) => avisar(`${arte(id)}<h2>${titulo}</h2><p>${textoDe(CARTAS[id])}</p>`, ms);

async function animar(eventos: Evento[], r: number) {
  for (const e of eventos) {
    if (r !== ronda) return;
    const t = narrar(e);
    if (t) { registro.push(t); mensaje = t; }
    pintar(e.foto!);
    const el = e.carril === undefined ? null : nodo(e.p, e.carril), arriba = e.p === 0 ? -1 : 1;
    switch (e.k) {
      case 'turno': await avisar(`<h2>${e.p === 0 ? 'Tu turno' : 'Turno del rival'}</h2>`, 750, true); break;
      case 'hechizo': e.p === 1 ? await avisoCarta(e.carta!, CARTAS[e.carta!].nombre, 1500) : await esperar(150); break;
      case 'trampa': await avisoCarta(e.carta!, `¡${CARTAS[e.carta!].nombre}!`, 1700); break;
      case 'entra': mover(el, [{ transform: `translateY(${-arriba * 50}px) scale(1.15)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 280); await esperar(e.p ? 650 : 320); break;
      case 'coloca': await esperar(e.p ? 600 : 250); break;
      case 'ataca': mover(el, [{ transform: 'none' }, { transform: `translateY(${arriba * 60}px) scale(1.06)`, zIndex: 5, offset: 0.55 }, { transform: 'none' }], 420); await esperar(260); break;
      case 'dano': flotar(el, e.n ? `-${e.n}` : 'Coraza'); mover(el, [{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'none' }], 240); await esperar(380); break;
      case 'muere': mover(el, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.7) rotate(5deg)' }], 320); await esperar(330); break;
      case 'rebota': mover(el, [{ opacity: 1 }, { opacity: 0, transform: `translateY(${-arriba * 90}px) scale(.8)` }], 380); await esperar(390); break;
      case 'evoluciona': mover(el, [{ transform: 'scale(1)', filter: 'brightness(3)' }, { transform: 'scale(1.14)', filter: 'brightness(1.3)' }, { transform: 'none', filter: 'none' }], 650); await esperar(850); break;
      case 'potencia': flotar(el, `+${e.n}`); await esperar(350); break;
      case 'debilita': flotar(el, `-${e.n} ataque`); await esperar(450); break;
      case 'duerme': flotar(el, 'Duerme'); await esperar(500); break;
      case 'cura': flotar(nodo(e.p, -1), `+${e.n}`); await esperar(450); break;
      case 'fatiga': case 'quema': await esperar(700); break;
      case 'roba': await esperar(140); break;
    }
  }
}

async function hacer(a: Accion) {
  if (!estado || ocupado) return;
  const r = ronda;
  ocupado = true; eleccion = null; mensaje = '';
  await resolver(a, r);
  while (r === ronda && estado.ganador === null && estado.activo === 1) {
    await esperar(350);
    if (r !== ronda) return;
    await resolver(pensar(estado, nivel), r);
  }
  if (r !== ronda) return;
  ocupado = false; mensaje = '';
  if (estado.ganador !== null) terminar(); else pintar();
}
async function resolver(a: Accion, r: number) {
  const res = aplicar(estado!, a, true);
  estado = res.estado; // se guarda ya resuelto, aunque se cierre la página en plena animación
  if (estado.ganador !== null) estado.ganador === 0 ? marca.ganadas++ : marca.perdidas++;
  guardar();
  await animar(res.eventos, r);
}

// --- Pantallas ---
function portada() {
  ronda++; ocupado = false; eleccion = null;
  $('juego').hidden = true; $('fin').hidden = true; $('aviso').hidden = true; $('portada').hidden = false;
  const sigue = estado && estado.ganador === null;
  const mitad = (f: Faccion) => `<div class="mitad ${f}">${figura(FACCION[f].cara)}<div><h2>${FACCION[f].nombre}</h2><p>${FACCION[f].lema}</p><button class="btn" id="con-${f}" data-a="empezar" data-faccion="${f}">Jugar con ${FACCION[f].nombre}</button></div></div>`;
  $('portada').innerHTML = `<div class="mitades">${mitad('brasa')}${mitad('marea')}</div><h1>Brasa y Marea</h1>
    <div class="pie"><div class="nivel" role="radiogroup" aria-label="Dificultad del rival"><span>Rival</span>${(['facil', 'normal'] as Nivel[]).map((n) => `<label><input type="radio" name="nivel" id="nivel-${n}" value="${n}" ${n === nivel ? 'checked' : ''}>${n === 'facil' ? 'Fácil' : 'Normal'}</label>`).join('')}</div>
    ${sigue ? '<button class="btn" data-a="seguir">Seguir la partida</button>' : ''}<button class="btn sec" data-a="menu">Cómo se juega</button>
    ${marca.ganadas + marca.perdidas ? `<span>Ganadas ${marca.ganadas}, perdidas ${marca.perdidas}</span>` : ''}</div>`;
}
function empezar(f: Faccion) {
  estado = nuevaPartida((Math.random() * 2 ** 31) | 0, [f, f === 'brasa' ? 'marea' : 'brasa']);
  registro = [];
  guardar(); seguir();
}
async function seguir() {
  const r = ++ronda;
  $('portada').hidden = true; $('fin').hidden = true; $('juego').hidden = false;
  eleccion = null; mensaje = ''; ocupado = true;
  pintar();
  await avisar(`<h2>${estado!.activo === 0 ? (estado!.turno === 1 ? 'Empezás vos' : 'Tu turno') : estado!.turno === 1 ? 'Empieza el rival' : 'Turno del rival'}</h2>`, 1000, true);
  if (r !== ronda) return;
  ocupado = false;
  if (estado!.activo === 1) hacer(pensar(estado!, nivel)); else pintar();
}
function terminar() {
  const gano = estado!.ganador === 0, j = estado!.jugadores, f = j[estado!.ganador!].faccion;
  pintar();
  $('fin').className = f; $('fin').hidden = false;
  $('fin').innerHTML = `${figura(FACCION[f].cara)}<h2>${gano ? 'Ganaste' : 'Ganó el rival'}</h2><p>${FACCION[f].nombre} se impone en ${Math.ceil(estado!.turno / 2)} rondas, con ${j[estado!.ganador!].vida} de vida.</p>
    <div><button class="btn" id="revancha" data-a="empezar" data-faccion="${j[0].faccion}">Revancha</button><button class="btn sec" data-a="portada">Cambiar de mazo</button></div>`;
  $('revancha').focus();
}
function abrirMenu() {
  $('registro').innerHTML = registro.slice(-60).map((t) => `<li>${t}</li>`).join('');
  $('secRegistro').hidden = $('nueva').hidden = !$('portada').hidden;
  $('cartas').innerHTML = (['brasa', 'marea'] as Faccion[]).map((f) => `<p><b>${FACCION[f].nombre}</b>, 2 copias de cada una</p><div class="galeria">${[...new Set(MAZOS[f])].map((id) => { const c = CARTAS[id]; return `<article>${arte(id)}<span class="costo">${c.costo}</span><p>${detalle(c)}</p></article>`; }).join('')}</div>`).join('');
  ($('menu') as HTMLDialogElement).showModal();
  $('menu').scrollTop = 0;
}

document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-a]');
  if (!b) { if (eleccion && !$('juego').hidden) { eleccion = null; pintar(); } return; }
  const { a, p, c, u, faccion } = b.dataset;
  const menu = $('menu') as HTMLDialogElement;
  if (a === 'empezar') return empezar(faccion as Faccion);
  if (a === 'seguir') return void seguir();
  if (a === 'menu') return abrirMenu();
  if (a === 'cerrar') return menu.close();
  if (a === 'portada') { menu.close(); return portada(); }
  if (!estado) return;
  const ops = opciones();
  if (a === 'fin') return void hacer({ t: 'fin' });
  if (a === 'boton' && ops.has('boton')) return void hacer(ops.get('boton')!);
  const toque = a === 'jugador' ? `${p}:-1` : `${p}:${c}`;
  const directa = (a === 'campo' || a === 'jugador' || a === 'trampa') && (ops.get(toque) ?? (p === '0' ? ops.get(`t:${c}`) : undefined));
  if (directa) return void hacer(directa);
  const nueva: Eleccion = a === 'mano' ? { k: 'mano', uid: +u! }
    : a === 'campo' && estado.jugadores[+p!].carriles[+c!].criatura ? { k: 'campo', p: +p! as Lado, carril: +c! }
    : a === 'trampa' && p === '0' && estado.jugadores[0].carriles[+c!].trampa ? { k: 'trampa', carril: +c! } : null;
  eleccion = JSON.stringify(nueva) === JSON.stringify(eleccion) ? null : nueva;
  if (!ocupado) pintar();
  else if (nueva) $('info').innerHTML = textoInfo(estado, ops);
});
document.addEventListener('change', (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.name === 'nivel') { nivel = t.value as Nivel; guardar(); }
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && eleccion && !ocupado) { eleccion = null; pintar(); } });

// --- Arranque ---
const hot = (window as any).claude?.hot;
hot?.snapshot?.(() => ({ ...datos(), jugando: !$('juego').hidden }));
const arrancar = (d: any) => {
  try { cargar(JSON.parse(localStorage.getItem(CLAVE) ?? 'null')); } catch { /* guardado ilegible: se empieza de cero */ }
  if (d?.jugando) { cargar(d); if (estado && estado.ganador === null) return void seguir(); }
  portada();
};
if (hot?.ready) hot.ready(arrancar); else arrancar(hot?.data);
