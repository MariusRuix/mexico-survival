# Propuesta de Nuevos Ítems y Mejoras de Equipo — Éxodo Sur

> **Estado:** Documento de diseño para expansión del catálogo base (`15` ítems en `js/data/items.js`).  
> **Objetivo:** Ampliar las decisiones tácticas de peso vs. utilidad, darle más profundidad al saqueo y viaje (incluyendo campo traviesa y clima), y preparar terreno para las Fases 2 (crafteo), 3 (combate `8x6`) y 4 (vehículos).

---

## 1. Saqueo, Visibilidad y Herramientas (`gear`)

Actualmente `linterna` solo mejora la velocidad nocturna (`nightSpeed: 0.85`). Convertir la iluminación y las herramientas en modificadores reales de `searchBuilding()` hace que explorar edificios sea mucho más táctico.

| ID propuesto | Nombre | Peso | Efectos propuestos | Rol / Sinergia |
| :--- | :--- | :---: | :--- | :--- |
| `linterna` *(mejora)* | Linterna | 0.4 kg | `nightSpeed: 0.85`, `lootChanceBonus: 0.10`, `searchIncidentMult: 0.85` | Ya existe en el MVP; además de caminar mejor de noche, mejora un `+10%` la probabilidad de hallar botín y reduce `-15%` los accidentes al buscar en interiores oscuros. |
| `linterna_tactica` | Linterna táctica | 0.5 kg | `nightSpeed: 0.90`, `lootChanceBonus: 0.22`, `extraLootRollChance: 0.20`, `searchIncidentMult: 0.65` | Versión militar/policial rara (loot `militar` / `hospital`). Aumenta mucho la chance de doble objeto y reduce cortes o emboscadas sorpresa al revisar edificios. |
| `lampara_minero` | Lámpara de minero | 0.6 kg | `nightSpeed: 0.88`, `searchProgressBonus: 10`, `lootChanceBonus: 0.15` | Ideal en nodos de `sierra` (Parral, Durango). Acelera el progreso de exploración por búsqueda (`+10%` extra por clic) y permite llevar arma equipada sin penalizar manos libres. |
| `pilas` | Pilas AA/Litio | 0.1 kg | `category: 'material'` / recarga de luz | Apilable. Opcionalmente las linternas pueden consumir durabilidad (`durability`) por hora nocturna o búsqueda, recargable con `pilas` (o crafteo en Fase 2). |
| `palanca` | Barreta / Palanca | 1.8 kg | `lootQtyBonus: 1` en `tienda`/`taller`/`casa`, `damage: 14` | Pesada, pero abre puertas y cajas cerradas: aumenta objetos encontrados o desbloquea un bono en el último 40% del edificio. También sirve como arma cuerpo a cuerpo de respaldo (Fase 3). |
| `kit_ganzuas` | Juego de ganzúas | 0.2 kg | `lootChanceBonus: 0.25` en `farmacia`/`hospital`/`militar` | Muy ligero y consumible por durabilidad; maximiza botín médico o militar sin hacer ruido (no sube el riesgo de incidente). |
| `brujula` | Brújula | 0.15 kg | `offroadSpeedBonus: 0.12`, `offroadDangerMult: 0.80` | Mitiga la penalización de viajar a **campo traviesa** (`0.7×` → `~0.78×` velocidad y menos incidentes por desorientación). |

---

## 2. Protección Ambiental, Radiación y Supervivencia (`gear`)

| ID propuesto | Nombre | Peso | Efectos propuestos | Rol / Sinergia |
| :--- | :--- | :---: | :--- | :--- |
| `mascarilla_n95` | Cubrebocas N95 | 0.05 kg | `radResist: 0.15`, ignora penalización de `tormenta_polvo` en incidentes | Barato y común en `farmacia`/`hospital`. Reduce `15%` la ganancia de radiación ambiental mientras está equipado. |
| `mascara_antigas` | Máscara antigás | 0.9 kg | `radResist: 0.45`, requiere `filtro_carbon` (durabilidad) | Raro (`militar` / `hospital`). Crucial si el frente radiactivo ya te alcanzó (`lat > radiationFrontLat`). |
| `cantimplora` | Cantimplora térmica | 0.3 kg | Reduce el peso efectivo de `agua_purificada` / `agua_sucia` o `-10% sed` al caminar | Útil en el tramo del desierto de Chihuahua (`sed × 1.5`). |
| `saco_dormir` | Saco de dormir | 1.4 kg | `campEnergyBonus: 3`, `campRegenBonus: 1.0` | Al **acampar en campo abierto** o dormir, recupera más energía/salud por hora y reduce riesgo de incidente nocturno. |
| `poncho_impermeable` | Poncho / Lona | 0.7 kg | Protege de `tormenta_polvo` (`speedMult` y `sedMult`) y habilita lluvia en Fase 2 | Preparado para futuros climas (`lluvia_acida`, `tormenta`). |
| `mochila_tactica` | Mochila táctica | 1.3 kg | `pesoMaxBonus: 20` | Evolución rara de `mochila_ligera` (`+10 kg`), encontrada en `militar`. |

---

## 3. Consumibles e Hidratación Contextual (`consumable`)

Manteniendo la ambientación mexicana y cubriendo las muertes frecuentes por deshidratación/inanición detectadas en las simulaciones:

| ID propuesto | Nombre | Peso | Efectos propuestos | Rol / Sinergia |
| :--- | :--- | :---: | :--- | :--- |
| `suero_oral` | Vida Suero Oral / Electrolitos | 0.15 kg | `sed: +40`, `energia: +10`, `salud: +4` | Muy ligero e indispensable en `desierto` y `calor_extremo` (loot `farmacia`, `tienda`, `casa`). |
| `machaca` | Carne seca / Machaca | 0.25 kg | `hambre: +30`, `sed: -4` | Alimento norteño ligero y duradero, con un pequeño costo de sed. |
| `atun_lata` | Lata de atún | 0.35 kg | `hambre: +30`, `salud: +2` | Alternativa ligeramente superior a `lata_frijoles`. |
| `cafe_soluble` | Café soluble / Bebida energética | 0.15 kg | `energia: +25`, `sed: -5` | Permite evitar una acampada automática de 8 h cuando estás a pocos kilómetros de un nodo. |
| `pastillas_cloro` | Pastillas potabilizadoras | 0.05 kg | Convierte `agua_sucia` → `agua_purificada` | Permite usar el agua de pozo/río sin sufrir `-6 salud, +3 radiacion`. |

---

## 4. Médicos y Emergencias (`medical`)

| ID propuesto | Nombre | Peso | Efectos propuestos | Rol / Sinergia |
| :--- | :--- | :---: | :--- | :--- |
| `torniquete` | Torniquete | 0.15 kg | `cures: 'sangrado'`, `salud: 0` | Especializado solo en detener hemorragias en ruta/combate; más común que `botiquin`. |
| `antiseptico` | Alcohol / Antiséptico | 0.25 kg | `salud: +15` (y cura futura `infeccion`) | Puente entre `venda` (`+5`) y `botiquin` (`+40`). |
| `kit_antirrad` | Quelante / Kit antirradiación | 0.4 kg | `radiacion: -35`, `salud: -5` | Tratamiento de choque cuando `radiacion > 70` y el tope de salud bajó a `40`. |

---

## 5. Armas y Defensa (`weapon` / `ammo` — Puente Fase 1 → Fase 3)

| ID propuesto | Nombre | Peso | Efectos propuestos | Rol / Sinergia |
| :--- | :--- | :---: | :--- | :--- |
| `machete` | Machete | 0.9 kg | `damage: 16`, sin munición; en Fase 1 reduce a la mitad el daño de emboscadas si no tienes balas | Arma cuerpo a cuerpo icónica para `sierra` y `selva`; también útil para despejar rutas en Fase 2/3. |
| `escopeta_12` | Escopeta cal. 12 | 3.2 kg | `damage: 45`, `ammo: 'cartuchos_12'` | Muy pesada para llevar a pie, pero letal a corta distancia (combate `8x6`) y 100% disuasiva en emboscadas. |
| `cartuchos_12` | Cartuchos cal. 12 | 0.05 kg | Munición de escopeta | Apilable, más pesada que `municion_9mm` (`0.02 kg`). |

---

## 6. Materiales de Crafteo (Preparación Fase 2 — `recipes.js`)

* `botella_vacia` (`0.1 kg`): necesaria para recolectar agua de ríos/lluvia/purificadoras.
* `encendedor` (`0.05 kg`): habilita fogata para hervir `agua_sucia` (`agua_sucia` + calor → `agua_purificada`).
* `tela_limpia` (`0.1 kg`): crafteo de `venda` junto con `antiseptico` o `cinta_adhesiva`.
* `carbon_vegetal` (`0.2 kg`) + `botella_vacia` + `tela_limpia`: receta de filtro casero de agua.
* `llanta_refaccion` / `bujia` / `bateria_auto`: reparación de vehículos en Fase 4.

---

## 7. Cómo integrarlo sin romper el motor actual

La estructura de `ITEMS` en `js/data/items.js` ya permite añadir propiedades opcionales dentro de `effects` de forma limpia y retrocompatible:

```js
linterna_tactica: {
  id: 'linterna_tactica',
  name: 'Linterna táctica',
  category: 'gear',
  weight: 0.5,
  stackable: false,
  effects: {
    nightSpeed: 0.90,
    lootChanceBonus: 0.22,
    extraLootRollChance: 0.20,
    searchIncidentMult: 0.65,
  },
}
```

### Puntos exactos de conexión en el código existente
1. **`js/engine/inventory.js` (`searchBuilding`):**
   * Sumar o tomar el mejor `lootChanceBonus`, `extraLootRollChance` y `searchProgressBonus` de los ítems equipados o portados (por ejemplo, `linterna` desde el inventario para no competir con el slot de arma).
   * Multiplicar `loc.danger * 0.03` por `searchIncidentMult`.
2. **`js/state.js` (`radiationPerHour` y `minorIncident`):**
   * Aplicar `(1 - radResist)` sobre la ganancia positiva de radiación en `radiationPerHour()`.
   * Ampliar `armed(s)` en `minorIncident()` para reconocer cualquier arma equipada con su munición (o armas cuerpo a cuerpo como `machete` con mitigación parcial).
3. **`js/engine/travel.js` (`speedNow` y acampada):**
   * Leer `offroadSpeedBonus` / `offroadDangerMult` (`brujula`) y `campRegenBonus` (`saco_dormir`) de forma genérica desde `effects` en vez de hardcodear nombres de ítem (como hoy ocurre con `hasItem(s, 'linterna')`).
4. **Regla de diseño clave (slots vs. mochila):**
   * Evitar acumular pasivamente 5 linternas: tomar únicamente **el mejor modificador activo** de cada tipo (`Math.max(...)`) o agregar un slot `equipped.light` / `equipped.accessory` en `GameState.player.equipped` (migrando partidas antiguas en `deserialize`, igual que se hizo con `pos`).
