const BASE_URL = 'https://pokeapi.co/api/v2';

const pokemonCache = new Map();
const moveCache = new Map();

export const NATURES_ES = [
  "Fuerte (Neutra)", "Osada (+Def / -Atq)", "Miedosa (+Vel / -Atq)",
  "Serena (+DefEsp / -Atq)", "Modesta (+AtqEsp / -Atq)", "Firme (+Atq / -AtqEsp)",
  "Alegre (+Vel / -AtqEsp)", "Cauta (+DefEsp / -AtqEsp)", "Agitada (+Def / -AtqEsp)",
  "Plácida (+Def / -Vel)", "Grosera (+DefEsp / -Vel)", "Audaz (+Atq / -Vel)",
  "Mansa (+AtqEsp / -Vel)"
];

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

export function getPokemonSprite(id) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}

export function getItemSprite(slug) {
  if (!slug) return '';
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${slug}.png`;
}

export async function loadInitialCatalogs() {
  const [pokeRes, megaRes] = await Promise.all([
    fetch(`${BASE_URL}/pokemon?limit=1025`),
    fetch(`${BASE_URL}/item-category/mega-stones`)
  ]);

  const pokeData = await pokeRes.json();
  const pokemonList = pokeData.results.map((p, idx) => {
    const id = idx + 1;
    const label = capitalize(p.name);
    return {
      id,
      slug: p.name,
      label,
      iconHtml: `<img class="ac-sprite" src="${getPokemonSprite(id)}" loading="lazy" alt="">`
    };
  });

  // Cargar TODAS las Megapiedras oficiales de PokéAPI en español
  const megaData = await megaRes.json();
  const megaStones = await Promise.all(
    megaData.items.map(async (itemRef) => {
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

  // Objetos competitivos estándar
  const competitiveItems = [
    { label: "Restos", slug: "leftovers" },
    { label: "Pañuelo Elegido", slug: "choice-scarf" },
    { label: "Gafas Elegidas", slug: "choice-specs" },
    { label: "Cinta Elegida", slug: "choice-band" },
    { label: "Banda Focus", slug: "focus-sash" },
    { label: "Vidasfera", slug: "life-orb" },
    { label: "Chaleco Asalto", slug: "assault-vest" },
    { label: "Baya Zidra", slug: "sitrus-berry" },
    { label: "Casco Dentado", slug: "rocky-helmet" },
    { label: "Amuleto Puro", slug: "clear-amulet" },
    { label: "Capa Furtiva", slug: "covert-cloak" },
    { label: "Mineral Evolutivo", slug: "eviolite" },
    { label: "Energía Potenciadora", slug: "booster-energy" },
    { label: "Lodo Negro", slug: "black-sludge" },
    { label: "Seguro Debilidad", slug: "weakness-policy" },
    { label: "Hierba Mental", slug: "mental-herb" },
    { label: "Hierba Blanca", slug: "white-herb" },
    { label: "Gafas Protectoras", slug: "safety-goggles" },
    { label: "Baya Ziuela", slug: "lum-berry" },
    { label: "Baya Aranja", slug: "oran-berry" },
    { label: "Baya Higog", slug: "figy-berry" },
    { label: "Baya Yapati", slug: "iapapa-berry" },
    { label: "Baya Ango", slug: "wiki-berry" },
    { label: "Baya Pabaya", slug: "mago-berry" },
    { label: "Baya Guaya", slug: "aguav-berry" },
    { label: "Refleluz", slug: "light-clay" },
    { label: "Roca Lluvia", slug: "damp-rock" },
    { label: "Roca Calor", slug: "heat-rock" },
    { label: "Roca Suave", slug: "smooth-rock" },
    { label: "Roca Helada", slug: "icy-rock" },
    { label: "Polvo Brillo", slug: "bright-powder" },
    { label: "Periscopio", slug: "scope-lens" },
    { label: "Garra Rápida", slug: "quick-claw" },
    { label: "Cinta Focus", slug: "focus-band" },
    { label: "Minset / Dado Trucado", slug: "loaded-dice" }
  ];

  // Unir objetos competitivos + todas las megapiedras sin duplicados
  const mergedMap = new Map();
  [...competitiveItems, ...megaStones].forEach(it => {
    if (!mergedMap.has(it.slug)) {
      mergedMap.set(it.slug, {
        ...it,
        iconHtml: `<img class="ac-item-sprite" src="${getItemSprite(it.slug)}" alt="">`
      });
    }
  });

  return { pokemonList, itemsList: Array.from(mergedMap.values()) };
}

export async function fetchPokemonDetailsEs(slug) {
  if (pokemonCache.has(slug)) return pokemonCache.get(slug);

  const res = await fetch(`${BASE_URL}/pokemon/${slug.toLowerCase()}`);
  if (!res.ok) throw new Error('Pokémon no encontrado');
  const data = await res.json();

  const abilities = await Promise.all(
    data.abilities.map(async (ab) => {
      const abRes = await fetch(ab.ability.url);
      const abData = await abRes.json();
      const esName = abData.names.find(n => n.language.name === 'es')?.name || capitalize(ab.ability.name);
      return { name: esName, isHidden: ab.is_hidden };
    })
  );

  // Obtener información completa (nombre ES, tipo y clase) de los movimientos del Pokémon
  const moves = await Promise.all(
    data.moves.map(async (m) => {
      const info = await fetchMoveInfoEs(m.move.name);
      const typeColor = TYPE_COLORS[info.type] || '#94A3B8';
      const typeEs = TYPE_NAMES_ES[info.type] || info.type;
      const cls = DAMAGE_CLASS_INFO[info.damageClass] || DAMAGE_CLASS_INFO.status;

      return {
        slug: m.move.name,
        label: info.name,
        type: info.type,
        damageClass: info.damageClass,
        iconHtml: `<span class="type-dot" style="background:${typeColor}" title="${typeEs}"></span>`,
        badgeHtml: `<span class="move-meta-badge" style="color:${typeColor}; border-color:${typeColor}40;">${typeEs} • ${cls.symbol} ${cls.label}</span>`
      };
    })
  );

  const result = { id: data.id, name: capitalize(data.name), abilities, moves };
  pokemonCache.set(slug, result);
  return result;
}

export async function fetchMoveInfoEs(moveSlug) {
  if (!moveSlug) return { name: '-', type: 'normal', damageClass: 'status' };
  if (moveCache.has(moveSlug)) return moveCache.get(moveSlug);

  try {
    const res = await fetch(`${BASE_URL}/move/${moveSlug.toLowerCase()}`);
    const data = await res.json();
    const esName = data.names.find(n => n.language.name === 'es')?.name || capitalize(moveSlug.replace(/-/g, ' '));
    const info = {
      name: esName,
      type: data.type.name,
      damageClass: data.damage_class?.name || 'status'
    };
    moveCache.set(moveSlug, info);
    return info;
  } catch {
    return { name: capitalize(moveSlug), type: 'normal', damageClass: 'status' };
  }
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}