// Pools de botín por tipo de edificio: [itemId, peso relativo, cantidad máxima].
const POOLS = {
  casa:       [['agua_purificada', 3, 2], ['agua_sucia', 3, 2], ['lata_frijoles', 3, 2], ['venda', 1, 1], ['cinta_adhesiva', 1, 1], ['linterna', 1, 1], ['lena', 2, 2], ['tela_limpia', 2, 2], ['encendedor', 1, 1], ['cuchillo', 1, 1]],
  tienda:     [['agua_purificada', 4, 3], ['lata_frijoles', 4, 3], ['racion_seca', 2, 2], ['cinta_adhesiva', 2, 1], ['linterna', 1, 1], ['mochila_ligera', 1, 1], ['encendedor', 1, 1]],
  farmacia:   [['venda', 4, 2], ['botiquin', 1, 1], ['pastillas_yodo', 3, 2], ['carbon_activado', 2, 2], ['agua_purificada', 2, 1], ['tela_limpia', 1, 2]],
  gasolinera: [['gasolina', 1, 2], ['agua_purificada', 3, 2], ['racion_seca', 3, 1], ['chatarra', 1, 1], ['cinta_adhesiva', 1, 1], ['encendedor', 2, 1]],
  taller:     [['chatarra', 2, 2], ['cinta_adhesiva', 2, 1], ['gasolina', 1, 1], ['linterna', 2, 1], ['mochila_ligera', 1, 1], ['agua_sucia', 2, 2], ['lena', 1, 2], ['cuchillo', 2, 1]],
  militar:    [['municion_9mm', 4, 8], ['pistola_9mm', 2, 1], ['racion_seca', 3, 2], ['botiquin', 1, 1], ['pastillas_yodo', 2, 2], ['mochila_ligera', 1, 1]],
  purificadora: [['agua_purificada', 6, 3], ['agua_sucia', 3, 3], ['carbon_activado', 1, 1]],
  hospital:   [['botiquin', 2, 1], ['venda', 4, 3], ['pastillas_yodo', 3, 2], ['carbon_activado', 2, 2], ['agua_purificada', 2, 2], ['tela_limpia', 2, 2]],
};

// Peligro extra por tipo de edificio (multiplica el danger del nodo al saquear): botín valioso, más vigilado.
export const BUILDING_DANGER = { militar: 1.5, hospital: 1.25 };

// Botín de campo abierto ("Registrar entorno"): escaso y básico.
export const WILD_POOL = [['agua_sucia', 3, 1], ['lata_frijoles', 2, 1], ['chatarra', 2, 1], ['lena', 3, 2]];

// ---------- Ciudades por tamaño ----------
// Cuántos edificios de cada tipo tiene un nodo según su citySize.
export const CITY_TEMPLATES = {
  hamlet: { casa: 1, tienda: 1 },
  town:   { casa: 2, tienda: 1, farmacia: 1, gasolinera: 1 },
  city:   { casa: 3, tienda: 2, farmacia: 1, gasolinera: 1, taller: 1, hospital: 1, militar: 1 },
  metro:  { casa: 6, tienda: 4, farmacia: 2, gasolinera: 2, taller: 2, hospital: 2, militar: 2, purificadora: 1 },
};

// Nombres genéricos por tipo; los nombres locales del nodo van primero.
const BLDG_NAMES = {
  casa:         ['Casas abandonadas', 'Colonia', 'Barrio residencial', 'Fraccionamiento', 'Vecindad', 'Departamentos'],
  tienda:       ['Abarrotes', 'Mini-súper', 'Tienda de conveniencia', 'Mercado', 'Supermercado', 'Bodega'], // de chico a grande
  farmacia:     ['Farmacia', 'Botica', 'Clínica privada'],
  gasolinera:   ['Gasolinera', 'Parador de carretera', 'Estación de combustible'],
  taller:       ['Taller mecánico', 'Zona industrial', 'Bodega industrial', 'Depósito de materiales'],
  hospital:     ['Hospital General', 'Clínica IMSS', 'Cruz Roja', 'Sanatorio'],
  militar:      ['Cuartel abandonado', 'Zona militar', 'Puesto de control'],
  purificadora: ['Purificadora de agua', 'Pozo comunitario', 'Planta potabilizadora'],
};

// Genera los edificios de un nodo: plantilla de su tamaño + edificios locales ([tipo, nombre]).
// Un tipo local que no está en la plantilla se agrega (p. ej. la purificadora de un caserío del desierto).
// Ids estables: `${cityId}_${tipo}_${n}`; el edificio local n-ésimo de un tipo es el índice n.
export function genBuildings(cityId, size, local = []) {
  const counts = { ...CITY_TEMPLATES[size] };
  for (const [type] of local) counts[type] = Math.max(counts[type] || 0, local.filter(([t]) => t === type).length);
  const out = [];
  for (const [type, n] of Object.entries(counts)) {
    const own = local.filter(([t]) => t === type).map(([, name]) => name);
    const names = [...own, ...BLDG_NAMES[type].filter((x) => !own.includes(x))];
    for (let i = 0; i < n; i++) {
      const lap = Math.floor(i / names.length); // si se acaban los nombres: "Colonia 2"
      out.push({ id: `${cityId}_${type}_${i}`, name: names[i % names.length] + (lap ? ` ${lap + 1}` : ''), type, lootPool: POOLS[type] });
    }
  }
  return out;
}

// ---------- Edificios en el mapa ----------
// Radio de la ciudad en km: los edificios se reparten dentro y caminar entre ellos cuesta tiempo.
export const CITY_RADIUS_KM = { hamlet: 0.4, town: 0.8, city: 1.5, metro: 3 };
const KM_PER_DEG = 111.32;

// Generador pseudoaleatorio con semilla (mulberry32): mismo seed → mismas posiciones.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (str) => [...str].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

// Posiciones [lat, lng] de los edificios de una ciudad para la semilla de la partida: { [buildingId]: coords }.
// Al azar dentro del radio, separados entre sí y del centro (donde llegas). Memoizado: es puro.
const spotCache = new Map();
export function buildingSpots(seed, loc) {
  const key = `${seed}|${loc.id}`;
  if (spotCache.has(key)) return spotCache.get(key);
  const R = CITY_RADIUS_KM[loc.citySize], n = loc.buildings.length, rand = rng(seed ^ hash(loc.id));
  const gap = R * 0.9 / Math.sqrt(n); // separación mínima entre edificios (km)
  const pts = [];
  for (const b of loc.buildings) {
    let p;
    for (let k = 0; k < 50; k++) { // si no cabe tras 50 intentos, se queda el último
      const r = R * Math.sqrt(rand()), a = rand() * 2 * Math.PI;
      p = [r * Math.cos(a), r * Math.sin(a)]; // km al norte / al este
      if (r >= gap / 2 && pts.every(([x, y]) => Math.hypot(x - p[0], y - p[1]) >= gap)) break;
    }
    pts.push(p);
  }
  const [lat, lng] = loc.coords, cos = Math.cos(lat * Math.PI / 180);
  const out = Object.fromEntries(loc.buildings.map((b, i) =>
    [b.id, [+(lat + pts[i][0] / KM_PER_DEG).toFixed(5), +(lng + pts[i][1] / (KM_PER_DEG * cos)).toFixed(5)]]));
  spotCache.set(key, out);
  return out;
}

// citySize: hamlet | town | city | metro. baseRadiation: radiación ambiental por hora. danger: 1-5.
// localBuildings: edificios con nombre propio (conservan la identidad de cada lugar).
const NODES = {
  juarez: {
    id: 'juarez', name: 'Ciudad Juárez', state: 'Chihuahua', coords: [31.69, -106.42], biome: 'desierto',
    baseRadiation: 0.35, danger: 3, connections: ['villa_ahumada'], citySize: 'city', // city y no metro: el frente la alcanza hacia el día 3
    localBuildings: [['militar', 'Puesto fronterizo'], ['farmacia', 'Farmacia del Centro'], ['tienda', 'Tienda de conveniencia'], ['casa', 'Casas abandonadas']],
  },
  villa_ahumada: {
    id: 'villa_ahumada', name: 'Villa Ahumada', state: 'Chihuahua', coords: [30.61, -106.51], biome: 'desierto',
    baseRadiation: 0.25, danger: 2, connections: ['juarez', 'el_sueco'], citySize: 'hamlet',
    localBuildings: [['gasolinera', 'Gasolinera de carretera'], ['tienda', 'Abarrotes'], ['casa', 'Rancho'], ['purificadora', 'Purificadora de agua']],
  },
  el_sueco: {
    id: 'el_sueco', name: 'El Sueco', state: 'Chihuahua', coords: [29.90, -106.32], biome: 'desierto',
    baseRadiation: 0.22, danger: 2, connections: ['villa_ahumada', 'chihuahua'], citySize: 'hamlet',
    localBuildings: [['gasolinera', 'Parador de carretera'], ['casa', 'Ejido'], ['purificadora', 'Pozo comunitario']],
  },
  chihuahua: {
    id: 'chihuahua', name: 'Chihuahua', state: 'Chihuahua', coords: [28.63, -106.06], biome: 'urbano',
    baseRadiation: 0.18, danger: 4, connections: ['el_sueco', 'delicias', 'parral'], citySize: 'metro', // al sur del límite del frente
    localBuildings: [['hospital', 'Hospital General'], ['farmacia', 'Farmacia'], ['tienda', 'Supermercado'], ['taller', 'Zona industrial'], ['militar', 'Zona militar']],
  },
  delicias: {
    id: 'delicias', name: 'Delicias', state: 'Chihuahua', coords: [28.19, -105.47], biome: 'semiarido',
    baseRadiation: 0.12, danger: 2, connections: ['chihuahua', 'parral'], citySize: 'town',
    localBuildings: [['tienda', 'Mercado'], ['taller', 'Taller agrícola'], ['casa', 'Colonia']],
  },
  parral: {
    id: 'parral', name: 'Hidalgo del Parral', state: 'Chihuahua', coords: [26.93, -105.66], biome: 'sierra',
    baseRadiation: 0.08, danger: 3, connections: ['delicias', 'chihuahua', 'la_zarca'], citySize: 'town',
    localBuildings: [['farmacia', 'Botica'], ['gasolinera', 'Gasolinera'], ['casa', 'Barrio minero']],
  },
  la_zarca: {
    id: 'la_zarca', name: 'La Zarca', state: 'Durango', coords: [25.83, -104.73], biome: 'semiarido',
    baseRadiation: 0.07, danger: 2, connections: ['parral', 'rodeo'], citySize: 'hamlet',
    localBuildings: [['tienda', 'Tienda rural'], ['casa', 'Rancho ganadero']],
  },
  rodeo: {
    id: 'rodeo', name: 'Rodeo', state: 'Durango', coords: [25.18, -104.56], biome: 'semiarido',
    baseRadiation: 0.06, danger: 2, connections: ['la_zarca', 'durango'], citySize: 'hamlet',
    localBuildings: [['farmacia', 'Farmacia'], ['gasolinera', 'Gasolinera'], ['casa', 'Pueblo']],
  },
  durango: {
    id: 'durango', name: 'Durango', state: 'Durango', coords: [24.02, -104.65], biome: 'sierra',
    baseRadiation: 0.05, danger: 3, connections: ['rodeo'], citySize: 'city',
    localBuildings: [['hospital', 'Hospital'], ['tienda', 'Central de abasto'], ['taller', 'Taller']],
  },
};

export const LOCATIONS = Object.fromEntries(Object.entries(NODES).map(([id, n]) =>
  [id, { ...n, buildings: genBuildings(id, n.citySize, n.localBuildings) }]));

// Ids de edificios anteriores a la v0.1.5 → ids generados (migrate conserva el progreso guardado).
export const LEGACY_BUILDING_IDS = {
  juarez_aduana: 'juarez_militar_0', juarez_farmacia: 'juarez_farmacia_0', juarez_oxxo: 'juarez_tienda_0', juarez_casa: 'juarez_casa_0',
  va_gasolinera: 'villa_ahumada_gasolinera_0', va_tienda: 'villa_ahumada_tienda_0', va_casa: 'villa_ahumada_casa_0', va_purificadora: 'villa_ahumada_purificadora_0',
  sue_gasolinera: 'el_sueco_gasolinera_0', sue_casa: 'el_sueco_casa_0', sue_pozo: 'el_sueco_purificadora_0',
  chi_hospital: 'chihuahua_hospital_0', chi_farmacia: 'chihuahua_farmacia_0', chi_tienda: 'chihuahua_tienda_0', chi_taller: 'chihuahua_taller_0', chi_militar: 'chihuahua_militar_0',
  del_tienda: 'delicias_tienda_0', del_taller: 'delicias_taller_0', del_casa: 'delicias_casa_0',
  par_farmacia: 'parral_farmacia_0', par_gasolinera: 'parral_gasolinera_0', par_casa: 'parral_casa_0',
  zar_tienda: 'la_zarca_tienda_0', zar_casa: 'la_zarca_casa_0',
  rod_farmacia: 'rodeo_farmacia_0', rod_gasolinera: 'rodeo_gasolinera_0', rod_casa: 'rodeo_casa_0',
  dgo_hospital: 'durango_hospital_0', dgo_tienda: 'durango_tienda_0', dgo_taller: 'durango_taller_0',
};
