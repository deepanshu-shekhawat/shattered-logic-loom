import mongoose from 'mongoose';
const { Schema } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const userSchema = new Schema({
  username: { type: String, required: true, unique: true, minlength: 3, maxlength: 24, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['player', 'admin'], default: 'player' },
  lastSeenAt: { type: Date, default: Date.now },
}, { timestamps: true });

// Tests are stored as JSON strings so arbitrarily nested arrays are safe on every Mongo-compatible store.
const testCase = new Schema({ argsJson: { type: String, required: true }, expectedJson: { type: String, required: true }, label: String }, { _id: false });
export const packTest = (t) => ({ argsJson: JSON.stringify(t.args), expectedJson: JSON.stringify(t.expected), label: t.label });
export const unpackTest = (t) => ({ args: JSON.parse(t.argsJson), expected: JSON.parse(t.expectedJson), label: t.label });
const questSchema = new Schema({
  qid: { type: String, required: true, unique: true, match: /^Q(0[1-9]|[1-4]\d|50)$/ },
  title: { type: String, required: true },
  region: { type: String, required: true, index: true },
  giver: { type: String, required: true },
  topic: { type: String, required: true },
  difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], required: true },
  story: String, statement: { type: String, required: true },
  inputFormat: String, outputFormat: String,
  examples: [{ input: String, output: String, note: String, _id: false }],
  constraints: [String],
  functionName: { type: String, required: true },
  starter: { javascript: String, python: String },
  tests: [testCase], hidden: [testCase],
  hints: [String],
  xp: { type: Number, required: true, min: 0 },
  complexity: { time: String, space: String, explain: String },
  prerequisites: [String],
  objectives: [String],
  visualizer: { type: String, default: 'array' },
  restoration: { flag: String, text: String },
  reward: { itemId: String, itemName: String, fragment: Boolean },
  order: { type: Number, default: 0 },
  source: { type: String, default: 'project-authored' }, // provenance: nothing here comes from the original workbook
}, { timestamps: true });
questSchema.index({ region: 1, order: 1 });

const attemptSchema = new Schema({
  userId: { type: ObjectId, ref: 'User', index: true }, qid: { type: String, index: true },
  language: String, code: String, kind: { type: String, enum: ['run', 'submit'] },
  status: { type: String, enum: ['passed', 'failed', 'compile_error', 'runtime_error', 'timeout'] },
  passed: Number, total: Number, runtimeMs: Number,
}, { timestamps: true });

const progressSchema = new Schema({
  userId: { type: ObjectId, ref: 'User', unique: true },
  xp: { type: Number, default: 0 }, level: { type: Number, default: 1 },
  completed: { type: [String], default: [] },
  questStates: { type: Map, of: String, default: {} },
  fragments: { type: Number, default: 0 },
  achievements: { type: [String], default: [] },
  region: { type: String, default: 'firstlight' },
  position: { x: { type: Number, default: 0 }, y: { type: Number, default: 0 } },
  deaths: { type: Number, default: 0 },
}, { timestamps: true });

const worldSchema = new Schema({
  userId: { type: ObjectId, ref: 'User', unique: true },
  flags: { type: Map, of: Boolean, default: {} },
  regions: { type: Map, of: String, default: { firstlight: 'damaged' } },
}, { timestamps: true });

const inventorySchema = new Schema({
  userId: { type: ObjectId, ref: 'User', index: true },
  itemId: String, name: String, qty: { type: Number, default: 1 }, sourceQuest: String,
}, { timestamps: true });
inventorySchema.index({ userId: 1, itemId: 1 }, { unique: true });

const rewardSchema = new Schema({ userId: { type: ObjectId, ref: 'User' }, qid: String, xp: Number }, { timestamps: true });
rewardSchema.index({ userId: 1, qid: 1 }, { unique: true }); // idempotency ledger: a reward can be claimed once per quest, enforced by the DB
export const RewardClaim = mongoose.model('RewardClaim', rewardSchema);

const dungeonProgressSchema = new Schema({
  userId: { type: ObjectId, ref: 'User', unique: true },
  dungeons: { type: Map, of: new Schema({
    completed: { type: Boolean, default: false },
    bossDefeated: { type: Boolean, default: false },
    chests: { type: [String], default: [] },
    keys: { type: [String], default: [] },
    collectibles: { type: [String], default: [] },
  }, { _id: false }), default: {} },
}, { timestamps: true });

const dungeonRewardSchema = new Schema({
  userId: { type: ObjectId, ref: 'User', index: true },
  dungeonId: { type: String, required: true },
  rewardKey: { type: String, required: true },
  encounterId: { type: String, required: true },
  xp: { type: Number, required: true, min: 0 },
}, { timestamps: true });
dungeonRewardSchema.index({ userId: 1, dungeonId: 1, rewardKey: 1, encounterId: 1 }, { unique: true });

// Keep the original per-user dungeon map and reward ledger readable while phase-three progress uses separate records.
const dungeonRunProgressSchema = new Schema({
  userId: { type: ObjectId, ref: 'User', required: true },
  dungeonId: { type: String, required: true },
  enteredAt: Date,
  visits: { type: Number, default: 0, min: 0 },
  bossDefeated: { type: Boolean, default: false },
  completed: { type: Boolean, default: false },
  completedAt: Date,
}, { timestamps: true });
dungeonRunProgressSchema.index({ userId: 1, dungeonId: 1 }, { unique: true });

const dungeonClaimSchema = new Schema({
  userId: { type: ObjectId, ref: 'User', required: true },
  dungeonId: { type: String, required: true },
  claimId: { type: String, required: true },
  kind: { type: String, required: true },
  xp: { type: Number, required: true, min: 0 },
}, { timestamps: true });
dungeonClaimSchema.index({ userId: 1, dungeonId: 1, claimId: 1 }, { unique: true });

export const DungeonProgress = mongoose.model('DungeonProgress', dungeonProgressSchema);
export const DungeonRewardClaim = mongoose.model('DungeonRewardClaim', dungeonRewardSchema);
export const DungeonRunProgress = mongoose.model('DungeonRunProgress', dungeonRunProgressSchema);
export const DungeonClaim = mongoose.model('DungeonClaim', dungeonClaimSchema);
export const User = mongoose.model('User', userSchema);
export const Quest = mongoose.model('Quest', questSchema);
export const Attempt = mongoose.model('Attempt', attemptSchema);
export const PlayerProgress = mongoose.model('PlayerProgress', progressSchema);
export const WorldState = mongoose.model('WorldState', worldSchema);
export const InventoryItem = mongoose.model('InventoryItem', inventorySchema);
export const levelFor = (xp) => Math.floor(xp / 100) + 1;
