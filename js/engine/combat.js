// Combate táctico por turnos (Fase 3): cuadrícula COLS×ROWS, AP puntos de acción, coberturas y enemigos.
// El combate vive fuera del GameState (no se guarda a mitad): la UI lo guarda en memoria. Sí modifica s
// (salud, balas, curaciones, botín) y al terminar pasa COMBAT_HOURS.
import { ITEMS } from '../data/items.js';
import { ENEMIES } from '../data/enemies.js';
import { log, changeStat, passTime, isDead, weaponInfo, nearestLocation } from '../state.js';
import { addItem, removeItem, useItem } from './inventory.js';

export const COLS = 8, ROWS = 6, AP = 4;
export const COST = { shoot: 2, melee: 2, heal: 1, flee: 1 }; // moverse: 1 AP por casilla
const FIST = 8; // daño a puño limpio
const MELEE_HIT = 0.9;
const COVER_HIT = { 1: 0.25, 2: 0.5 }; // cobertura media / total: cuánto baja el acierto
const COMBAT_HOURS = 0.25;

const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const key = (x, y) => `${x},${y}`;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); // 8 direcciones
export const alive = (c) => c.foes.filter((f) => f.hp > 0);
export const foeAt = (c, x, y) => c.foes.find((f) => f.hp > 0 && f.x === x && f.y === y);
const say = (c, msg) => c.log.push(msg);

// Daño cuerpo a cuerpo: el mejor effects.melee de lo que llevas (no hace falta equiparlo), o los puños.
export const meleeDamage = (s) =>
  s.player.inventory.reduce((best, i) => Math.max(best, ITEMS[i.itemId].effects.melee || 0), FIST);
// Arma de fuego equipada con balas, o null.
export function gun(s) {
  const w = weaponInfo(s);
  return w?.ammoId && w.ammo > 0 && w.item.effects.damage ? w : null;
}

// Enemigos según el peligro del lugar: 1–2 (peligro 1–2), 2–3 (3), 3–4 (4–5). Militares solo en edificios militares.
const foeCount = (danger) => (danger <= 2 ? rint(1, 2) : danger === 3 ? rint(2, 3) : rint(3, 4));
const foeType = (site) => (site === 'militar' && Math.random() < 0.5 ? 'militar' : Math.random() < 0.25 ? 'perro' : 'saqueador');

// context: 'saqueo' | 'ruta' (cambia el aspecto de las coberturas). site: tipo de edificio. dest: viaje interrumpido.
export function startCombat(s, { context = 'ruta', site = null, dest = null } = {}) {
  const used = new Set();
  const place = (x0, x1) => {
    let x, y;
    do { x = rint(x0, x1); y = rint(0, ROWS - 1); } while (used.has(key(x, y)));
    used.add(key(x, y));
    return { x, y };
  };
  const you = { ...place(0, 0), ap: AP };
  const foes = Array.from({ length: foeCount(nearestLocation(s.player.pos).danger) }, () => {
    const type = foeType(site);
    return { type, hp: ENEMIES[type].hp, ...place(COLS - 3, COLS - 1) };
  });
  const cover = {}; // "x,y" → 1 (media, se puede pasar) | 2 (total, bloquea el paso)
  for (let i = 0; i < 7; i++) { const p = place(1, COLS - 2); cover[key(p.x, p.y)] = Math.random() < 0.6 ? 1 : 2; }
  const c = { context, site, dest, you, foes, cover, log: [], over: null, loot: [] };
  say(c, `${foes.length} enemigo${foes.length > 1 ? 's' : ''}: ${foes.map((f) => ENEMIES[f.type].name).join(', ')}.`);
  return c;
}

// Cobertura del objetivo frente al tirador: la mejor casilla de cobertura pegada al objetivo y del lado del tirador.
export function coverOf(c, target, shooter) {
  let best = 0;
  for (const [dx, dy] of STEPS) {
    const v = c.cover[key(target.x + dx, target.y + dy)];
    if (v && dx * (shooter.x - target.x) + dy * (shooter.y - target.y) > 0) best = Math.max(best, v);
  }
  return best;
}
// Probabilidad de acierto a distancia: 90% − 7% por casilla − cobertura, × puntería del tirador (mínimo 5%).
export const hitChance = (c, from, to, aim = 1) =>
  Math.max(0.05, (0.9 - 0.07 * dist(from, to) - (COVER_HIT[coverOf(c, to, from)] || 0)) * aim);

const blocked = (c, x, y) => x < 0 || y < 0 || x >= COLS || y >= ROWS || c.cover[key(x, y)] === 2
  || !!foeAt(c, x, y) || (c.you.x === x && c.you.y === y);

// Pasos desde from hasta cada casilla libre (búsqueda en anchura, 8 direcciones).
export function steps(c, from) {
  const out = new Map([[key(from.x, from.y), 0]]);
  const queue = [from];
  while (queue.length) {
    const p = queue.shift(), d = out.get(key(p.x, p.y));
    for (const [dx, dy] of STEPS) {
      const x = p.x + dx, y = p.y + dy;
      if (out.has(key(x, y)) || blocked(c, x, y)) continue;
      out.set(key(x, y), d + 1);
      queue.push({ x, y });
    }
  }
  return out;
}
// Casillas a las que puedes moverte este turno: "x,y" → AP.
export function reachable(c) {
  const m = steps(c, c.you);
  m.delete(key(c.you.x, c.you.y));
  for (const [k, d] of m) if (d > c.you.ap) m.delete(k);
  return m;
}
export const onEdge = (c) => c.you.x === 0 || c.you.y === 0 || c.you.x === COLS - 1 || c.you.y === ROWS - 1;

const fail = (msg) => ({ ok: false, msg });
const ready = (c, ap) => (c.over ? 'El combate terminó.' : c.you.ap < ap ? 'No te alcanzan los AP.' : null);

export function moveTo(c, x, y) {
  if (c.over) return fail('El combate terminó.');
  const d = reachable(c).get(key(x, y));
  if (!d) return fail('No llegas ahí.');
  Object.assign(c.you, { x, y, ap: c.you.ap - d });
  return { ok: true };
}

// Daño a un enemigo; si muere, revisa la victoria.
function hurt(s, c, f, dmg, verb) {
  f.hp = Math.max(0, f.hp - dmg);
  say(c, `${verb} al ${ENEMIES[f.type].name.toLowerCase()}: −${dmg}${f.hp ? ` (le quedan ${f.hp})` : '. Cae.'}`);
  if (!alive(c).length) finish(s, c, 'win');
}

export function shoot(s, c, i) {
  const f = c.foes[i], w = gun(s), why = ready(c, COST.shoot);
  if (why) return fail(why);
  if (!w) return fail('No tienes arma de fuego con balas.');
  if (!f || f.hp <= 0) return fail('No hay a quién disparar.');
  const p = hitChance(c, c.you, f);
  c.you.ap -= COST.shoot;
  removeItem(s, w.ammoId, 1);
  if (Math.random() < p) hurt(s, c, f, w.item.effects.damage, 'Le das');
  else say(c, `Fallas el disparo (${Math.round(p * 100)}%).`);
  return { ok: true };
}

export function melee(s, c, i) {
  const f = c.foes[i], why = ready(c, COST.melee);
  if (why) return fail(why);
  if (!f || f.hp <= 0 || dist(c.you, f) !== 1) return fail('Tienes que estar junto al enemigo.');
  c.you.ap -= COST.melee;
  if (Math.random() < MELEE_HIT) hurt(s, c, f, meleeDamage(s), 'Golpeas');
  else say(c, 'Fallas el golpe.');
  return { ok: true };
}

// Curarse con un ítem médico que dé salud (venda, botiquín).
export const healItems = (s) => [...new Set(s.player.inventory.map((i) => i.itemId))]
  .filter((id) => ITEMS[id].category === 'medical' && ITEMS[id].effects.salud > 0);
export function heal(s, c, itemId) {
  const why = ready(c, COST.heal);
  if (why) return fail(why);
  const idx = s.player.inventory.findIndex((i) => i.itemId === itemId);
  if (idx < 0 || !healItems(s).includes(itemId)) return fail('No tienes eso.');
  c.you.ap -= COST.heal;
  useItem(s, idx);
  say(c, `Usas ${ITEMS[itemId].name}.`);
  return { ok: true };
}

// Huir desde el borde: los enemigos tienen un último turno mientras escapas.
export function flee(s, c) {
  const why = ready(c, COST.flee);
  if (why) return fail(why);
  if (!onEdge(c)) return fail('Solo puedes huir desde el borde.');
  c.you.ap -= COST.flee;
  say(c, 'Corres hacia la salida…');
  for (const f of alive(c)) { foeTurn(s, c, f); if (c.over) return { ok: true }; }
  finish(s, c, 'fled');
  return { ok: true };
}

// Turno enemigo: los perros se acercan y muerden; los demás disparan si tienen buen tiro (≥ 35%) o se acercan.
function foeTurn(s, c, f) {
  const e = ENEMIES[f.type];
  let ap = e.ap;
  while (ap > 0 && !c.over) {
    const d = dist(f, c.you);
    const canHit = e.range === 1 ? d === 1 : d <= e.range && hitChance(c, f, c.you, e.aim) >= 0.35;
    if (canHit && ap >= 2) {
      ap -= 2;
      const p = e.range === 1 ? MELEE_HIT * e.aim : hitChance(c, f, c.you, e.aim);
      if (Math.random() < p) {
        const dmg = rint(...e.dmg);
        changeStat(s, 'salud', -dmg);
        say(c, `${e.name} te ${e.range === 1 ? 'muerde' : 'da'}: −${dmg} salud.`);
        if (isDead(s)) finish(s, c, 'dead');
      } else say(c, `${e.name} falla.`);
      continue;
    }
    if (canHit) break; // le queda 1 AP y ya está en posición
    // Un paso hacia ti: la casilla libre vecina más cercana según la distancia desde tu posición.
    const map = steps(c, c.you);
    let best = null, bestD = Infinity;
    for (const [dx, dy] of STEPS) {
      const x = f.x + dx, y = f.y + dy, v = map.get(key(x, y));
      if (v !== undefined && v > 0 && v < bestD) { best = { x, y }; bestD = v; }
    }
    if (!best || bestD >= (map.get(key(f.x, f.y)) ?? Infinity)) break;
    Object.assign(f, best);
    ap--;
  }
}

export function endTurn(s, c) {
  if (c.over) return fail('El combate terminó.');
  for (const f of alive(c)) { foeTurn(s, c, f); if (c.over) break; }
  if (!c.over) { c.you.ap = AP; say(c, '— Tu turno —'); }
  return { ok: true };
}

// Fin del combate: pasa el tiempo, botín de los caídos si ganaste y resumen en la bitácora.
function finish(s, c, result) {
  c.over = result;
  if (result === 'dead') { log(s, '⚠ Caes en combate. Has muerto.'); return; }
  if (result === 'win') {
    for (const f of c.foes) {
      for (const [itemId, p, [a, b]] of ENEMIES[f.type].loot) {
        if (Math.random() >= p) continue;
        const qty = rint(a, b);
        addItem(s, itemId, qty);
        const got = c.loot.find((l) => l.itemId === itemId);
        if (got) got.qty += qty; else c.loot.push({ itemId, qty });
      }
    }
  }
  passTime(s, COMBAT_HOURS);
  const loot = c.loot.map((l) => `${ITEMS[l.itemId].name} x${l.qty}`).join(', ');
  log(s, result === 'win' ? `Ganas el combate.${loot ? ` Botín: ${loot}.` : ''}` : '⚠ Huyes del combate.');
}
