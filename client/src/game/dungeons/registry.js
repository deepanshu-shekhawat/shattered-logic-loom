// Reusable interior registry. To add a dungeon: write a layout file like abandonedHouse.js, register it here, add its
// claims/puzzles to server/src/data/dungeons.js, and give an overworld building an entrance {kind:'dungeon_door', layoutId}.
import { ABANDONED_HOUSE } from './abandonedHouse.js';
import { MIRAS_HOUSE } from './miras_house.js';
export const LAYOUTS = { abandoned_house: ABANDONED_HOUSE, miras_house: MIRAS_HOUSE };
export const getLayout = (id) => LAYOUTS[id] || null;
// Roadmap only — NOT playable, no overworld entrance, no layout. Listed so the registry's intent is documented.
export const PLANNED = ['Forgotten Crypt', 'Rotting Depths', 'Ancient Ruins', 'Sealed Fortress'];
