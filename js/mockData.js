export const SHOWDOWN_AVATARS = [
  { id: "red", name: "Rojo (Kanto)" },
  { id: "leaf", name: "Hoja (Kanto)" },
  { id: "ethan", name: "Eco (Johto)" },
  { id: "cynthia", name: "Cintia (Campeona)" },
  { id: "steven", name: "Máximo (Hoenn)" },
  { id: "n", name: "N (Teselia)" },
  { id: "rosa", name: "Nanci (Teselia)" },
  { id: "serena", name: "Serena (Kalos)" },
  { id: "leon", name: "Lionel (Galar)" },
  { id: "nemona-v", name: "Mencía (Paldea)" },
  { id: "acetrainer", name: "Entrenador Guay" },
  { id: "acetrainerf", name: "Entrenadora Guay" }
];

export const TIMEZONES_LIST = [
  { label: "UTC-6 (México CDMX / Centroamérica)", offset: "-06:00" },
  { label: "UTC-5 (Panamá / Colombia / Perú / EST)", offset: "-05:00" },
  { label: "UTC-4 (Venezuela / Bolivia / Chile Verano)", offset: "-04:00" },
  { label: "UTC-3 (Argentina / Uruguay / Brasil)", offset: "-03:00" },
  { label: "UTC+0 (Londres / GMT)", offset: "+00:00" },
  { label: "UTC+1 (España / Europa Central)", offset: "+01:00" }
];

export function getAvatarUrl(avatarId) {
  return `https://play.pokemonshowdown.com/sprites/trainers/${avatarId || 'red'}.png`;
}

// Formatea un timestamp UTC a la hora local exacta del usuario que visita la web
export function formatLocalTournamentDate(timestamp) {
  if (!timestamp) return 'Por definir';
  const date = new Date(timestamp);
  const formatted = new Intl.DateTimeFormat('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);

  const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `${formatted} (${tzName})`;
}

// Por defecto ponemos el torneo de ejemplo a 2 horas en el futuro
const twoHoursFromNow = Date.now() + 2 * 60 * 60 * 1000;

export const INITIAL_TOURNAMENTS = [
  {
    id: "t-sub-1",
    title: "Sub Challenge #1 - Copa Champions",
    description: "Torneo oficial para suscriptores. Reglamento Pokémon Champions Reg M-D, Open Team Sheet.",
    format: "Champions Reg M-D • Bo3",
    startTimestamp: twoHoursFromNow,
    status: "open",
    participants: [
      {
        id: "p1",
        user: "RedMaster",
        ign: "Red_Champ",
        avatar: "red",
        checkedIn: false,
        team: [
          { pokemon: "Garchomp", spriteId: 445, item: "Garchompita", itemSlug: "garchompite", ability: "Piel Tosca", nature: "Alegre (+Vel / -AtqEsp)", moves: [{ name: "Terremoto", type: "ground", damageClass: "physical" }, { name: "Garra Dragón", type: "dragon", damageClass: "physical" }, { name: "Danza Espada", type: "normal", damageClass: "status" }, { name: "Protección", type: "normal", damageClass: "status" }] },
          { pokemon: "Gholdengo", spriteId: 1000, item: "Pañuelo Elegido", itemSlug: "choice-scarf", ability: "Cuerpo Áureo", nature: "Miedosa (+Vel / -Atq)", moves: [{ name: "Fiebre Dorada", type: "steel", damageClass: "special" }, { name: "Bola Sombra", type: "ghost", damageClass: "special" }, { name: "Maquinación", type: "dark", damageClass: "status" }, { name: "Truco", type: "psychic", damageClass: "status" }] },
          { pokemon: "Incineroar", spriteId: 727, item: "Baya Zidra", itemSlug: "sitrus-berry", ability: "Intimidación", nature: "Cauta (+DefEsp / -AtqEsp)", moves: [{ name: "Sorpresa", type: "normal", damageClass: "physical" }, { name: "Envite Ígneo", type: "fire", damageClass: "physical" }, { name: "Última Palabra", type: "dark", damageClass: "status" }, { name: "Desarme", type: "dark", damageClass: "physical" }] },
          { pokemon: "Rillaboom", spriteId: 812, item: "Chaleco Asalto", itemSlug: "assault-vest", ability: "Herbogénesis", nature: "Firme (+Atq / -AtqEsp)", moves: [{ name: "Fitoimpulso", type: "grass", damageClass: "physical" }, { name: "Mazazo", type: "grass", damageClass: "physical" }, { name: "Sorpresa", type: "normal", damageClass: "physical" }, { name: "Ida y Vuelta", type: "bug", damageClass: "physical" }] },
          { pokemon: "Flutter Mane", spriteId: 987, item: "Banda Focus", itemSlug: "focus-sash", ability: "Paleosíntesis", nature: "Miedosa (+Vel / -Atq)", moves: [{ name: "Fuerza Lunar", type: "fairy", damageClass: "special" }, { name: "Bola Sombra", type: "ghost", damageClass: "special" }, { name: "Viento Hielo", type: "ice", damageClass: "special" }, { name: "Protección", type: "normal", damageClass: "status" }] },
          { pokemon: "Amoonguss", spriteId: 591, item: "Restos", itemSlug: "leftovers", ability: "Regeneración", nature: "Osada (+Def / -Atq)", moves: [{ name: "Espora", type: "grass", damageClass: "status" }, { name: "Polvo Ira", type: "bug", damageClass: "status" }, { name: "Bola de Polen", type: "bug", damageClass: "special" }, { name: "Protección", type: "normal", damageClass: "status" }] }
        ]
      },
      {
        id: "p2",
        user: "CynthiaVGC",
        ign: "Cynthia_01",
        avatar: "cynthia",
        checkedIn: false,
        team: [
          { pokemon: "Garchomp", spriteId: 445, item: "Banda Focus", itemSlug: "focus-sash", ability: "Piel Tosca", nature: "Alegre (+Vel / -AtqEsp)", moves: [{ name: "Pataleta", type: "ground", damageClass: "physical" }, { name: "Avalancha", type: "rock", damageClass: "physical" }, { name: "Protección", type: "normal", damageClass: "status" }, { name: "Garra Dragón", type: "dragon", damageClass: "physical" }] },
          { pokemon: "Kingambit", spriteId: 983, item: "Chaleco Asalto", itemSlug: "assault-vest", ability: "Competitivo", nature: "Firme (+Atq / -AtqEsp)", moves: [{ name: "Genuflexión", type: "dark", damageClass: "physical" }, { name: "Golpe Bajo", type: "dark", damageClass: "physical" }, { name: "Cabeza de Hierro", type: "steel", damageClass: "physical" }, { name: "Patada Baja", type: "fighting", damageClass: "physical" }] },
          { pokemon: "Tornadus", spriteId: 641, item: "Capa Furtiva", itemSlug: "covert-cloak", ability: "Bromista", nature: "Miedosa (+Vel / -Atq)", moves: [{ name: "Vendaval Gélido", type: "flying", damageClass: "special" }, { name: "Viento Afín", type: "flying", damageClass: "status" }, { name: "Mofa", type: "dark", damageClass: "status" }, { name: "Protección", type: "normal", damageClass: "status" }] },
          { pokemon: "Urshifu", spriteId: 892, item: "Pañuelo Elegido", itemSlug: "choice-scarf", ability: "Puño Invisible", nature: "Firme (+Atq / -AtqEsp)", moves: [{ name: "Azote Torrencial", type: "water", damageClass: "physical" }, { name: "A Bocajarro", type: "fighting", damageClass: "physical" }, { name: "Ida y Vuelta", type: "bug", damageClass: "physical" }, { name: "Acua Jet", type: "water", damageClass: "physical" }] },
          { pokemon: "Flutter Mane", spriteId: 987, item: "Gafas Elegidas", itemSlug: "choice-specs", ability: "Paleosíntesis", nature: "Modesta (+AtqEsp / -Atq)", moves: [{ name: "Brillo Mágico", type: "fairy", damageClass: "special" }, { name: "Bola Sombra", type: "ghost", damageClass: "special" }, { name: "Fuerza Lunar", type: "fairy", damageClass: "special" }, { name: "Rayo", type: "electric", damageClass: "special" }] },
          { pokemon: "Amoonguss", spriteId: 591, item: "Baya Zidra", itemSlug: "sitrus-berry", ability: "Regeneración", nature: "Serena (+DefEsp / -Atq)", moves: [{ name: "Espora", type: "grass", damageClass: "status" }, { name: "Polvo Ira", type: "bug", damageClass: "status" }, { name: "Bola de Polen", type: "bug", damageClass: "special" }, { name: "Niebla Clara", type: "poison", damageClass: "special" }] }
        ]
      }
    ],
    eliminated: [],
    auditLog: [],
    rounds: []
  }
];