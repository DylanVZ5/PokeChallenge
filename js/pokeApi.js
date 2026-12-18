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
  { label: "Cinta Experto", enLabel: "Expert Belt", slug: "expert-belt" },
  { label: "Restos", enLabel: "Leftovers", slug: "leftovers" },
  { label: "Pañuelo Elegido", enLabel: "Choice Scarf", slug: "choice-scarf" },
  { label: "Gafas Elegidas", enLabel: "Choice Specs", slug: "choice-specs" },
  { label: "Cinta Elegida", enLabel: "Choice Band", slug: "choice-band" },
  { label: "Banda Focus", enLabel: "Focus Sash", slug: "focus-sash" },
  { label: "Vidasfera", enLabel: "Life Orb", slug: "life-orb" },
  { label: "Chaleco Asalto", enLabel: "Assault Vest", slug: "assault-vest" },
  { label: "Botas Gruesas", enLabel: "Heavy-Duty Boots", slug: "heavy-duty-boots" },
  { label: "Baya Zidra", enLabel: "Sitrus Berry", slug: "sitrus-berry" },
  { label: "Baya Ziuela", enLabel: "Lum Berry", slug: "lum-berry" },
  { label: "Casco Dentado", enLabel: "Rocky Helmet", slug: "rocky-helmet" },
  { label: "Amuleto Puro", enLabel: "Clear Amulet", slug: "clear-amulet" },
  { label: "Capa Furtiva", enLabel: "Covert Cloak", slug: "covert-cloak" },
  { label: "Mineral Evolutivo", enLabel: "Eviolite", slug: "eviolite" },
  { label: "Energía Potenciadora", enLabel: "Booster Energy", slug: "booster-energy" },
  { label: "Lodo Negro", enLabel: "Black Sludge", slug: "black-sludge" },
  { label: "Seguro Debilidad", enLabel: "Weakness Policy", slug: "weakness-policy" },
  { label: "Seguro Fallo", enLabel: "Blunder Policy", slug: "blunder-policy" },
  { label: "Semilla Hierba", enLabel: "Grassy Seed", slug: "grassy-seed" },
  { label: "Semilla Eléctrica", enLabel: "Electric Seed", slug: "electric-seed" },
  { label: "Semilla Psíquica", enLabel: "Psychic Seed", slug: "psychic-seed" },
  { label: "Semilla Bruma", enLabel: "Misty Seed", slug: "misty-seed" },
  { label: "Hierba Copia", enLabel: "Mirror Herb", slug: "mirror-herb" },
  { label: "Hierba Mental", enLabel: "Mental Herb", slug: "mental-herb" },
  { label: "Hierba Blanca", enLabel: "White Herb", slug: "white-herb" },
  { label: "Hierba Única", enLabel: "Power Herb", slug: "power-herb" },
  { label: "Gafas Protectoras", enLabel: "Safety Goggles", slug: "safety-goggles" },
  { label: "Dado Trucado", enLabel: "Loaded Dice", slug: "loaded-dice" },
  { label: "Refleluz", enLabel: "Light Clay", slug: "light-clay" },
  { label: "Cubresuelos", enLabel: "Terrain Extender", slug: "terrain-extender" },
  { label: "Roca Lluvia", enLabel: "Damp Rock", slug: "damp-rock" },
  { label: "Roca Calor", enLabel: "Heat Rock", slug: "heat-rock" },
  { label: "Roca Suave", enLabel: "Smooth Rock", slug: "smooth-rock" },
  { label: "Roca Helada", enLabel: "Icy Rock", slug: "icy-rock" },
  { label: "Toxisfera", enLabel: "Toxic Orb", slug: "toxic-orb" },
  { label: "Llamasfera", enLabel: "Flame Orb", slug: "flame-orb" },
  { label: "Globo Helio", enLabel: "Air Balloon", slug: "air-balloon" },
  { label: "Botón Escape", enLabel: "Eject Button", slug: "eject-button" },
  { label: "Mochila Escape", enLabel: "Eject Pack", slug: "eject-pack" },
  { label: "Tarjeta Roja", enLabel: "Red Card", slug: "red-card" },
  { label: "Espray Bucal", enLabel: "Throat Spray", slug: "throat-spray" },
  { label: "Servicio Raro", enLabel: "Room Service", slug: "room-service" },
  { label: "Escudo Habilidad", enLabel: "Ability Shield", slug: "ability-shield" },
  { label: "Guante Boxeo", enLabel: "Punching Glove", slug: "punching-glove" },
  { label: "Paracontacto", enLabel: "Protective Pads", slug: "protective-pads" },
  { label: "Parasol", enLabel: "Utility Umbrella", slug: "utility-umbrella" },
  { label: "Muda Concha", enLabel: "Shed Shell", slug: "shed-shell" },
  { label: "Cascabel Concha", enLabel: "Shell Bell", slug: "shell-bell" },
  { label: "Nerviosfera", enLabel: "Adrenaline Orb", slug: "adrenaline-orb" },
  { label: "Metrónomo", enLabel: "Metronome", slug: "metronome" },
  { label: "Lupa", enLabel: "Wide Lens", slug: "wide-lens" },
  { label: "Telescopio", enLabel: "Zoom Lens", slug: "zoom-lens" },
  { label: "Periscopio", enLabel: "Scope Lens", slug: "scope-lens" },
  { label: "Garra Afilada", enLabel: "Razor Claw", slug: "razor-claw" },
  { label: "Garra Rápida", enLabel: "Quick Claw", slug: "quick-claw" },
  { label: "Polvo Brillo", enLabel: "Bright Powder", slug: "bright-powder" },
  { label: "Cinta Focus", enLabel: "Focus Band", slug: "focus-band" },
  { label: "Cinta Fuerte", enLabel: "Muscle Band", slug: "muscle-band" },
  { label: "Gafas Especiales", enLabel: "Wise Glasses", slug: "wise-glasses" },
  { label: "Baya Caoca", enLabel: "Occa Berry", slug: "occa-berry" },
  { label: "Baya Pasio", enLabel: "Passho Berry", slug: "passho-berry" },
  { label: "Baya Gualot", enLabel: "Wacan Berry", slug: "wacan-berry" },
  { label: "Baya Tamar", enLabel: "Rindo Berry", slug: "rindo-berry" },
  { label: "Baya Rimoya", enLabel: "Yache Berry", slug: "yache-berry" },
  { label: "Baya Pomaro", enLabel: "Chople Berry", slug: "chople-berry" },
  { label: "Baya Kebia", enLabel: "Kebia Berry", slug: "kebia-berry" },
  { label: "Baya Acardo", enLabel: "Shuca Berry", slug: "shuca-berry" },
  { label: "Baya Kouba", enLabel: "Coba Berry", slug: "coba-berry" },
  { label: "Baya Payapa", enLabel: "Payapa Berry", slug: "payapa-berry" },
  { label: "Baya Yecana", enLabel: "Tanga Berry", slug: "tanga-berry" },
  { label: "Baya Alcho", enLabel: "Charti Berry", slug: "charti-berry" },
  { label: "Baya Drash", enLabel: "Kasib Berry", slug: "kasib-berry" },
  { label: "Baya Anjiro", enLabel: "Haban Berry", slug: "haban-berry" },
  { label: "Baya Dillo", enLabel: "Colbur Berry", slug: "colbur-berry" },
  { label: "Baya Baribá", enLabel: "Babiri Berry", slug: "babiri-berry" },
  { label: "Baya Chilan", enLabel: "Chilan Berry", slug: "chilan-berry" },
  { label: "Baya Hibis", enLabel: "Roseli Berry", slug: "roseli-berry" },
  { label: "Baya Aranja", enLabel: "Oran Berry", slug: "oran-berry" },
  { label: "Baya Higog", enLabel: "Figy Berry", slug: "figy-berry" },
  { label: "Baya Ango", enLabel: "Wiki Berry", slug: "wiki-berry" },
  { label: "Baya Pabaya", enLabel: "Mago Berry", slug: "mago-berry" },
  { label: "Baya Guaya", enLabel: "Aguav Berry", slug: "aguav-berry" },
  { label: "Baya Yapati", enLabel: "Iapapa Berry", slug: "iapapa-berry" },
  { label: "Baya Chiri", enLabel: "Custap Berry", slug: "custap-berry" },
  { label: "Baya Lichi", enLabel: "Liechi Berry", slug: "liechi-berry" },
  { label: "Baya Aslac", enLabel: "Salac Berry", slug: "salac-berry" },
  { label: "Pañuelo Seda", enLabel: "Silk Scarf", slug: "silk-scarf" },
  { label: "Carbón", enLabel: "Charcoal", slug: "charcoal" },
  { label: "Agua Mística", enLabel: "Mystic Water", slug: "mystic-water" },
  { label: "Imán", enLabel: "Magnet", slug: "magnet" },
  { label: "Semilla Milagro", enLabel: "Miracle Seed", slug: "miracle-seed" },
  { label: "Antiderretir", enLabel: "Never-Melt Ice", slug: "never-melt-ice" },
  { label: "Cinturón Negro", enLabel: "Black Belt", slug: "black-belt" },
  { label: "Flecha Venenosa", enLabel: "Poison Barb", slug: "poison-barb" },
  { label: "Arena Fina", enLabel: "Soft Sand", slug: "soft-sand" },
  { label: "Pico Afilado", enLabel: "Sharp Beak", slug: "sharp-beak" },
  { label: "Cuchara Torcida", enLabel: "Twisted Spoon", slug: "twisted-spoon" },
  { label: "Polvo Plata", enLabel: "Silver Powder", slug: "silver-powder" },
  { label: "Piedra Dura", enLabel: "Hard Stone", slug: "hard-stone" },
  { label: "Hechizo", enLabel: "Spell Tag", slug: "spell-tag" },
  { label: "Colmillo Dragón", enLabel: "Dragon Fang", slug: "dragon-fang" },
  { label: "Gafas de Sol", enLabel: "Black Glasses", slug: "black-glasses" },
  { label: "Revest. Metálico", enLabel: "Metal Coat", slug: "metal-coat" },
  { label: "Pluma Feérica", enLabel: "Fairy Feather", slug: "fairy-feather" }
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
    iconHtml: `<img class="ac-item-sprite" src="${getItemSprite(it.slug)}" alt="" onerror="this.style.display='none'">`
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
            return { label: esName, enLabel: capitalize(itemRef.name.replace(/-/g, ' ')), slug: itemRef.name };
          } catch {
            return { label: capitalize(itemRef.name), enLabel: capitalize(itemRef.name.replace(/-/g, ' ')), slug: itemRef.name };
          }
        })
      );

      const mergedMap = new Map();
      [...baseItems, ...megaStones].forEach(it => {
        if (!mergedMap.has(it.slug)) {
          mergedMap.set(it.slug, {
            ...it,
            iconHtml: `<img class="ac-item-sprite" src="${getItemSprite(it.slug)}" alt="" onerror="this.style.display='none'">`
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

  const found = itemsList.find(
    it =>
      it.slug === slug ||
      it.label.toLowerCase() === clean.toLowerCase() ||
      (it.enLabel && it.enLabel.toLowerCase() === clean.toLowerCase())
  );
  if (found) return found;

  if (itemEnToEsCache.has(slug)) return itemEnToEsCache.get(slug);

  try {
    const res = await fetch(`${BASE_URL}/item/${slug}`);
    if (!res.ok) return null;
    const data = await res.json();
    const esName = data.names?.find(n => n.language.name === 'es')?.name || capitalize(clean);
    const resolved = {
      label: esName,
      enLabel: capitalize(clean),
      slug: data.name,
      iconHtml: `<img class="ac-item-sprite" src="${getItemSprite(data.name)}" alt="" onerror="this.style.display='none'">`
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
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/['’.:]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}