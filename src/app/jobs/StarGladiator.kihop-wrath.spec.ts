import { describe, expect, it } from 'vitest';
import { Calculator } from 'src/app/core/calculator';
import { CalculatorController } from 'src/app/core/calculator-controller';
import { PlayerTargetProfile } from 'src/app/core/pvp';
import { INERT_MONSTER } from 'src/app/core/__tests__/make-calculator';
import { SkillFormulaVersion } from 'src/app/skills/skill-formula-version';
import { createMainModel, floor } from 'src/app/utils';
import { StarGladiator } from './StarGladiator';

/**
 * Kihop (424) and the three Fúrias (435, 436, 437) on the Mestre Taekwon, through the whole
 * damage chain.
 *
 * All four are offered on this class, and until 29/12/2026 none of them moved its damage:
 * the arithmetic lived in the Mestre Estelar, one class further down. The per-level columns,
 * the size gate and the ceiling are pinned in StarEmperor.wrath.spec.ts and
 * StarEmperor.final-atk-calc.spec.ts, which run the same inherited code; this file holds
 * that the Mestre Taekwon's own attacks and basic hits go through it.
 *
 * The target has no DEF and Calor Solar is a flat 100% of ATQ, so the figure the engine
 * prints is the ATQ itself, and the skill and basic-attack figures can be held to the
 * whole formula.
 */
const LEVEL = 99;
/** Base stats plus nothing else: no gear, no buffs. */
const STATS = { str: 90, dex: 60, luk: 30 };

type Learned = { kihop?: number; wraths?: string[]; version?: SkillFormulaVersion; size?: 's' | 'm' | 'l'; skill?: string; player?: boolean };

const target = (size: 's' | 'm' | 'l') => ({
  ...INERT_MONSTER,
  stats: {
    ...INERT_MONSTER.stats, health: 1_000_000, elementName: 'Neutral 1', level: 0, vit: 0, // no soft DEF
    scale: { s: 0, m: 1, l: 2 }[size], scaleName: { s: 'Small', m: 'Medium', l: 'Large' }[size],
  },
});

/** Another player with no defenses of any kind. */
const PLAYER: PlayerTargetProfile = {
  name: 'Alvo', level: 1, hp: 300_000, def: 0, softDef: 0, mdef: 0, softMdef: 0, res: 0, mres: 0, flee: 0,
  str: 1, agi: 1, dex: 1, vit: 1, int: 1, luk: 1, isDoram: false, defenderBonus: {},
};

function solve({ kihop = 0, wraths = [], version, size = 'm', skill = 'Solar Heat==3', player = false }: Learned = {}) {
  const cls = new StarGladiator();
  const { equipAtks, masteryAtks, activeSkillNames, learnedSkillMap } = cls
    .setLearnSkills({
      activeSkillIds: cls.activeSkills.map((s) => (wraths.includes(s.name) ? 3 : 0)),
      passiveSkillIds: cls.passiveSkills.map((s) => (s.name === 'Power' ? kihop : 0)),
    })
    .getSkillBonusAndName();

  const monster = target(size);
  const calc = new Calculator()
    .setMasterItems({} as any)
    .setHpSpTable([{ jobs: { [cls.className]: true }, baseHp: Array(251).fill(10_000), baseSp: Array(251).fill(500) }] as any)
    .setClass(cls)
    .setMonster(monster);
  const model: any = createMainModel();
  Object.assign(model, { class: 4047, level: LEVEL, jobLevel: 50, ...STATS, selectedAtkSkill: skill, skillFormulaVersion: version });
  calc.loadItemFromModel(model);
  new CalculatorController().runChain(calc, {
    monster, equipAtks, masteryAtks, buffEquips: {}, buffMasterys: {},
    ...(player ? { playerTarget: PLAYER, pvpMode: 'pvp' } : {}),
    consumeData: [], aspdPotion: 0, extraOptionScripts: [], activeSkillNames, learnedSkillMap,
    selectedAtkSkill: skill, selectedChances: [], usedHpL: false,
  } as any);

  const { totalStr, totalDex, totalLuk } = (calc as any).dmgCalculator.status;
  const dmg = calc.getTotalSummary().dmg as any;

  return { skill: dmg.skillMaxDamage as number, basic: dmg.basicMaxDamage as number, crit: dmg.criMaxDamage as number, totalStr, totalDex, totalLuk };
}

const plus = (atk: number, percent: number) => atk + floor(atk * percent * 0.01);

describe('Mestre Taekwon — Kihop', () => {
  it.each([
    ['current', 5, 85],
    ['current', 1, 25],
    ['pre-rebalance', 5, 85],
    ['rebalance-2026-02', 5, 100],
    ['rebalance-2026-02', 1, 20],
  ] as const)('on %s, Nv %i adds %i% to the skill, the basic attack and its critical', (version, kihop, percent) => {
    const off = solve({ version });
    const on = solve({ version, kihop });

    expect(off.skill).toBeGreaterThan(0);
    expect(on.skill).toBe(plus(off.skill, percent));
    expect(on.basic).toBe(plus(off.basic, percent));
    expect(on.crit / off.crit).toBeCloseTo(1 + percent / 100, 2);
  });

  it('reaches the kicks inherited from the Taekwon', () => {
    const skill = 'Tornado Kick==7';
    expect(solve({ skill, kihop: 5 }).skill).toBe(plus(solve({ skill }).skill, 85));
  });
});

describe('Mestre Taekwon — the three Fúrias', () => {
  const ALL = ['Wrath of Sun', 'Wrath of Moon', 'Wrath of'];

  it.each([
    ['Fúria Solar', 's', false],
    ['Fúria Lunar', 'm', false],
    ['Fúria Estelar', 'l', true],
  ] as const)('%s pays against its own size, and only Estelar counts FOR', (_name, size, withStr) => {
    const off = solve({ size });
    const on = solve({ size, wraths: ALL });
    const bonus = floor((LEVEL + on.totalLuk + on.totalDex + (withStr ? on.totalStr : 0)) / 3);

    expect(bonus).toBeGreaterThan(60);
    expect(on.skill).toBe(floor((off.skill * (100 + bonus)) / 100));
    expect(on.basic).toBe(floor((off.basic * (100 + bonus)) / 100));
  });

  it.each([
    ['Wrath of Sun', 's'],
    ['Wrath of Moon', 'm'],
    ['Wrath of', 'l'],
  ] as const)('%s alone does nothing outside size %s', (wrath, own) => {
    for (const size of ['s', 'm', 'l'] as const) {
      const off = solve({ size }).skill;
      const on = solve({ size, wraths: [wrath] }).skill;
      if (size === own) expect(on).toBeGreaterThan(off);
      else expect(on).toBe(off);
    }
  });

  it('stops Estelar at 75% on the December 2022 formulas, and nowhere else', () => {
    const at = (version: SkillFormulaVersion, wraths: string[]) => solve({ size: 'l', version, wraths }).skill;

    expect(at('rebalance-2026-02', ALL)).toBe(floor(at('rebalance-2026-02', []) * 1.75));
    expect(at('current', ALL)).toBeGreaterThan(at('current', []) * 1.75);
    expect(at('pre-rebalance', ALL)).toBe(at('current', ALL));
  });

  it('uses Estelar against a player when all three are on, on every hit', () => {
    const against = (...wraths: string[]) => {
      const { skill, basic, crit } = solve({ player: true, wraths });
      return [skill, basic, crit];
    };
    const [none, solar, estelar] = [against(), against('Wrath of Sun'), against('Wrath of')];

    for (const hit of [0, 1, 2]) {
      expect(solar[hit]).toBeGreaterThan(none[hit]);
      expect(estelar[hit]).toBeGreaterThan(solar[hit]);
    }
    expect(against(...ALL)).toEqual(estelar);
    expect(against('Wrath of Sun', 'Wrath of Moon')).toEqual(solar);
  });

  it('multiplies on top of Kihop', () => {
    const off = solve({ size: 'l' });
    const both = solve({ size: 'l', kihop: 5, wraths: ALL });
    const bonus = floor((LEVEL + both.totalLuk + both.totalDex + both.totalStr) / 3);

    expect(both.skill).toBe(floor((plus(off.skill, 85) * (100 + bonus)) / 100));
  });
});

/** The class alone with Kihop Nv 5 and one Fúria, outside the engine. */
const alone = (wrath: string, monster: { size: string; hp: number; isPlayerTarget?: boolean }) => {
  const cls = new StarGladiator();
  (cls as any).bonuses = {
    activeSkillNames: new Set([wrath]), usedSkillMap: new Map([[wrath, 3]]),
    learnedSkillMap: new Map([['Power', 5]]), equipAtks: {}, masteryAtks: {},
  };
  const info: any = {
    model: { level: 99 }, status: { totalStr: 90, totalDex: 60, totalLuk: 30 },
    monster: { size: monster.size, data: { hp: monster.hp }, isPlayerTarget: !!monster.isPlayerTarget },
  };

  return { cls, info };
};

describe('Mestre Taekwon — who the Fúria reaches', () => {
  const estelar = (monster: Parameters<typeof alone>[1]) => {
    const { cls, info } = alone('Wrath of', monster);
    return cls.getWrathAtkBonus(info);
  };

  it('needs the HP Oposição asks of a Large target', () => {
    expect(estelar({ size: 'l', hp: 19_999 })).toBe(0);
    expect(estelar({ size: 'l', hp: 20_000 })).toBe(93); // (99 + 30 + 60 + 90) / 3
  });

  it('reaches a player of any size', () => {
    expect(estelar({ size: 'm', hp: 5_000, isPlayerTarget: true })).toBe(93);
  });
});

describe('Mestre Taekwon — the damage graph', () => {
  it('spells out the Kihop and the Fúria the step applied', () => {
    const { cls, info } = alone('Wrath of Moon', { size: 'm', hp: 1_000_000 });
    const calc = cls.getFinalAtkCalc(1000.9, info)!;

    expect(calc.rows.map((r) => [r.label, r.display])).toEqual([
      ['ATQ arredondado p/ baixo', '1.000'],
      ['Kihop Nv 5 (+85%)', '1.850'],
      ['Fúria Lunar: (nível 99 + SOR 30 + DES 60) ÷ 3', '+63%'],
      ['× Fúria Lunar', '3.015,5'],
      ['ATQ (ajuste de classe)', '3.015'],
    ]);
    expect(calc.rows[calc.rows.length - 1].emphasis).toBe(true);
    expect(calc.note).toContain('Neste alvo é a Fúria Lunar');
    expect(floor(cls.modifyFinalAtk(1000.9, info))).toBe(3015);
  });
});
