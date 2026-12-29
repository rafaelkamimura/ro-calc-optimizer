import { describe, expect, it } from 'vitest';
import { InfoForClass } from 'src/app/models/info-for-class.model';
import { StarEmperor } from './StarEmperor';

/**
 * The three Wrath skills — Fúria Solar (435), Fúria Lunar (436) and Fúria Estelar (437)
 * — and the size-based alignment that decides which one applies.
 *
 * Oposição Solar, Lunar e Estelar (434) permanently marks the target with a sun, moon or
 * star alignment *according to its Size*:
 *
 *   [Lv 1] Sun l Small l min HP —        [Lv 2] Moon l Medium l min HP 6,000
 *   [Lv 3] Star l Large l min HP 20,000
 *
 * That is why the three never overlap on a monster: at most one applies to any given one.
 * A player can be given any of the alignments, so there the strongest one switched on is
 * used. STR enters only the Star one — Sun and Moon read "based on your LUK, DEX and base level",
 * Star reads "based on STR, LUK, DEX and base level".
 *
 * Everything here is a reading of the client description, not a measurement: the only
 * recordings with a Wrath up are the two party Firmamentos on Betelgeuse, where Estelar
 * cannot be told apart from the other buffs. If a cleaner `.rrf` ever shows up, this is
 * the file it attaches to.
 */

const target = (size: string, hp = 1_000_000, isPlayerTarget = false) => ({ size, data: { hp }, isPlayerTarget });

const info = (opts: { level: number; str: number; dex: number; luk: number; monster: any }): InfoForClass =>
  ({
    model: { level: opts.level },
    status: { totalStr: opts.str, totalDex: opts.dex, totalLuk: opts.luk },
    monster: opts.monster,
  } as any);

/** Builds the class with the given Wrath skills switched on. */
const star = (...active: string[]): StarEmperor => {
  const c = new StarEmperor();
  (c as any).bonuses = {
    activeSkillNames: new Set<string>(active),
    usedSkillMap: new Map<string, number>(active.map((s) => [s, 3])),
    learnedSkillMap: new Map<string, number>(),
    equipAtks: {},
    masteryAtks: {},
  };
  return c;
};

const BASE = { level: 239, str: 132, dex: 129, luk: 128 };
/** (239 + 128 + 129 + 132) / 3 = 209 — with STR. */
const WITH_STR = 209;
/** (239 + 128 + 129) / 3 = 165 — without STR. */
const WITHOUT_STR = 165;

describe('Wrath skills — none active', () => {
  it('gives no bonus at all', () => {
    expect(star().getWrathAtkBonus(info({ ...BASE, monster: target('l') }))).toBe(0);
  });
});

describe('Fúria Estelar — Large targets only, and the only one that adds STR', () => {
  it('adds base level + LUK + DEX + STR against a Large target', () => {
    expect(star('Wrath of').getWrathAtkBonus(info({ ...BASE, monster: target('l') }))).toBe(WITH_STR);
  });

  it('gives nothing against Medium or Small — those are not Star targets', () => {
    const s = star('Wrath of');
    expect(s.getWrathAtkBonus(info({ ...BASE, monster: target('m') }))).toBe(0);
    expect(s.getWrathAtkBonus(info({ ...BASE, monster: target('s') }))).toBe(0);
  });

  it('cannot mark a Large target below 20,000 HP as Star', () => {
    expect(star('Wrath of').getWrathAtkBonus(info({ ...BASE, monster: target('l', 19_999) }))).toBe(0);
    expect(star('Wrath of').getWrathAtkBonus(info({ ...BASE, monster: target('l', 20_000) }))).toBe(WITH_STR);
  });
});

describe('Fúria Lunar — Medium targets only, and without STR', () => {
  it('adds base level + LUK + DEX against a Medium target, no STR', () => {
    expect(star('Wrath of Moon').getWrathAtkBonus(info({ ...BASE, monster: target('m') }))).toBe(WITHOUT_STR);
  });

  it('gives nothing against Large or Small', () => {
    const s = star('Wrath of Moon');
    expect(s.getWrathAtkBonus(info({ ...BASE, monster: target('l') }))).toBe(0);
    expect(s.getWrathAtkBonus(info({ ...BASE, monster: target('s') }))).toBe(0);
  });

  it('cannot mark a Medium target below 6,000 HP as Moon', () => {
    expect(star('Wrath of Moon').getWrathAtkBonus(info({ ...BASE, monster: target('m', 5_999) }))).toBe(0);
    expect(star('Wrath of Moon').getWrathAtkBonus(info({ ...BASE, monster: target('m', 6_000) }))).toBe(WITHOUT_STR);
  });
});

describe('Fúria Solar — Small targets only, without STR and with no minimum HP', () => {
  it('adds base level + LUK + DEX against a Small target, no STR', () => {
    expect(star('Wrath of Sun').getWrathAtkBonus(info({ ...BASE, monster: target('s', 1) }))).toBe(WITHOUT_STR);
  });

  it('gives nothing against Medium or Large', () => {
    const s = star('Wrath of Sun');
    expect(s.getWrathAtkBonus(info({ ...BASE, monster: target('m') }))).toBe(0);
    expect(s.getWrathAtkBonus(info({ ...BASE, monster: target('l') }))).toBe(0);
  });
});

describe('Wrath skills — all three active at once', () => {
  // Having all three on is the normal state for anyone with Oposição at Lv3: the target
  // is what selects between them.
  const all = () => star('Wrath of Sun', 'Wrath of Moon', 'Wrath of');

  it.each([
    { label: 'Small', size: 's', expected: WITHOUT_STR },
    { label: 'Medium', size: 'm', expected: WITHOUT_STR },
    { label: 'Large', size: 'l', expected: WITH_STR },
  ])('$label target → $expected', ({ size, expected }) => {
    expect(all().getWrathAtkBonus(info({ ...BASE, monster: target(size) }))).toBe(expected);
  });

  it('never stack with each other — a target has exactly one alignment', () => {
    const large = all().getWrathAtkBonus(info({ ...BASE, monster: target('l') }));
    expect(large).toBe(WITH_STR);
    expect(large).toBeLessThan(WITH_STR + WITHOUT_STR);
  });
});

describe('Wrath skills — player target', () => {
  // Other characters can be aligned "with no size or HP restriction". A PVP target comes
  // in as id -1 and Medium size (Calculator.setPlayerTarget).
  const player = target('m', 300_000, true);

  it('accepts any alignment, including the Star one', () => {
    expect(star('Wrath of').getWrathAtkBonus(info({ ...BASE, monster: player }))).toBe(WITH_STR);
    expect(star('Wrath of Sun').getWrathAtkBonus(info({ ...BASE, monster: player }))).toBe(WITHOUT_STR);
  });

  // The Mestre picks the alignment by the level of Oposição, so no gate chooses between the
  // Fúrias here. The first of the list used to win, which with all three on was Solar.
  it.each([
    [['Wrath of Sun', 'Wrath of Moon', 'Wrath of'], WITH_STR],
    [['Wrath of', 'Wrath of Moon', 'Wrath of Sun'], WITH_STR],
    [['Wrath of Sun', 'Wrath of'], WITH_STR],
    [['Wrath of Moon', 'Wrath of'], WITH_STR],
    [['Wrath of Sun', 'Wrath of Moon'], WITHOUT_STR],
  ])('uses the strongest of %j', (active, expected) => {
    expect(star(...active).getWrathAtkBonus(info({ ...BASE, monster: player }))).toBe(expected);
  });
});

/**
 * The 21/12/2022 kRO rebalance caps the three Wraths at (skill level × 25)% — 75% at Lv3
 * — where LATAM's own client still prints no ceiling. Sources: the announcement (14.2,
 * https://www.divine-pride.net/forum/index.php?/topic/3723-kro-jobs-improvement-project/page/14/#comment-12421)
 * and a separate translation of the Korean maintenance notice
 * (https://ronews.ginyuki.com/2022/12/20/post_5622.html, item 14).
 */
describe('Wrath skills — the ceiling the December 2022 rebalance adds', () => {
  const at = (version: string | undefined, opts: Partial<typeof BASE>, size: string) => {
    const i = info({ ...BASE, ...opts, monster: target(size) });
    (i.model as any).skillFormulaVersion = version;
    return star('Wrath of Sun', 'Wrath of Moon', 'Wrath of').getWrathAtkBonus(i);
  };

  it.each(['s', 'm', 'l'])('stops at 75% against a %s target', (size) => {
    expect(at('rebalance-2026-02', {}, size)).toBe(75);
  });

  // No source separates players from monsters, so the ceiling holds for both.
  it('stops at 75% against a player too', () => {
    const i = info({ ...BASE, monster: target('m', 300_000, true) });
    (i.model as any).skillFormulaVersion = 'rebalance-2026-02';
    expect(star('Wrath of').getWrathAtkBonus(i)).toBe(75);
  });

  // The toggles only offer Lv3, and the ÷3 is that level's own divisor; this pins just the
  // ceiling, which every source gives per level.
  it.each([[1, 25], [2, 50], [3, 75]])('at Lv%i the ceiling is %i%', (level, ceiling) => {
    const c = star('Wrath of');
    (c as any).bonuses.usedSkillMap.set('Wrath of', level);
    const i = info({ ...BASE, monster: target('l') });
    (i.model as any).skillFormulaVersion = 'rebalance-2026-02';
    expect(c.getWrathAtkBonus(i)).toBe(ceiling);
  });

  it('leaves a bonus that never reaches the ceiling alone', () => {
    // (99 + 30 + 30) / 3 = 53, and Estelar adds FOR 30 for 63.
    const low = { level: 99, str: 30, dex: 30, luk: 30 };
    expect(at('rebalance-2026-02', low, 'm')).toBe(53);
    expect(at('rebalance-2026-02', low, 'l')).toBe(63);
  });

  it.each(['current', 'pre-rebalance', undefined])('does not reach the %s formulas', (version) => {
    expect(at(version, {}, 'm')).toBe(WITHOUT_STR);
    expect(at(version, {}, 'l')).toBe(WITH_STR);
  });
});
