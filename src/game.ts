// DRAKO core game data + pure logic. No DOM, no network: unit-testable.

export type ElementId = 'fire' | 'water' | 'lightning' | 'nature' | 'shadow' | 'light' | 'ice';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Species {
  id: string;
  name: string;
  element: ElementId;
  rarity: Rarity;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  ability: string;
  abilityDesc: string;
  abilityPower: number; // damage multiplier of the special ability
  heal?: number; // fraction of max hp healed by special, if any
  colors: [string, string, string]; // body, belly, wing
  eggPrice: number; // gold, 0 = not sold in shop
  hatchSeconds: number;
  desc: string;
}

export const ELEMENTS: Record<ElementId, { name: string; icon: string; color: string }> = {
  fire: { name: 'نار', icon: '🔥', color: '#ff6b35' },
  water: { name: 'ماء', icon: '💧', color: '#38b6ff' },
  lightning: { name: 'برق', icon: '⚡', color: '#ffd23f' },
  nature: { name: 'طبيعة', icon: '🌿', color: '#5fd35f' },
  shadow: { name: 'ظلال', icon: '🌑', color: '#9b5de5' },
  light: { name: 'نور', icon: '✨', color: '#ffe9a3' },
  ice: { name: 'جليد', icon: '❄️', color: '#a8e6ff' },
};

// Element advantage cycle: fire>nature>lightning>water>fire, shadow<->light, ice>nature
const ADVANTAGE: Partial<Record<ElementId, ElementId[]>> = {
  fire: ['nature', 'ice'],
  nature: ['lightning'],
  lightning: ['water'],
  water: ['fire'],
  ice: ['nature'],
  shadow: ['light'],
  light: ['shadow'],
};

export function elementMultiplier(attacker: ElementId, defender: ElementId): number {
  if (ADVANTAGE[attacker]?.includes(defender)) return 1.35;
  if (ADVANTAGE[defender]?.includes(attacker)) return 0.75;
  return 1;
}

export const SPECIES: Species[] = [
  { id: 'ember', name: 'جمرة', element: 'fire', rarity: 'common', hp: 120, atk: 26, def: 10, spd: 12, ability: 'نفثة اللهب', abilityDesc: 'ضرر ناري كبير', abilityPower: 1.9, colors: ['#e8483f', '#ffb37a', '#8f1d1d'], eggPrice: 150, hatchSeconds: 20, desc: 'تنين ناري صغير، مزاجه حار وقلبه أدفأ.' },
  { id: 'splash', name: 'رشقة', element: 'water', rarity: 'common', hp: 140, atk: 22, def: 13, spd: 11, ability: 'موجة الشفاء', abilityDesc: 'ضرر مائي ويشفي نفسه', abilityPower: 1.5, heal: 0.25, colors: ['#2f9df4', '#bfe9ff', '#1663a6'], eggPrice: 150, hatchSeconds: 20, desc: 'يعشق البرك السماوية ويرش الماء على من يحب.' },
  { id: 'volt', name: 'وميض', element: 'lightning', rarity: 'common', hp: 105, atk: 29, def: 8, spd: 18, ability: 'صاعقة خاطفة', abilityDesc: 'ضرر برق سريع وقوي', abilityPower: 2.0, colors: ['#f5c518', '#fff3b0', '#b8860b'], eggPrice: 180, hatchSeconds: 25, desc: 'أسرع تنانين الجزيرة، يسبق صوت جناحيه.' },
  { id: 'fern', name: 'سرخس', element: 'nature', rarity: 'common', hp: 150, atk: 21, def: 15, spd: 9, ability: 'جذور الحياة', abilityDesc: 'ضرر طبيعي وشفاء كبير', abilityPower: 1.3, heal: 0.4, colors: ['#43aa4e', '#d8f3b0', '#256b2e'], eggPrice: 150, hatchSeconds: 20, desc: 'ينام بين الأزهار ويستيقظ مغطى بالندى.' },
  { id: 'frost', name: 'صقيع', element: 'ice', rarity: 'rare', hp: 130, atk: 27, def: 14, spd: 10, ability: 'عاصفة ثلجية', abilityDesc: 'ضرر جليدي يجمّد الخصم', abilityPower: 1.9, colors: ['#7fd4f7', '#eaf9ff', '#3a8fb7'], eggPrice: 420, hatchSeconds: 45, desc: 'أنفاسه تصنع بلورات ثلج تلمع كالمجوهرات.' },
  { id: 'shade', name: 'ظليل', element: 'shadow', rarity: 'rare', hp: 115, atk: 32, def: 9, spd: 16, ability: 'مخلب العتمة', abilityDesc: 'ضرر ظلال غادر', abilityPower: 2.2, colors: ['#5b3a8e', '#c9a7eb', '#2c1a4d'], eggPrice: 480, hatchSeconds: 50, desc: 'يختفي في ظل الغيوم ولا يظهر إلا عيناه.' },
  { id: 'lumen', name: 'ضياء', element: 'light', rarity: 'rare', hp: 135, atk: 25, def: 13, spd: 13, ability: 'شعاع الفجر', abilityDesc: 'ضرر نور وشفاء خفيف', abilityPower: 1.7, heal: 0.2, colors: ['#f2d16b', '#fff8dc', '#c79a2e'], eggPrice: 480, hatchSeconds: 50, desc: 'حراشفه تعكس الشمس فيبدو كنجم صغير.' },
  { id: 'magma', name: 'حمم', element: 'fire', rarity: 'epic', hp: 175, atk: 38, def: 16, spd: 10, ability: 'ثوران بركاني', abilityDesc: 'ضرر ناري مدمر', abilityPower: 2.4, colors: ['#c22e2e', '#ffcf87', '#5e1212'], eggPrice: 0, hatchSeconds: 90, desc: 'هجين النار والطبيعة المحترقة، جلده صخر متوهج.' },
  { id: 'storm', name: 'عاصفة', element: 'lightning', rarity: 'epic', hp: 150, atk: 42, def: 12, spd: 19, ability: 'إعصار البرق', abilityDesc: 'ضرر برق هائل', abilityPower: 2.5, colors: ['#3a6bd8', '#ffe97a', '#1d3570'], eggPrice: 0, hatchSeconds: 90, desc: 'وُلد من لقاء الماء والبرق فوق قمم السحاب.' },
  { id: 'bloom', name: 'زهرة', element: 'nature', rarity: 'epic', hp: 190, atk: 33, def: 19, spd: 11, ability: 'حديقة الشفاء', abilityDesc: 'ضرر وشفاء جماعي للنفس', abilityPower: 1.6, heal: 0.5, colors: ['#2e9e6b', '#ffd1e8', '#7a2e5e'], eggPrice: 0, hatchSeconds: 90, desc: 'أجنحتها بتلات، وعطرها يشفي الجروح.' },
  { id: 'void', name: 'فراغ', element: 'shadow', rarity: 'legendary', hp: 210, atk: 52, def: 18, spd: 17, ability: 'انهيار النجوم', abilityDesc: 'ضرر ظلال أسطوري', abilityPower: 2.9, colors: ['#241533', '#9b5de5', '#0d0817'], eggPrice: 0, hatchSeconds: 180, desc: 'هجين الظل والنور المتصارعين، نادر ككسوف كامل.' },
  { id: 'aurora', name: 'شفق', element: 'light', rarity: 'legendary', hp: 225, atk: 48, def: 21, spd: 15, ability: 'ألوان السماء', abilityDesc: 'ضرر نور أسطوري وشفاء', abilityPower: 2.6, heal: 0.3, colors: ['#7ae0c3', '#ffe9f5', '#5e6bd8'], eggPrice: 0, hatchSeconds: 180, desc: 'يُقال إن ألوان الشفق القطبي من أجنحته.' },
  { id: 'glacier', name: 'جليديا', element: 'ice', rarity: 'epic', hp: 200, atk: 36, def: 24, spd: 8, ability: 'جدار الأبدية', abilityDesc: 'ضرر جليدي ودفاع صلب', abilityPower: 2.1, colors: ['#a8e6ff', '#ffffff', '#5e8fb8'], eggPrice: 0, hatchSeconds: 120, desc: 'عاشت ألف سنة داخل جبل جليدي ولم تتجمد أحلامها.' },
  { id: 'pyro', name: 'تنين العرش', element: 'fire', rarity: 'legendary', hp: 260, atk: 58, def: 22, spd: 14, ability: 'حكم العرش', abilityDesc: 'أقوى نفثة نار معروفة', abilityPower: 3.0, colors: ['#8f1d1d', '#ffd23f', '#3d0a0a'], eggPrice: 0, hatchSeconds: 240, desc: 'سلالة ملوك التنانين، لا تظهر إلا لمن يستحقها.' },
];

export const speciesById = (id: string): Species => SPECIES.find((s) => s.id === id) ?? SPECIES[0];

// Breeding combinations: sorted pair of species ids -> hybrid species id
export const BREEDING: Record<string, string> = {
  'ember+fern': 'magma',
  'ember+frost': 'glacier',
  'splash+volt': 'storm',
  'fern+splash': 'bloom',
  'lumen+shade': 'void',
  'frost+lumen': 'aurora',
  'magma+shade': 'pyro',
  'ember+shade': 'magma',
  'fern+volt': 'bloom',
  'frost+volt': 'storm',
  'ember+lumen': 'aurora',
  'frost+shade': 'void',
};

export function breedResult(a: string, b: string, roll: number): string {
  const key = [a, b].sort().join('+');
  if (BREEDING[key]) return BREEDING[key];
  if (a === b) return a;
  // No known hybrid: mostly a parent, small chance of a rare surprise by element mix
  if (roll < 0.08) {
    const ea = speciesById(a).element;
    const eb = speciesById(b).element;
    const rare = SPECIES.find((s) => s.rarity === 'rare' && (s.element === ea || s.element === eb));
    if (rare) return rare.id;
  }
  return roll < 0.54 ? a : b;
}

export interface OwnedDragon {
  uid: string;
  speciesId: string;
  name: string;
  level: number;
  stars: number; // 1..5
  xp: number;
}

export function growthStage(level: number): string {
  if (level >= 20) return 'أسطوري';
  if (level >= 10) return 'بالغ';
  if (level >= 5) return 'يافع';
  return 'صغير';
}

export function dragonStats(d: OwnedDragon) {
  const s = speciesById(d.speciesId);
  const lvl = 1 + (d.level - 1) * 0.12;
  const star = 1 + (d.stars - 1) * 0.25;
  return {
    hp: Math.round(s.hp * lvl * star),
    atk: Math.round(s.atk * lvl * star),
    def: Math.round(s.def * lvl * star),
    spd: Math.round(s.spd * (1 + (d.level - 1) * 0.02)),
  };
}

export function dragonPower(d: OwnedDragon): number {
  const st = dragonStats(d);
  return Math.round(st.hp / 4 + st.atk * 3 + st.def * 2 + st.spd * 2);
}

export function xpForLevel(level: number): number {
  return 40 + level * 30;
}

export function feedCost(d: OwnedDragon): number {
  return 10 + d.level * 6;
}

export function starUpCost(d: OwnedDragon): { crystals: number; minLevel: number } {
  return { crystals: d.stars * 15, minLevel: d.stars * 5 };
}

// ---------- Battle engine (interactive, step by step) ----------

export interface Fighter {
  uid: string;
  name: string;
  speciesId: string;
  element: ElementId;
  maxHp: number;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  energy: number; // 0..100, special at 100
  defending: boolean;
  side: 'player' | 'enemy';
}

export function makeFighter(d: OwnedDragon, side: 'player' | 'enemy'): Fighter {
  const st = dragonStats(d);
  return {
    uid: d.uid, name: d.name, speciesId: d.speciesId, element: speciesById(d.speciesId).element,
    maxHp: st.hp, hp: st.hp, atk: st.atk, def: st.def, spd: st.spd,
    energy: 30, defending: false, side,
  };
}

export function enemyDragon(speciesId: string, level: number, stars: number, name?: string): OwnedDragon {
  return { uid: `e-${speciesId}-${level}-${Math.random().toString(36).slice(2, 7)}`, speciesId, name: name ?? speciesById(speciesId).name, level, stars, xp: 0 };
}

export interface BattleEvent { text: string; kind: 'hit' | 'special' | 'heal' | 'info' | 'ko' }

export function attackDamage(att: Fighter, def: Fighter, power: number, roll: number): number {
  const base = att.atk * power * elementMultiplier(att.element, def.element);
  const mitigated = base * (100 / (100 + def.def * 2.2));
  const crit = roll > 0.9 ? 1.5 : 1;
  const variance = 0.9 + roll * 0.2;
  return Math.max(1, Math.round(mitigated * crit * variance * (def.defending ? 0.45 : 1)));
}

export type BattleAction = 'attack' | 'special' | 'defend';

export function performAction(att: Fighter, target: Fighter, action: BattleAction, roll: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  const sp = speciesById(att.speciesId);
  att.defending = false;
  if (action === 'defend') {
    att.defending = true;
    att.energy = Math.min(100, att.energy + 35);
    events.push({ text: `🛡️ ${att.name} اتخذ وضع الدفاع وجمّع طاقة`, kind: 'info' });
    return events;
  }
  if (action === 'special' && att.energy >= 100) {
    att.energy = 0;
    const dmg = attackDamage(att, target, sp.abilityPower, roll);
    target.hp = Math.max(0, target.hp - dmg);
    events.push({ text: `${ELEMENTS[att.element].icon} ${att.name} أطلق «${sp.ability}» وأصاب ${target.name} بـ${dmg} ضرر!`, kind: 'special' });
    if (sp.heal && att.hp > 0) {
      const healed = Math.min(att.maxHp - att.hp, Math.round(att.maxHp * sp.heal));
      if (healed > 0) {
        att.hp += healed;
        events.push({ text: `💚 ${att.name} استعاد ${healed} من صحته`, kind: 'heal' });
      }
    }
  } else {
    const dmg = attackDamage(att, target, 1, roll);
    target.hp = Math.max(0, target.hp - dmg);
    att.energy = Math.min(100, att.energy + 30);
    events.push({ text: `⚔️ ${att.name} هاجم ${target.name} بـ${dmg} ضرر`, kind: 'hit' });
  }
  target.energy = Math.min(100, target.energy + 15);
  if (target.hp <= 0) events.push({ text: `💫 سقط ${target.name}!`, kind: 'ko' });
  return events;
}

// Enemy AI: special when ready, defend when low sometimes, else attack weakest
export function enemyChooseAction(self: Fighter, foes: Fighter[], roll: number): { action: BattleAction; target: Fighter } {
  const alive = foes.filter((f) => f.hp > 0);
  const target = alive.reduce((a, b) => (a.hp / a.maxHp < b.hp / b.maxHp ? a : b));
  if (self.energy >= 100) return { action: 'special', target };
  if (self.hp / self.maxHp < 0.25 && roll < 0.35) return { action: 'defend', target };
  return { action: 'attack', target };
}

// ---------- Campaign & arena opponents ----------

export interface CampaignStage {
  stage: number;
  name: string;
  enemies: { speciesId: string; level: number; stars: number }[];
  reward: { gold: number; food: number; crystals: number };
}

export const CAMPAIGN: CampaignStage[] = [
  { stage: 1, name: 'وادي البيض', enemies: [{ speciesId: 'ember', level: 1, stars: 1 }], reward: { gold: 120, food: 60, crystals: 2 } },
  { stage: 2, name: 'برك السحاب', enemies: [{ speciesId: 'splash', level: 2, stars: 1 }, { speciesId: 'fern', level: 2, stars: 1 }], reward: { gold: 180, food: 80, crystals: 3 } },
  { stage: 3, name: 'قمة البرق', enemies: [{ speciesId: 'volt', level: 3, stars: 1 }, { speciesId: 'ember', level: 3, stars: 1 }], reward: { gold: 260, food: 110, crystals: 4 } },
  { stage: 4, name: 'غابة الهمس', enemies: [{ speciesId: 'fern', level: 4, stars: 2 }, { speciesId: 'splash', level: 4, stars: 1 }, { speciesId: 'volt', level: 4, stars: 1 }], reward: { gold: 380, food: 150, crystals: 5 } },
  { stage: 5, name: 'كهف الصقيع', enemies: [{ speciesId: 'frost', level: 5, stars: 2 }, { speciesId: 'splash', level: 5, stars: 1 }], reward: { gold: 520, food: 200, crystals: 7 } },
  { stage: 6, name: 'أطلال الظل', enemies: [{ speciesId: 'shade', level: 6, stars: 2 }, { speciesId: 'frost', level: 6, stars: 2 }, { speciesId: 'ember', level: 6, stars: 2 }], reward: { gold: 700, food: 260, crystals: 9 } },
  { stage: 7, name: 'معبد الفجر', enemies: [{ speciesId: 'lumen', level: 7, stars: 2 }, { speciesId: 'shade', level: 7, stars: 2 }], reward: { gold: 920, food: 330, crystals: 12 } },
  { stage: 8, name: 'قلب البركان', enemies: [{ speciesId: 'magma', level: 8, stars: 2 }, { speciesId: 'ember', level: 8, stars: 2 }, { speciesId: 'volt', level: 8, stars: 2 }], reward: { gold: 1200, food: 420, crystals: 15 } },
  { stage: 9, name: 'عين العاصفة', enemies: [{ speciesId: 'storm', level: 10, stars: 3 }, { speciesId: 'bloom', level: 9, stars: 2 }], reward: { gold: 1550, food: 520, crystals: 19 } },
  { stage: 10, name: 'الحديقة المحرمة', enemies: [{ speciesId: 'bloom', level: 11, stars: 3 }, { speciesId: 'glacier', level: 10, stars: 2 }, { speciesId: 'shade', level: 10, stars: 3 }], reward: { gold: 2000, food: 650, crystals: 24 } },
  { stage: 11, name: 'كسوف كامل', enemies: [{ speciesId: 'void', level: 12, stars: 3 }, { speciesId: 'aurora', level: 11, stars: 3 }], reward: { gold: 2600, food: 800, crystals: 30 } },
  { stage: 12, name: 'عرش التنانين', enemies: [{ speciesId: 'pyro', level: 14, stars: 3 }, { speciesId: 'void', level: 12, stars: 3 }, { speciesId: 'aurora', level: 12, stars: 3 }], reward: { gold: 4000, food: 1200, crystals: 50 } },
];

export const ARENA_NAMES = ['مروّض الغيوم', 'سيدة اللهب', 'صياد النجوم', 'حارس الوادي', 'أميرة الصقيع', 'فارس الظلال', 'راعي البرق', 'حكيمة الغابة'];

export function arenaOpponentTeam(rating: number, seed: number): OwnedDragon[] {
  const level = Math.max(1, Math.round(2 + (rating - 1000) / 90));
  const pool = SPECIES.filter((s) => s.rarity !== 'legendary');
  const team: OwnedDragon[] = [];
  for (let i = 0; i < 3; i++) {
    const sp = pool[Math.floor(Math.abs(Math.sin(seed * (i + 3))) * pool.length) % pool.length];
    team.push(enemyDragon(sp.id, Math.max(1, level + (i - 1)), rating > 1400 ? 3 : rating > 1150 ? 2 : 1));
  }
  return team;
}

// ---------- Player state ----------

export interface Egg { uid: string; speciesId: string; readyAt: number }
export interface QuestProgress { date: string; fed: number; hatched: number; wins: number; bred: number; collected: number; claimed: string[] }

export interface PlayerState {
  version: number;
  displayName: string;
  gold: number;
  food: number;
  crystals: number;
  playerLevel: number;
  playerXp: number;
  dragons: OwnedDragon[];
  eggs: Egg[];
  team: string[]; // dragon uids, max 3
  habitats: Record<string, number>; // element -> level
  campaignCleared: number;
  arenaRating: number;
  arenaWins: number;
  discovered: string[];
  quests: QuestProgress;
  lastCollectAt: number;
  updatedAt: number;
}

export const todayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function newPlayerState(displayName = 'مروّض جديد'): PlayerState {
  const starter: OwnedDragon = { uid: 'starter-ember', speciesId: 'ember', name: 'جمرة', level: 1, stars: 1, xp: 0 };
  return {
    version: 1,
    displayName,
    gold: 600, food: 300, crystals: 20,
    playerLevel: 1, playerXp: 0,
    dragons: [starter],
    eggs: [{ uid: 'starter-egg', speciesId: 'splash', readyAt: Date.now() + 15000 }],
    team: [starter.uid],
    habitats: { fire: 1 },
    campaignCleared: 0,
    arenaRating: 1000,
    arenaWins: 0,
    discovered: ['ember'],
    quests: { date: todayKey(), fed: 0, hatched: 0, wins: 0, bred: 0, collected: 0, claimed: [] },
    lastCollectAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function totalPower(state: PlayerState): number {
  return state.dragons.reduce((sum, d) => sum + dragonPower(d), 0);
}

// Habitat + farm production per hour
export function productionPerHour(state: PlayerState): { gold: number; food: number } {
  const habitatGold = Object.values(state.habitats).reduce((s, lvl) => s + lvl * 45, 0);
  return { gold: 30 + habitatGold, food: 40 + state.playerLevel * 8 };
}

export function collectProduction(state: PlayerState, now = Date.now()): { gold: number; food: number } {
  const hours = Math.min(12, Math.max(0, (now - state.lastCollectAt) / 3600000));
  const rate = productionPerHour(state);
  const gold = Math.floor(rate.gold * hours);
  const food = Math.floor(rate.food * hours);
  state.gold += gold;
  state.food += food;
  state.lastCollectAt = now;
  return { gold, food };
}

export interface QuestDef { id: string; name: string; target: number; field: keyof QuestProgress; reward: { gold?: number; food?: number; crystals?: number } }

export const QUESTS: QuestDef[] = [
  { id: 'feed3', name: 'أطعم تنانينك 3 مرات', target: 3, field: 'fed', reward: { food: 120 } },
  { id: 'hatch1', name: 'افقس بيضة واحدة', target: 1, field: 'hatched', reward: { gold: 200 } },
  { id: 'win2', name: 'اكسب معركتين', target: 2, field: 'wins', reward: { crystals: 8 } },
  { id: 'breed1', name: 'زاوج تنينين مرة', target: 1, field: 'bred', reward: { crystals: 6 } },
  { id: 'collect1', name: 'اجمع إنتاج الجزيرة', target: 1, field: 'collected', reward: { gold: 150, food: 80 } },
];

export function ensureQuestDay(state: PlayerState, now = Date.now()): void {
  const today = todayKey(now);
  if (state.quests.date !== today) {
    state.quests = { date: today, fed: 0, hatched: 0, wins: 0, bred: 0, collected: 0, claimed: [] };
  }
}

export function gainPlayerXp(state: PlayerState, xp: number): boolean {
  state.playerXp += xp;
  let leveled = false;
  while (state.playerXp >= state.playerLevel * 100) {
    state.playerXp -= state.playerLevel * 100;
    state.playerLevel += 1;
    state.crystals += 5;
    leveled = true;
  }
  return leveled;
}
