// Eventos narrativos (Fase 2): reemplazan al incidente menor de la Fase 1, en saqueo y en ruta.
// context: 'saqueo' | 'ruta'. weight: peso relativo. unless: no sale si ya tienes ese estado. good: no es un peligro.
// fx (efectos): stats (número o rango [min, max]), cond (estado nuevo), items { itemId: ±n }, ammo (balas [min, max]),
// lose [categoría, n] (pierdes hasta n unidades de esa categoría), hours (tiempo que pasa), combat (abre el combate táctico).
// choices: opciones del jugador { label, fx, text }. Una opción con ammo pide arma cargada y una con items negativos
// pide tenerlos; la última opción de cada evento no pide nada, para que siempre haya salida.
export const EVENTS = {
  // ---------- Saqueo ----------
  corte: { id: 'corte', context: 'saqueo', weight: 5, text: 'Te cortas con metal oxidado.', fx: { salud: [-10, -5] } },
  vidrio: { id: 'vidrio', context: 'saqueo', weight: 2, unless: 'sangrado', text: 'Un vidrio roto te abre el brazo: estás sangrando.', fx: { cond: 'sangrado' } },
  derrumbe: { id: 'derrumbe', context: 'saqueo', weight: 1, text: 'Parte del techo se viene abajo y te golpea.', fx: { salud: -8, energia: -10 } },
  escondite: { id: 'escondite', context: 'saqueo', weight: 1, good: true, text: 'Detrás de una pared falsa hay un escondite olvidado.', fx: { items: { racion_seca: 1, agua_purificada: 1 } } },
  saqueadores: {
    id: 'saqueadores', context: 'saqueo', weight: 3, text: 'Un grupo de saqueadores te acorrala dentro del edificio.',
    choices: [
      { label: 'Disparar', fx: { ammo: [1, 3] }, text: 'Disparas y los saqueadores huyen.' },
      { label: 'Pelear', fx: { combat: true }, text: 'Te preparas para pelear.' },
      { label: 'Entregar provisiones', fx: { lose: ['consumable', 2] }, text: 'Les das parte de tus provisiones y te dejan ir.' },
      { label: 'Huir', fx: { salud: -12, energia: -10 }, text: 'Escapas por una ventana, herido.' },
    ],
  },
  perro: {
    id: 'perro', context: 'saqueo', weight: 2, text: 'Un perro famélico te gruñe desde la puerta.',
    choices: [
      { label: 'Darle una lata', fx: { items: { lata_frijoles: -1 } }, text: 'Devora la lata y se aleja.' },
      { label: 'Ahuyentarlo', fx: { salud: [-8, -3] }, text: 'Te muerde antes de huir.' },
    ],
  },
  // ---------- Ruta ----------
  tropiezo: { id: 'tropiezo', context: 'ruta', weight: 4, text: 'Tropiezas en el terreno irregular.', fx: { salud: [-8, -4] } },
  alambre: { id: 'alambre', context: 'ruta', weight: 2, unless: 'sangrado', text: 'Un alambre de púas oculto te desgarra la pierna: estás sangrando.', fx: { cond: 'sangrado' } },
  emboscada: {
    id: 'emboscada', context: 'ruta', weight: 3, text: 'Un grupo hostil te embosca en el camino.',
    choices: [
      { label: 'Disparar', fx: { ammo: [1, 3] }, text: 'Disparas y huyen.' },
      { label: 'Pelear', fx: { combat: true }, text: 'Te preparas para pelear.' },
      { label: 'Rodearlos', fx: { hours: 2, energia: -8 }, text: 'Das un largo rodeo hasta perderlos de vista.' },
      { label: 'Correr', fx: { salud: -12, energia: -10 }, text: 'Logras huir, herido.' },
    ],
  },
  viajero: {
    id: 'viajero', context: 'ruta', weight: 2, good: true, text: 'Un viajero exhausto te pide agua.',
    choices: [
      { label: 'Darle agua', fx: { items: { agua_purificada: -1, venda: 1 } }, text: 'Te lo agradece con una venda de su mochila.' },
      { label: 'Seguir tu camino', fx: {}, text: 'Lo dejas atrás.' },
    ],
  },
  auto: {
    id: 'auto', context: 'ruta', weight: 1, good: true, text: 'Hay un auto abandonado a un lado del camino.',
    choices: [
      { label: 'Registrarlo', fx: { hours: 0.5, energia: -5, items: { gasolina: 1, cinta_adhesiva: 1 } }, text: 'Sacas algo de gasolina y cinta.' },
      { label: 'Seguir tu camino', fx: {}, text: 'No vale la pena detenerse.' },
    ],
  },
};
