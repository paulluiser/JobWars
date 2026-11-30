import type { Aug, Card, CardTheme, GachaFormat, Rarity } from './cards';

const all = undefined;
const duel: readonly GachaFormat[] = ['duel', 'manual-duel'];
const tag: readonly GachaFormat[] = ['tag'];
const royale: readonly GachaFormat[] = ['royale', 'manual-royale'];
const manual: readonly GachaFormat[] = ['manual-duel', 'manual-royale'];
const auto: readonly GachaFormat[] = ['duel', 'tag', 'royale'];

function shift(formats: readonly GachaFormat[] | undefined, rarity: Rarity, theme: CardTheme, id: string, name: string, glyph: string, simple: string, detailed: string, aug: Partial<Aug>): Card {
  return { formats, rarity, theme, id, name, glyph, simple, detailed, aug };
}

export const EXPANSION_CARDS: Card[] = [
  shift(all, 'common', 'power', 'union-badge', 'Union Badge', '📛', 'Better protection and a little more punch.', '+9% ATK, +8% DEF.', { atk: .09, def: .08 }),
  shift(all, 'common', 'support', 'canteen-token', 'Canteen Token', '🥣', 'A bigger lunch and steady recovery.', '+8% max HP and regenerate 0.14% max HP/s.', { hpMul: 1.08, regen: .0014 }),
  shift(all, 'common', 'guard', 'rubber-mats', 'Rubber Mats', '🧰', 'Keep your footing and shake off slows.', '+16% weight, crowd control duration −12%.', { weightMul: 1.16, ccMul: .88 }),
  shift(all, 'common', 'tempo', 'minute-hand', 'Minute Hand', '🕰️', 'Recover sooner between attacks and skills.', '+7% attack speed, active cooldown −7%.', { atkSpeed: .07, cdMul: .93 }),
  shift(all, 'common', 'power', 'angle-gauge', 'Angle Gauge', '📐', 'A bit more range and fewer misses.', '+7% reach, +7 percentage points accuracy.', { range: .07, acc: .07 }),
  shift(all, 'common', 'mobility', 'flex-alley', 'Flex Alley', '🚧', 'Faster feet and tighter dodges.', '+8% move speed, +3 percentage points evasion.', { speed: .08, eva: .03 }),
  shift(all, 'common', 'guard', 'welding-screen', 'Welding Screen', '🧯', 'Resist lingering damage and start shielded.', 'Damage over time taken −24%, shield equal to 6% max HP when picked.', { dotTakenMul: .76, startShield: .06 }),
  shift(all, 'common', 'tempo', 'punch-card', 'Punch Card', '🎫', 'Build rage faster and land cleaner shots.', 'Rage fills 14% faster, +6 percentage points accuracy.', { rageMul: 1.14, acc: .06 }),
  shift(all, 'common', 'guard', 'riveted-bracer', 'Riveted Bracer', '🧲', 'Block more and recover guard faster.', '+7 percentage points block chance, +35% guard regeneration.', { block: .07, guardRegenMul: 1.35 }),

  shift(all, 'rare', 'tempo', 'shift-change', 'Shift Change', '🔁', 'Casting speeds you up and gives a little healing.', 'Active skill grants Haste for 2.5s and heals 2% max HP.', { hasteOnCast: 2.5, healOnCast: .02 }),
  shift(all, 'rare', 'guard', 'return-receipt', 'Return Receipt', '🧾', 'Return a little damage from both kinds of attack.', 'Reflect 9% of basic and 15% of skill damage taken.', { thorns: .09, reflectSkill: .15 }),
  shift(all, 'rare', 'power', 'resin-grip', 'Resin Grip', '🎳', 'Attack faster and sometimes leave poison.', '+9% attack speed, 17% chance to poison on a basic hit.', { atkSpeed: .09, poisonChance: .17 }),
  shift(all, 'rare', 'power', 'redline-report', 'Redline Report', '📕', 'Crits burn and deal more damage.', 'Crit damage multiplier +20 percentage points, crits apply Burn for 1.4s.', { critDmg: .20, burnOnCrit: 1.4 }),
  shift(all, 'rare', 'support', 'recovery-plan', 'Recovery Plan', '🩺', 'Bounce back once when your health is low.', '+8% max HP, once below 25% HP heal 11% max HP.', { hpMul: 1.08, secondWind: .11 }),
  shift(all, 'rare', 'power', 'quota-closer', 'Quota Closer', '📋', 'Reach farther and finish weakened opponents.', '+8% reach, +16% damage against targets below 30% HP.', { range: .08, executioner: .16 }),
  shift(all, 'rare', 'guard', 'incident-form', 'Incident Form', '📎', 'Crowd control fades and hits add to your damage.', 'Crowd control duration −23%. Taking a hit adds 2.5% ATK, up to the 40% Grudge limit.', { ccMul: .77, grudge: .025 }),
  shift(all, 'rare', 'support', 'benefit-renewal', 'Benefit Renewal', '🗓️', 'Crits heal more and your regular hits heal a little.', 'Lifesteal 5%; each critical hit heals 1.6% max HP.', { lifesteal: .05, healOnCrit: .016 }),

  shift(all, 'epic', 'power', 'opening-bell', 'Opening Bell', '🔔', 'Fight fast at high health with a longer opening reach.', 'Above 70% HP gain 19% attack and movement speed. +10% reach.', { flow: .19, range: .1 }),
  shift(all, 'epic', 'guard', 'load-distributor', 'Load Distributor', '⚖️', 'Timed shields plus faster guard recovery.', 'Every 18s gain a shield of 10% max HP for 8s. +45% guard regeneration.', { aegis: .10, guardRegenMul: 1.45 }),
  shift(all, 'epic', 'tempo', 'standing-orders', 'Standing Orders', '📌', 'Actives hit harder and specials keep some rage.', 'Skill damage +17%; retain 25% of rage after a special.', { skillDmg: .17, encore: .25 }),
  shift(all, 'epic', 'power', 'last-bus', 'Last Bus', '🚌', 'Low health unlocks extra damage and you move faster.', 'Below half HP gain 24% ATK, +12% move speed at all health levels.', { lowHpAtk: .24, speed: .12 }),
  shift(all, 'epic', 'tempo', 'junction-box', 'Junction Box', '🔌', 'Periodically strikes a rival with lightning and builds rage faster.', 'Every 7s lightning hits the nearest enemy for 65% ATK. Rage fills 18% faster.', { lightningRod: .65, rageMul: 1.18 }),
  shift(all, 'epic', 'guard', 'hold-the-line', 'Hold the Line', '🚩', 'A defensive build that punishes follow-up attacks.', '+10 percentage points block chance. After a block, next basic hit deals +34% damage.', { block: .1, counter: .34 }),
  shift(all, 'epic', 'power', 'high-voltage-signer', 'High-Voltage Signer', '🪫', 'Deal more skill damage at the cost of basic damage and HP.', '+33% skill damage, −7% ATK, −9% max HP.', { skillDmg: .33, atk: -.07, hpMul: .91 }),
  shift(all, 'epic', 'support', 'gold-medical-bag', 'Gold Medical Bag', '🧳', 'Skills restore health and low HP gives you one emergency heal.', 'Heal 2.8% max HP on active skill cast and once, below 25% HP, heal 14%.', { healOnCast: .028, secondWind: .14 }),

  shift(duel, 'common', 'power', 'one-on-one', 'One on One', '🤝', 'A small edge when fighting a single rival.', '+9% ATK and +7 percentage points accuracy.', { atk: .09, acc: .07 }),
  shift(duel, 'common', 'guard', 'ring-inspection', 'Ring Inspection', '🔍', 'Better evasion and more resistance to knockback.', '+3 percentage points evasion, +15% weight, +5% DEF.', { eva: .03, weightMul: 1.15, def: .05 }),
  shift(duel, 'rare', 'power', 'counteroffer', 'Counteroffer', '💬', 'Block an attack, then hit back harder with more reach.', 'After a block or parry, the next basic hit deals 34% extra damage. +9% reach.', { counter: .34, range: .09 }),
  shift(duel, 'rare', 'tempo', 'split-decision', 'Split Decision', '🧮', 'Faster skills and more critical hits.', 'Active cooldown −11%, +6 percentage points crit chance.', { cdMul: .89, crit: .06 }),
  shift(duel, 'epic', 'power', 'closing-argument', 'Closing Argument', '📜', 'End the duel with more damage against wounded rivals.', '+26% damage when the target is below 30% HP, +27 percentage points crit damage.', { executioner: .26, critDmg: .27 }),

  shift(tag, 'common', 'guard', 'shared-locker', 'Shared Locker', '🗄️', 'Both teammates gain a modest defense boost.', '+7% DEF and +4 flat DEF for each teammate.', { def: .07, defFlat: 4 }),
  shift(tag, 'common', 'mobility', 'two-person-lift', 'Two-Person Lift', '🪜', 'Both teammates move slightly faster and resist knockback.', '+6% move speed and +12% weight for each teammate.', { speed: .06, weightMul: 1.12 }),
  shift(tag, 'rare', 'tempo', 'split-shift', 'Split Shift', '🕘', 'Both teammates cast a little more often and move faster after casting.', 'Each teammate gets −9% active cooldown and 2s Haste on active cast.', { cdMul: .91, hasteOnCast: 2 }),
  shift(tag, 'rare', 'support', 'mutual-aid', 'Mutual Aid', '🫱', 'Both teammates get healing from their own critical hits.', 'For each teammate, +4 percentage points crit chance and heal 1.8% max HP per crit.', { crit: .04, healOnCrit: .018 }),
  shift(tag, 'epic', 'guard', 'staggered-shifts', 'Staggered Shifts', '📅', 'Give both teammates modest timed shields and control resistance.', 'Each teammate gains an 8% max HP shield every 18s for 8s. Crowd control duration −20%.', { aegis: .08, ccMul: .8 }),

  shift(royale, 'common', 'guard', 'crowd-pass', 'Crowd Pass', '🎟️', 'Take a shield and build resistance to control.', 'Shield equal to 7% max HP when picked. Crowd control duration −11%.', { startShield: .07, ccMul: .89 }),
  shift(royale, 'common', 'mobility', 'side-exit', 'Side Exit', '🚪', 'Stay mobile when enemies crowd you.', '+8% move speed and +14% weight.', { speed: .08, weightMul: 1.14 }),
  shift(royale, 'rare', 'guard', 'safety-drill', 'Safety Drill', '🦺', 'Reduce status damage and regenerate guard faster.', 'Damage over time taken −36%; +50% guard regeneration.', { dotTakenMul: .64, guardRegenMul: 1.5 }),
  shift(royale, 'rare', 'tempo', 'flash-crowd', 'Flash Crowd', '📸', 'Hits sometimes arc through a crowd and skills fill an offensive role.', '10% chance on a basic hit to zap all enemies for 45% ATK. +9% skill damage.', { chain: .10, skillDmg: .09 }),
  shift(royale, 'epic', 'guard', 'perimeter-crew', 'Perimeter Crew', '🚨', 'Timed shields and better defenses in a crowded fight.', 'Every 18s gain a shield of 9% max HP for 8s. Reflect 19% of skill damage back.', { aegis: .09, reflectSkill: .19 }),

  shift(manual, 'common', 'mobility', 'sure-footed', 'Sure-Footed', '🥾', 'Steer more quickly and keep a bit more swing range.', '+7% move speed, +6% reach.', { speed: .07, range: .06 }),
  shift(manual, 'common', 'tempo', 'quick-handoff', 'Quick Handoff', '🖐️', 'Faster swings and quicker skills for manual follow-ups.', '+8% attack speed, active cooldown −6%.', { atkSpeed: .08, cdMul: .94 }),
  shift(manual, 'rare', 'guard', 'grip-break', 'Grip Break', '🧤', 'Break free sooner and recover some offense.', 'Crowd control duration −28%, +8% ATK.', { ccMul: .72, atk: .08 }),
  shift(manual, 'rare', 'mobility', 'fresh-treads', 'Fresh Treads', '🛞', 'Spending a skill briefly speeds up footwork.', '+6% move speed; active skill grants Haste for 2.6s.', { speed: .06, hasteOnCast: 2.6 }),
  shift(manual, 'epic', 'tempo', 'head-start', 'Head Start', '🏁', 'Build a fast opening while your health stays high.', 'Above 70% HP gain 18% attack and move speed, and rage fills 25% faster at all health levels.', { flow: .18, rageMul: 1.25 }),

  shift(auto, 'common', 'guard', 'soft-bumper', 'Soft Bumper', '🛟', 'Bounces hurt less and defense improves.', '+17% weight and +8% DEF.', { weightMul: 1.17, def: .08 }),
  shift(auto, 'common', 'mobility', 'wide-turn', 'Wide Turn', '↪️', 'Faster wall approaches and a little more reach.', '+7% move speed, +7% reach.', { speed: .07, range: .07 }),
  shift(auto, 'rare', 'mobility', 'pinball-route', 'Pinball Route', '🎱', 'Wall bounces give a short speed burst.', 'Wall bounces grant 0.85s Haste. +8% reach.', { hasteOnBounce: .85, range: .08 }),
  shift(auto, 'rare', 'power', 'follow-through', 'Follow-Through', '🥍', 'A fifth-hit combo with faster attacks.', 'Every fifth landed basic hit deals +60% and staggers. +8% attack speed.', { comboEvery: 5, atkSpeed: .08 }),
  shift(auto, 'epic', 'power', 'bounce-back', 'Bounce Back', '🏓', 'Bounces grant Haste and low health boosts damage.', 'Wall bounce grants 1.1s Haste. Below 50% HP gain 16% ATK.', { hasteOnBounce: 1.1, lowHpAtk: .16 }),
];
