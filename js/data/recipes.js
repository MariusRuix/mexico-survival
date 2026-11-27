// Recetas de crafteo (Fase 2). Cada receta pasa `hours` de tiempo de juego.
// needs: ingredientes que se consumen { itemId: cantidad }.
// tools: herramientas que deben estar en el inventario { itemId: desgaste por uso (puntos de durabilidad, 0 = no se gasta) }.
// makes: resultado { itemId: cantidad }. needsFire: requiere una fogata encendida aquí. fire: enciende una fogata de N horas.
export const RECIPES = {
  fogata:        { id: 'fogata', name: 'Encender fogata', hours: 0.5, needs: { lena: 2 }, tools: { encendedor: 10 }, makes: {}, fire: 8 },
  hervir_agua:   { id: 'hervir_agua', name: 'Hervir agua', hours: 0.25, needs: { agua_sucia: 1 }, needsFire: true, makes: { agua_purificada: 1 } },
  filtro_casero: { id: 'filtro_casero', name: 'Armar filtro casero', hours: 1, needs: { tela_limpia: 1, carbon_activado: 1, chatarra: 1 }, makes: { filtro_casero: 1 } },
  filtrar_agua:  { id: 'filtrar_agua', name: 'Filtrar agua', hours: 0.25, needs: { agua_sucia: 1 }, tools: { filtro_casero: 25 }, makes: { agua_purificada: 1 } },
  vendas:        { id: 'vendas', name: 'Hacer vendas', hours: 0.25, needs: { tela_limpia: 1, cinta_adhesiva: 1 }, makes: { venda: 2 } },
};
