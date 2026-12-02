// Dialogue is data-driven from live quest state (server truth held in the store).
const GATE_TEASE = {
  bram: ['*clang* Ha! A fresh-faced apprentice. I\'m Bram — the forge at Emberforge has been cold since the Fracture.', 'The rune seal stops everyone, me included. Bring me a Loom fragment and I\'ll teach you linked lists, stacks and queues in the heat of the furnace.', '(Emberforge quests are not available yet — restore Firstlight first.)'],
  sera: ['Shh. The Archive Spire is sealed. I am Sera; I keep the records that remain.', 'When the Loom mends, I will teach you to search, sort and balance trees. Until then — patience.'],
  nyx: ['The runes whisper your name, apprentice. I am Nyx.', 'The Wilds sleep behind this seal. Recover the fragment of Firstlight and they will awaken.'],
};
const BRAM_INTRO = ['The forge has been silent for weeks. Every machine has fallen out of rhythm. The chains no longer connect, the furnace cannot maintain its heat, and our work orders are scattered.', 'Wait... where did you find that fragment?', 'Then perhaps there is still hope. The ancient machinery of this forge was built on the same logic that holds the Loom together. Help me restore it, and I will show you what lies beyond these mountains.'];
function bramDialogue(quests, flags) {
  const mine = quests.filter((q) => q.giver?.startsWith('Bram')).sort((a, b) => a.order - b.order);
  const passed = mine.filter((q) => q.status === 'PASSED'), next = mine.find((q) => q.status !== 'PASSED');
  if (!flags.loom_fragment) return { lines: GATE_TEASE.bram, actions: [{ label: 'Farewell', kind: 'close' }] };
  if (!next) return { lines: ['It is done. Listen — the whole forge is singing again. Chains true, furnace roaring, orders flowing, every tool in its place.', 'You carried the second fragment of the Loom out of the heart of this machine. Take it. It belongs with you.', 'The road past the machinery gate leads toward the Crossroads Kingdom. Rumour says the paths there fork and fork again — a place for hashing and graphs. I cannot open that road for you yet; the way is only a rumour. When it is ready, I will be the first to know.'], extra: 'Emberforge is restored. Bram nods slowly. “Come back any time, apprentice.”', actions: [{ label: 'Thank you, Bram', kind: 'close' }] };
  const lines = [];
  if (!passed.length && next.status !== 'ACCEPTED') { lines.push(...BRAM_INTRO); }
  else if (next.status === 'ACCEPTED') return { lines: [`Still at “${next.title}”? Good. A machine is only as clever as the order its parts are put in. The console is waiting.`], actions: [{ label: 'Open the challenge', kind: 'open', qid: next.qid }, { label: 'Later', kind: 'close' }] };
  else lines.push(`${passed.slice(-1)[0]?.restoration?.text || 'Well done.'} Listen to it run! That is your work, apprentice.`);
  lines.push(next.story, `Next task — “${next.title}” (${next.topic}, ${next.difficulty}, +${next.xp} XP). Will you take it?`);
  return { lines, actions: [{ label: 'Accept quest', kind: 'accept', qid: next.qid }, { label: 'Not yet', kind: 'close' }] };
}
export function dialogueFor(npcId, { quests, flags }) {
  if (npcId === 'bram') return bramDialogue(quests, flags);
  if (npcId !== 'mira') { const done = flags.loom_fragment; return { lines: GATE_TEASE[npcId] || ['…'], extra: done ? 'You carry the first fragment. The seal still resists — the next region\'s quests are not open yet.' : null, actions: [{ label: 'Farewell', kind: 'close' }] }; }
  const next = quests.find((q) => q.status !== 'PASSED' && q.giver.startsWith('Mira'));
  const first = !quests.some((q) => q.status === 'PASSED' || q.status === 'ACCEPTED');
  if (!next) return { lines: ['You did it, apprentice! The fire is lit, the roofs mended, the fences straight — Firstlight lives again.', 'And the first fragment of the Logic Loom hangs above our plaza. Other regions wait behind their seals; the Order will need you.'], actions: [{ label: 'Thank you, Mira', kind: 'close' }] };
  const lines = [];
  if (first) lines.push('Apprentice! Thank the Weave you\'ve come. I\'m Mira, Firstlight\'s architect — or I was, before the Great Fracture scrambled every ledger and cracked half the village.', 'The Loom\'s broken threads turned our records into nonsense. Fix the data, and the world around us mends with it. That\'s how the Loom works.');
  else if (quests.some((q) => q.status === 'PASSED')) lines.push(`Splendid work! Look around — you can see what you\'ve repaired. ${quests.filter((q) => q.status === 'PASSED').slice(-1)[0]?.restoration?.text || ''}`);
  if (next.status === 'ACCEPTED') return { lines: [`Still working on “${next.title}”? Take your time. The console is waiting.`], actions: [{ label: 'Open the challenge', kind: 'open', qid: next.qid }, { label: 'Later', kind: 'close' }] };
  lines.push(`${next.story}`, `Next task — “${next.title}” (${next.topic}, ${next.difficulty}, +${next.xp} XP). Will you take it?`);
  return { lines, actions: [{ label: 'Accept quest', kind: 'accept', qid: next.qid }, { label: 'Not yet', kind: 'close' }] };
}
export function interactText(it, flags, progress) {
  switch (it.kind) {
    case 'bonfire': return flags.bonfire ? 'The bonfire crackles warmly. Mira says it keeps the dark at bay.' : 'The plaza bonfire is cold ash. Perhaps Mira\'s first task can relight it.';
    case 'workbench': return flags.workbench ? 'Mira\'s workbench hums, tools neatly in place.' : 'The workbench is splintered and bare. It needs fixing — ask Mira.';
    case 'house': return 'Mira\'s house. She is usually out on the plaza.';
    case 'granary': return flags.granary ? 'The granary roof is whole again; grain sacks are stacked inside.' : 'The granary has lost its roof. The records of its stock are corrupted.';
    case 'fragment': return flags.loom_fragment ? 'Loom Fragment I glows softly above the plaza. You feel the world settle.' : 'An empty stone pedestal. Something important belongs here…';
    case 'forge_door': return flags.forge_restored ? 'The forge door stands open, warm light spilling across the plaza.' : 'The great forge door is shut. Silence — no hammers, no bellows.';
    case 'furnace_small': return flags.furnace_small ? 'A small flame flickers in the side furnace, fed by the repaired valves.' : 'A cold side furnace. Its pressure valves are out of balance.';
    case 'main_furnace': return flags.main_furnace ? 'The main furnace roars, smoke curling from the chimney.' : 'The main furnace is dark and cold. Heat management has failed.';
    case 'anvil': return flags.main_furnace ? 'The anvil rings as sparks fly — the smith\'s work resumes.' : 'Bram\'s anvil, cold and covered in ash.';
    case 'forge_workbench': return flags.forge_workbench ? 'The master\'s workbench is whole; every tool hangs in its place.' : 'A battered workbench, tools scattered everywhere.';
    case 'storage': return flags.workorders ? 'The storage shed is tidy: crates sorted, work orders stacked in order.' : 'Crates lie scattered and work orders are all out of order.';
    case 'conveyor': return flags.conveyor ? 'The conveyor hums, carrying ore down the line.' : 'The conveyor belt is jammed; ore is piled at one end.';
    case 'chain': return flags.chain ? 'The drive chain turns smoothly between its posts.' : 'The drive chain hangs broken. A link lies on the ground.';
    case 'repair_machine': return flags.repair_machine ? 'The emergency repair engine glows; its priority lamp flashes amber.' : 'A dead repair engine. Its priority queue has been scrambled.';
    case 'yard': return 'Logs, coal and ore wait in the resource yard for the forge to wake.';
    case 'machinery_gate': return flags.forge_restored ? 'The machinery gate has ground open.' : 'A heavy machinery gate. It opens only when the whole forge runs in sync.';
    case 'route_sign': return flags.forge_restored ? 'A signpost: “Crossroads Kingdom — the road is open, but its quests are not implemented yet.”' : 'A signpost, faded. The path beyond is hidden behind the gate.';
    case 'fragment2': return flags.forge_restored ? 'Loom Fragment II hovers over the pedestal, humming.' : 'An empty pedestal in front of the forge door.';
    case 'collectible': return it.name ? `You find: ${it.name}.` : '';
    case 'gate': return it.site.id === 'emberforge' ? (flags.loom_fragment ? 'The seal has dissolved. The road to Emberforge is open.' : 'Emberforge — sealed by a rune barrier. Restore Firstlight (Q01–Q08) to open it.') : it.site.id === 'crossroads' && flags.forge_restored ? 'Crossroads Kingdom — the route is open on the map, but its quests are not implemented yet.' :  `${it.site.name} — sealed by a rune barrier. Guardian: ${it.site.npc}. Needs Loom Fragment ${it.site.need}. (${it.site.topics}. These quests are not implemented yet.)`;
    default: return '';
  }
}
