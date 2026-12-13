import './style.css';
import {
  ARENA_NAMES, CAMPAIGN, ELEMENTS, QUESTS, SPECIES, arenaOpponentTeam, breedResult,
  collectProduction, dragonPower, dragonStats, elementMultiplier, enemyChooseAction,
  enemyDragon, ensureQuestDay, feedCost, gainPlayerXp, growthStage, makeFighter,
  newPlayerState, performAction, productionPerHour, speciesById, starUpCost,
  totalPower, xpForLevel,
  type BattleAction, type Fighter, type OwnedDragon, type PlayerState,
} from './game';
import {
  fetchArenaOpponents, fetchLeaderboard, loadCloudState, resetPassword,
  saveCloudState, signInEmail, signInGoogle, signOut, signUpEmail, supabase,
  type ArenaOpponent, type LeaderboardRow, type User,
} from './supabase';

const app = document.getElementById('app')!;
const LOCAL_KEY = 'drako-state-v1';

let state: PlayerState = loadLocal();
let user: User | null = null;
let authChecked = false;
let guestMode = localStorage.getItem('drako-guest') === '1';
let tab: 'island' | 'dragons' | 'campaign' | 'arena' | 'more' = 'island';
let toast = '';
let syncStatus: 'local' | 'syncing' | 'synced' | 'offline' = 'local';
let leaderboard: LeaderboardRow[] = [];
let arenaOpponents: ArenaOpponent[] = [];
let breedPick: string[] = [];
let saveTimer: number | undefined;

interface Battle {
  title: string;
  player: Fighter[];
  enemy: Fighter[];
  log: string[];
  turn: number;
  over: boolean;
  won: boolean;
  onWin: () => string;
  ratingDelta?: number;
}
let battle: Battle | null = null;

function loadLocal(): PlayerState {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerState;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.dragons)) return parsed;
    }
  } catch { /* fresh start */ }
  return newPlayerState();
}

function persistLocal() {
  state.updatedAt = Date.now();
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
}

function scheduleCloudSave() {
  persistLocal();
  if (!user) return;
  syncStatus = 'syncing';
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    if (!user) return;
    const ok = await saveCloudState(user.id, state);
    syncStatus = ok ? 'synced' : 'offline';
    renderSyncBadge();
  }, 800);
}

function showToast(msg: string) {
  toast = msg;
  render();
  window.setTimeout(() => { if (toast === msg) { toast = ''; render(); } }, 3600);
}

const fmt = (n: number) => n.toLocaleString('ar-EG');
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const RARITY_AR: Record<string, string> = { common: 'عادي', rare: 'نادر', epic: 'ملحمي', legendary: 'أسطوري' };

export function dragonSvg(speciesId: string, level = 1, locked = false): string {
  const s = speciesById(speciesId);
  const [body, belly, wing] = locked ? ['#3a3550', '#4a4468', '#2a2640'] : s.colors;
  const scale = level >= 20 ? 1.12 : level >= 10 ? 1.05 : level >= 5 ? 0.98 : 0.88;
  const crown = level >= 20 && !locked
    ? '<path d="M42 14 L47 4 L52 12 L57 4 L62 14 L60 19 L44 19 Z" fill="#ffd23f" stroke="#b8860b"/>'
    : '';
  return `<svg viewBox="0 0 100 100" class="dragon-svg" style="transform:scale(${scale})" aria-label="${esc(s.name)}">
    <path d="M28 62 Q8 58 6 40 Q20 44 30 52 Z" fill="${wing}"/>
    <path d="M72 62 Q92 58 94 40 Q80 44 70 52 Z" fill="${wing}"/>
    <path d="M50 88 Q30 88 28 66 Q28 44 50 42 Q72 44 72 66 Q70 88 50 88Z" fill="${body}"/>
    <ellipse cx="50" cy="70" rx="13" ry="15" fill="${belly}" opacity="0.9"/>
    <circle cx="50" cy="34" r="17" fill="${body}"/>
    <path d="M38 22 Q32 10 26 12 Q32 20 36 26Z" fill="${wing}"/>
    <path d="M62 22 Q68 10 74 12 Q68 20 64 26Z" fill="${wing}"/>
    <ellipse cx="50" cy="41" rx="9" ry="6" fill="${belly}"/>
    <circle cx="43" cy="33" r="3.2" fill="#1a1225"/><circle cx="57" cy="33" r="3.2" fill="#1a1225"/>
    <circle cx="44" cy="32" r="1.1" fill="#fff"/><circle cx="58" cy="32" r="1.1" fill="#fff"/>
    <circle cx="46" cy="41" r="1.2" fill="#1a1225" opacity="0.6"/><circle cx="54" cy="41" r="1.2" fill="#1a1225" opacity="0.6"/>
    <path d="M30 78 Q14 84 12 94 Q26 92 34 86Z" fill="${wing}"/>
    ${crown}
    <text x="84" y="24" font-size="15">${locked ? '❔' : ELEMENTS[s.element].icon}</text>
  </svg>`;
}

function eggSvg(speciesId: string): string {
  const s = speciesById(speciesId);
  return `<svg viewBox="0 0 100 100" class="dragon-svg"><ellipse cx="50" cy="56" rx="30" ry="38" fill="${s.colors[0]}"/><ellipse cx="38" cy="44" rx="9" ry="13" fill="${s.colors[1]}" opacity="0.75"/><circle cx="62" cy="66" r="7" fill="${s.colors[2]}" opacity="0.8"/><circle cx="42" cy="76" r="5" fill="${s.colors[2]}" opacity="0.8"/><text x="78" y="26" font-size="16">${ELEMENTS[s.element].icon}</text></svg>`;
}

function stars(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function headerHtml(): string {
  const syncText = user
    ? (syncStatus === 'synced' ? '☁️ محفوظ في حسابك' : syncStatus === 'syncing' ? '☁️ جارٍ الحفظ…' : syncStatus === 'offline' ? '⚠️ الحفظ السحابي متعذر، محفوظ محلياً' : '☁️ مرتبط بالحساب')
    : '💾 وضع ضيف — التقدم محلي فقط';
  return `<header class="topbar">
    <div class="brand"><span class="brand-dragon">🐉</span><div><h1>DRAKO</h1><small>${esc(state.displayName)} • مستوى ${fmt(state.playerLevel)}</small></div></div>
    <div class="sync" id="sync-badge">${syncText}</div>
    <div class="resources">
      <span title="ذهب">🪙 ${fmt(state.gold)}</span>
      <span title="طعام">🍖 ${fmt(state.food)}</span>
      <span title="بلورات">💎 ${fmt(state.crystals)}</span>
      <span title="قوة">⚔️ ${fmt(totalPower(state))}</span>
    </div>
    <div class="xpbar"><div style="width:${Math.min(100, (state.playerXp / (state.playerLevel * 100)) * 100)}%"></div></div>
  </header>`;
}

function renderSyncBadge() {
  const el = document.getElementById('sync-badge');
  if (el && user) el.textContent = syncStatus === 'synced' ? '☁️ محفوظ في حسابك' : syncStatus === 'syncing' ? '☁️ جارٍ الحفظ…' : '⚠️ الحفظ السحابي متعذر، محفوظ محلياً';
}

// ---------------- Island ----------------
function islandHtml(): string {
  const rate = productionPerHour(state);
  const hours = Math.min(12, (Date.now() - state.lastCollectAt) / 3600000);
  const pendingGold = Math.floor(rate.gold * hours);
  const pendingFood = Math.floor(rate.food * hours);
  const habitats = (Object.keys(ELEMENTS) as (keyof typeof ELEMENTS)[]).map((el) => {
    const lvl = state.habitats[el] ?? 0;
    const dragonsHere = state.dragons.filter((d) => speciesById(d.speciesId).element === el);
    const cost = lvl === 0 ? 300 : lvl * 350;
    return `<div class="habitat" style="--el:${ELEMENTS[el].color}">
      <div class="habitat-head"><span>${ELEMENTS[el].icon} موئل ${ELEMENTS[el].name}</span><b>${lvl ? `مستوى ${fmt(lvl)}` : 'غير مبني'}</b></div>
      <div class="habitat-dragons">${dragonsHere.length ? dragonsHere.map((d) => `<div class="mini-dragon" title="${esc(d.name)}">${dragonSvg(d.speciesId, d.level)}<small>${esc(d.name)}</small></div>`).join('') : '<small class="muted">لا تنانين هنا بعد</small>'}</div>
      <button class="btn small" data-action="habitat" data-el="${el}" ${state.gold < cost ? 'disabled' : ''}>${lvl ? 'ترقية' : 'بناء'} 🪙 ${fmt(cost)}</button>
    </div>`;
  }).join('');
  const eggs = state.eggs.map((egg) => {
    const left = Math.max(0, Math.ceil((egg.readyAt - Date.now()) / 1000));
    const s = speciesById(egg.speciesId);
    return `<div class="egg-card">${eggSvg(egg.speciesId)}
      <b>بيضة ${s.name}</b><small>${ELEMENTS[s.element].icon} ${ELEMENTS[s.element].name} • ${RARITY_AR[s.rarity]}</small>
      ${left > 0
        ? `<button class="btn small" data-action="speed-hatch" data-uid="${egg.uid}">تفقيس فوري 💎 ${Math.max(1, Math.ceil(left / 15))}</button><small class="muted">جاهزة بعد ${fmt(left)} ثانية</small>`
        : `<button class="btn small primary" data-action="hatch" data-uid="${egg.uid}">🥚 افقس الآن!</button>`}
    </div>`;
  }).join('');
  const shop = SPECIES.filter((s) => s.eggPrice > 0).map((s) => `
    <div class="shop-card">${eggSvg(s.id)}<b>${s.name}</b>
      <small>${ELEMENTS[s.element].icon} ${ELEMENTS[s.element].name} • ${RARITY_AR[s.rarity]}</small>
      <button class="btn small" data-action="buy-egg" data-id="${s.id}" ${state.gold < s.eggPrice ? 'disabled' : ''}>اشترِ بيضة 🪙 ${fmt(s.eggPrice)}</button>
    </div>`).join('');
  return `<section>
    <div class="island-hero">
      <div class="clouds">☁️ ☁️ ☁️</div>
      <h2>🏝️ جزيرتك السماوية</h2>
      <p>إنتاجك: 🪙 ${fmt(rate.gold)}/ساعة • 🍖 ${fmt(rate.food)}/ساعة</p>
      <button class="btn primary big" data-action="collect">اجمع الإنتاج ${pendingGold || pendingFood ? `(🪙 ${fmt(pendingGold)} • 🍖 ${fmt(pendingFood)})` : ''}</button>
    </div>
    <h3>🥚 الحاضنة</h3>
    <div class="grid2">${eggs || '<p class="muted">لا بيض الآن. اشترِ بيضة أو زاوج تنينين من تبويب تنانيني.</p>'}</div>
    <h3>🏠 الموائل</h3>
    <div class="habitats">${habitats}</div>
    <h3>🛒 متجر البيض</h3>
    <div class="grid2">${shop}</div>
  </section>`;
}

// ---------------- Dragons ----------------
function dragonCard(d: OwnedDragon): string {
  const s = speciesById(d.speciesId);
  const st = dragonStats(d);
  const inTeam = state.team.includes(d.uid);
  const starCost = starUpCost(d);
  const picked = breedPick.includes(d.uid);
  return `<article class="dragon-card rarity-${s.rarity}">
    <div class="dragon-art">${dragonSvg(d.speciesId, d.level)}</div>
    <div class="dragon-info">
      <b>${esc(d.name)}</b> <span class="badge">${RARITY_AR[s.rarity]}</span>
      <small>${ELEMENTS[s.element].icon} ${ELEMENTS[s.element].name} • ${growthStage(d.level)} • مستوى ${fmt(d.level)}</small>
      <small class="stars">${stars(d.stars)}</small>
      <small>❤️ ${fmt(st.hp)} ⚔️ ${fmt(st.atk)} 🛡️ ${fmt(st.def)} 💨 ${fmt(st.spd)} • قوة ${fmt(dragonPower(d))}</small>
      <div class="xpbar small"><div style="width:${Math.min(100, (d.xp / xpForLevel(d.level)) * 100)}%"></div></div>
      <small class="muted">قدرة: ${s.ability} — ${s.abilityDesc}</small>
    </div>
    <div class="dragon-actions">
      <button class="btn small" data-action="feed" data-uid="${d.uid}" ${state.food < feedCost(d) ? 'disabled' : ''}>🍖 إطعام (${fmt(feedCost(d))})</button>
      <button class="btn small ${inTeam ? 'primary' : ''}" data-action="team" data-uid="${d.uid}">${inTeam ? '⭐ في الفريق' : 'إضافة للفريق'}</button>
      <button class="btn small ${picked ? 'primary' : ''}" data-action="breed-pick" data-uid="${d.uid}">${picked ? '💞 مختار للتزاوج' : '💞 تزاوج'}</button>
      ${d.stars < 5 ? `<button class="btn small" data-action="starup" data-uid="${d.uid}" ${d.level < starCost.minLevel || state.crystals < starCost.crystals ? 'disabled' : ''}>⬆️ نجمة 💎 ${fmt(starCost.crystals)} (مستوى ${fmt(starCost.minLevel)}+)</button>` : '<small class="stars">أقصى نجوم ✨</small>'}
    </div>
  </article>`;
}

function dragonsHtml(): string {
  const breedBar = breedPick.length
    ? `<div class="breed-bar">💞 اخترت ${fmt(breedPick.length)}/2 للتزاوج
        ${breedPick.length === 2 ? `<button class="btn primary" data-action="breed" ${state.gold < 100 ? 'disabled' : ''}>زاوج الآن 🪙 100</button>` : '<span>اختر تنيناً ثانياً</span>'}
        <button class="btn small" data-action="breed-clear">إلغاء</button></div>`
    : '<p class="muted">💡 اختر تنينين بزر التزاوج لاكتشاف هجائن نادرة. جرّب: نار + طبيعة، ماء + برق، ظلال + نور…</p>';
  return `<section><h2>🐲 تنانيني (${fmt(state.dragons.length)})</h2>
    <p class="muted">فريق القتال: ${state.team.length}/3 — ${state.team.map((u) => esc(state.dragons.find((d) => d.uid === u)?.name ?? '')).join('، ') || 'اختر تنانينك'}</p>
    ${breedBar}
    <div class="dragons-list">${state.dragons.map(dragonCard).join('')}</div>
  </section>`;
}

// ---------------- Campaign & Arena ----------------
function campaignHtml(): string {
  return `<section><h2>🗺️ الحملة</h2><p class="muted">أنهيت ${fmt(state.campaignCleared)}/${fmt(CAMPAIGN.length)} مرحلة. الفوز يعطي موارد وخبرة لحسابك.</p>
  <div class="stages">${CAMPAIGN.map((st) => {
    const done = state.campaignCleared >= st.stage;
    const unlocked = state.campaignCleared >= st.stage - 1;
    return `<div class="stage ${done ? 'done' : ''} ${unlocked ? '' : 'locked'}">
      <div><b>${done ? '✅' : unlocked ? '⚔️' : '🔒'} ${fmt(st.stage)}. ${st.name}</b>
      <small>${st.enemies.map((e) => `${speciesById(e.speciesId).name} م${fmt(e.level)}`).join(' • ')}</small>
      <small class="muted">جائزة: 🪙 ${fmt(st.reward.gold)} 🍖 ${fmt(st.reward.food)} 💎 ${fmt(st.reward.crystals)}</small></div>
      <button class="btn small primary" data-action="campaign" data-stage="${st.stage}" ${unlocked ? '' : 'disabled'}>${done ? 'إعادة' : 'قتال'}</button>
    </div>`;
  }).join('')}</div></section>`;
}

function arenaHtml(): string {
  const real = arenaOpponents.map((o, i) => `
    <div class="stage"><div><b>🧑 ${esc(o.display_name)}</b>
      <small>تصنيف ${fmt(o.arena_rating)} • ${o.team.map((t) => esc(t.name)).join('، ')}</small>
      <small class="muted">لاعب حقيقي — فريق دفاعه المنشور</small></div>
      <button class="btn small primary" data-action="arena-real" data-idx="${i}">تحدَّ</button></div>`).join('');
  const bots = [0, 1, 2].map((i) => {
    const name = ARENA_NAMES[(Math.floor(Date.now() / 86400000) + i * 3) % ARENA_NAMES.length];
    const rating = state.arenaRating + (i - 1) * 60;
    return `<div class="stage"><div><b>🤖 ${name}</b>
      <small>تصنيف تقريبي ${fmt(rating)}</small>
      <small class="muted">خصم تدريبي</small></div>
      <button class="btn small" data-action="arena-bot" data-idx="${i}">تحدَّ</button></div>`;
  }).join('');
  const board = leaderboard.length
    ? leaderboard.map((r, i) => `<div class="board-row ${user && r.display_name === state.displayName ? 'me' : ''}"><span>${i === 0 ? '👑' : fmt(i + 1)}</span><b>${esc(r.display_name)}</b><span>🏆 ${fmt(r.arena_rating)}</span><span>⚔️ ${fmt(r.power)}</span></div>`).join('')
    : '<p class="muted">لا لاعبين في لوحة الصدارة بعد. كن أول من يلعب بحساب!</p>';
  return `<section><h2>🏟️ الأرينا</h2>
    <p>تصنيفك: <b>🏆 ${fmt(state.arenaRating)}</b> • انتصارات: ${fmt(state.arenaWins)}</p>
    <p class="muted">تقاتل فرق دفاع لاعبين حقيقيين نشروا فرقهم، وفريقك يُنشر تلقائياً عند الحفظ.</p>
    <h3>خصوم حقيقيون</h3>
    ${real || '<p class="muted">لا خصوم حقيقيين متاحين الآن (يحتاج لاعباً آخر سجّل دخوله ولعب). جرّب التدريبيين:</p>'}
    <h3>خصوم تدريبيون</h3>${bots}
    <h3>🏆 لوحة الصدارة</h3><div class="board">${board}</div>
    <button class="btn small" data-action="refresh-arena">🔄 تحديث الخصوم والصدارة</button>
  </section>`;
}

// ---------------- More: quests, dex, account ----------------
function moreHtml(): string {
  ensureQuestDay(state);
  const quests = QUESTS.map((q) => {
    const progress = Math.min(q.target, Number(state.quests[q.field]) || 0);
    const claimed = state.quests.claimed.includes(q.id);
    const reward = [q.reward.gold ? `🪙 ${fmt(q.reward.gold)}` : '', q.reward.food ? `🍖 ${fmt(q.reward.food)}` : '', q.reward.crystals ? `💎 ${fmt(q.reward.crystals)}` : ''].filter(Boolean).join(' ');
    return `<div class="stage"><div><b>${claimed ? '✅' : '🎯'} ${q.name}</b>
      <small>${fmt(progress)}/${fmt(q.target)} • جائزة ${reward}</small></div>
      <button class="btn small primary" data-action="claim" data-id="${q.id}" ${claimed || progress < q.target ? 'disabled' : ''}>${claimed ? 'استُلمت' : 'استلم'}</button></div>`;
  }).join('');
  const dex = SPECIES.map((s) => {
    const found = state.discovered.includes(s.id);
    return `<div class="dex-card ${found ? '' : 'locked'}">${dragonSvg(s.id, found ? 10 : 1, !found)}
      <b>${found ? s.name : '؟؟؟'}</b><small>${ELEMENTS[s.element].icon} ${ELEMENTS[s.element].name} • ${RARITY_AR[s.rarity]}</small>
      <small class="muted">${found ? esc(s.desc) : 'لم يُكتشف بعد — زاوج وجرّب!'}</small></div>`;
  }).join('');
  const account = user
    ? `<p>مسجل دخولك كـ <b>${esc(user.email ?? state.displayName)}</b></p>
       <p class="muted">تقدمك محفوظ في حسابك على Supabase ويُزامَن تلقائياً. العب من أي جهاز بنفس الحساب.</p>
       <label>اسم العرض <input id="display-name" value="${esc(state.displayName)}" maxlength="24"></label>
       <button class="btn small" data-action="rename">حفظ الاسم</button>
       <button class="btn small danger" data-action="signout">تسجيل الخروج</button>`
    : `<p>أنت في وضع ضيف: التقدم محلي على هذا الجهاز فقط.</p>
       <button class="btn primary" data-action="show-auth">🔐 سجّل دخولك لحفظ تقدمك أون لاين</button>`;
  return `<section><h2>🎯 مهام اليوم</h2>${quests}
    <h2>📖 موسوعة التنانين (${fmt(state.discovered.length)}/${fmt(SPECIES.length)})</h2>
    <div class="grid2">${dex}</div>
    <h2>👤 الحساب</h2><div class="card">${account}</div>
    <p class="muted center">DRAKO — دراكو • نسخة أولى • صُنعت بحب للتنانين 🐉</p>
  </section>`;
}

// ---------------- Battle ----------------
function fighterHtml(f: Fighter): string {
  const pct = Math.max(0, (f.hp / f.maxHp) * 100);
  return `<div class="fighter ${f.hp <= 0 ? 'ko' : ''}">
    ${dragonSvg(f.speciesId, 10)}
    <b>${esc(f.name)}</b>
    <div class="hpbar"><div style="width:${pct}%;background:${pct > 50 ? '#5fd35f' : pct > 25 ? '#ffd23f' : '#ff5252'}"></div></div>
    <small>❤️ ${fmt(f.hp)}/${fmt(f.maxHp)}</small>
    <div class="energybar"><div style="width:${f.energy}%"></div></div>
    <small>${f.energy >= 100 ? '✨ القدرة جاهزة!' : `طاقة ${fmt(f.energy)}%`}${f.defending ? ' 🛡️' : ''}</small>
  </div>`;
}

function battleHtml(): string {
  if (!battle) return '';
  const active = battle.player.find((f) => f.hp > 0);
  const controls = battle.over
    ? `<div class="battle-result">${battle.won ? '🏆 انتصرت!' : '💔 خسرت المعركة'}
        <p>${battle.log[battle.log.length - 1] ?? ''}</p>
        <button class="btn primary big" data-action="battle-close">متابعة</button></div>`
    : active
      ? `<div class="battle-controls">
          <p>دور <b>${esc(active.name)}</b> — اختر حركتك:</p>
          <button class="btn primary" data-action="battle-act" data-act="attack">⚔️ هجوم</button>
          <button class="btn" data-action="battle-act" data-act="special" ${active.energy >= 100 ? '' : 'disabled'}>✨ ${speciesById(active.speciesId).ability}</button>
          <button class="btn" data-action="battle-act" data-act="defend">🛡️ دفاع</button>
        </div>`
      : '';
  return `<div class="battle-overlay"><div class="battle-box">
    <h2>${esc(battle.title)}</h2>
    <div class="battle-side enemy">${battle.enemy.map(fighterHtml).join('')}</div>
    <div class="vs">⚔️ VS ⚔️</div>
    <div class="battle-side player">${battle.player.map(fighterHtml).join('')}</div>
    <div class="battle-log">${battle.log.slice(-6).map((l) => `<p>${esc(l)}</p>`).join('')}</div>
    ${controls}
  </div></div>`;
}

function startBattle(title: string, enemies: OwnedDragon[], onWin: () => string, ratingDelta?: number) {
  const team = state.team.map((u) => state.dragons.find((d) => d.uid === u)).filter((d): d is OwnedDragon => Boolean(d));
  if (!team.length) { showToast('اختر تنيناً واحداً على الأقل لفريقك من تبويب تنانيني'); return; }
  battle = {
    title,
    player: team.map((d) => makeFighter(d, 'player')),
    enemy: enemies.map((d) => makeFighter(d, 'enemy')),
    log: [`بدأت المعركة! فريقك ضد ${enemies.map((e) => e.name).join('، ')}`],
    turn: 0, over: false, won: false, onWin, ratingDelta,
  };
  render();
}

function battleAct(action: BattleAction) {
  if (!battle || battle.over) return;
  const active = battle.player.find((f) => f.hp > 0);
  if (!active) return;
  const targets = battle.enemy.filter((f) => f.hp > 0);
  if (!targets.length) return;
  // Target: weakest enemy, but prefer elemental advantage
  const target = targets.reduce((best, t) => {
    const score = (x: Fighter) => elementMultiplier(active.element, x.element) * 100 - (x.hp / x.maxHp) * 40;
    return score(t) > score(best) ? t : best;
  });
  battle.log.push(...performAction(active, target, action, Math.random()).map((e) => e.text));
  // Enemy response: fastest living enemy acts
  const enemyAlive = battle.enemy.filter((f) => f.hp > 0);
  const playerAlive = battle.player.filter((f) => f.hp > 0);
  if (enemyAlive.length && playerAlive.length) {
    const foe = enemyAlive.reduce((a, b) => (a.spd > b.spd ? a : b));
    const choice = enemyChooseAction(foe, battle.player, Math.random());
    battle.log.push(...performAction(foe, choice.target, choice.action, Math.random()).map((e) => e.text));
  }
  battle.turn += 1;
  const won = battle.enemy.every((f) => f.hp <= 0);
  const lost = battle.player.every((f) => f.hp <= 0);
  if (won || lost) {
    battle.over = true;
    battle.won = won;
    if (won) {
      ensureQuestDay(state);
      state.quests.wins += 1;
      const rewardText = battle.onWin();
      battle.log.push(rewardText);
    } else if (battle.ratingDelta) {
      state.arenaRating = Math.max(100, state.arenaRating - Math.round(battle.ratingDelta / 2));
      battle.log.push(`خسرت ${fmt(Math.round(battle.ratingDelta / 2))} نقطة تصنيف. ربِّ تنانينك وارجع أقوى!`);
    } else {
      battle.log.push('أطعم تنانينك وطوّرها ثم حاول مجدداً!');
    }
    scheduleCloudSave();
  }
  render();
}

// ---------------- Auth screen ----------------
let authMode: 'signin' | 'signup' = 'signin';
let authError = '';
let authNotice = '';

function authHtml(): string {
  return `<div class="auth-wrap">
    <div class="auth-hero">${dragonSvg('pyro', 20)}<h1>DRAKO</h1><p>دراكو — روّض التنانين، ابنِ جزيرتك، ونافس لاعبين حقيقيين</p></div>
    <div class="card auth-card">
      <button class="btn google big" data-action="google">
        <svg viewBox="0 0 48 48" width="20" height="20"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
        تسجيل الدخول بـ Google
      </button>
      <div class="divider">أو بالبريد الإلكتروني</div>
      ${authMode === 'signup' ? '<label>اسم المروّض<input id="auth-name" placeholder="مثال: MJNON" maxlength="24"></label>' : ''}
      <label>البريد الإلكتروني<input id="auth-email" type="email" dir="ltr" placeholder="you@example.com" autocomplete="email"></label>
      <label>كلمة المرور<input id="auth-password" type="password" dir="ltr" placeholder="••••••••" autocomplete="${authMode === 'signup' ? 'new-password' : 'current-password'}"></label>
      ${authError ? `<p class="error">${esc(authError)}</p>` : ''}
      ${authNotice ? `<p class="notice">${esc(authNotice)}</p>` : ''}
      <button class="btn primary big" data-action="auth-submit">${authMode === 'signup' ? 'إنشاء حساب واللعب' : 'تسجيل الدخول واللعب'}</button>
      <div class="auth-links">
        <button class="link" data-action="auth-toggle">${authMode === 'signup' ? 'عندي حساب، سجّل دخولي' : 'جديد؟ أنشئ حساباً'}</button>
        <button class="link" data-action="auth-reset">نسيت كلمة المرور؟</button>
      </div>
      <button class="btn ghost" data-action="guest">العب كضيف على هذا الجهاز فقط</button>
      <small class="muted">بالحساب: تقدمك محفوظ أون لاين وتتنافس مع لاعبين حقيقيين في الأرينا ولوحة الصدارة.</small>
    </div>
  </div>`;
}

async function handleAuthSubmit() {
  const email = (document.getElementById('auth-email') as HTMLInputElement)?.value.trim();
  const password = (document.getElementById('auth-password') as HTMLInputElement)?.value;
  authError = ''; authNotice = '';
  if (!email || !password) { authError = 'ادخل البريد وكلمة المرور'; render(); return; }
  if (authMode === 'signup') {
    const name = (document.getElementById('auth-name') as HTMLInputElement)?.value.trim() || email.split('@')[0];
    const { data, error } = await signUpEmail(email, password, name);
    if (error) { authError = translateAuthError(error.message); render(); return; }
    if (data.session && data.user) {
      await onSignedIn(data.user, name);
    } else {
      authNotice = 'أرسلنا رابط تأكيد إلى بريدك. افتحه ثم ارجع وسجّل دخولك، وتقدمك الحالي سيُربط بحسابك.';
      authMode = 'signin';
      render();
    }
  } else {
    const { data, error } = await signInEmail(email, password);
    if (error) { authError = translateAuthError(error.message); render(); return; }
    if (data.user) await onSignedIn(data.user);
  }
}

function translateAuthError(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'البريد أو كلمة المرور غير صحيحة، أو لم تؤكد بريدك بعد.';
  if (/already registered/i.test(msg)) return 'هذا البريد مسجل من قبل. سجّل دخولك بدلاً من ذلك.';
  if (/password/i.test(msg) && /least|short|weak/i.test(msg)) return 'كلمة المرور قصيرة. اختر 6 أحرف على الأقل.';
  if (/email.*confirm|not confirmed/i.test(msg)) return 'أكّد بريدك من الرابط الذي أرسلناه أولاً.';
  if (/provider.*not enabled|unsupported provider/i.test(msg)) return 'تسجيل Google لم يُفعّل بعد من إدارة المشروع. استخدم البريد الإلكتروني الآن.';
  return msg;
}

async function onSignedIn(u: User, preferredName?: string) {
  user = u;
  guestMode = false;
  localStorage.removeItem('drako-guest');
  syncStatus = 'syncing';
  const cloud = await loadCloudState(u.id);
  if (cloud && (cloud.updatedAt ?? 0) > (state.updatedAt ?? 0)) {
    state = cloud;
    showToast('مرحباً بعودتك! حمّلنا تقدمك من حسابك ☁️');
  } else {
    if (preferredName && (state.displayName === 'مروّض جديد' || state.dragons.length <= 1)) {
      state.displayName = preferredName;
    } else if (u.user_metadata?.full_name && state.displayName === 'مروّض جديد') {
      state.displayName = String(u.user_metadata.full_name);
    }
    const ok = await saveCloudState(u.id, state);
    syncStatus = ok ? 'synced' : 'offline';
    showToast(ok ? 'تم تسجيل الدخول وحفظ تقدمك في حسابك ☁️' : 'تم الدخول، لكن الحفظ السحابي تعذر مؤقتاً');
  }
  persistLocal();
  void refreshOnline();
  render();
}

async function refreshOnline() {
  leaderboard = await fetchLeaderboard();
  arenaOpponents = await fetchArenaOpponents(user?.id ?? null, state.arenaRating);
  if (tab === 'arena') render();
}

// ---------------- Actions ----------------
function addDragon(speciesId: string): OwnedDragon {
  const s = speciesById(speciesId);
  const d: OwnedDragon = { uid: uid(), speciesId, name: s.name, level: 1, stars: 1, xp: 0 };
  state.dragons.push(d);
  if (!state.discovered.includes(speciesId)) state.discovered.push(speciesId);
  if (state.team.length < 3) state.team.push(d.uid);
  return d;
}

const actions: Record<string, (el: HTMLElement) => void | Promise<void>> = {
  'collect': () => {
    const got = collectProduction(state);
    ensureQuestDay(state);
    state.quests.collected += 1;
    showToast(got.gold || got.food ? `جمعت 🪙 ${fmt(got.gold)} و🍖 ${fmt(got.food)}` : 'لا إنتاج متراكم بعد، ارجع بعد قليل');
    scheduleCloudSave();
  },
  'habitat': (el) => {
    const element = el.dataset.el!;
    const lvl = state.habitats[element] ?? 0;
    const cost = lvl === 0 ? 300 : lvl * 350;
    if (state.gold < cost) return;
    state.gold -= cost;
    state.habitats[element] = lvl + 1;
    gainPlayerXp(state, 20);
    showToast(`${lvl ? 'رقّيت' : 'بنيت'} موئل ${ELEMENTS[element as keyof typeof ELEMENTS].name} إلى مستوى ${fmt(lvl + 1)}`);
    scheduleCloudSave(); render();
  },
  'buy-egg': (el) => {
    const s = speciesById(el.dataset.id!);
    if (state.gold < s.eggPrice) return;
    state.gold -= s.eggPrice;
    state.eggs.push({ uid: uid(), speciesId: s.id, readyAt: Date.now() + s.hatchSeconds * 1000 });
    showToast(`اشتريت بيضة ${s.name}، في الحاضنة الآن 🥚`);
    scheduleCloudSave(); render();
  },
  'hatch': (el) => {
    const idx = state.eggs.findIndex((e) => e.uid === el.dataset.uid);
    if (idx < 0) return;
    const egg = state.eggs[idx];
    if (egg.readyAt > Date.now()) return;
    state.eggs.splice(idx, 1);
    const d = addDragon(egg.speciesId);
    ensureQuestDay(state);
    state.quests.hatched += 1;
    gainPlayerXp(state, 25);
    showToast(`🎉 فقس ${d.name}! ${RARITY_AR[speciesById(d.speciesId).rarity]} من عنصر ${ELEMENTS[speciesById(d.speciesId).element].name}`);
    scheduleCloudSave(); render();
  },
  'speed-hatch': (el) => {
    const egg = state.eggs.find((e) => e.uid === el.dataset.uid);
    if (!egg) return;
    const cost = Math.max(1, Math.ceil(Math.max(0, egg.readyAt - Date.now()) / 15000));
    if (state.crystals < cost) { showToast('بلوراتك لا تكفي'); return; }
    state.crystals -= cost;
    egg.readyAt = Date.now();
    scheduleCloudSave(); render();
  },
  'feed': (el) => {
    const d = state.dragons.find((x) => x.uid === el.dataset.uid);
    if (!d) return;
    const cost = feedCost(d);
    if (state.food < cost) return;
    state.food -= cost;
    d.xp += 35;
    ensureQuestDay(state);
    state.quests.fed += 1;
    let msg = `أطعمت ${d.name} 🍖`;
    while (d.xp >= xpForLevel(d.level)) {
      d.xp -= xpForLevel(d.level);
      d.level += 1;
      msg = `🎉 ${d.name} وصل مستوى ${fmt(d.level)} (${growthStage(d.level)})!`;
      gainPlayerXp(state, 10);
    }
    showToast(msg);
    scheduleCloudSave(); render();
  },
  'team': (el) => {
    const id = el.dataset.uid!;
    if (state.team.includes(id)) {
      if (state.team.length <= 1) { showToast('فريقك يحتاج تنيناً واحداً على الأقل'); return; }
      state.team = state.team.filter((u) => u !== id);
    } else if (state.team.length >= 3) {
      showToast('الفريق ممتلئ (3 تنانين). أزل واحداً أولاً');
      return;
    } else state.team.push(id);
    scheduleCloudSave(); render();
  },
  'breed-pick': (el) => {
    const id = el.dataset.uid!;
    breedPick = breedPick.includes(id) ? breedPick.filter((u) => u !== id) : [...breedPick.slice(-1), id];
    render();
  },
  'breed-clear': () => { breedPick = []; render(); },
  'breed': () => {
    if (breedPick.length !== 2 || state.gold < 100) return;
    const [a, b] = breedPick.map((u) => state.dragons.find((d) => d.uid === u)!);
    state.gold -= 100;
    const childSpecies = breedResult(a.speciesId, b.speciesId, Math.random());
    const s = speciesById(childSpecies);
    state.eggs.push({ uid: uid(), speciesId: childSpecies, readyAt: Date.now() + s.hatchSeconds * 1000 });
    ensureQuestDay(state);
    state.quests.bred += 1;
    breedPick = [];
    const isHybrid = childSpecies !== a.speciesId && childSpecies !== b.speciesId;
    showToast(isHybrid ? `💞 هجين جديد! بيضة ${s.name} (${RARITY_AR[s.rarity]}) في الحاضنة` : `💞 بيضة ${s.name} في الحاضنة`);
    scheduleCloudSave(); render();
  },
  'starup': (el) => {
    const d = state.dragons.find((x) => x.uid === el.dataset.uid);
    if (!d || d.stars >= 5) return;
    const cost = starUpCost(d);
    if (d.level < cost.minLevel || state.crystals < cost.crystals) return;
    state.crystals -= cost.crystals;
    d.stars += 1;
    showToast(`⭐ ${d.name} صار ${fmt(d.stars)} نجوم! قوته قفزت`);
    scheduleCloudSave(); render();
  },
  'campaign': (el) => {
    const st = CAMPAIGN.find((c) => c.stage === Number(el.dataset.stage))!;
    startBattle(`🗺️ ${st.name}`, st.enemies.map((e) => enemyDragon(e.speciesId, e.level, e.stars)), () => {
      const first = state.campaignCleared < st.stage;
      if (first) state.campaignCleared = st.stage;
      const r = first ? st.reward : { gold: Math.round(st.reward.gold / 3), food: Math.round(st.reward.food / 3), crystals: 1 };
      state.gold += r.gold; state.food += r.food; state.crystals += r.crystals;
      gainPlayerXp(state, 30 + st.stage * 5);
      return `🎁 كسبت 🪙 ${fmt(r.gold)} 🍖 ${fmt(r.food)} 💎 ${fmt(r.crystals)}`;
    });
  },
  'arena-bot': (el) => {
    const i = Number(el.dataset.idx);
    const name = ARENA_NAMES[(Math.floor(Date.now() / 86400000) + i * 3) % ARENA_NAMES.length];
    startBattle(`🏟️ ضد ${name}`, arenaOpponentTeam(state.arenaRating + (i - 1) * 60, Date.now() / 100000 + i), () => {
      state.arenaRating += 18;
      state.arenaWins += 1;
      state.crystals += 4;
      state.gold += 150;
      gainPlayerXp(state, 25);
      return `🏆 +18 تصنيف، 💎 4، 🪙 150`;
    }, 18);
  },
  'arena-real': (el) => {
    const opp = arenaOpponents[Number(el.dataset.idx)];
    if (!opp) return;
    const delta = Math.max(10, Math.min(35, 20 + Math.round((opp.arena_rating - state.arenaRating) / 25)));
    startBattle(`🏟️ ضد ${opp.display_name}`, opp.team.map((t) => ({ ...t, uid: uid() })), () => {
      state.arenaRating += delta;
      state.arenaWins += 1;
      state.crystals += 6;
      state.gold += 220;
      gainPlayerXp(state, 35);
      return `🏆 هزمت ${opp.display_name}! +${fmt(delta)} تصنيف، 💎 6، 🪙 220`;
    }, delta);
  },
  'refresh-arena': async () => { await refreshOnline(); showToast('حدّثنا الخصوم ولوحة الصدارة 🔄'); },
  'battle-act': (el) => battleAct(el.dataset.act as BattleAction),
  'battle-close': () => { battle = null; void refreshOnline(); render(); },
  'claim': (el) => {
    const q = QUESTS.find((x) => x.id === el.dataset.id)!;
    ensureQuestDay(state);
    if (state.quests.claimed.includes(q.id) || Number(state.quests[q.field]) < q.target) return;
    state.quests.claimed.push(q.id);
    state.gold += q.reward.gold ?? 0;
    state.food += q.reward.food ?? 0;
    state.crystals += q.reward.crystals ?? 0;
    showToast('🎁 استلمت جائزة المهمة!');
    scheduleCloudSave(); render();
  },
  'rename': () => {
    const input = document.getElementById('display-name') as HTMLInputElement;
    const name = input.value.trim();
    if (name) { state.displayName = name; showToast('حفظنا اسمك'); scheduleCloudSave(); render(); }
  },
  'signout': async () => {
    await signOut();
    user = null;
    guestMode = false;
    localStorage.removeItem('drako-guest');
    showToast('سجلت خروجك. تقدمك محفوظ في حسابك');
    render();
  },
  'show-auth': () => { guestMode = false; localStorage.removeItem('drako-guest'); render(); },
  'guest': () => { guestMode = true; localStorage.setItem('drako-guest', '1'); render(); },
  'auth-toggle': () => { authMode = authMode === 'signin' ? 'signup' : 'signin'; authError = ''; render(); },
  'auth-submit': () => handleAuthSubmit(),
  'auth-reset': async () => {
    const email = (document.getElementById('auth-email') as HTMLInputElement)?.value.trim();
    if (!email) { authError = 'اكتب بريدك أولاً ثم اضغط نسيت كلمة المرور'; render(); return; }
    const { error } = await resetPassword(email);
    authNotice = error ? '' : 'أرسلنا رابط استعادة كلمة المرور إلى بريدك.';
    authError = error ? translateAuthError(error.message) : '';
    render();
  },
  'google': async () => {
    const { error } = await signInGoogle();
    if (error) { authError = translateAuthError(error.message); render(); }
  },
};

function render() {
  ensureQuestDay(state);
  if (!authChecked) {
    app.innerHTML = `<div class="loading">${dragonSvg('ember', 5)}<p>جارٍ تجهيز جزيرتك…</p></div>`;
    return;
  }
  if (!user && !guestMode) {
    app.innerHTML = `${toast ? `<div class="toast">${esc(toast)}</div>` : ''}${authHtml()}`;
    return;
  }
  const body = tab === 'island' ? islandHtml() : tab === 'dragons' ? dragonsHtml()
    : tab === 'campaign' ? campaignHtml() : tab === 'arena' ? arenaHtml() : moreHtml();
  const nav: [typeof tab, string][] = [
    ['island', '🏝️ الجزيرة'], ['dragons', '🐲 تنانيني'], ['campaign', '🗺️ الحملة'], ['arena', '🏟️ الأرينا'], ['more', '🎯 المزيد'],
  ];
  app.innerHTML = `${headerHtml()}
    ${toast ? `<div class="toast">${esc(toast)}</div>` : ''}
    <main>${body}</main>
    <nav class="bottom-nav">${nav.map(([id, label]) => `<button class="${tab === id ? 'active' : ''}" data-tab="${id}">${label}</button>`).join('')}</nav>
    ${battleHtml()}`;
}

app.addEventListener('click', (ev) => {
  const target = ev.target as HTMLElement;
  const tabBtn = target.closest<HTMLElement>('[data-tab]');
  if (tabBtn) {
    tab = tabBtn.dataset.tab as typeof tab;
    if (tab === 'arena') void refreshOnline();
    render();
    window.scrollTo({ top: 0 });
    return;
  }
  const btn = target.closest<HTMLElement>('[data-action]');
  if (btn && !btn.hasAttribute('disabled')) void actions[btn.dataset.action!]?.(btn);
});

app.addEventListener('keydown', (ev) => {
  if ((ev.target as HTMLElement).id === 'auth-password' && ev.key === 'Enter') void handleAuthSubmit();
});

// Tick egg timers + production display once per second when visible
window.setInterval(() => {
  if (document.visibilityState === 'visible' && tab === 'island' && !battle && (user || guestMode)) render();
}, 5000);

async function init() {
  render();
  const { data } = await supabase.auth.getSession();
  authChecked = true;
  if (data.session?.user) {
    await onSignedIn(data.session.user);
  } else {
    void refreshOnline();
    render();
  }
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' && session?.user && session.user.id !== user?.id) {
      void onSignedIn(session.user);
    }
    if (event === 'SIGNED_OUT') { user = null; render(); }
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  }
}

void init();
