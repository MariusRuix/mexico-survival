# Propuesta a Futuro: Detección Dinámica de Entorno y Biomas con Datos de OpenStreetMap

> **Estado:** Propuesta arquitectónica para fases posteriores al MVP (`v0.1.1+`).  
> **Contexto:** Actualmente [GDD.md](GDD.md) utiliza *tiles* raster oscuros (CARTO / OSM) en Leaflet y nodos fijos en `js/data/locations.js` con un campo estático `biome`. Los *tiles* raster son imágenes pre-renderizadas, por lo que el navegador no puede leer si unas coordenadas caen sobre un río, una carretera o la costa.

---

## 1. Objetivo
Permitir que *Éxodo Sur* deduzca dinámicamente el **entorno local** (río, lago, playa/mar, carretera, bosque, zona urbana) y el **bioma macro** en cualquier coordenada `(lat, lng)` de México —especialmente al acampar en ruta, detenerse entre nodos o habilitar exploración libre— sin tener que mapear manualmente cada lugar del país.

---

## 2. Arquitectura Híbrida Recomendada (3 Capas)

No existe una única fuente perfecta para todo: OSM es excelente en carreteras, ciudades, ríos y costas, pero irregular en cobertura vegetal/climática en zonas rurales de México. Por ello se propone combinar **datos estáticos ligeros** con **consultas cacheadas bajo demanda**.

### Capa 1 — Bioma macro offline (Grilla o polígonos simplificados)
* **Qué resuelve:** Saber si cualquier punto del mapa corresponde a `desierto`, `semiarido`, `sierra`, `urbano` o `selva` (y opcionalmente altitud/temperatura base).
* **Por qué offline:** Las etiquetas `natural=desert` o `natural=scrub` en OSM son incompletas en México. Es más fiable generar **una sola vez** una grilla compacta (ej. celdas de `0.1°` ≈ 11 km o GeoJSON simplificado) usando datos públicos de **CONABIO / INEGI / Natural Earth**.
* **Ventaja:** Consulta en `0 ms`, funciona 100% sin internet y es determinista para `tests/sim.test.mjs`.

### Capa 2 — Entorno local dinámico con Overpass API + Caché
* **Qué resuelve:** Detectar rasgos cercanos en un radio (ej. `1500 m`) alrededor de la posición del jugador al **acampar** o **explorar fuera de nodo**:
  * **Agua dulce (`river`, `lake`):** `way["waterway"~"river|stream"]`, `way/relation["natural"="water"]`.
  * **Costa / mar / playa (`coast`, `beach`):** `way["natural"~"coastline|beach"]`.
  * **Vía de tránsito (`highway`):** `way["highway"~"motorway|trunk|primary|secondary"]`.
  * **Edificaciones / POIs cercanos (`fuel`, `hospital`, `urban`):** `node/way["amenity"~"fuel|hospital|pharmacy"]`, `landuse=residential|industrial`.
* **Reglas de consumo responsable (sin backend):**
  1. **Nunca consultar por píxel ni cada hora de viaje.** Solo consultar en eventos puntuales (inicio de campamento, parada voluntaria o llegada a zona sin nodo).
  2. **Cuantización espacial y caché:** Redondear coordenadas a `0.02°` (≈ 2.2 km) como clave de caché en `localStorage` (o un JSON pre-poblado para la ruta principal) para no repetir peticiones en la misma zona.
  3. **Fallback obligatorio:** Si Overpass falla por red, timeout o *rate limit* (`429`), el motor continúa sin bloquearse usando únicamente el bioma de Capa 1 o del nodo de origen.

### Capa 3 (Opcional, largo plazo) — Ruta real por carretera (OSRM) o Vector Tiles
* **OSRM (Open Source Routing Machine):** En lugar de interpolar la posición del jugador en línea recta (Haversine) entre dos nodos en `js/engine/travel.js`, solicitar la polilínea real de carretera. Esto permite calcular km reales por carretera y saber por qué coordenada exacta pasa el jugador en cada hora del viaje (por ejemplo, detectar si cruza un puente sobre un río o entra a una zona urbana).
* **Alternativa offline total (Extracto Geofabrik):** Un script de build local puede extraer de `mexico-latest.osm.pbf` únicamente ríos principales, línea de costa, carreteras troncales y POIs clave a un GeoJSON/índice espacial ligero en `/js/data/`, eliminando por completo la dependencia de APIs externas en tiempo de ejecución.

---

## 3. Contrato de Datos Propuesto

Para mantener la separación estricta definida en `GDD.md` (donde `/js/engine/` no depende de red/DOM si se inyecta o pre-resuelve el contexto), se sugiere un objeto de entorno normalizado:

```json
{
  "cellKey": "29.90,-106.32",
  "biome": "desierto",
  "features": ["highway", "river"],
  "nearestPoi": { "type": "gasolinera", "distanceKm": 0.9 },
  "source": "overpass",
  "cachedAt": 1795690000000
}
```

* Posibles valores de `features`: `river`, `lake`, `beach`, `coast`, `highway`, `forest`, `urban`, `rural`.
* En `tests/sim.test.mjs`, este objeto se puede construir de forma síncrona y determinista sin llamadas HTTP.

---

## 4. Impacto en Mecánicas de Juego (Ejemplos)

Detectar el entorno real convierte el mapa de México en un sistema táctico vivo en lugar de un grafo estático:

| Rasgo detectado | Efecto mecánico propuesto | Riesgo / contrapartida |
| :--- | :--- | :--- |
| **`river` / `lake`** | Permite recolectar `agua_sucia` al acampar (para purificar/hervir en Fase 2). | Mayor radiación residual si el cauce viene del norte contaminado. |
| **`highway`** | `+15%` velocidad a pie / ideal para vehículos (Fase 4); acceso a eventos de autos abandonados o `gasolina`. | `+20%` probabilidad de emboscadas o encuentros hostiles. |
| **`beach` / `coast`** | Reduce penalización extrema de calor seco; habilita pesca o búsqueda en embarcaciones varadas. | Exposición al viento; posible agua salada no bebible directamente. |
| **`urban`** | Mayor probabilidad de botín médico, armas y herramientas. | Mayor `danger` y riesgo de `sangrado` / combates (Fase 3). |
| **`forest`** | Leña/materiales para fogata al acampar y cobertura táctica. | Velocidad nocturna reducida fuera de carretera. |

---

## 5. Hoja de Ruta Sugerida

1. **Hito A — Grilla de biomas offline de México:** Reemplazar el atajo actual de `js/engine/travel.js` (que usa el bioma del nodo de origen para todo el tramo) por una consulta a una grilla estática `biomes_mx.json` según la coordenada interpolada en cada hora.
2. **Hito B — Servicio opcional `js/data/osmLookup.js`:** Consulta a Overpass API solo al **acampar en ruta**, con caché en `localStorage`, *timeout* corto (`2500 ms`) y registro en la bitácora (ej. *"Acampas cerca de un cauce seco / una carretera federal"*).
3. **Hito C — Eventos y acciones contextuales (Fase 2+):** Conectar `features` con las recetas de crafteo (hervir agua de río) y con los escenarios del combate táctico `8x6` (coberturas de bosque, autos en carretera, rocas de sierra).
4. **Hito D — Rutas reales (OSRM pre-cacheadas):** Guardar las polilíneas reales entre los nodos de la campaña dentro de `locations.js` para no depender de OSRM en vivo y mejorar el realismo en Leaflet.

---

## 6. Riesgos y Mitigaciones
* **Límites de uso / caídas de Overpass:** Mitigado con caché por celda `0.02°`, consultas solo en eventos discretos y *fallback* automático al bioma offline.
* **Desempeño y tamaño en cliente sin bundler:** Evitar cargar un GeoJSON entero de todo México en el navegador; usar una grilla cuantizada ligera (`< 200 KB`) y polilíneas simplificadas (algoritmo Ramer-Douglas-Peucker).
* **Consistencia de pruebas (`sim.test.mjs`):** Mantener el motor desacoplado de `fetch`: el entorno resuelto se pasa como parámetro (`env.features`), igual que hoy se pasa `env.biome`.
