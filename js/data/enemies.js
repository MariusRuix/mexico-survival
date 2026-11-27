// Enemigos del combate táctico (Fase 3). hp: vida. ap: puntos de acción por turno. dmg: daño [min, max].
// range: alcance en casillas (1 = cuerpo a cuerpo). aim: multiplica su probabilidad de acierto.
// loot: [itemId, probabilidad, [min, max]] que deja al morir.
export const ENEMIES = {
  saqueador: {
    id: 'saqueador', name: 'Saqueador', hp: 40, ap: 3, dmg: [5, 10], range: 6, aim: 0.8,
    loot: [['municion_9mm', 0.7, [1, 4]], ['lata_frijoles', 0.3, [1, 1]], ['agua_purificada', 0.3, [1, 1]], ['venda', 0.2, [1, 1]]],
  },
  perro: { id: 'perro', name: 'Perro', hp: 25, ap: 5, dmg: [6, 10], range: 1, aim: 1, loot: [] },
  militar: {
    id: 'militar', name: 'Militar', hp: 60, ap: 4, dmg: [10, 16], range: 8, aim: 1,
    loot: [['municion_9mm', 0.9, [3, 8]], ['racion_seca', 0.4, [1, 1]], ['botiquin', 0.2, [1, 1]]],
  },
};
