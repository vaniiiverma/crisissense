import type { Place } from './contracts';

// Approximate reference points for the synthetic replay. They are never inferred by the model.
export const places: Place[] = [
  { id: 'township-gate-2', label: 'Haldia Township Gate 2', lat: 22.0662, lng: 88.1157,
    aliases: ['Haldia Township Gate 2', 'Township Gate 2', 'হলদিয়া টাউনশিপ গেট ২', 'हल्दिया टाउनशिप गेट 2'] },
  { id: 'durgachak-station', label: 'Durgachak Station', lat: 22.0808, lng: 88.1398,
    aliases: ['Durgachak Station', 'Durgachak rail station', 'দুর্গাচক স্টেশন'] },
  { id: 'relief-camp-3', label: 'Relief Camp 3', lat: 22.0882, lng: 88.1380,
    aliases: ['Relief Camp 3', 'Camp 3', 'ত্রাণ শিবির ৩'] },
  { id: 'balughata-bridge', label: 'Balughata Bridge', lat: 22.0739, lng: 88.1220,
    aliases: ['Balughata Bridge', 'Balughata Setu', 'বালুঘাটা সেতু'] },
  { id: 'dock-gate-4', label: 'Haldia Dock Gate 4', lat: 22.0328, lng: 88.0994,
    aliases: ['Haldia Dock Gate 4', 'Dock Gate 4'] },
  { id: 'basudevpur-school', label: 'Basudevpur School', lat: 22.1026, lng: 88.1044,
    aliases: ['Basudevpur School', 'Basudevpur Primary School', 'বাসুদেবপুর স্কুল'] },
];

export function normalizeLocation(value: string) {
  return value.normalize('NFKC').trim().toLocaleLowerCase('en').replace(/\s+/g, ' ');
}

export function placeFor(text: string | null) {
  if (!text) return null;
  const normalized = normalizeLocation(text);
  return places.find(place => place.aliases.some(alias => normalizeLocation(alias) === normalized)) ?? null;
}

export function findLocation(message: string) {
  const aliases = places.flatMap(place => place.aliases).sort((left, right) => right.length - left.length);
  for (const alias of aliases) {
    const escaped = alias.replace(/[.*+?^$(){}|\[\]\\]/g, '\\$&');
    const match = message.match(new RegExp('(?<![\\p{L}\\p{N}])' + escaped + '(?![\\p{L}\\p{N}])', 'iu'));
    if (match) return match[0];
  }
  return message.match(/\b(?:ward|sector|gate|block)\s+\d{1,3}\b/i)?.[0] ?? null;
}
