// Enemigos del combate táctico (Fase 3). hp: vida. ap: puntos de acción por turno. dmg: daño [min, max].
// range: alcance en casillas (1 = cuerpo a cuerpo). aim: multiplica su probabilidad de acierto.
// loot: [itemId, probabilidad, [min, max]] que deja al morir. plural: para el aviso del evento ("2 saqueadores").
export const ENEMIES = {
  saqueador: {
    id: 'saqueador', name: 'Saqueador', plural: 'saqueadores', hp: 40, ap: 3, dmg: [5, 10], range: 6, aim: 0.8,
    loot: [['municion_9mm', 0.7, [1, 4]], ['lata_frijoles', 0.3, [1, 1]], ['agua_purificada', 0.3, [1, 1]], ['venda', 0.2, [1, 1]]],
  },
  perro: { id: 'perro', name: 'Perro', plural: 'perros', hp: 20, ap: 4, dmg: [4, 8], range: 1, aim: 1, loot: [] }, // antes 25 HP, 5 AP, 6–10
  militar: {
    id: 'militar', name: 'Militar', plural: 'militares', hp: 60, ap: 4, dmg: [10, 16], range: 8, aim: 1,
    loot: [['municion_9mm', 0.9, [3, 8]], ['racion_seca', 0.4, [1, 1]], ['botiquin', 0.2, [1, 1]]],
  },
};

// Grupo enemigo según el peligro: 1–2 (peligro 1–2), 2–3 (3), 3–4 (4–5). Cada uno es perro (25%) o saqueador;
// en edificios militares, la mitad son militares. Se sortea al aparecer el evento para avisar antes de pelear.
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export function rollFoes(danger, site = null) {
  const n = danger <= 2 ? rint(1, 2) : danger === 3 ? rint(2, 3) : rint(3, 4);
  return Array.from({ length: n }, () =>
    (site === 'militar' && Math.random() < 0.5 ? 'militar' : Math.random() < 0.25 ? 'perro' : 'saqueador'));
}
