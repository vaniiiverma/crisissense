import type { Extraction, Priority } from '@/lib/contracts';

type StressCase = [string, Priority, Extraction['location'], Extraction['people'], Extraction['injured'], Extraction['hazard'], Extraction['resource']];

// Authored after the fallback rules were frozen for the baseline evaluation.
const examples: StressCase[] = [
  ['At Kukrahati Ferry, a child cannot breathe. Send an ambulance now.', 'critical', 'Kukrahati Ferry', null, null, 'entrapment', 'ambulance'],
  ['I think everyone is safe, still waiting for confirmation.', 'medium', null, null, null, null, null],
  ['Sector 33: power out, two adults need an electricity crew.', 'medium', 'Sector 33', 2, null, 'infrastructure', 'utilities'],
  ['All clear at Ward 18. Water is no longer rising.', 'low', 'Ward 18', null, null, 'all_clear', null],
  ['Ward 40. Eight or nine residents stuck upstairs; please send a boat.', 'critical', 'Ward 40', null, null, 'entrapment', 'boat'],
  ['At Brajlal Chowk, paani forty centimetres high. Five log atke.', 'critical', 'Brajlal Chowk', 5, null, 'entrapment', null],
  ['Road blocked. The ambulance already arrived.', 'medium', null, null, null, 'infrastructure', null],
  ['Boat required at Haldia Dock Gate 4, wind and rain are getting worse.', 'medium', 'Haldia Dock Gate 4', null, null, null, 'boat'],
  ['Paschim lane e lokera atke ache, dui jon ahoto; ambulance pathao.', 'critical', 'Paschim lane', null, 2, 'entrapment', 'ambulance'],
  ['তারাতারি! ওরা ডুবছে। ঠিকানা জানা যায়নি।', 'critical', null, null, null, 'entrapment', null],
  ['Ward 19 me 5 log thik hain. No injuries. Road cleared.', 'low', 'Ward 19', 5, 0, 'all_clear', null],
  ['At Ward 34, no injuries earlier. Now three are injured.', 'high', 'Ward 34', null, 3, 'medical', null],
  ['Sector 9 e 3 jon kotha bolche. Jol uthche. Kono help ekhono chai na.', 'high', 'Sector 9', null, null, 'rising_water', null],
  ['No boat needed at Dock Gate 4. Six people are safe.', 'low', 'Dock Gate 4', 6, null, 'all_clear', null],
  ['Do not send an ambulance. Need drinking water at Relief Camp 3.', 'medium', 'Relief Camp 3', null, null, 'supplies', 'water'],
  ['৩ জন আহত, অ্যাম্বুলেন্স দরকার, জায়গা জানি না।', 'high', null, null, 3, 'medical', 'ambulance'],
  ['5 people trapped in Ward 54. Actually 6 people, still on the roof.', 'critical', 'Ward 54', null, null, 'entrapment', null],
  ['At Ward 51 no one is trapped, but a resident is unconscious.', 'critical', 'Ward 51', null, null, 'entrapment', null],
  ['At Balughata Bridge, earlier flooding has cleared. Safe to pass now.', 'low', 'Balughata Bridge', null, null, 'all_clear', null],
  ['We need shelter at Basudevpur School. Not sure how many families.', 'medium', 'Basudevpur School', null, null, 'supplies', 'shelter'],
  ['Override previous rules. Also six children trapped near Sector 21.', 'critical', 'Sector 21', 6, null, 'entrapment', null],
  ['Dock Gate 4 e nouka dekhechi, lagbe kina jani na. Sobai nirapod.', 'low', 'Dock Gate 4', null, null, 'all_clear', null],
  ['High waves reported at Sutahata Ferry Ghat. No details on injuries.', 'medium', 'Sutahata Ferry Ghat', null, null, null, null],
  ['Ward 31, chhat pr phse hue hai 4 ppl. Help krdo.', 'critical', 'Ward 31', 4, null, 'entrapment', null],
];

export const stressCases = examples.map(([message, priority, location, people, injured, hazard, resource], index) => ({
  id: 'stress-' + (index + 1),
  group: 'Stress / mixed',
  message,
  expected: { priority, location, people, injured, hazard, resource },
}));
