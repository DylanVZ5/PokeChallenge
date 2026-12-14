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