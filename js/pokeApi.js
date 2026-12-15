const BASE_URL = 'https://pokeapi.co/api/v2';

const pokemonCache = new Map();
const moveCache = new Map();
const abilityEnToEsCache = new Map();
const itemEnToEsCache = new Map();
let catalogsPromise = null;

export const NATURES_ES = [
  "Fuerte (Neutra)", "Osada (+Def / -Atq)", "Miedosa (+Vel / -Atq)",
  "Serena (+DefEsp / -Atq)", "Modesta (+AtqEsp / -Atq)", "Firme (+Atq / -AtqEsp)",
  "Alegre (+Vel / -AtqEsp)", "Cauta (+DefEsp / -AtqEsp)", "Agitada (+Def / -AtqEsp)",
  "Plácida (+Def / -Vel)", "Grosera (+DefEsp / -Vel)", "Audaz (+Atq / -Vel)",
  "Mansa (+AtqEsp / -Vel)"
];

export const NATURE_EN_TO_ES = {
  hardy: "Fuerte (Neutra)",
  docile: "Fuerte (Neutra)",
  serious: "Fuerte (Neutra)",
  bashful: "Fuerte (Neutra)",
  quirky: "Fuerte (Neutra)",
  bold: "Osada (+Def / -Atq)",
  timid: "Miedosa (+Vel / -Atq)",
  calm: "Serena (+DefEsp / -Atq)",
  modest: "Modesta (+AtqEsp / -Atq)",
  adamant: "Firme (+Atq / -AtqEsp)",
  jolly: "Alegre (+Vel / -AtqEsp)",
  careful: "Cauta (+DefEsp / -AtqEsp)",
  impish: "Agitada (+Def / -AtqEsp)",
  relaxed: "Plácida (+Def / -Vel)",
  sassy: "Grosera (+DefEsp / -Vel)",
  brave: "Audaz (+Atq / -Vel)",
  quiet: "Mansa (+AtqEsp / -Vel)"
};

export const TYPE_COLORS = {
  normal: '#94A3B8', fire: '#F97316', water: '#38BDF8', electric: '#FACC15',
  grass: '#22C55E', ice: '#67E8F9', fighting: '#EF4444', poison: '#A855F7',
  ground: '#D97706', flying: '#818CF8', psychic: '#EC4899', bug: '#84CC16',
  rock: '#B45309', ghost: '#6366F1', dragon: '#3B82F6', dark: '#64748B',
  steel: '#CBD5E1', fairy: '#F472B6'
};

export const TYPE_NAMES_ES = {
  normal: 'Normal', fire: 'Fuego', water: 'Agua', electric: 'Eléctrico',
  grass: 'Planta', ice: 'Hielo', fighting: 'Lucha', poison: 'Veneno',
  ground: 'Tierra', flying: 'Volador', psychic: 'Psíquico', bug: 'Bicho',
  rock: 'Roca', ghost: 'Fantasma', dragon: 'Dragón', dark: 'Siniestro',
  steel: 'Acero', fairy: 'Hada'
};

export const DAMAGE_CLASS_INFO = {
  physical: { label: 'Físico', symbol: '💥', color: '#F97316' },
  special: { label: 'Especial', symbol: '🌀', color: '#38BDF8' },
  status: { label: 'Estado', symbol: '🛡️', color: '#94A3B8' }
};

const EXCLUDED_FORM_SUFFIXES = [
  '-gmax', '-totem', '-starter', '-busted', '-gulping', '-gorging',
  '-hangry', '-noice', '-crowned', '-eternamax', '-stellar',
  '-build', '-mode', '-cap', '-cosplay', '-phd', '-libre', '-belle', '-pop-star', '-rock-star'
];

const EXTRA_LEGAL_MOVES = {
  'rillaboom': ['fake-out', 'leech-seed', 'hammer-arm', 'nature-power', 'strength', 'worry-seed'],
  'incineroar': ['fake-out', 'parting-shot', 'power-trip'],
  'grimmsnarl': ['fake-out', 'parting-shot'],
  'sableye': ['fake-out', 'recover', 'feint'],
  'hitmontop': ['fake-out', 'wide-guard', 'feint'],
  'scrafty': ['fake-out', 'quick-guard', 'acid-spray'],
  'mienshao': ['fake-out', 'wide-guard', 'feint'],
  'raichu': ['fake-out', 'encore', 'volt-tackle'],
  'raichu-alola': ['fake-out', 'encore'],
  'weavile': ['fake-out', 'icicle-crash', 'ice-shard'],
  'floette-eternal': ['light-of-ruin', 'moonblast', 'dazzling-gleam', 'psychic', 'energy-ball', 'calm-mind', 'protect', 'wish', 'helping-hand']
};

const COMPETITIVE_ITEMS = [
  { label: "Restos", slug: "leftovers" },
  { label: "Pañuelo Elegido", slug: "choice-scarf" },
  { label: "Gafas Elegidas", slug: "choice-specs" },
  { label: "Cinta Elegida", slug: "choice-band" },
  { label: "Banda Focus", slug: "focus-sash" },
  { label: "Vidasfera", slug: "life-orb" },
  { label: "Chaleco Asalto", slug: "assault-vest" },
  { label: "Botas Gruesas", slug: "heavy-duty-boots" },
  { label: "Baya Zidra", slug: "sitrus-berry" },
  { label: "Baya Ziuela", slug: "lum-berry" },
  { label: "Casco Dentado", slug: "rocky-helmet" },
  { label: "Amuleto Puro", slug: "clear-amulet" },
  { label: "Capa Furtiva", slug: "covert-cloak" },
  { label: "Mineral Evolutivo", slug: "eviolite" },
  { label: "Energía Potenciadora", slug: "booster-energy" },
  { label: "Lodo Negro", slug: "black-sludge" },
  { label: "Seguro Debilidad", slug: "weakness-policy" },
  { label: "Semilla Hierba", slug: "grassy-seed" },
  { label: "Semilla Eléctrica", slug: "electric-seed" },
  { label: "Semilla Psíquica", slug: "psychic-seed" },
  { label: "Semilla Bruma", slug: "misty-seed" },
  { label: "Hierba Mental", slug: "mental-herb" },
  { label: "Hierba Blanca", slug: "white-herb" },
  { label: "Hierba Única", slug: "power-herb" },
  { label: "Gafas Protectoras", slug: "safety-goggles" },
  { label: "Dado Trucado", slug: "loaded-dice" },
  { label: "Refleluz", slug: "light-clay" },
  { label: "Roca Lluvia", slug: "damp-rock" },
  { label: "Roca Calor", slug: "heat-rock" },
  { label: "Roca Suave", slug: "smooth-rock" },
  { label: "Roca Helada", slug: "icy-rock" },
  { label: "Toxisfera", slug: "toxic-orb" },
  { label: "Llamasfera", slug: "flame-orb" },
  { label: "Globo Helio", slug: "air-balloon" },
  { label: "Botón Escape", slug: "eject-button" },
  { label: "Mochila Escape", slug: "eject-pack" },
  { label: "Tarjeta Roja", slug: "red-card" },
  { label: "Baya Pasio", slug: "passho-berry" },
  { label: "Baya Tamar", slug: "occa-berry" },
  { label: "Baya Rimoya", slug: "rindo-berry" },
  { label: "Baya Gualot", slug: "wacan-berry" },
  { label: "Baya Rimoya", slug: "yache-berry" },
  { label: "Baya Pomaro", slug: "chople-berry" },
  { label: "Baya Kebia", slug: "kebia-berry" },
  { label: "Baya Acardo", slug: "shuca-berry" },
  { label: "Baya Kouba", slug: "coba-berry" },
  { label: "Baya Payapa", slug: "payapa-berry" },
  { label: "Baya Yecana", slug: "tanga-berry" },
  { label: "Baya Alcho", slug: "charti-berry" },
  { label: "Baya Drash", slug: "kasib-berry" },
  { label: "Baya Anjiro", slug: "haban-berry" },
  { label: "Baya Dillo", slug: "colbur-berry" },
  { label: "Baya Baribá", slug: "babiri-berry" },
  { label: "Baya Chilan", slug: "chilan-berry" },
  { label: "Baya Hibis", slug: "roseli-berry" },
  { label: "Baya Aranja", slug: "oran-berry" },
  { label: "Baya Higog", slug: "figy-berry" },
  { label: "Baya Yapati", slug: "iapapa-berry" },
  { label: "Baya Ango", slug: "wiki-berry" },
  { label: "Baya Pabaya", slug: "mago-berry" },
  { label: "Baya Guaya", slug: "aguav-berry" },
  { label: "Baya Chiri", slug: "custap-berry" },
  { label: "Baya Lichi", slug: "liechi-berry" },
  { label: "Baya Aslac", slug: "salac-berry" },
  { label: "Polvo Brillo", slug: "bright-powder" },
  { label: "Periscopio", slug: "scope-lens" },
  { label: "Garra Rápida", slug: "quick-claw" },
  { label: "Cinta Focus", slug: "focus-band" }
];

export function getPokemonSprite(id) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}

export function getItemSprite(slug) {
  if (!slug) return '';
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slug}.png`;
}

export function getInstantItemsList() {
  return COMPETITIVE_ITEMS.map(it => ({
    ...it,
    iconHtml: `<img class="ac-item-sprite" src="${getItemSprite(it.slug)}" alt="">`
  }));
}

function formatPokemonFormLabel(slug) {
  const customNames = {
    'indeedee-male': 'Indeedee (Macho)',
    'indeedee-female': 'Indeedee (Hembra)',
    'basculegion-male': 'Basculegion (Macho)',
    'basculegion-female': 'Basculegion (Hembra)',
    'meowstic-male': 'Meowstic (Macho)',
    'meowstic-female': 'Meowstic (Hembra)',
    'oinkologne-male': 'Oinkologne (Macho)',
    'oinkologne-female': 'Oinkologne (Hembra)',
    'floette-eternal': 'Floette (Flor Eterna)',
    'ursaluna-bloodmoon': 'Ursaluna (Luna Carmesí)',
    'urshifu-single-strike': 'Urshifu (Brusco)',
    'urshifu-rapid-strike': 'Urshifu (Fluido)',
    'calyrex-ice': 'Calyrex (Jinete Glacial)',
    'calyrex-shadow': 'Calyrex (Jinete Espectral)',
    'enamorus-incarnate': 'Enamorus (Avatar)',
    'enamorus-therian': 'Enamorus (Tótem)',
    'landorus-incarnate': 'Landorus (Avatar)',
    'landorus-therian': 'Landorus (Tótem)',
    'thundurus-incarnate': 'Thundurus (Avatar)',
    'thundurus-therian': 'Thundurus (Tótem)',
    'tornadus-incarnate': 'Tornadus (Avatar)',
    'tornadus-therian': 'Tornadus (Tótem)',
    'giratina-altered': 'Giratina (Modificada)',
    'giratina-origin': 'Giratina (Origen)',
    'shaymin-land': 'Shaymin (Tierra)',
    'shaymin-sky': 'Shaymin (Cielo)',
    'rotom-wash': 'Rotom (Lavadora)',
    'rotom-heat': 'Rotom (Horno)',
    'rotom-mow': 'Rotom (Césped)',
    'rotom-frost': 'Rotom (Frío)',
    'rotom-fan': 'Rotom (Ventilador)',
    'lycanroc-midday': 'Lycanroc (Diurno)',
    'lycanroc-midnight': 'Lycanroc (Nocturno)',
    'lycanroc-dusk': 'Lycanroc (Crepuscular)',
    'toxtricity-amped': 'Toxtricity (Agudo)',
    'toxtricity-low-key': 'Toxtricity (Grave)',
    'zacian-crowned': 'Zacian (Espada Suprema)',
    'zamazenta-crowned': 'Zamazenta (Escudo Supremo)',
    'ogerpon-wellspring-mask': 'Ogerpon (Máscara Fuente)',
    'ogerpon-hearthflame-mask': 'Ogerpon (Máscara Horno)',
    'ogerpon-cornerstone-mask': 'Ogerpon (Máscara Cimiento)',
    'terapagos-terastal': 'Terapagos (Teracristal)',
    'maushold-family-of-four': 'Maushold (Familia de 4)',
    'maushold-family-of-three': 'Maushold (Familia de 3)',
    'dudunsparce-two-segment': 'Dudunsparce (Binodular)',
    'dudunsparce-three-segment': 'Dudunsparce (Trinodular)',
    'tatsugiri-curly': 'Tatsugiri (Curvado)',
    'tatsugiri-droopy': 'Tatsugiri (Lánguido)',
    'tatsugiri-stretchy': 'Tatsugiri (Recto)',
    'squawkabilly-green-plumage': 'Squawkabilly (Verde)',
    'squawkabilly-blue-plumage': 'Squawkabilly (Azul)',
    'squawkabilly-yellow-plumage': 'Squawkabilly (Amarillo)',
    'squawkabilly-white-plumage': 'Squawkabilly (Blanco)',
    'palafin-zero': 'Palafin (Ingenua)',
    'palafin-hero': 'Palafin (Heroica)',
    'gimmighoul-roaming': 'Gimmighoul (Andante)'
  };

  if (customNames[slug]) return customNames[slug];

  return slug
    .split('-')
    .map(part => capitalize(part))
    .join(' ');
}

export async function loadInitialCatalogs() {
  if (catalogsPromise) return catalogsPromise;

  catalogsPromise = (async () => {
    const baseItems = getInstantItemsList();

    try {
      const [pokeRes, megaRes] = await Promise.all([
        fetch(`${BASE_URL}/pokemon?limit=2000`),
        fetch(`${BASE_URL}/item-category/mega-stones`)
      ]);

      const pokeData = await pokeRes.json();
      const pokemonList = [];

      (pokeData.results || []).forEach((p) => {
        const match = p.url.match(/\/pokemon\/(\d+)\//);
        const id = match ? Number(match[1]) : 0;
        const slug = p.name;

        if (!id) return;
        if (slug.includes('-mega') || EXCLUDED_FORM_SUFFIXES.some(sfx => slug.endsWith(sfx))) {
          return;
        }

        const label = formatPokemonFormLabel(slug);
        pokemonList.push({
          id,
          slug,
          label,
          iconHtml: `<img class="ac-sprite" src="${getPokemonSprite(id)}" loading="lazy" alt="" onerror="this.src='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'">`
        });
      });

      const megaData = await megaRes.json();
      const megaStones = await Promise.all(
        (megaData.items || []).map(async (itemRef) => {
          try {
            const res = await fetch(itemRef.url);
            const detail = await res.json();
            const esName = detail.names.find(n => n.language.name === 'es')?.name || capitalize(itemRef.name);
            return { label: esName, slug: itemRef.name };
          } catch {
            return { label: capitalize(itemRef.name), slug: itemRef.name };
          }
        })
      );

      const mergedMap = new Map();
      [...baseItems, ...megaStones].forEach(it => {
        if (!mergedMap.has(it.slug)) {
          mergedMap.set(it.slug, {
            ...it,
            iconHtml: `<img class="ac-item-sprite" src="${getItemSprite(it.slug)}" alt="">`
          });
        }
      });

      return { pokemonList, itemsList: Array.from(mergedMap.values()) };
    } catch (err) {
      console.error('Error cargando catálogos:', err);
      return { pokemonList: [], itemsList: baseItems };
    }
  })();

  return catalogsPromise;
}

export async function resolveItemFromShowdownName(rawItemName, itemsList = []) {
  if (!rawItemName) return null;
  const clean = rawItemName.trim();
  const slug = toSlug(clean);

  // 1. Buscar en el catálogo ya cargado (por slug inglés o nombre español)
  const found = itemsList.find(
    it => it.slug === slug || it.label.toLowerCase() === clean.toLowerCase()
  );
  if (found) return found;

  if (itemEnToEsCache.has(slug)) return itemEnToEsCache.get(slug);

  // 2. Consultar directamente en PokéAPI por si es un objeto válido no listado arriba
  try {
    const res = await fetch(`${BASE_URL}/item/${slug}`);
    if (!res.ok) return null;
    const data = await res.json();
    const esName = data.names?.find(n => n.language.name === 'es')?.name || capitalize(clean);
    const resolved = {
      label: esName,
      slug: data.name,
      iconHtml: `<img class="ac-item-sprite" src="${getItemSprite(data.name)}" alt="">`
    };
    itemEnToEsCache.set(slug, resolved);
    return resolved;
  } catch {
    return null;
  }
}

export async function fetchPokemonDetailsEs(slugOrId) {
  const key = String(slugOrId).toLowerCase();
  if (pokemonCache.has(key)) return pokemonCache.get(key);

  const res = await fetch(`${BASE_URL}/pokemon/${key}`);
  if (!res.ok) throw new Error('Pokémon no encontrado');
  const data = await res.json();

  const abilities = await Promise.all(
    data.abilities.map(async (ab) => {
      try {
        const abRes = await fetch(ab.ability.url);
        const abData = await abRes.json();
        const esName = abData.names.find(n => n.language.name === 'es')?.name || capitalize(ab.ability.name);
        abilityEnToEsCache.set(ab.ability.name, esName);
        return { name: esName, slug: ab.ability.name, isHidden: ab.is_hidden };
      } catch {
        return { name: capitalize(ab.ability.name), slug: ab.ability.name, isHidden: ab.is_hidden };
      }
    })
  );

  const moveSlugsSet = new Set(data.moves.map(m => m.move.name));
  const extraSlugs = EXTRA_LEGAL_MOVES[data.name] || [];
  extraSlugs.forEach(s => moveSlugsSet.add(s));

  const moveEntries = await Promise.allSettled(
    Array.from(moveSlugsSet).map(async (moveSlug) => {
      const info = await fetchMoveInfoEs(moveSlug);
      const typeColor = TYPE_COLORS[info.type] || '#94A3B8';
      const typeEs = TYPE_NAMES_ES[info.type] || info.type;
      const cls = DAMAGE_CLASS_INFO[info.damageClass] || DAMAGE_CLASS_INFO.status;

      return {
        slug: moveSlug,
        label: info.name,
        enLabel: info.enName,
        type: info.type,
        damageClass: info.damageClass,
        iconHtml: `<span class="type-dot" style="background:${typeColor}" title="${typeEs}"></span>`,
        badgeHtml: `<span class="move-meta-badge" style="color:${typeColor}; border-color:${typeColor}40;">${typeEs} • ${cls.symbol} ${cls.label}</span>`
      };
    })
  );

  const moves = moveEntries
    .filter(r => r.status === 'fulfilled')
    .map(r => r.value)
    .sort((a, b) => a.label.localeCompare(b.label, 'es'));

  const result = { id: data.id, name: formatPokemonFormLabel(data.name), abilities, moves };
  pokemonCache.set(key, result);
  return result;
}

export async function fetchMoveInfoEs(moveSlug) {
  if (!moveSlug) return { name: '-', enName: '-', type: 'normal', damageClass: 'status' };
  if (moveCache.has(moveSlug)) return moveCache.get(moveSlug);

  try {
    const res = await fetch(`${BASE_URL}/move/${moveSlug.toLowerCase()}`);
    const data = await res.json();
    const esName = data.names.find(n => n.language.name === 'es')?.name || capitalize(moveSlug.replace(/-/g, ' '));
    const enName = data.names.find(n => n.language.name === 'en')?.name || capitalize(moveSlug.replace(/-/g, ' '));
    const info = {
      name: esName,
      enName,
      type: data.type.name,
      damageClass: data.damage_class?.name || 'status'
    };
    moveCache.set(moveSlug, info);
    return info;
  } catch {
    const fallback = capitalize(moveSlug.replace(/-/g, ' '));
    return { name: fallback, enName: fallback, type: 'normal', damageClass: 'status' };
  }
}

export function toSlug(str) {
  return String(str || '')
    .trim()
    // Separa camelCase como "CursedBody" -> "Cursed-Body" o "CompoundEyes" -> "Compound-Eyes"
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/['’.:]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}