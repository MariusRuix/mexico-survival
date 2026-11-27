// Catálogo de ítems (Fase 1). effects: cambios en stats, pesoMaxBonus, cures, daño/munición.
export const ITEMS = {
  agua_purificada: { id: 'agua_purificada', name: 'Agua purificada', category: 'consumable', weight: 0.5, stackable: true, effects: { sed: 30 } },
  agua_sucia:      { id: 'agua_sucia', name: 'Agua sucia', category: 'consumable', weight: 0.5, stackable: true, effects: { sed: 20, salud: -6, radiacion: 3 } },
  lata_frijoles:   { id: 'lata_frijoles', name: 'Lata de frijoles', category: 'consumable', weight: 0.4, stackable: true, effects: { hambre: 25 } },
  racion_seca:     { id: 'racion_seca', name: 'Ración seca', category: 'consumable', weight: 0.3, stackable: true, effects: { hambre: 35, energia: 5 } },
  pastillas_yodo:  { id: 'pastillas_yodo', name: 'Pastillas de yodo', category: 'medical', weight: 0.05, stackable: true, effects: { radiacion: -15 } },
  carbon_activado: { id: 'carbon_activado', name: 'Carbón activado', category: 'medical', weight: 0.2, stackable: true, effects: { radiacion: -8 } },
  venda:           { id: 'venda', name: 'Venda', category: 'medical', weight: 0.1, stackable: true, effects: { salud: 5, cures: 'sangrado' } },
  botiquin:        { id: 'botiquin', name: 'Botiquín', category: 'medical', weight: 1.0, stackable: true, effects: { salud: 40, cures: 'sangrado' } },
  chatarra:        { id: 'chatarra', name: 'Chatarra', category: 'material', weight: 1.5, stackable: true, effects: {} },
  cinta_adhesiva:  { id: 'cinta_adhesiva', name: 'Cinta adhesiva', category: 'material', weight: 0.2, stackable: true, effects: {} },
  gasolina:        { id: 'gasolina', name: 'Gasolina (1 L)', category: 'fuel', weight: 0.8, stackable: true, effects: {} },
  pistola_9mm:     { id: 'pistola_9mm', name: 'Pistola 9mm', category: 'weapon', weight: 1.0, stackable: false, effects: { damage: 25, ammo: 'municion_9mm' } },
  municion_9mm:    { id: 'municion_9mm', name: 'Munición 9mm', category: 'ammo', weight: 0.02, stackable: true, effects: {} },
  mochila_ligera:  { id: 'mochila_ligera', name: 'Mochila ligera', category: 'gear', weight: 0.8, stackable: false, effects: { pesoMaxBonus: 10 } },
  linterna:        { id: 'linterna', name: 'Linterna', category: 'gear', weight: 0.4, stackable: false, effects: { nightSpeed: 0.85, searchBonus: 0.15, extraFindBonus: 0.2 } },
};
