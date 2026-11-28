import { ITEMS } from '../data/items.js';
import { LOCATIONS, WILD_POOL, BUILDING_DANGER } from '../data/locations.js';
import { rollEvent } from './events.js';
import { log, changeStat, passTime, updateConditions, isDead, isNight, STAT_KEYS, equippedEffect, equipSlot, nearestLocation, buildingAt } from '../state.js';

export const totalWeight = (s) =>
  s.player.inventory.reduce((sum, i) => sum + ITEMS[i.itemId].weight * i.qty, 0);

export function pesoMaxOf(s) {
  const bp = s.player.equipped.backpack;
  return s.player.pesoMax + (bp ? ITEMS[bp].effects.pesoMaxBonus || 0 : 0);
}

export const hasItem = (s, itemId) => s.player.inventory.some((i) => i.itemId === itemId);

export function addItem(s, itemId, qty = 1) {
  const inv = s.player.inventory;
  if (ITEMS[itemId].stackable) {
    const slot = inv.find((i) => i.itemId === itemId);
    if (slot) slot.qty += qty;
    else inv.push({ itemId, qty, durability: 100 });
  } else {
    for (let n = 0; n < qty; n++) inv.push({ itemId, qty: 1, durability: 100 });
  }
}

// Quita 1 unidad de la entrada idx; desequipa si era la última copia equipada.
function removeOne(s, idx) {
  const inv = s.player.inventory;
  const entry = inv[idx];
  if (--entry.qty <= 0) inv.splice(idx, 1);
  const eq = s.player.equipped;
  for (const k in eq) if (eq[k] === entry.itemId && !hasItem(s, entry.itemId)) eq[k] = null;
}

// Quita qty unidades de un ítem (de cualquier entrada). El llamador verifica que alcancen.
export function removeItem(s, itemId, qty = 1) {
  for (let n = 0; n < qty; n++) {
    const idx = s.player.inventory.findIndex((i) => i.itemId === itemId);
    if (idx < 0) return;
    removeOne(s, idx);
  }
}

// Desgasta una herramienta; al llegar a 0 se pierde esa unidad (en una pila, la siguiente empieza en 100).
export function wearItem(s, itemId, wear) {
  const idx = s.player.inventory.findIndex((i) => i.itemId === itemId);
  const entry = s.player.inventory[idx];
  if (!entry || !wear) return false;
  entry.durability -= wear;
  if (entry.durability > 0) return false;
  entry.durability += 100;
  removeOne(s, idx);
  return true;
}

export function useItem(s, idx) {
  const entry = s.player.inventory[idx];
  if (!entry || isDead(s)) return; // los muertos no se curan
  const item = ITEMS[entry.itemId];
  if (!['consumable', 'medical'].includes(item.category)) return;
  // radiación primero: su reducción puede subir el tope de salud.
  for (const k of ['radiacion', ...STAT_KEYS.filter((k) => k !== 'radiacion')]) {
    if (item.effects[k]) changeStat(s, k, item.effects[k]);
  }
  if (item.effects.cures) s.player.conditions = s.player.conditions.filter((c) => c !== item.effects.cures);
  updateConditions(s);
  removeOne(s, idx);
  log(s, `Usas ${item.name}.`);
}

// Slot del ítem ('weapon' | 'backpack' | 'light' | 'vehicle') o null si no se equipa.
export const canEquip = equipSlot;

export function toggleEquip(s, idx) {
  const entry = s.player.inventory[idx];
  const slot = entry && canEquip(entry.itemId);
  if (!slot) return;
  const eq = s.player.equipped;
  eq[slot] = eq[slot] === entry.itemId ? null : entry.itemId;
  log(s, `${eq[slot] ? 'Equipas' : 'Te quitas'} ${ITEMS[entry.itemId].name}.`);
}

export function dropItem(s, idx) {
  const entry = s.player.inventory[idx];
  if (!entry) return;
  log(s, `Tiras ${ITEMS[entry.itemId].name}.`);
  removeOne(s, idx);
}

// ---------- Saqueo ----------
const pickWeighted = (pool) => {
  let r = Math.random() * pool.reduce((t, p) => t + p[1], 0);
  return pool.find((p) => (r -= p[1]) < 0) || pool[pool.length - 1];
};

// Base de la búsqueda; la luz equipada (effects.searchBonus/extraFindBonus) la mejora.
const FIND_CHANCE = 0.75, EXTRA_CHANCE = 0.35, WILD_FIND_CHANCE = 0.35, WILD_CELL = 0.05;

// Celda de campo abierto (redondeada a 0.05°) donde estás; su progreso vive en exploredBuildings.
export const wildKey = ([lat, lng]) =>
  `wild:${(Math.round(lat / WILD_CELL) * WILD_CELL).toFixed(2)},${(Math.round(lng / WILD_CELL) * WILD_CELL).toFixed(2)}`;

// Búsqueda común a edificios y campo abierto. Devuelve { ok, found: [{itemId, qty}], event, dark, progress, msg }.
function search(s, key, name, pool, danger, baseChance, site = null) {
  if (s.pendingEvent) return { ok: false, msg: 'Primero decide qué hacer con el evento.' };
  const progress = s.exploredBuildings[key] || 0;
  if (progress >= 100) return { ok: false, msg: `${name} ya está agotado.` };
  if (s.player.stats.energia < 5) return { ok: false, msg: 'Estás demasiado agotado para buscar. Descansa.' };

  passTime(s, 0.5);
  changeStat(s, 'energia', -5);
  const next = Math.min(100, progress + 20 + Math.floor(Math.random() * 16));
  s.exploredBuildings[key] = next;

  // Con luz se busca mejor; de noche sin luz, a oscuras (la mitad). Menos botín conforme se agota.
  const bonus = equippedEffect(s, 'searchBonus'), dark = isNight(s.world) && !bonus;
  const findChance = (baseChance + bonus) * (dark ? 0.5 : 1) * (1 - progress / 150);
  const rolls = Math.random() < findChance ? 1 + (Math.random() < EXTRA_CHANCE + equippedEffect(s, 'extraFindBonus')) : 0;
  const found = [];
  for (let n = 0; n < rolls; n++) {
    const [itemId, , max] = pickWeighted(pool);
    const qty = 1 + Math.floor(Math.random() * max);
    addItem(s, itemId, qty);
    found.push({ itemId, qty });
  }
  const names = found.map((f) => `${ITEMS[f.itemId].name} x${f.qty}`).join(', ');
  log(s, `Registras ${name}${dark ? ' a oscuras' : ''} (${next}%): ${names || 'nada útil'}.${next >= 100 ? ' Agotado.' : ''}`);

  // Evento narrativo (antes, incidente menor); si pide una decisión queda en s.pendingEvent.
  const event = Math.random() < danger * 0.03 ? rollEvent(s, 'saqueo', null, site) : null;
  return { ok: true, found, event, dark, progress: next, msg: names || 'No encuentras nada útil.' };
}

export function searchBuilding(s, buildingId) {
  if (isDead(s)) return { ok: false, msg: 'Estás muerto.' };
  const loc = LOCATIONS[s.player.currentLocationId];
  const bld = loc?.buildings.find((x) => x.id === buildingId);
  if (!bld) return { ok: false, msg: 'Ese edificio no está aquí.' };
  if (buildingAt(s)?.id !== bld.id) return { ok: false, msg: `Primero camina hasta ${bld.name}.` };
  return search(s, buildingId, bld.name, bld.lootPool, loc.danger * (BUILDING_DANGER[bld.type] || 1), FIND_CHANCE, bld.type);
}

// "Registrar entorno": solo en campo abierto, limitado por celda; riesgo del terreno más cercano.
export function searchWild(s) {
  if (isDead(s)) return { ok: false, msg: 'Estás muerto.' };
  if (s.player.currentLocationId) return { ok: false, msg: 'Aquí hay edificios: regístralos.' };
  return search(s, wildKey(s.player.pos), 'el entorno', WILD_POOL, nearestLocation(s.player.pos).danger, WILD_FIND_CHANCE);
}
