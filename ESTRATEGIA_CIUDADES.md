# Estrategia: Ciudades con múltiples ubicaciones loteables

> Éxodo Sur · análisis y propuesta de arquitectura de datos antes de Fase 2

---

## El problema actual

```
chihuahua → 5 buildings fijos, cada uno cap. 100% en ~5 búsquedas (20–36% por run)
```

Una ciudad grande se **agota en 2–3 horas de juego** (2–3 búsquedas × edificio × 5 edificios = 10–15 acciones, ~5–7 h de tiempo in-game). No hay razón para quedarse más.

---

## Estrategia propuesta: Ciudades con Zonas + Edificios Procedurales

### Concepto central

```
CIUDAD (nodo en el mapa)
  └─ ZONA 1: Centro histórico
       ├─ edificio A (tienda)
       ├─ edificio B (farmacia)
       └─ edificio C (casa)
  └─ ZONA 2: Zona industrial
       ├─ edificio D (taller)
       └─ edificio E (gasolinera)
  └─ ZONA 3: Hospital y servicios
       └─ edificio F (hospital)
  └─ ZONA 4: Periferia / colonias
       ├─ edificio G (casa)
       ├─ edificio H (casa)
       └─ edificio I (tienda)
```

Cada zona es una **sub-ubicación** dentro de la ciudad. Viajar entre zonas cuesta **0.5–1 h** y un pequeño gasto de energía (exploración urbana), no un viaje de mapa completo.

---

## Parámetro de tamaño: `citySize`

Añadir a cada nodo un campo `citySize`:

| citySize | Descripción | Zonas | Edificios totales | Días de looteo |
|----------|-------------|-------|-------------------|----------------|
| `hamlet` | Ejido / ranchería | 0 | 2–3 | 0.5–1 |
| `town`   | Pueblo pequeño | 0 | 3–5 | 1–2 |
| `city`   | Ciudad media | 2–3 | 8–14 | 3–5 |
| `metro`  | Ciudad grande | 4–6 | 16–28 | 6–10 |

Tabla de ciudades actuales y propuesta:

| Nodo | citySize propuesto | Edificios actuales → propuestos |
|------|--------------------|---------------------------------|
| `juarez` | `metro` | 4 → 20–28 |
| `villa_ahumada` | `hamlet` | 4 → 2–3 |
| `el_sueco` | `hamlet` | 3 → 2–3 |
| `chihuahua` | `city` | 5 → 10–14 |
| `delicias` | `town` | 3 → 5–7 |
| `parral` | `town` | 3 → 5–7 |
| `la_zarca` | `hamlet` | 2 → 2–3 |
| `rodeo` | `hamlet` | 3 → 2–3 |
| `durango` | `city` | 3 → 10–14 |

---

## Implementación: generación por tamaño

### Opción A — Tabla de plantillas por `citySize` (recomendada para Fase 2)

Definir en `js/data/locations.js` una función `genBuildings(cityId, size)` que genera los edificios determinísticamente a partir del `cityId` como semilla:

```js
// Plantillas: cuántos de cada tipo según tamaño
const CITY_TEMPLATES = {
  hamlet: { casa: 1, tienda: 1 },
  town:   { casa: 2, tienda: 1, farmacia: 1, gasolinera: 1 },
  city:   { casa: 3, tienda: 2, farmacia: 1, gasolinera: 1, taller: 1, hospital: 1, militar: 1 },
  metro:  { casa: 6, tienda: 4, farmacia: 2, gasolinera: 2, taller: 2, hospital: 2, militar: 2, purificadora: 1 },
};

// Nombres genéricos por tipo (rotar con índice)
const BLDG_NAMES = {
  casa:         ['Casas abandonadas', 'Colonia', 'Barrio residencial', 'Fraccionamiento', 'Vecindad', 'Departamentos'],
  tienda:       ['Supermercado', 'Abarrotes', 'Tienda de conveniencia', 'Mercado', 'Mini-súper', 'Central de abasto', 'Bodega'],
  farmacia:     ['Farmacia', 'Botica', 'Clínica privada', 'Farmacia del Centro'],
  gasolinera:   ['Gasolinera', 'Parador de carretera', 'Estación de combustible'],
  taller:       ['Zona industrial', 'Taller mecánico', 'Bodega industrial', 'Depósito de materiales'],
  hospital:     ['Hospital General', 'Clínica IMSS', 'Cruz Roja', 'Sanatorio'],
  militar:      ['Cuartel abandonado', 'Zona militar', 'Puesto de control', 'Depósito de armas'],
  purificadora: ['Purificadora de agua', 'Pozo comunitario', 'Planta potabilizadora'],
};

function genBuildings(cityId, size) {
  const template = CITY_TEMPLATES[size] || CITY_TEMPLATES.town;
  const result = [];
  for (const [type, count] of Object.entries(template)) {
    for (let i = 0; i < count; i++) {
      const name = BLDG_NAMES[type][i % BLDG_NAMES[type].length];
      result.push({ id: `${cityId}_${type}_${i}`, name, type, lootPool: POOLS[type] });
    }
  }
  return result;
}
```

Uso en cada nodo:
```js
chihuahua: {
  id: 'chihuahua', name: 'Chihuahua', citySize: 'city',
  ...
  buildings: genBuildings('chihuahua', 'city'),
  //   → 3 casas + 2 tiendas + farmacia + gasolinera + taller + hospital + militar = 11 edificios
},
```

### Opción B — Zonas como sub-nodos (más complejo, para Fase 3)

Cada zona es un nodo propio (`chihuahua_centro`, `chihuahua_industrial`, etc.) con conexiones internas de costo bajo. Permite narrativa por zona ("el hospital está más militarizado"), mapa con zoom de ciudad. **No recomendado en Fase 2** por complejidad de UI.

---

## Mecánica de agotamiento y re-saqueo

El sistema actual marca un edificio a 100% → agotado para siempre. Para ciudades grandes hay que añadir **regeneración parcial**:

### Propuesta: cooldown de re-saqueo

```js
// exploredBuildings almacena:
// antes:  { 'chi_hospital': 85 }   ← progreso 0-100
// nuevo:  { 'chi_hospital': { progress: 85, lastLooted: 42 } }
//          lastLooted = world.day en que llegó a 100%
```

Regla de regeneración (en `search()`):
```
si lastLooted existe y (world.day - lastLooted) >= REGEN_DAYS[citySize]:
    progress = Math.max(0, progress - REGEN_AMOUNT)
    lastLooted = null   // se puede volver a lotear
```

| citySize | `REGEN_DAYS` | `REGEN_AMOUNT` |
|----------|-------------|----------------|
| `hamlet` | 7 | 40% |
| `town`   | 5 | 50% |
| `city`   | 4 | 60% |
| `metro`  | 3 | 70% |

> Esto simula que otros supervivientes o el tiempo redistribuyen recursos. Incentiva volver a ciudades.

---

## Cálculo: ¿cuántos días de looteo garantiza cada tamaño?

Suposición: jugador hace **4 búsquedas por hora**, **8 h activas por día** = 32 búsquedas/día.  
Cada edificio aguanta ~5–8 búsquedas antes de llegar a 100%.

| citySize | Edificios | Búsquedas totales | Días |
|----------|-----------|-------------------|------|
| `hamlet` | 2–3 | 10–24 | ~0.5–1 |
| `town` | 5–7 | 25–56 | 1–2 |
| `city` | 10–14 | 50–112 | 2–4 |
| `metro` | 20–28 | 100–224 | 3–7 |

**Ciudad Juárez como `metro` garantiza 3–7 días antes de agotarse** sin regen.

---

## Implementación por fases

```
Fase 2A → Añadir citySize a cada nodo     (mínimo, sin romper nada)
Fase 2B → genBuildings() procedural       (+ migración de exploredBuildings)
Fase 2C → Cooldown de regen               (si el balance lo exige)
Fase 3  → Zonas como sub-nodos            (narrativa + UI de ciudad)
```

### Fase 2A — Cambio mínimo (recomendado ahora)

Solo añadir `citySize` al objeto de cada nodo en `locations.js`. Sin cambios en el motor.  
Preparar el campo para que `genBuildings()` lo use después.

### Fase 2B — `genBuildings()` procedural

Reemplazar los arrays `buildings: [...]` hardcodeados por `genBuildings(id, citySize)`.  
**Cambio de IDs**: los IDs de edificios cambiarán de `chi_hospital` a `chihuahua_hospital_0`.  
⚠️ Esto invalida `exploredBuildings` guardados — necesita migración en `deserialize()`:
```js
// En migrate(s): borrar explored de edificios ya no existentes
const validIds = new Set(Object.values(LOCATIONS).flatMap(l => l.buildings.map(b => b.id)));
for (const k of Object.keys(s.exploredBuildings)) {
  if (!k.startsWith('wild:') && !validIds.has(k)) delete s.exploredBuildings[k];
}
```

### Fase 2C — Cooldown de re-saqueo

Cambiar el formato de `exploredBuildings` de `number` a `{ progress, lastLooted }` con migración retrocompatible.

---

## Resumen ejecutivo

| Decisión | Recomendación |
|----------|---------------|
| ¿Cuándo añadir `citySize`? | **Ahora**, en `locations.js` — 1 línea por nodo, sin romper nada |
| ¿Cuándo generar edificios proceduralmente? | **Fase 2**, junto con nuevos ítems/recetas |
| ¿Zonas como sub-nodos? | **Fase 3** (más narrativa, más UI) |
| ¿Cooldown de regen? | **Fase 2** si el playtest lo exige; Fase 3 si no |
| ¿Cuántos edificios para X días? | `metro` = 20–28 → 3–7 días; `city` = 10–14 → 2–4 días |
