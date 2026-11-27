import { ITEMS } from '../data/items.js';
import { RECIPES } from '../data/recipes.js';
import { log, passTime, isDead, absHours, fireHoursLeft } from '../state.js';
import { addItem, removeItem, wearItem, hasItem } from './inventory.js';

const qtyOf = (s, itemId) => s.player.inventory.reduce((n, e) => n + (e.itemId === itemId ? e.qty : 0), 0);

// Lo que le falta a una receta, como textos ("Leña 1/2", "Encendedor", "fogata encendida"). Vacío = se puede.
export function missing(s, id) {
  const r = RECIPES[id], out = [];
  for (const [itemId, n] of Object.entries(r.needs)) if (qtyOf(s, itemId) < n) out.push(`${ITEMS[itemId].name} ${qtyOf(s, itemId)}/${n}`);
  for (const itemId of Object.keys(r.tools || {})) if (!hasItem(s, itemId)) out.push(ITEMS[itemId].name);
  if (r.needsFire && !fireHoursLeft(s)) out.push('fogata encendida');
  return out;
}

// Craftea una receta: consume ingredientes, desgasta herramientas, pasa el tiempo y entrega el resultado.
export function craft(s, id) {
  const r = RECIPES[id];
  if (!r) return { ok: false, msg: 'Receta desconocida.' };
  if (isDead(s)) return { ok: false, msg: 'Estás muerto.' };
  const miss = missing(s, id);
  if (miss.length) return { ok: false, msg: `Te falta: ${miss.join(', ')}.` };

  for (const [itemId, n] of Object.entries(r.needs)) removeItem(s, itemId, n);
  const broken = Object.entries(r.tools || {}).filter(([itemId, wear]) => wearItem(s, itemId, wear)).map(([itemId]) => ITEMS[itemId].name);
  passTime(s, r.hours);
  if (isDead(s)) return { ok: false, msg: 'Moriste.' };
  for (const [itemId, n] of Object.entries(r.makes)) addItem(s, itemId, n);
  if (r.fire) s.world.fire = { pos: [...s.player.pos], until: absHours(s.world) + r.fire };

  const made = Object.entries(r.makes).map(([itemId, n]) => `${ITEMS[itemId].name} ×${n}`).join(', ');
  const msg = `${r.name}${made ? `: ${made}` : ''}${r.fire ? ` (dura ${r.fire} h)` : ''}.${broken.length ? ` Se agota: ${broken.join(', ')}.` : ''}`;
  log(s, msg);
  return { ok: true, msg };
}
