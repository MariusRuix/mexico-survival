# Éxodo Sur — Supervivencia Táctica en México

Juego de supervivencia en el navegador. Un frente de radiación avanza desde la frontera norte y tienes que huir hacia el sur, de Ciudad Juárez a Durango, sobre un mapa real de México: administrar agua, comida, energía y peso, saquear edificios, craftear, resolver eventos y pelear en combates tácticos por turnos.

**Versión:** 0.4.0 · Fases 1–3 completas (ver [GDD.md](GDD.md)).

## Cómo jugar

1. Sirve la carpeta con un servidor HTTP local (los módulos ES6 no cargan desde `file://`):
   - **Laragon / Apache:** copia el proyecto en `www/` y abre `http://localhost/mexico-survival/`.
   - **Python:** `python -m http.server 8000` en la carpeta y abre `http://localhost:8000/`.
   - O Live Server de VS Code.
2. Necesita internet para Leaflet, Tailwind (CDN) y los mapas de OpenStreetMap.

No hay build ni dependencias que instalar.

### Lo básico

- **Viajar:** clic en un nodo o en cualquier punto del mapa dentro del rectángulo punteado. Un modal estima horas, km, agua y comida necesarias y radiación. Fuera de carretera es campo traviesa (más lento y peligroso).
- **Saquear:** al llegar a una ciudad, sus edificios aparecen como puntos en el mapa. Clic en uno → **Caminar** hasta él → **Buscar** (30 min, −5 energía), o presiona **B**. En campo abierto puedes **Registrar el entorno** (también con **B**).
- **Sobrevivir:** vigila salud, energía, hambre, sed y radiación. Descansa, duerme, usa ítems desde el inventario y craftea (fogata, hervir o filtrar agua, vendas).
- **Eventos y combate:** algunos eventos piden decidir; contra saqueadores puedes **Pelear** en una cuadrícula 8×6 con puntos de acción y coberturas.
- **Objetivo:** llegar a Durango antes de que el frente te alcance.

La partida se guarda sola en el navegador (`localStorage`). Con **Exportar** / **Importar** la guardas o cargas como `.json`; **Nueva** empieza otra.

## Estructura

```
index.html            Interfaz (Tailwind) y mapa (Leaflet)
js/ui.js              Todo el DOM, el mapa y los modales
js/state.js           GameState, reloj, clima, frente, stats, guardado y migración
js/data/              Datos: ubicaciones y edificios, ítems, recetas, eventos, enemigos
js/engine/            Reglas sin DOM: viaje, inventario y saqueo, crafteo, eventos, combate
tests/sim.test.mjs    Pruebas y simulación de balance
```

Regla del proyecto: `js/data/` y `js/engine/` nunca tocan el DOM; solo `js/ui.js`.

## Pruebas

```
node tests/sim.test.mjs
```

Revisa datos, fórmulas, guardado y migración, y simula 200 partidas con un bot (hoy ~83–86% llega a Durango) y miles de combates. Debe terminar en `OK`. Requiere Node 18 o más reciente.

## Documentación

- [GDD.md](GDD.md) — diseño del juego y fuente de verdad: reglas, fórmulas, esquemas y roadmap. Lo marcado *(Fase N)* aún no existe.
- [ESTRATEGIA_CIUDADES.md](ESTRATEGIA_CIUDADES.md) — análisis de ciudades con varios edificios.
- [PROPUESTA_ITEMS.md](PROPUESTA_ITEMS.md) — ideas de ítems y equipo.
- [PROPUESTA_ENTORNO_OSM.md](PROPUESTA_ENTORNO_OSM.md) — biomas a partir de datos de OpenStreetMap.

## Roadmap

- **Fase 4 (próxima):** supervivencia avanzada — caducidad y cocina, herramientas con durabilidad, campamentos.
- **Fase 5:** expansión hacia el centro y sur de México, asentamientos y trueque, niveles y perks.
- **Fase 6:** vehículos.

Mapas © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright).
