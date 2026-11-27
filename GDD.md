# GDD: Éxodo Sur — Supervivencia Táctica en México (v0.3.0 — Fase 3: combate táctico)

## 1. Premisa y Bucle Principal (Core Loop)
Tras un colapso nuclear/biológico en Estados Unidos, un frente de radiación extrema avanza desde la frontera norte hacia el sur. El jugador comienza cerca de la frontera norte y debe sobrevivir viajando hacia el sur de México, administrando recursos escasos, transporte y combates tácticos por turnos.
* **Bucle:** Revisar radiación, reloj y suministros → Elegir destino hacia el sur → Viajar entre nodos (consumiendo tiempo, agua, comida, energía o combustible y acumulando radiación) → Saquear edificios y carreteras → Resolver eventos o combate táctico por turnos → Craftear equipo, tratar estados negativos y avanzar antes de que el frente radiactivo envuelva la zona.

## 2. Arquitectura Técnica y Estructura de Carpetas
* **Stack:** HTML5 + Tailwind CSS (CDN) + JavaScript ES6 Modular (`type="module"`, sin bundlers ni frameworks pesados).
* **Mapa:** Leaflet.js (tiles oscuros: CARTO Dark Matter si se configura `CARTO_KEY` en `ui.js` —la key es gratis desde 2026—; si no, OpenStreetMap con filtro CSS oscuro) centrado en México con marcadores de nodos, líneas de ruta y una capa visual de radiación en el norte.
* **Persistencia:** Objeto global `GameState` serializable en JSON guardado en `localStorage` + botones para Exportar e Importar partida en `.json`.
* **Estructura de carpetas:**
  * `/index.html` — Interfaz oscura postapocalíptica. El mapa es el protagonista. Arriba va la barra de estado: reloj, frente, stats vitales y los botones `Inventario (peso/pesoMax)`, `Ocultar/Mostrar panel`, Exportar, Importar y Nueva. Debajo del mapa va la **bitácora minimizable** (minimizada muestra solo una barra con el último evento). El **panel lateral** se puede ocultar y tiene pestañas `Lugar | Inventario | Crafteo`; la pestaña de inventario muestra peso, sobrecarga, el arma con sus balas, si llevas luz y un resumen de los `effects` de cada ítem (ej. `+30 sed`, `cura sangrado`). El clima muestra sus modificadores activos (ej. `Calor extremo (sed ×1.25)`). Un botón `⌖ Centrar` sobre el mapa vuelve a tu posición. Desde `md` el panel va a la derecha; en pantallas chicas va debajo del mapa y la bitácora empieza minimizada. Los modales de saqueo y viaje van aparte.
  * **Preferencias de layout:** se guardan en `localStorage` bajo `exodo_sur_ui` (`logMin`, `panelOpen`, `tab`), separadas del `GameState` y de los `.json` exportados. Un `ResizeObserver` sobre `#map` llama a `map.invalidateSize()` cada vez que cambia su tamaño.
  * `/js/state.js` — Estado del jugador, reloj del mundo (`day`, `hour`), clima (`weather`), frente de radiación (`radiationFrontLat`), estados negativos y funciones de guardado/carga.
  * `/js/data/locations.js` — Coordenadas reales (`lat`, `lng`), bioma, radiación base, conexiones de ruta, tamaño de ciudad (`citySize`) y edificios saqueables generados por plantilla (`genBuildings`).
  * `/js/data/items.js` — Catálogo de ítems (peso, categoría, apilado, efectos, durabilidad).
  * `/js/data/recipes.js` — Recetas de crafteo y requisitos (Fase 2).
  * `/js/engine/crafting.js` — Qué le falta a una receta (`missing`) y `craft` (Fase 2).
  * `/js/data/events.js` y `/js/engine/events.js` — Eventos narrativos y su resolución (Fase 2).
  * `/js/engine/travel.js` — Distancia real (fórmula Haversine), consumo de recursos por bioma/transporte/peso, estimación de viaje, descanso y encuentros.
  * `/js/engine/inventory.js` — Peso total, `pesoMax` efectivo, usar/equipar/tirar ítems y saqueo de edificios.
  * `/js/data/enemies.js` y `/js/engine/combat.js` — Enemigos (vida, AP, daño, alcance, puntería, botín) y combate táctico por turnos en cuadrícula 8×6 (Fase 3).
  * `/js/ui.js` — Renderizado del DOM, bitácora y capas/marcadores de Leaflet.
  * `/tests/sim.test.mjs` — Autoprueba sin DOM (`node tests/sim.test.mjs`): coherencia de datos, fórmulas, guardado y simulación de balance.

## 3. Contratos de Datos (Esquemas JSON)
* **Esquema de `GameState`:**

    {
      "version": "0.3.0",
      "world": {
        "day": 1,
        "hour": 8,
        "weather": "despejado",
        "radiationFrontLat": 32.2,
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

* **Esquema de `Item`:** Cada ítem debe incluir `id`, `name`, `category` (`consumable`, `medical`, `material`, `weapon`, `ammo`, `gear`, `fuel`), `weight` (kg), `stackable` (boolean) y `effects` (objeto con cambios en `salud`, `energia`, `hambre`, `sed`, `radiacion`, `cures`, `pesoMaxBonus`, `nightSpeed`, `damage`/`ammo` (arma de fuego) o `melee` (daño cuerpo a cuerpo)).
* **Catálogo (20 ítems: 15 base + 4 de crafteo + 1 de combate):**
  * `agua_purificada` (`consumable`, `0.5 kg`): `+30 sed`
  * `agua_sucia` (`consumable`, `0.5 kg`): `+20 sed`, `-6 salud`, `+3 radiacion`
  * `lata_frijoles` (`consumable`, `0.4 kg`): `+25 hambre`
  * `racion_seca` (`consumable`, `0.3 kg`): `+35 hambre`, `+5 energia`
  * `pastillas_yodo` (`medical`, `0.05 kg`): `-15 radiacion`
  * `carbon_activado` (`medical`, `0.2 kg`): `-8 radiacion`
  * `venda` (`medical`, `0.1 kg`): `+5 salud`, cura `sangrado`
  * `botiquin` (`medical`, `1.0 kg`): `+40 salud`, cura `sangrado`
  * `chatarra` (`material`, `1.5 kg`), `cinta_adhesiva` (`material`, `0.2 kg`), `gasolina` (`fuel`, `0.8 kg`): reserva para crafteo (Fase 2) y vehículos (Fase 4)
  * `pistola_9mm` (`weapon`, `1.0 kg`, no apilable): `damage: 25`, `ammo: municion_9mm`
  * `municion_9mm` (`ammo`, `0.02 kg`): munición para pistola 9mm
  * `cuchillo` (`weapon`, `0.3 kg`, no apilable; casas y talleres): `melee: 12`. **No se equipa:** en combate cuenta con solo llevarlo (el golpe usa el mejor `melee` del inventario; sin nada, puños de `8`).
  * `mochila_ligera` (`gear`, `0.8 kg`, no apilable): `+10 kg` de `pesoMax` al equiparse
  * `linterna` (`gear`, `0.4 kg`, no apilable): **solo funciona equipada** en el slot `light`. Sus efectos son `nightSpeed: 0.85` (velocidad nocturna), `searchBonus: 0.1` y `extraFindBonus: 0.1` (búsqueda; ver Saqueo; antes de 0.2.0 eran `0.15`/`0.2`). El jugador empieza con una equipada.
  * **Materiales de crafteo (Fase 2):** `lena` (`material`, `1.0 kg`; casas, talleres y campo abierto), `tela_limpia` (`material`, `0.1 kg`; casas, farmacias, hospitales), `encendedor` (`material`, `0.05 kg`; casas, tiendas, gasolineras; herramienta), `filtro_casero` (`gear`, `0.4 kg`, no apilable; solo se craftea; herramienta).
  * **El motor no consulta ids de ítems:** usa helpers por `effects`. `equippedEffect(s, clave)` da el mejor valor entre los ítems **equipados** (luz, velocidad nocturna) y `weaponInfo(s)` el arma equipada con su `effects.ammo` y las balas disponibles; el combate usa `gun(s)` (arma equipada con `damage` y balas) y `meleeDamage(s)`. Un ítem nuevo con esos efectos funciona sin tocar el motor.
* **Posición del jugador:** `player.pos` (`[lat, lng]`) es la posición real. `player.currentLocationId` es el id del nodo donde está, o `null` en campo abierto. Las partidas sin `pos` (anteriores a 0.1.2) se migran al cargar, tomando las coordenadas de su nodo.
* **Esquema de `Location`:** Cada ubicación debe incluir `id`, `name`, `state`, `coords` (`[lat, lng]`), `biome` (`desierto`, `semiarido`, `sierra`, `urbano`, `selva`), `baseRadiation` (radiación ambiental base por hora), `danger` (`1-5`), `connections` (array de IDs de nodos conectados), `citySize` (`hamlet` | `town` | `city` | `metro`), `localBuildings` (edificios con nombre propio: `[tipo, nombre]`) y `buildings`. Este último no se escribe a mano: lo genera `genBuildings(id, citySize, localBuildings)` y contiene objetos con `id`, `name`, `type` y `lootPool`.
* **Ciudades por tamaño (`CITY_TEMPLATES`):** cuántos edificios de cada tipo tiene un nodo.

| `citySize` | Plantilla | Edificios | Botín aprox.* |
|---|---|---|---|
| `hamlet` (caserío) | casa 1, tienda 1 | 2 + locales | medio día |
| `town` (pueblo) | casa 2, tienda 1, farmacia 1, gasolinera 1 | 5 + locales | 1 día |
| `city` (ciudad) | casa 3, tienda 2, farmacia, gasolinera, taller, hospital, militar | 10 | ~2.5 días |
| `metro` (gran ciudad) | casa 6, tienda 4, ×2 farmacia/gasolinera/taller/hospital/militar, purificadora 1 | 21 | ~5–6 días |

\* Un edificio se agota en ~4 búsquedas (+20–35% c/u); cada búsqueda cuesta `0.5 h` y `-5 energía`, así que caben unas 16–20 por día.

  * **Asignación actual:** `chihuahua` es `metro` (21), porque está al sur del límite del frente. `juarez` y `durango` son `city` (10); Juárez no es `metro` porque el frente la alcanza hacia el día 3. `delicias` y `parral` son `town`. `villa_ahumada`, `el_sueco`, `la_zarca` y `rodeo` son `hamlet`.
  * **Edificios locales:** los `localBuildings` van primero y conservan su nombre (p. ej. "Puesto fronterizo"). Un tipo local que no está en la plantilla se agrega, como la **purificadora** de Villa Ahumada y El Sueco, que es clave para el agua del desierto. Los demás reciben nombres genéricos por tipo (las tiendas de chica a grande: "Abarrotes" antes que "Supermercado"); si se acaban, se numeran ("Colonia 2").
  * **Ids estables:** `<cityId>_<tipo>_<n>` (p. ej. `chihuahua_tienda_0`). `migrate()` traduce los ids anteriores a 0.1.5 con `LEGACY_BUILDING_IDS` conservando el progreso, descarta los de edificios inexistentes y respeta las celdas `wild:`.
  * **Pendiente (Fase 2C, solo si el playtest lo pide):** regeneración de botín por tiempo. Requeriría que `exploredBuildings` guarde `{ progress, lastLooted }` y una función que calcule el progreso efectivo al leerlo, tanto en el motor como en la UI. Las zonas como sub-nodos quedan para la Fase 3.

## 4. Reglas, Fórmulas y Estados Negativos
* **Estadísticas base (`0` a `100`, acotadas en `[0, 100]`):**
  * **Escala:** en `salud`, `energia`, `hambre` y `sed`, `100` es óptimo y `0` es crítico. En `radiacion`, `0` es limpio y `100` es dosis letal.
  * `salud`: Si llega a `0`, se activa el estado de derrota (`Game Over`) con opción de reiniciar o cargar partida.
  * `energia`: Se consume al viajar a pie/bicicleta o saquear; se recupera con **Descansar 1 h** (`+10`) o **Dormir 8 h** (`+12/h`). Dormir también regenera `+1.5 salud/h` si no hay estados negativos. Junto a una fogata encendida, descansar o dormir regenera `+1 salud/h` extra (mismas condiciones).
  * `hambre` y `sed`: Bajan cada hora de juego (`hambre`: `-1.5/h` base; `sed`: `-3/h` base (`SED_PER_HOUR`; era `-2.5/h` antes de 0.2.0) × multiplicador de clima). En bioma `desierto`, `sed` se multiplica por `1.5x` (`-4.5/h` en clima despejado). Si llegan a `0`, duplican el daño horario de su estado negativo (`-2 salud/h` por `hambre = 0`; `-4 salud/h` por `sed = 0`).
  * `radiacion`: Se acumula por hora según la latitud del jugador, `baseRadiation` del nodo y cercanía a `radiationFrontLat`:
    * `ganancia/h = baseRadiation × (1 + max(0, 1.5 − |radiationFrontLat − lat|))`
    * `× 3` si `lat > radiationFrontLat` (el frente ya te alcanzó).
    * Se resta `0.2/h` (decaimiento natural) a `ganancia/h` si `lat < radiationFrontLat − 2`.
    * En viaje, `lat` y `baseRadiation` se interpolan entre origen y destino.
    * Si `radiacion` llega a `100`, drena `-2 salud/h` adicionales.
  * `pesoMax`: Base `25 kg` (ampliable con mochilas o vehículos).
* **Avance del frente de radiación y clima (`world`):**
  * Al cambiar de día (cuando el reloj cruza `24:00`), `world.radiationFrontLat` disminuye `0.25` grados de latitud hacia el sur y se sortea el clima del nuevo día. El frente empieza en `32.2°` (en EE.UU.; pasa sobre Juárez hacia el día 3) y **se detiene en `29.0°`** (`FRONT_STOP_LAT`, antes de Chihuahua), hacia el día 14. Al sur de esa línea (punteada en el mapa) está la zona segura, aunque cerca del límite sigue habiendo radiación de fondo: en Chihuahua, unos `+0.38/h`.
  * Si la latitud actual del jugador es mayor que `world.radiationFrontLat`, la ganancia de radiación por hora se multiplica por `3`.
  * **Meta de Fase 1:** la primera llegada a `durango` (`GOAL_LOCATION`) muestra el modal "Objetivo alcanzado: Durango" con los días sobrevividos y la radiación, y los botones *Seguir explorando* y *Reiniciar*. `GameState.reachedDurango` evita que se repita. Las partidas antiguas la migran a `false`.
* **Slots de equipo (`player.equipped`):** `weapon`, `backpack`, `vehicle` y `light`. El slot lo decide `canEquip(itemId)` (`equipSlot` en `state.js`): `category: 'weapon'` con `damage` → `weapon` (las armas cuerpo a cuerpo no se equipan); `gear` con `pesoMaxBonus` → `backpack`; `gear` con `nightSpeed` → `light`; `category: 'vehicle'` → `vehicle`. Si tiras la última copia de un ítem equipado, su slot queda en `null`. Los slots `head` y `body` llegarán en la Fase 2 (máscara antigás, poncho).
* **Silueta de equipo:** la pestaña Inventario muestra arriba una silueta SVG inline (`renderSilhouette`, función pura en `ui.js`). Los slots encendidos tienen colores: arma violeta (brazo izquierdo, con sus balas), mochila ámbar (torso) y luz verde (brazo derecho). El vehículo solo aparece si existe.
* **Migración (`migrate(s)` en `state.js`):** completa los campos de versiones anteriores (`player.pos`, `reachedDurango` y, desde 0.1.4, `equipped.light`, que equipa la linterna que ya llevaba la partida, porque antes bastaba con llevarla) antes de validar. Si un guardado ya tiene el frente al sur de `FRONT_STOP_LAT`, el cambio de día no lo sube de vuelta. Desde 0.3.0, un `pendingEvent` sin `site` lo recibe en `null`; `deserialize` acepta `site` `null` o texto.
* **Clima (`world.weather`):** `despejado` (50%, sin cambios), `calor_extremo` (20%, `sed × 1.25`), `nublado` (20%, `sed × 0.85`), `tormenta_polvo` (10%, `sed × 1.1`, `velocidad × 0.8`, `+15%` riesgo de incidente en ruta).
* **Transporte, peso y ciclo día/noche:**
  * A pie (base): `4.5 km/h` y `-4 energia/h`.
  * Si `pesoActual > pesoMax`: velocidad `0.5x` y gasto de energía/combustible `2x`. Si `pesoActual > pesoMax * 1.5`: bloqueo de viaje por sobrepeso extremo.
  * De `20:00` a `06:00` (noche): velocidad `0.7x` (`0.85x` si se lleva `linterna`) y `+25%` probabilidad de incidente/emboscada.
  * El viaje se resuelve hora a hora. Si la energía no alcanza para el siguiente tramo (una hora, o la fracción que falte para llegar), se **acampa 8 h** automáticamente hora a hora (como Dormir, aplicando auto-raciones cada hora). El bioma de cada hora es el del nodo más cercano a la posición en ese momento.
  * **Auto-raciones en ruta (y durante acampada):** como el jugador no puede abrir el inventario durante el viaje, bebe `agua_purificada` si `sed < 30` (`agua_sucia` si `sed < 20`), come si `hambre < 30` y usa venda/botiquín si sangra.
  * **Movimiento libre:** clic en cualquier punto del mapa dentro de la **zona jugable** (rectángulo punteado: lat `24.0–31.8`, lng `-106.7 – -103.0`). Es una caja aproximada de Chihuahua y Durango, sin mar. Su esquina noreste, al este del río Bravo, cae en Texas, dentro de la zona irradiada. Un contorno exacto requiere datos de frontera y costa. El destino puede ser un nodo o un punto suelto; un clic a menos de `5 km` de un nodo cuenta como ir al nodo. Antes de salir, un modal muestra la estimación y los riesgos.
  * **Campo traviesa:** todo viaje que no sea entre dos nodos conectados por carretera (`connections`) va en línea recta con velocidad `× 0.7` y riesgo de incidente `× 1.5`. Desde campo abierto, si estás sobre una carretera (a menos de `1 km` de desvío del tramo) y vas a uno de sus extremos, sigue contando como carretera: así un viaje detenido por un evento no se vuelve campo traviesa.
  * **Terreno de un punto suelto:** bioma, `baseRadiation` y `danger` del nodo más cercano. En viaje, la radiación base se interpola entre el terreno de origen y el de destino.
  * **Estimación de sed:** se muestrean 10 puntos de la línea del viaje. La sed usa la fracción del trayecto en desierto (`× 1.5` solo en esa parte), y la UI la muestra como "ruta N% desierto" junto al bioma del destino.
  * **Vista previa:** mientras el modal de viaje está abierto, el mapa dibuja una línea punteada y un círculo hacia el destino. Un clic a menos de `0.5 km` de tu posición no abre el modal.
  * **Campo abierto:** se puede descansar y dormir. No hay edificios, pero existe **"Registrar entorno"** (`0.5 h`, `-5 energía`). Se limita por celda de `0.05°`, con el progreso en `exploredBuildings` bajo la clave `wild:<lat>,<lng>` hasta `100%`. La probabilidad base es baja (`35%`; la luz y la noche la afectan igual que en edificios), solo da `agua_sucia`, `lata_frijoles`, `chatarra` o `lena` (`WILD_POOL`), y el riesgo de incidente es el del nodo más cercano. El panel muestra los 2 nodos más cercanos para volver. Si mueres en el camino, quedas donde caíste.
  * **Estimación de radiación:** se muestrean 12 puntos de la línea del viaje, interpolando latitud y `baseRadiation`; el frente avanza de forma continua según la duración estimada. La UI muestra `rad +N` en cada ruta y avisa en rojo si la ruta entra en la zona al norte del frente (`×3`) o si se llegaría con `radiacion > 50`.
  * **Confirmación de viaje:** tanto el botón Viajar del panel como el clic en el mapa abren el mismo modal, con vista previa, estimación y avisos.
  * Probabilidad de incidente en viaje: `danger_promedio × 0.4%` por hora caminada (`× 1.5` a campo traviesa) (× `1.25` de noche, × modificador de clima). Cada incidente es un **evento narrativo de ruta** (ver Eventos).
  * **Estimación en UI:** cada ruta muestra km, horas aproximadas (considerando clima y penalización nocturna promedio), campamentos y el agua/comida a llevar para no caer en `deshidratacion`/`inanicion` (en rojo si no alcanza).
* **Saqueo de edificios y encuentros menores:**
  * Buscar en un edificio consume `30 minutos` (`0.5 h`), `-5 energia` y avanza el progreso de exploración del edificio (`0%` a `100%`) hasta marcarlo como agotado en `exploredBuildings`.
  * Según `danger` del nodo, existe probabilidad de incidente (`danger × 3%` por búsqueda, `× 1.5` en edificios `militar` y `× 1.25` en `hospital`, según `BUILDING_DANGER`). Cada incidente es un **evento narrativo de saqueo** (ver Eventos).
  * **Probabilidad de encontrar algo:** `(75% + searchBonus)` × `(1 − progreso/150)`; con linterna equipada, `85%`. Si se encuentra algo, hay un `(35% + extraFindBonus)` de un segundo ítem; con linterna equipada, `45%`. **De noche sin luz equipada** se busca a oscuras: la probabilidad se reduce a la mitad.
  * **Tirar equipo:** tirar un ítem no apilable o equipado pide confirmación.
  * **UI:** en nodos con 7 o más edificios, la lista se agrupa por tipo en grupos plegables (`<details>`), con su cantidad, los agotados y el aviso de peligro extra. Los grupos abiertos se recuerdan durante la sesión.
  * El botín baja conforme avanza la exploración. Cada edificio usa un `lootPool` por tipo: `[itemId, peso relativo, cantidad máxima]`.
* **Estados negativos (`conditions`):**
  * `deshidratacion` (`sed < 20`): `-2 salud/h` (`-4 salud/h` si `sed = 0`).
  * `inanicion` (`hambre < 15`): `-1 salud/h` (`-2 salud/h` si `hambre = 0`).
  * `enfermedad_radiacion` (`radiacion > 50`): limita el tope efectivo de `salud` a `70` (y a `40` si `radiacion > 80`) hasta reducir `radiacion`.
  * `sangrado`: `-3 salud/h` hasta usar venda o botiquín.

* **Crafteo (Fase 2, `recipes.js` + `crafting.js`):** pestaña `Crafteo` del panel. Cada receta tiene `hours` (pasan por `passTime`: el frente, la sed y la radiación siguen corriendo), `needs` (se consumen), `tools` (deben estar en el inventario y pierden `N` puntos de `durability` por uso; a `0` se pierde esa unidad y, en una pila, la siguiente empieza en `100`), `makes`, y opcionalmente `needsFire` o `fire` (horas).

| Receta | Tiempo | Pide | Da |
|---|---|---|---|
| Encender fogata | `0.5 h` | 2 `lena`; 🔧 `encendedor` (−10) | fogata de `8 h` aquí |
| Hervir agua | `0.25 h` | 1 `agua_sucia`; fogata encendida | 1 `agua_purificada` |
| Armar filtro casero | `1 h` | `tela_limpia`, `carbon_activado`, `chatarra` | `filtro_casero` |
| Filtrar agua | `0.25 h` | 1 `agua_sucia`; 🔧 `filtro_casero` (−25: 4 usos) | 1 `agua_purificada` |
| Hacer vendas | `0.25 h` | `tela_limpia`, `cinta_adhesiva` | 2 `venda` |

  * **Fogata (`world.fire`):** `{ pos, until }` o `null`. Es un estado del lugar: vale solo en la posición exacta donde se encendió (el jugador solo se mueve viajando) hasta `until` (horas absolutas: `(day − 1) × 24 + hour`). Encender otra la reemplaza. Las partidas anteriores a 0.2.0 la migran a `null` (y completan `durability: 100` en el inventario y `pendingEvent: null`).
  * **Balance medido (bot, 200 partidas):** antes de la Fase 2 ~92% llegaba a Durango; bajar la linterna a 85%/45% casi no cambia nada (~92%); con crafteo, ~96%; con eventos (el bot elige la primera opción posible), ~95%. **Ajuste aplicado: sed `-3/h`** → ~91%. Otras palancas medidas: sed `-3.5/h` ~76%; hallazgo base `60%` ~87%.

* **Eventos narrativos (Fase 2, `data/events.js` + `engine/events.js`):** reemplazan al incidente menor de la Fase 1 (`minorIncident` ya no existe). Al haber incidente se sortea un evento del contexto (`saqueo` o `ruta`) por `weight`; `unless` evita repetir un estado que ya tienes (no sale "sangrado" si ya sangras).
  * **Simples** (`fx`): se aplican al momento y van a la bitácora (con `⚠` salvo los `good`).
  * **Con decisión** (`choices`): quedan en `GameState.pendingEvent = { id, dest }` hasta elegir. La UI muestra un modal que no se cierra con Escape (si el navegador lo cierra igual, se reabre; también al recargar). Mientras haya uno pendiente, `travel` y la búsqueda se rechazan.
  * **En ruta, un evento con decisión detiene el viaje:** quedas en campo abierto donde ocurrió (salvo que falten menos de `0.5 km`: entonces llegas y decides ahí). `dest` guarda el destino y, tras decidir, el modal ofrece "Seguir hacia …" (pasa por la confirmación de viaje con su estimación).
  * **Efectos (`fx`):** stats (número o rango `[min, max]`), `cond`, `items` (`±n`), `ammo` (balas `[min, max]` del arma equipada), `lose: [categoría, n]`, `hours` (pasa el tiempo). Los requisitos de una opción salen de sus efectos: `ammo` pide arma de fuego con balas, `items` negativos piden tenerlos y `lose` pide algo de esa categoría. La última opción de cada evento no pide nada.
  * **Disparar** (ahuyentar sin daño gastando `1–3` balas) se queda como opción rápida; **Pelear** abre el combate táctico (Fase 3).
  * `pendingEvent = { id, dest, site }`: `site` es el tipo de edificio donde ocurrió (`null` en ruta o campo abierto); decide si salen militares.

| Contexto | Evento (peso) | Tipo | Efecto / opciones |
|---|---|---|---|
| saqueo | corte (5) | simple | `-5` a `-10 salud` |
| saqueo | vidrio (2) | simple | `sangrado` |
| saqueo | derrumbe (1) | simple | `-8 salud`, `-10 energía` |
| saqueo | escondite (1) | simple, bueno | `+1 racion_seca`, `+1 agua_purificada` |
| saqueo | saqueadores (3) | decisión | Disparar (`1–3` balas) · **Pelear** (combate) · Entregar provisiones (hasta 2 consumibles) · Huir (`-12 salud`, `-10 energía`) |
| saqueo | perro (2) | decisión | Darle una lata (`-1 lata_frijoles`) · Ahuyentarlo (`-3` a `-8 salud`) |
| ruta | tropiezo (4) | simple | `-4` a `-8 salud` |
| ruta | alambre (2) | simple | `sangrado` |
| ruta | emboscada (3) | decisión | Disparar (`1–3` balas) · **Pelear** (combate) · Rodearlos (`2 h`, `-8 energía`) · Correr (`-12 salud`, `-10 energía`) |
| ruta | viajero (2) | decisión, bueno | Darle agua (`-1 agua_purificada`, `+1 venda`) · Seguir |
| ruta | auto (1) | decisión, bueno | Registrarlo (`0.5 h`, `-5 energía`, `+1 gasolina`, `+1 cinta_adhesiva`) · Seguir |

* **Combate táctico (Fase 3, `data/enemies.js` + `engine/combat.js`):** se abre con la opción **Pelear** (`fx: { combat: true }`, sin requisitos) de `saqueadores` y `emboscada`. Se muestra en el `#modal` ensanchado (cabe en un iPhone 13 sin scroll).
  * **Cuadrícula `8×6`:** empiezas en la columna 0 (fila al azar) y los enemigos en las 3 últimas. Se generan `7` coberturas en las columnas 1–6: **media** (`−25%` al acierto; se puede pasar; matorral 🌵 en ruta, mueble 🪑 en saqueo) y **total** (`−50%`; bloquea el paso; auto 🚙 / muro 🧱). Una cobertura protege si está pegada al objetivo **y del lado del tirador**.
  * **Enemigos:** `1–2` con peligro 1–2, `2–3` con 3 y `3–4` con 4–5 (peligro del nodo más cercano). Cada uno es perro (25%) o saqueador; en edificios `militar`, la mitad son militares.

| Enemigo | Vida | AP | Daño | Alcance | Puntería | Botín |
|---|---|---|---|---|---|---|
| Saqueador | 40 | 3 | 5–10 | 6 | ×0.8 | balas 1–4 (70%), lata (30%), agua (30%), venda (20%) |
| Perro | 25 | 5 | 6–10 (mordida) | 1 | ×1 | — |
| Militar | 60 | 4 | 10–16 | 8 | ×1 | balas 3–8 (90%), ración (40%), botiquín (20%) |

  * **Tu turno (`4 AP`):** moverte `1 AP` por casilla (8 direcciones); **disparar** `2 AP` + 1 bala (daño del arma, `25` la pistola); **golpear** `2 AP` a un enemigo adyacente (`90%`, mejor `melee` o puños `8`); **curarte** `1 AP` (ítems médicos con `salud`); **huir** `1 AP` solo desde el borde: cada enemigo tiene un último turno y luego escapas. *Terminar turno* hace actuar a los enemigos.
  * **Acierto a distancia:** `máx(5%, (90% − 7% × distancia − cobertura) × puntería)`, distancia en casillas (Chebyshev).
  * **IA:** los perros se acercan y muerden; los demás disparan si su acierto es `≥ 35%` y si no se acercan un paso (búsqueda en anchura alrededor de las coberturas totales).
  * **Final:** victoria (botín de los caídos), huida o muerte (Game Over). Ganar o huir pasa `0.25 h`. La bitácora del juego resume el resultado; tras un viaje interrumpido se ofrece "Seguir hacia …".
  * **Sin guardado a mitad de combate:** el combate vive solo en memoria (no está en `GameState`). Al elegir Pelear se guarda la partida **como si hubieras elegido la última opción del evento** (Huir/Correr); mientras dura el combate no se autoguarda. Recargar a mitad equivale a haber huido.
  * **Balance medido (IA simple sin coberturas, 400 peleas):** con pistola y 12 balas se gana ~100/99/95% con peligro 2/3/4 (pierdes ~11/22/36 de salud); con cuchillo ~100/89/53%; a puños ~98/74/35%. A puños, con peligro alto, conviene huir o entregar. El bot de la partida completa no pelea (elige Disparar o la siguiente opción sin combate): ~87% llega a Durango (~90% sin el cuchillo en el botín; el usuario prefirió dejarlo).

## 5. Progresión Geográfica de la Campaña (Norte → Sur)
1. **Frontera Norte / Desierto (Chihuahua):** Radiación alta, calor/sed exigente, pueblos y puestos fronterizos.
2. **Sierra y Altiplano Norte (Durango / Zacatecas / San Luis Potosí):** Transición hacia menor radiación ambiental, rutas mineras y carreteras largas.
3. **Centro / Bajío y Valle de México (Querétaro / CDMX / Puebla):** Alta densidad de recursos médicos/industriales con zonas urbanas contaminadas y peligrosas.
4. **Sur y Sureste (Veracruz / Oaxaca / Chiapas):** Clima cálido/húmedo, selva y rutas finales hacia el sur.

## 6. Alcance por Fases (Estrictamente secuencial)
* **FASE 1 (MVP Jugable — Implementar ahora):**
  * Mapa de Leaflet centrado en el norte de México (`lat: 28.5, lng: -105.5`, `zoom: 6`) con zona visual roja de radiación fronteriza.
  * **9 nodos iniciales conectando la ruta de salida desde el norte** (tramos de 75–225 km; coordenadas aproximadas):
    1. *Ciudad Juárez* (`31.69, -106.42`, `desierto`)
    2. *Villa Ahumada* (`30.61, -106.51`, `desierto`)
    3. *El Sueco* (`29.90, -106.32`, `desierto`) — nodo intermedio
    4. *Chihuahua* (`28.63, -106.06`, `urbano`)
    5. *Delicias* (`28.19, -105.47`, `semiarido`)
    6. *Hidalgo del Parral* (`26.93, -105.66`, `sierra`)
    7. *La Zarca* (`25.83, -104.73`, `semiarido`) — nodo intermedio
    8. *Rodeo* (`25.18, -104.56`, `semiarido`) — nodo intermedio
    9. *Durango* (`24.02, -104.65`, `sierra`)
  * Carreteras: Juárez → Villa Ahumada → El Sueco → Chihuahua → (Delicias → Parral | atajo directo Chihuahua → Parral) → La Zarca → Rodeo → Durango. Cualquier otro par de nodos se recorre a campo traviesa.
  * Viaje entre nodos conectados con cálculo de distancia Haversine, horas transcurridas, consumo de agua/comida/energía/radiación y avance diario del frente radiactivo.
  * Saqueo de edificios en cada nodo con **15 ítems base** (agua purificada, agua sucia, lata de frijoles, ración seca, pastillas de yodo, carbón activado, venda, botiquín, chatarra, cinta adhesiva, gasolina, pistola 9mm, munición 9mm, mochila ligera, linterna).
  * Inventario con peso total vs. `pesoMax`, uso de consumibles/médicos y equipar mochila/arma.
* **FASE 2:** Crafteo (`recipes.js` — hervir agua, fogata, filtro, vendajes) y eventos narrativos en ruta/saqueo.
* **FASE 3:** Combate táctico por turnos en cuadrícula `8x6` (`combat.js`) con 4 AP, coberturas y enemigos.
* **FASE 4:** Vehículos (`bicicleta`, `motocicleta`, `pickup`) con carga extra y consumo de combustible.

## 7. Reglas de Desarrollo para IA (Guardrails)
* **Servidor local:** Ejecutar con servidor HTTP local (Laragon/Apache, `python -m http.server` o Live Server en VS Code) para evitar bloqueos CORS en módulos ES6. El `.htaccess` del proyecto envía `Cache-Control: no-cache` para JS/HTML/CSS, de modo que tras una actualización el navegador no mezcle módulos viejos y nuevos (página en blanco).
* **Separación estricta:** Ningún archivo en `/js/data/` o `/js/engine/` debe acceder al DOM (`document`, `window` UI). Solo `/js/ui.js` manipula el DOM y el mapa.
* **Bitácora:** Registrar cada acción relevante con `[Día X - HH:MM]` en `GameState.log` y mostrarlo en la UI.
* **Sin enlaces rotos:** Usar solo CDN oficiales de Leaflet y Tailwind; no depender de imágenes o iconos externos que puedan dar error 404.
