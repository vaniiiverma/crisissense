import { facts, type Extraction, type Fact, type Hazard, type Resource } from '@/lib/contracts';
import { findLocation } from '@/lib/places';

export const hazardPatterns: Record<Hazard, RegExp> = {
  entrapment: /\b(?:trapped|stranded|stuck|drowning|unconscious|can't breathe|cannot breathe|saans nahi|behosh|pha[ns]+[ea]|fa[ns]+[ea]|phase|atke|aatke|atka|dubchhe|dub raha)\b|फ[ँं]?स[ेाी]|अटक|फसे|बेहोश|ডুবছে|আটকে|অচেতন|শ্বাস নিতে পারছে না/iu,
  rising_water: /\b(?:flood(?:ing|ed)?|water (?:is )?rising|rising water|water (?:level )?(?:has )?risen|paani (?:badh|chadh|bhar)|(?:pani|jol) (?:bar(?:chhe|che)|uth(?:chhe|che)))\b|बाढ़|पानी बढ़|বন্যা|(?:জল|পানি) বাড়|(?:জল|পানি) উঠ/iu,
  medical: /\b(?:injured|injuries|bleeding|fracture|broken leg|hurt|chot|ahoto|rokto|roktokhoron|ghayal|aghāt)\b|घायल|चोट|আহত|রক্তপাত/iu,
  infrastructure: /\b(?:(?:power|electricity) (?:is )?(?:out|cut|down)|road (?:is )?blocked|bridge (?:has )?collapsed|bijli(?: band| nahi)|rasta bondho)\b|सड़क बंद|রাস্তা বন্ধ|বিদ্যুৎ নেই/iu,
  supplies: /\b(?:water shortage|(?:no|need) (?:clean |drinking )?water|drinking water|water supply|clean water|food supplies|shelter (?:needed|lagbe)|peene ka pani|khabar nei|khabar chai|pani chai)\b|पीने का पानी|आश्रय चाहिए|পানীয় জল|পানি চাই|আশ্রয় দরকার/iu,
  all_clear: /\b(?:road (?:is )?clear(?:ed)?|all clear|everyone (?:is )?safe|all safe|water (?:is )?receding|sab surakshit|sobai nirapod)\b|सुरक्षित|নিরাপদ/iu,
};

export const resourcePatterns: Record<Resource, RegExp> = {
  boat: /\b(?:boat|boats|naav|nauka|nouka)\b|नाव|নৌকা/iu,
  ambulance: /\bambulance\b|एम्बुलेंस|অ্যাম্বুলেন্স/iu,
  rescue: /\b(?:rescue team|rescue workers|bachao dal)\b|बचाव दल|উদ্ধার দল/iu,
  water: /\b(?:water|pani|paani|jol)\b|पानी|জল|পানি/iu,
  shelter: /\b(?:shelter|relief camp|ashray)\b|आश्रय|আশ্রয়/iu,
  utilities: /\b(?:utility team|electricity crew|power crew)\b|बिजली दल/iu,
};

const numberWords: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  ek: 1, do: 2, dui: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5,
  chhe: 6, choy: 6, saat: 7, sat: 7, aath: 8, aat: 8, nau: 9, noy: 9, das: 10, dosh: 10,
  एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
  এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, ছয়: 6, সাত: 7, আট: 8, নয়: 9, দশ: 10,
};

const numberToken = '[0-9०-९০-৯]{1,4}|' + Object.keys(numberWords).join('|');
const peopleUnits = '(?:people|persons?|children|adults|residents|aadmi|log|lok|jon|bachche|bachcha|बच्चे|लोग|শিশু|জন)';
const headcount = new RegExp('(?<![\\p{L}\\p{N}])(' + numberToken + ')\\s*' + peopleUnits + '(?![\\p{L}\\p{N}])', 'giu');
const injuredCount = new RegExp('(?<![\\p{L}\\p{N}])(' + numberToken + ')(?:\\s*জন|\\s+' + peopleUnits +
  ')?\\s*(?:(?:are|were|is|was|have been)\\s+)?(?:injured|hurt|bleeding|ghayal|ahoto|আহত|घायल)(?![\\p{L}\\p{N}])', 'giu');
const explicitlyNoInjury = /\b(?:no (?:one (?:is )?injured|injuries)|(?:zero|0) injuries|nobody (?:is )?(?:hurt|injured)|koi ghayal nahi|keu ahoto noy)\b|कोई घायल नहीं|কেউ আহত নয়/iu;
const negation = /\b(?:not|no one|no people|nobody|none|never|without)\s+(?:(?:really|currently|reported|is|was|are|were|has been|have been)\s+)?(?:trapped|stranded|stuck|drowning|unconscious|bleeding|injured|rising)\b|\b(?:trapped|phase|fa[ns]+e|atke|injured|ahoto)\s+(?:nahi|nei|noy|na)\b|আটকে নেই|ফাঁসে নি|फंसे नहीं/iu;
const requestVerb = /\b(?:need(?:ed|s)?|send|require(?:s|d)?|bring|chahiye|chai|lagbe|bhejo|pathao|dorkar|darkar)\b|चाहिए|भेजो|দরকার|পাঠাও|চাই/iu;
const deniedRequest = /\b(?:don't|do not|no need|not needed|no .{0,24} needed|lagbe kina|chai na|is .{0,24} needed)\b/iu;
const clauseBreak = /[.!?।;,\n]/u;

function numberValue(token: string) {
  const decimal = token.replace(/[०-९০-৯]/g, digit => String(digit.charCodeAt(0) - (digit >= '০' ? 0x09e6 : 0x0966)));
  return /^\d+$/.test(decimal) ? Number(decimal) : numberWords[token.toLowerCase()];
}

export function countFrom(field: 'people' | 'injured', text: string) {
  const noneInjured = text.match(explicitlyNoInjury);
  const injuries = Array.from(text.matchAll(injuredCount)).filter(match => !noneInjured ||
    match.index < noneInjured.index! || match.index >= noneInjured.index! + noneInjured[0].length);
  if (field === 'injured' && noneInjured) return injuries.length ? null : { value: 0, quote: noneInjured[0] };
  const candidates = field === 'injured' ? injuries : Array.from(text.matchAll(headcount)).filter(candidate =>
    !injuries.some(claim => claim.index === candidate.index));
  const values = candidates.map(match => numberValue(match[1]));
  if (!candidates.length || new Set(values).size > 1) return null;
  return { value: values[0], quote: candidates[0][0] };
}

export function supportsHazard(hazard: Hazard, text: string) {
  return hazardPatterns[hazard].test(text) &&
    (hazard === 'all_clear' || hazard === 'supplies' || hazard === 'infrastructure' || !negation.test(text)) &&
    !(hazard === 'medical' && explicitlyNoInjury.test(text)) &&
    !/^\s*(?:if|maybe|rumor says|hypothetically)\b/iu.test(text);
}

export function hazardEvidence(hazard: Hazard, text: string) {
  for (const clause of text.split(clauseBreak)) {
    if (supportsHazard(hazard, clause)) return hazardPatterns[hazard].exec(clause)?.[0] ?? null;
  }
  return null;
}

export function supportsResource(resource: Resource, text: string) {
  return resourcePatterns[resource].test(text) && requestVerb.test(text) && !deniedRequest.test(text);
}

export function resourceEvidence(resource: Resource, text: string) {
  const clause = text.split(clauseBreak).find(part => part.length <= 150 && supportsResource(resource, part));
  return clause?.trim() || null;
}

function supportsFact(field: Fact, extraction: Extraction, evidence: string, message: string) {
  const start = message.indexOf(evidence);
  if (!evidence.trim() || start < 0 || /\[(?:email|phone|ID|name) masked\]/u.test(evidence)) return false;
  const before = message.slice(Math.max(0, start - 40), start).split(clauseBreak).at(-1) ?? '';
  const after = message.slice(start + evidence.length, start + evidence.length + 30).split(clauseBreak)[0];
  const context = before + evidence + after;
  switch (field) {
    case 'location':
      return extraction.location === evidence && /\p{L}/u.test(evidence) &&
        !/^(?:here|there|nearby|at home|rooftop|my house|unknown|location unknown|village|market|here at home|घर|এখানে|yahan|ekhane)$/iu.test(evidence) &&
        (findLocation(evidence) !== null || /\b[A-Z][\p{L}]*\s+[\p{L}\p{N}]/u.test(evidence) || /(?:পাড়া|নগর|ঘাট|স্কুল|গেট|पुर|नगर|चौक|स्कूल|गेट)/u.test(evidence));
    case 'people':
    case 'injured':
      return countFrom(field, evidence)?.value === extraction[field] &&
        (field === 'people' ? countFrom('people', evidence + after)?.value === extraction.people :
          extraction.injured === 0 || !explicitlyNoInjury.test(context));
    case 'hazard':
      return !!extraction.hazard && supportsHazard(extraction.hazard, evidence) && supportsHazard(extraction.hazard, context);
    case 'resource':
      return !!extraction.resource && supportsResource(extraction.resource, evidence) && !deniedRequest.test(context);
  }
}

export function auditExtraction(extraction: Extraction, message: string) {
  const audited = { ...extraction, evidence: { ...extraction.evidence } };
  const removed: Fact[] = [];
  for (const field of facts) {
    const evidence = audited.evidence[field];
    if (audited[field] === null) {
      audited.evidence[field] = null;
    } else if (!evidence || !supportsFact(field, audited, evidence, message)) {
      audited[field] = null;
      audited.evidence[field] = null;
      removed.push(field);
    }
  }
  if (audited.people !== null && audited.injured !== null && audited.injured > audited.people) {
    audited.people = null;
    audited.evidence.people = null;
    removed.push('people');
  }
  return { extraction: audited, removed };
}
