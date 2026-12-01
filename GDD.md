# GDD: Éxodo Sur — Supervivencia Táctica en México (v0.4.0)

> **Convención:** lo marcado *(Fase N)* es una mejora planeada que todavía no existe en el código; todo lo demás describe el juego tal como está.

## 1. Premisa y Bucle Principal (Core Loop)
Tras un colapso nuclear/biológico en Estados Unidos, un frente de radiación extrema avanza desde la frontera norte hacia el sur. El jugador comienza cerca de la frontera norte y debe sobrevivir viajando hacia el sur de México, administrando recursos escasos, campamentos, asentamientos, herramientas y combates tácticos por turnos.
- **Bucle:** Revisar radiación, reloj y suministros → Elegir destino hacia el sur → Viajar entre nodos o campo traviesa (consumiendo tiempo, agua, comida, energía o combustible y acumulando radiación) → Saquear edificios y carreteras → Resolver eventos o combate táctico por turnos → Craftear equipo con herramientas desgastables, construir campamentos *(Fase 4)*, comerciar con asentamientos *(Fase 5)* y avanzar antes de que el frente radiactivo envuelva la zona.

## 2. Arquitectura Técnica y Estructura de Carpetas
- **Stack:** HTML5 + Tailwind CSS (CDN) + JavaScript ES6 Modular (`type="module"`, sin bundlers ni frameworks pesados).
- **Mapa:** Leaflet.js con aspecto de **pergamino**: OpenStreetMap (o CARTO Voyager si se configura `CARTO_KEY` en `ui.js`) con filtro sepia `.tiles-parchment`, más una textura de papel y viñeta encima (`.paper`, SVG `feTurbulence` en línea). Marcadores de nodos con su nombre como etiqueta, edificios, campamentos *(Fase 4)*, rutas punteadas (la ruta activa en claro, sólida), el jugador como figura con mochila (SVG propio; tras cada viaje **camina** visualmente del punto de salida al de llegada: entre edificios 0.6–1.6 s con aceleración y frenado, viajes largos 2.2 s con el mapa encuadrando la ruta y acercándose a la ciudad al final; mira hacia donde camina y da pasitos; se omite con `prefers-reduced-motion`. Es solo visual: el estado ya está en el destino) y el frente radiactivo en rojo con el borde difuminado en franjas de `0.25°`.
- **Persistencia:** Objeto global `GameState` serializable en JSON guardado en `localStorage` + botones para Exportar e Importar partida en `.json`.
- **Estructura de carpetas:**
  - `/index.html` — Interfaz postapocalíptica de **equipo de campo oxidado** (solo CSS/SVG, sin imágenes externas): marco y paneles de metal desgastado (`.metal`), placas hundidas para datos (`.plate`) y botones de metal (`.btn-metal`). El mapa es el protagonista. Arriba va la barra de estado: placas de día y hora, clima con icono y modificadores, radiación que recibes por hora con nivel Baja/Media/Alta (`> 0.15` y `> 0.5`) y frente; las barras de stats llevan color y valor `n/100` (salud verde, energía azul, hambre amarilla, sed naranja, radiación lima); y los botones `Inventario (peso/pesoMax)`, `Ocultar/Mostrar panel`, Exportar, Importar y Nueva. Debajo del mapa va la **bitácora minimizable** (minimizada muestra solo una barra con el último evento). El **panel lateral** se puede ocultar y tiene pestañas `Lugar | Inventario | Crafteo` (ampliable a `Base | Comercio | Perks` en las Fases 4–5); la pestaña de inventario muestra peso, sobrecarga, el arma con sus balas, si llevas luz y los ítems como **casillas con icono** (emoji por ítem en `ITEM_ICON`; sin icono, 📦) con un resumen de sus `effects` (ej. `+30 sed`, `cura sangrado`). El clima muestra sus modificadores activos (ej. `Calor extremo (sed ×1.25)`). Un botón `⌖ Centrar` sobre el mapa vuelve a tu posición. Desde `md` el panel va a la derecha; en pantallas chicas va debajo del mapa y la bitácora empieza minimizada. Los modales de saqueo y viaje van aparte.
  - **Preferencias de layout:** se guardan en `localStorage` bajo `exodo_sur_ui` (`logMin`, `panelOpen`, `tab`), separadas del `GameState` y de los `.json` exportados. Un `ResizeObserver` sobre `#map` llama a `map.invalidateSize()` cada vez que cambia su tamaño.
  - `/js/state.js` — Estado del jugador, reloj del mundo (`day`, `hour`), clima (`weather`), frente de radiación (`radiationFrontLat`), estados negativos, migración de partidas viejas y funciones de guardado/carga (`migrate`, `deserialize`). Progresión XP/Perks *(Fase 5)*.
  - `/js/data/locations.js` — Coordenadas reales (`lat`, `lng`), bioma, radiación base, conexiones de ruta, tamaño de ciudad (`citySize`), edificios saqueables generados por plantilla (`genBuildings`) y su posición en el mapa (`CITY_RADIUS_KM`, `buildingSpots`). Asentamientos *(Fase 5)*.
  - `/js/data/items.js` — Catálogo de ítems (peso, categoría, apilado, efectos). Caducidad *(Fase 4)* y valor de trueque *(Fase 5)*.
  - `/js/data/recipes.js` — Recetas de crafteo y herramientas requeridas. Construcciones de campamento *(Fase 4)*.
  - `/js/engine/crafting.js` — Qué le falta a una receta (`missing`), desgaste de herramientas y `craft`.
  - `/js/data/events.js` y `/js/engine/events.js` — Eventos narrativos y su resolución.
  - `/js/engine/travel.js` — Distancia real (fórmula Haversine), consumo de recursos por bioma/terreno/peso, estimación de viaje, descanso y encuentros.
  - `/js/engine/inventory.js` — Peso total, `pesoMax` efectivo, usar/equipar/tirar ítems y saqueo de edificios (`searchBuilding`, `searchWild`). Caducidad de alimentos *(Fase 4)*.
  - `/js/data/enemies.js` y `/js/engine/combat.js` — Enemigos (vida, AP, daño, alcance, puntería, botín), sorteo del grupo (`rollFoes`) y combate táctico por turnos en cuadrícula `8×6`.
  - `/js/ui.js` — Renderizado del DOM, bitácora y capas/marcadores de Leaflet.
  - `/tests/sim.test.mjs` — Autoprueba sin DOM (`node tests/sim.test.mjs`): coherencia de datos, fórmulas, guardado y simulación de balance.

## 3. Contratos de Datos (Esquemas JSON)
- **Esquema de `GameState`:**

    {
      "version": "0.4.0",
      "world": {
        "day": 1,
        "hour": 8,
        "weather": "despejado",
        "radiationFrontLat": 32.2,
        "seed": 123456,
        "fire": null
      },
      "player": {
        "currentLocationId": "juarez",
        "pos": [31.69, -106.42],
        "stats": {
          "salud": 100,
          "energia": 100,
          "hambre": 80,
          "sed": 75,
          "radiacion": 15
        },
        "conditions": [],
        "pesoMax": 25,
        "equipped": {
          "weapon": null,
          "backpack": null,
          "vehicle": null,
          "light": "linterna"
        },
        "inventory": [
          { "itemId": "agua_purificada", "qty": 2, "durability": 100 },
          { "itemId": "venda", "qty": 1, "durability": 100 },
          { "itemId": "lata_frijoles", "qty": 2, "durability": 100 },
          { "itemId": "linterna", "qty": 1, "durability": 100 }
        ]
      },
      "exploredBuildings": {},
      "reachedDurango": false,
      "pendingEvent": null,
      "log": []
    }

  * `world.seed`: semilla de la partida para las posiciones de los edificios. `world.fire`: `{ pos, until }` de la fogata o `null`. `exploredBuildings`: progreso `0–100` por id de edificio y por celda `wild:<lat>,<lng>`. `pendingEvent`: `{ id, dest, site, foes }` o `null` (ver Eventos).
  * **Campos planeados (aún no existen; `migrate` los completará al agregarlos):** `player.xp`, `player.level`, `player.perks` *(Fase 5)*; `camps: []` *(Fase 4)*; `reputation: {}` *(Fase 5)*; slots `equipped.head` y `equipped.body` *(Fase 4)*.
- **Esquema de `Item`:** Cada ítem incluye `id`, `name`, `category` (`consumable`, `medical`, `material`, `weapon`, `ammo`, `gear`, `tool`, `fuel`, `vehicle`), `weight` (kg), `stackable` (boolean) y `effects` (objeto con cambios en `salud`, `energia`, `hambre`, `sed`, `radiacion`, `cures`, `pesoMaxBonus`, `nightSpeed`, `damage`/`ammo` o `melee`, `searchBonus`, `extraFindBonus`). Planeados: `barterValue` (entero base para trueque) *(Fase 5)* y `spoilHours` (horas hasta pudrirse) *(Fase 4)*. La categoría `tool` y `vehicle` existen en el esquema pero ningún ítem actual las usa.
- **Catálogo actual (20 ítems: 15 base + 4 de crafteo + 1 de combate):**
  - `agua_purificada` (`consumable`, `0.5 kg`): `+30 sed`
  - `agua_sucia` (`consumable`, `0.5 kg`): `+20 sed`, `-6 salud`, `+3 radiacion` (riesgo de parásitos/disentería)
  - `lata_frijoles` (`consumable`, `0.4 kg`): `+25 hambre`
  - `racion_seca` (`consumable`, `0.3 kg`): `+35 hambre`, `+5 energia`
  - `pastillas_yodo` (`medical`, `0.05 kg`): `-15 radiacion`
  - `carbon_activado` (`medical`, `0.2 kg`): `-8 radiacion`
  - `venda` (`medical`, `0.1 kg`): `+5 salud`, cura `sangrado`
  - `botiquin` (`medical`, `1.0 kg`): `+40 salud`, cura `sangrado`
  - `chatarra` (`material`, `1.5 kg`), `cinta_adhesiva` (`material`, `0.2 kg`), `gasolina` (`fuel`, `0.8 kg`): reserva para crafteo, bases y vehículos
  - `pistola_9mm` (`weapon`, `1.0 kg`, no apilable): `damage: 25`, `ammo: municion_9mm`
  - `municion_9mm` (`ammo`, `0.02 kg`): munición para pistola 9mm
  - `cuchillo` (`weapon`, `0.3 kg`, no apilable; casas y talleres): `melee: 12`. **No se equipa:** en combate cuenta con solo llevarlo (el golpe usa el mejor `melee` del inventario; sin nada, puños de `8`).
  - `mochila_ligera` (`gear`, `0.8 kg`, no apilable): `+10 kg` de `pesoMax` al equiparse
  - `linterna` (`gear`, `0.4 kg`, no apilable): **solo funciona equipada** en el slot `light`. Sus efectos son `nightSpeed: 0.85`, `searchBonus: 0.1` y `extraFindBonus: 0.1`. El jugador empieza con una equipada.
  - **Materiales y herramientas de crafteo:** `lena` (`material`, `1.0 kg`), `tela_limpia` (`material`, `0.1 kg`), `encendedor` (`material`, `0.05 kg`; las recetas lo piden como herramienta y lo desgastan), `filtro_casero` (`gear`, `0.4 kg`, no apilable, herramienta).
  - **Desacoplamiento por efectos:** El motor no consulta IDs de ítems; usa helpers por `effects` (`equippedEffect(s, clave)`, `weaponInfo(s)`, `gun(s)`, `meleeDamage(s)`). Un ítem nuevo con esos efectos funciona sin tocar el motor.
- **Posición del jugador:** `player.pos` (`[lat, lng]`) es la posición real. `player.currentLocationId` es el ID del nodo donde está, o `null` en campo abierto.
- **Esquema de `Location`:** Incluye `id`, `name`, `state`, `coords` (`[lat, lng]`), `biome` (`desierto`, `semiarido`, `sierra`, `urbano`, `selva`), `baseRadiation` (radiación ambiental base por hora), `danger` (`1-5`), `connections` (array de IDs de nodos conectados), `citySize` (`hamlet` | `town` | `city` | `metro`), `localBuildings` (`[tipo, nombre]`) y `buildings` (generado por `genBuildings(id, citySize, localBuildings)` con `{ id, name, type, lootPool }`). Las coordenadas de cada edificio no se guardan en el nodo: salen de `buildingSpots(world.seed, loc)`.
- **Ciudades por tamaño (`CITY_TEMPLATES`):**

| `citySize` | Plantilla | Edificios | Botín aprox.* |
|---|---|---|---|
| `hamlet` (caserío) | casa 1, tienda 1 | 2 + locales | medio día |
| `town` (pueblo) | casa 2, tienda 1, farmacia 1, gasolinera 1 | 5 + locales | 1 día |
| `city` (ciudad) | casa 3, tienda 2, farmacia, gasolinera, taller, hospital, militar | 10 | ~2.5 días |
| `metro` (gran ciudad) | casa 6, tienda 4, ×2 farmacia/gasolinera/taller/hospital/militar, purificadora 1 | 21 | ~5–6 días |

\* Un edificio se agota en ~4 búsquedas (+20–35% c/u); cada búsqueda cuesta `0.5 h` y `-5 energía`.

- **Asignación actual de nodos (Ruta Norte):** `chihuahua` es `metro` (21); `juarez` y `durango` son `city` (10); `delicias` y `parral` son `town` (5); `villa_ahumada`, `el_sueco`, `la_zarca` y `rodeo` son `hamlet` (2 + locales). Los `localBuildings` (como la purificadora en Villa Ahumada y El Sueco) conservan nombre propio.
- **IDs estables:** `<cityId>_<tipo>_<n>` (ej. `chihuahua_tienda_0`). `migrate()` traduce IDs anteriores con `LEGACY_BUILDING_IDS` conservando progreso y respetando celdas `wild:`.
- **Migración (`migrate`):** completa campos de versiones viejas antes de validar: `player.pos` (< 0.1.2), `reachedDurango` (< 0.1.3), `equipped.light` (< 0.1.4, equipa la linterna que llevaba), ids de edificios (< 0.1.5), `world.fire` y `pendingEvent` (< 0.2.0), `pendingEvent.site` (< 0.3.0), `pendingEvent.foes` (< 0.3.1) y `world.seed` (< 0.4.0). `deserialize` rechaza lo inválido (posición fuera de la zona jugable, ítems inexistentes, evento sin opciones, semilla no entera).

## 4. Reglas, Fórmulas y Sistemas Implementados (v0.1 – v0.4)
- **Estadísticas base (`0` a `100`, acotadas en `[0, 100]`):**
  - `salud`: Si llega a `0`, derrota (`Game Over`) con opción de reiniciar o cargar partida.
  - `energia`: Se consume al viajar o saquear; se recupera con **Descansar 1 h** (`+10`) o **Dormir 8 h** (`+12/h`). Dormir regenera `+1.5 salud/h` si no hay estados negativos (`+1 salud/h` extra junto a fogata encendida).
  - `hambre` y `sed`: Bajan cada hora (`hambre`: `-1.5/h` base; `sed`: `-3/h` base × multiplicador de clima; en `desierto` `sed × 1.5` = `-4.5/h`). Si llegan a `0`, duplican el daño horario (`-2 salud/h` por `hambre = 0`; `-4 salud/h` por `sed = 0`).
  - `radiacion`:
    - `ganancia/h = baseRadiation × (1 + max(0, 1.5 − |radiationFrontLat − lat|))`
    - `× 3` si `lat > radiationFrontLat` (al norte del frente radiactivo).
    - Se resta `0.2/h` (decaimiento natural) si `lat < radiationFrontLat − 2`.
    - En viaje, `lat` y `baseRadiation` se interpolan entre origen y destino. Si `radiacion` llega a `100`, drena `-2 salud/h` adicionales.
  - `pesoMax`: Base `25 kg` (ampliable con mochilas o vehículos).
- **Avance del frente de radiación y clima (`world`):**
  - Al cruzar `24:00`, `world.radiationFrontLat` baja `0.25°` hacia el sur y se sortea el clima del nuevo día. Arranca en `32.2°` (pasa sobre Juárez hacia el día 3) y **se detiene en `29.0°`** (`FRONT_STOP_LAT`, antes de Chihuahua, hacia el día 14).
  - **Clima (`world.weather`):** `despejado` (50%), `calor_extremo` (20%, `sed × 1.25`), `nublado` (20%, `sed × 0.85`), `tormenta_polvo` (10%, `sed × 1.1`, `velocidad × 0.8`, `+15%` riesgo de incidente en ruta).
  - **Hito de ruta norte:** La primera llegada a `durango` (`GOAL_LOCATION`) muestra el modal de hito alcanzado con opción de *Seguir explorando* hacia el centro/sur o *Reiniciar*.
- **Slots de equipo (`player.equipped`):** `weapon`, `backpack`, `vehicle` y `light` (decidido por `canEquip(itemId)`). Los slots `head` y `body` (máscara antigás, poncho) se incorporan con el crafteo avanzado.
- **Transporte, peso y movimiento libre:**
  - A pie (base): `4.5 km/h` y `-4 energia/h`.
  - Si `pesoActual > pesoMax`: velocidad `0.5x` y gasto de energía/combustible `2x`. Si `pesoActual > pesoMax * 1.5`: viaje bloqueado por sobrepeso extremo.
  - De `20:00` a `06:00` (noche): velocidad `0.7x` (`0.85x` con `linterna` equipada) y `+25%` probabilidad de incidente/emboscada.
  - Viaje resuelto hora a hora con **auto-raciones** (bebe si `sed < 30`, come si `hambre < 30`, usa venda/botiquín si sangra) y acampada automática de 8 h si se agota la energía.
  - **Movimiento libre:** Clic en cualquier punto dentro de la zona jugable (expandible por región conforme avanza la campaña). Fuera de carretera (`connections`), el viaje es campo traviesa (`velocidad × 0.7`, `riesgo × 1.5`). En campo abierto se puede *"Registrar entorno"* (`0.5 h`, `-5 energía`, clave `wild:<lat>,<lng>`).
  - Probabilidad de incidente en ruta: `danger_promedio × 0.4%` por hora (`× 1.5` campo traviesa, `× 1.25` de noche, × clima).
- **Edificios en el mapa y saqueo (v0.4.0):**
  - Cada edificio tiene coordenadas propias dentro del radio de su ciudad (`CITY_RADIUS_KM`: caserío `0.4`, pueblo `0.8`, ciudad `1.5`, gran ciudad `3 km`), generadas de forma determinista con `world.seed` (`buildingSpots(seed, loc)`).
  - Posiciones al azar con semilla: distintas en cada partida, fijas al recargar o exportar; separadas entre sí (`0.9·R/√n`) y del centro del nodo, donde llegas.
  - Solo se saquea estando en el edificio (`buildingAt(s)`, `< 30 m`). Caminar hacia otro edificio dentro de la ciudad es un viaje normal y corto (`5–40 min`): gasta sed y energía y puede tener incidentes con el peligro del nodo, pero va por calles (sin campo traviesa) y un evento en la calle te deja dentro de la ciudad (`cityAt`). Un clic dentro del radio de una ciudad es un destino dentro de ella; fuera del radio y a menos de `5 km`, se va al centro.
  - **UI:** al llegar a una ciudad el mapa la encuadra (`Centrar` y `Ver ciudad` lo repiten); los edificios se ven desde zoom 12 con icono por tipo, grises si están agotados y con borde ámbar el que pisas. Clic → popup con avance, peligro extra y `Caminar (km · min)` o `Buscar`. **Tecla `B`:** busca en el edificio donde estás (o registra el entorno en campo abierto); con el resultado abierto lo cierra y vuelve a buscar. No hace nada fuera de un edificio, si está agotado, con un evento o combate pendiente, al escribir en un campo ni con Ctrl/Alt/Cmd. Tras caminar sin incidentes se abre el popup del edificio en vez de un modal. El panel solo muestra el edificio donde estás y cuántos van agotados.
  - Buscar cuesta `0.5 h`, `-5 energia` y avanza el progreso (`0–100%`). Probabilidad base de hallazgo: `(75% + searchBonus) × (1 − progreso/150)` (`85%` con linterna; mitad de noche sin luz). Riesgo de incidente de saqueo: `danger × 3%` (`× 1.5` en `militar`, `× 1.25` en `hospital`). Un edificio se agota en ~4 búsquedas. El botín no se regenera (regeneración por tiempo: solo si el playtest la pide).
- **Estados negativos (`conditions`):**
  - `deshidratacion` (`sed < 20`): `-2 salud/h` (`-4/h` si `sed = 0`).
  - `inanicion` (`hambre < 15`): `-1 salud/h` (`-2/h` si `hambre = 0`).
  - `enfermedad_radiacion` (`radiacion > 50`): tope de `salud` en `70` (`40` si `radiacion > 80`).
  - `sangrado`: `-3 salud/h` hasta usar venda o botiquín.
- **Crafteo básico y fogata (v0.2.0):**
  - Recetas activas: *Encender fogata* (`0.5 h`, 2 `lena` + `encendedor` −10 dur.), *Hervir agua* (`0.25 h`, 1 `agua_sucia` + fogata), *Armar filtro casero* (`1 h`, `tela_limpia` + `carbon_activado` + `chatarra`), *Filtrar agua* (`0.25 h`, 1 `agua_sucia` + `filtro_casero` −25 dur.), *Hacer vendas* (`0.25 h`, `tela_limpia` + `cinta_adhesiva`).
  - `world.fire = { pos, until }`: válida solo en la coordenada exacta donde se encendió.
- **Eventos narrativos (v0.2.0):**
  - Contextos `saqueo` (corte, vidrio, derrumbe, escondite, saqueadores, perro) y `ruta` (tropiezo, alambre, emboscada, viajero, auto). Los eventos con decisión se guardan en `GameState.pendingEvent = { id, dest, site, foes }` hasta resolverse (Escape no cierra el modal y recargar lo vuelve a mostrar).
  - `site` es el tipo de edificio donde ocurrió (`null` en ruta); `foes` es el grupo enemigo sorteado al aparecer el evento si tiene la opción Pelear (`rollFoes`: `1–2` con peligro 1–2, `2–3` con 3, `3–4` con 4–5; perro 25%, si no saqueador; en edificios `militar`, la mitad son militares). El modal avisa "Son 2 saqueadores y 1 perro. Tu salud: N".
  - `saqueadores` y `emboscada` ofrecen **Disparar** (ahuyentar gastando `1–3` balas), **Pelear** (abre el combate táctico), entregar provisiones y huir (la última opción siempre es posible).
  - En ruta, un evento con decisión **detiene el viaje** donde ocurrió (`dest` guarda el destino) y, tras decidir, el modal ofrece "Seguir hacia …".
- **Combate táctico por turnos 8×6 (v0.3.0):**
  - Cuadrícula `8×6` con `7` coberturas generadas: **media** (`−25%` acierto, transitable: matorral/mueble) y **total** (`−50%` acierto, bloquea el paso pero no el disparo: auto/muro).
  - Enemigos: `Saqueador` (40 HP, 3 AP, 5–10 daño, alcance 6, puntería ×0.8), `Perro` (20 HP, 4 AP, 4–8 daño, alcance 1, puntería ×1.0), `Militar` (60 HP, 4 AP, 10–16 daño, alcance 8, puntería ×1.0).
  - Jugador (`4 AP`): Mover (`1 AP`/casilla), Disparar (`2 AP` + 1 bala descontada del inventario), Golpear cuerpo a cuerpo (`2 AP`, 90% acierto, usa mejor `melee` o puños `8`), Curarse (`1 AP`), Huir (`1 AP` desde borde; enemigos juegan un último turno antes de escapar; no se cobra botín al huir).
  - Acierto a distancia: `máx(5%, (90% − 7% × distancia_Chebyshev − cobertura) × puntería)`. La cobertura cuenta si está pegada al objetivo y del lado del tirador; la total no impide disparar, solo resta `50%`.
  - **Guardado:** no se guarda a mitad de combate. Al elegir Pelear se guarda la partida como si hubieras elegido la última opción (huir); recargar durante el combate equivale a huir. Ganar cuesta `0.25 h` y deja el botín por tipo de enemigo (`ENEMIES[].loot`).
  - **Balance (bot, sin coberturas, 400 peleas; peligro 2/3/4):** pistola + 12 balas gana ~100/100/95%; cuchillo ~100/98/78%; puños ~100/92/48%. A puños con peligro alto conviene huir o entregar.
- **Balance de la partida (bot de `tests/sim.test.mjs`, 200 partidas, no pelea y visita el edificio más cercano):** ~83–86% llega a Durango hacia el día 17 (~87–90% antes de tener que caminar entre edificios en 0.4.0).

## 5. Dinámicas Centrales Tipo *Day R* (Arquitectura de Supervivencia Profunda)
Estas 7 mecánicas definen la identidad del juego y guían las siguientes iteraciones:
1. **Doble capa de mapa (Mundo abierto + Escala urbana):** Viaje por carreteras o campo traviesa a escala nacional/regional, y exploración calle por calle de edificios específicos dentro de cada ciudad (con el mapa expandiéndose progresivamente del norte hacia el centro y sur de México).
2. **Herramientas y durabilidad en el crafteo:** Muchas recetas y desmontajes no consumen la herramienta, pero exigen llevarla en el inventario y desgastan su `durability` (`encendedor`, `olla`, `cuchillo`, `sierra`, `juego_llaves`, `aguja_hilo`).
3. **Ciclo de agua, fuego y caducidad de alimentos:** El agua sin tratar conlleva riesgo de infección; los alimentos frescos (`carne_cruda`, `pescado`, `fruta`) tienen `spoilHours` y se pudren si no se cocinan, salan o ahúman en fogata/secadero.
4. **Campamentos y base propia en el mapa:** Posibilidad de establecer campamentos persistentes (`GameState.camps`) en coordenadas elegidas con estructuras construibles (refugio, hoguera permanente, almacén/alijo seguro para dejar peso, secadero de carne, colector de lluvia).
5. **Combate táctico por turnos con AP, coberturas y aliados:** Escaramuzas en cuadrícula `8×6` con gestión de munición escasa, posicionamiento tras coberturas y posibilidad de reclutar o domesticar un compañero (ej. perro guardián) con turno propio.
6. **Asentamientos de supervivientes, reputación y trueque:** Sin moneda fiduciaria; comercio basado en equivalencia de valor (`barterValue`) usando bienes de cambio (balas, sal, azúcar, medicinas, gasolina) y misiones locales que suben la reputación para desbloquear planos y reparaciones.
7. **Progresión por nivel y ventajas (*Perks*):** Ganancia de XP por explorar, craftear, sobrevivir y combatir; al subir de nivel se elige 1 de 3 *Perks* (ej. *Mula de carga +15% pesoMax*, *Puntería firme +15% acierto*, *Metabolismo lento −15% hambre/sed*, *Carroñero +15% hallazgo*).

## 6. Roadmap por Fases (Estrictamente secuencial)
- **FASES 1 a 3 (Completadas en v0.1 – v0.4):** Ruta Norte (Ciudad Juárez → Durango, 9 nodos), viaje Haversine con frente radiactivo dinámico, edificios como puntos al azar (por partida) dentro de cada ciudad, inventario por peso, crafteo básico con fogata, eventos narrativos y combate táctico `8×6`.
- **FASE 4 (Supervivencia avanzada — Próxima):**
  - **Caducidad de alimentos y cocina:** Alimentos frescos con `spoilHours`, caza/forrajeo básico en campo abierto y recetas de cocinado/curado en fogata.
  - **Herramientas con durabilidad ampliadas:** Olla/cacerola (necesaria para hervir), cuchillo (despiece y crafteo), juego de llaves y aguja/hilo para reparar ropa (`head`/`body`: máscara antigás, poncho).
  - **Campamentos (`GameState.camps`):** Construir refugio y alijo/almacén en cualquier coordenada para guardar ítems sin cargarlos.
- **FASE 5 (Mundo vivo y progresión RPG):**
  - **Expansión geográfica hacia el sur:** Desbloqueo de los corredores Centro/Bajío (Zacatecas, SLP, Querétaro, CDMX, Puebla) y Sur/Sureste (Veracruz, Oaxaca, Chiapas).
  - **Asentamientos y trueque:** Nodos seguros con comerciantes por intercambio de valor (`barterValue`) y contratos de limpieza/entrega que suben `reputation`.
  - **Niveles y Perks:** Sistema de XP y selección de 1 entre 3 ventajas al subir de nivel.
- **FASE 6 (Última fase — Vehículos y logística pesada):**
  - **Vehículos (`bicicleta`, `motocicleta`, `pickup`):** Velocidad alta, bono masivo de `pesoMax` (cajuela) y consumo de `gasolina` por km (excepto bicicleta) más desgaste mecánico por distancia recorrida.
  - **Regla de fallo de vehículo:** Si se agota la gasolina o la durabilidad llega a `0`, el vehículo queda inmovilizado (no da bono de velocidad ni evade sobrepeso; el jugador debe dejar carga, repararlo con chatarra/llaves o seguir a pie).

## 7. Reglas de Desarrollo para IA (Guardrails)
- **Servidor local:** Ejecutar con servidor HTTP local (Laragon/Apache, `python -m http.server` o Live Server en VS Code) para evitar bloqueos CORS en módulos ES6. El `.htaccess` envía `Cache-Control: no-cache` para JS/HTML/CSS.
- **Separación estricta:** Ningún archivo en `/js/data/` o `/js/engine/` debe acceder al DOM (`document`, `window` UI). Solo `/js/ui.js` manipula el DOM y el mapa.
- **Invariantes y pruebas:** Toda nueva mecánica debe conservar las invariantes de `GameState` (stats en `[0, 100]`, sin cantidades negativas, migración compatible con versiones previas y recorte de `GameState.log` a los últimos 200 registros) y validarse ejecutando `node tests/sim.test.mjs`.
- **Bitácora:** Registrar cada acción relevante con `[Día X - HH:MM]` en `GameState.log` y mostrarlo en la UI.
- **Sin enlaces rotos:** Usar solo CDN oficiales de Leaflet y Tailwind; no depender de imágenes o iconos externos que puedan dar error 404.