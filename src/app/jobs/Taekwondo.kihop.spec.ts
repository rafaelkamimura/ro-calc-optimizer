import { describe, expect, it } from 'vitest';
import { Calculator } from 'src/app/core/calculator';
import { CalculatorController } from 'src/app/core/calculator-controller';
import { applyClassSwitch } from 'src/app/core/class-switch';
import { INERT_MONSTER } from 'src/app/core/__tests__/make-calculator';
import { SkillFormulaVersion } from 'src/app/skills/skill-formula-version';
import { createMainModel, floor } from 'src/app/utils';
import { toUpsertPresetModel } from 'src/app/utils/to-upsert-preset-model';
import { SkyEmperor } from './SkyEmperor';
import { SoulAscetic } from './SoulAscetic';
import { SoulLinker } from './SoulLinker';
import { SoulReaper } from './SoulReaper';
import { StarEmperor } from './StarEmperor';
import { StarGladiator } from './StarGladiator';
import { Taekwondo } from './Taekwondo';
import { CharacterBase } from './_character-base.abstract';

/**
 * Kihop (424) on the Taekwon and the Espiritualista line, which learn it and were never
 * offered it. The Mestre Taekwon line always was: StarGladiator.kihop-wrath.spec.ts and the
 * StarEmperor/SkyEmperor specs hold the arithmetic there, and it is the same code. The
 * recorded proof for this side is SoulAscetic.kihop-replay.spec.ts.
 *
 * What only this side can get wrong is the list position, since passive levels are saved by
 * index: Kihop goes last, and everything saved before it has to stay where it was.
 */
const LINE: [string, () => CharacterBase, string][] = [
  ['Taekwon', () => new Taekwondo(), 'Tornado Kick==7'],
  ['Espiritualista', () => new SoulLinker(), 'Esma==10'],
  ['Ceifador de Almas', () => new SoulReaper(), 'Espa==10'],
  ['Asceta das Almas', () => new SoulAscetic(), 'Talisman of Red Phoenix==5'],
];

/** The passives each class had before Kihop, in the order its saved builds index them. */
const BEFORE: Record<string, string[]> = {
  'Taekwon': ['Run', 'Happy Break', 'Peaceful Break'],
  'Espiritualista': ['Run', 'Happy Break', 'Peaceful Break', 'Kaahi'],
  'Ceifador de Almas': ['Run', 'Happy Break', 'Peaceful Break', 'Kaahi', 'Espa', 'Eswhoo'],
  'Asceta das Almas': ['Run', 'Happy Break', 'Peaceful Break', 'Kaahi', 'Espa', 'Eswhoo', 'Talisman Mastery', 'Soul Mastery'],
};

const names = (cls: CharacterBase) => cls.passiveSkills.map(({ name }) => name as string);

/** No DEF at all, so a basic attack prints the ATQ that reached it. */
const TARGET = {
  ...INERT_MONSTER,
  stats: { ...INERT_MONSTER.stats, health: 1_000_000, elementName: 'Neutral 1', level: 0, vit: 0, scale: 1, scaleName: 'Medium' },
};

function solve(cls: CharacterBase, skill: string, kihop: number, version: SkillFormulaVersion = 'current') {
  const { equipAtks, masteryAtks, activeSkillNames, learnedSkillMap } = cls
    .setLearnSkills({
      activeSkillIds: cls.activeSkills.map(() => 0),
      passiveSkillIds: cls.passiveSkills.map(({ name }) => (name === 'Power' ? kihop : 0)),
    })
    .getSkillBonusAndName();
  const calc = new Calculator()
    .setMasterItems({} as any)
    .setHpSpTable([{ jobs: { [cls.className]: true }, baseHp: Array(251).fill(10_000), baseSp: Array(251).fill(500) }] as any)
    .setClass(cls)
    .setMonster(TARGET);
  const model: any = createMainModel();
  Object.assign(model, { level: 99, jobLevel: 50, str: 90, dex: 60, int: 60, luk: 30, selectedAtkSkill: skill, skillFormulaVersion: version });
  calc.loadItemFromModel(model);
  new CalculatorController().runChain(calc, {
    monster: TARGET, equipAtks, masteryAtks, buffEquips: {}, buffMasterys: {}, consumeData: [], aspdPotion: 0,
    extraOptionScripts: [], activeSkillNames, learnedSkillMap, selectedAtkSkill: skill, selectedChances: [], usedHpL: false,
  } as any);
  const dmg = calc.getTotalSummary().dmg as any;

  return { skill: dmg.skillMaxDamage as number, basic: dmg.basicMaxDamage as number, crit: dmg.criMaxDamage as number };
}

const plus = (atk: number, percent: number) => atk + floor(atk * percent * 0.01);

describe.each(LINE)('Kihop on the %s', (className, make, skill) => {
  it.each([
    ['current', 1, 25],
    ['current', 5, 85],
    ['pre-rebalance', 5, 85],
    ['rebalance-2026-02', 1, 20],
    ['rebalance-2026-02', 5, 100],
  ] as const)('on %s, Nv %i adds %i% to the basic attack and its critical', (version, level, percent) => {
    const off = solve(make(), skill, 0, version);
    const on = solve(make(), skill, level, version);

    expect(off.basic).toBeGreaterThan(200);
    expect(on.basic).toBe(plus(off.basic, percent));
    expect(on.crit / off.crit).toBeCloseTo(1 + percent / 100, 2);
  });

  it('raises the physical skills and leaves the magical ones alone', () => {
    const off = solve(make(), skill, 0).skill;
    const on = solve(make(), skill, 5).skill;

    expect(off).toBeGreaterThan(0);
    expect(on).toBe(className === 'Taekwon' ? plus(off, 85) : off);
  });

  it('comes last, with every passive saved before it still at its index', () => {
    expect(names(make())).toEqual([...BEFORE[className], 'Power']);
  });

  it('still reads a build saved before it existed, and nothing shorter', () => {
    const cls = make();
    const before = BEFORE[className].length;

    expect([before - 1, before, before + 1, before + 2].map((count) => cls.matchesSavedSkillCount('passive', count)))
      .toEqual([false, true, true, false]);
    // The allowance is the passives' alone: neither list of actives may borrow it.
    expect(cls.matchesSavedSkillCount('active', cls.activeSkills.length - 1)).toBe(false);
    expect(cls.matchesSavedSkillCount('active', cls.passiveSkills.length - 1)).toBe(false);
  });

  it('lists its levels the way the passives beside it do, "-" first and then from the top', () => {
    const labels = (cls: CharacterBase, skill: string) => cls.passiveSkills.find(({ name }) => name === skill)!.dropdown.map(({ label }) => label);

    expect(labels(make(), 'Power')).toEqual(['-', 'Nv 5', 'Nv 4', 'Nv 3', 'Nv 2', 'Nv 1']);
    expect(labels(make(), 'Run').slice(0, 3)).toEqual(['-', 'Nv 10', 'Nv 9']);
    // The Mestre Taekwon line sorts the shared constant in place, every time it is read.
    for (let i = 0; i < 3; i++) expect(labels(new StarGladiator(), 'Power')).toEqual(labels(make(), 'Power'));
  });
});

describe('the Mestre Taekwon line, which always had it', () => {
  it.each([
    ['Mestre Taekwon', () => new StarGladiator()],
    ['Mestre Estelar', () => new StarEmperor()],
    ['Mestre Celestial', () => new SkyEmperor()],
  ] as [string, () => CharacterBase][])('keeps Kihop fourth and offers it once on the %s', (_name, make) => {
    const cls = make();

    expect(names(cls).slice(0, 5)).toEqual(['Run', 'Happy Break', 'Peaceful Break', 'Power', 'Knowledge of Sun, Moon and Star']);
    expect(names(cls).filter((name) => name === 'Power')).toHaveLength(1);
    // Nothing was appended to this line, so a list one short is some other class's.
    expect(cls.matchesSavedSkillCount('passive', names(cls).length)).toBe(true);
    expect(cls.matchesSavedSkillCount('passive', names(cls).length - 1)).toBe(false);
  });
});

describe('the damage graph', () => {
  it('spells Kihop out on this side too, with no Fúria attached', () => {
    const cls = new SoulAscetic();
    (cls as any).bonuses = { activeSkillNames: new Set(), usedSkillMap: new Map(), learnedSkillMap: new Map([['Power', 5]]), equipAtks: {}, masteryAtks: {} };
    const info: any = { model: { level: 99 }, status: {}, monster: { size: 'm', data: { hp: 1 } } };
    const calc = cls.getFinalAtkCalc(608.63, info)!;

    expect(calc.rows).toEqual([
      { label: 'ATQ arredondado p/ baixo', display: '608' },
      { label: 'Kihop Nv 5 (+85%)', display: '1.124' },
      { label: 'ATQ (ajuste de classe)', display: '1.124', emphasis: true },
    ]);
    expect(cls.modifyFinalAtk(608.63, info)).toBe(1124);
  });

  it('leaves the ATQ untouched, fraction and all, when it is not learned', () => {
    const cls = new SoulAscetic();
    (cls as any).bonuses = { activeSkillNames: new Set(), usedSkillMap: new Map(), learnedSkillMap: new Map(), equipAtks: {}, masteryAtks: {} };

    expect(cls.modifyFinalAtk(608.63, { model: {} } as any)).toBe(608.63);
    expect(cls.getFinalAtkCalc(608.63, { model: {} } as any)).toBeUndefined();
  });
});

/**
 * Switching class with the build kept goes through the name-keyed maps, and the old class's
 * arrays used to travel along: a name the maps lack fell back to them by index whenever the
 * count fitted. Kihop on the Taekwon sits where the Espiritualista keeps Kaahi, and the two
 * lists now fit each other, so promoting the character would have ticked Kaahi at Kihop's level.
 */
describe('switching class with the build kept', () => {
  it('carries Kihop over by name and gives its level to nothing else', () => {
    const from = new Taekwondo();
    const levels = from.passiveSkills.map(({ name }) => (name === 'Power' ? 5 : 0));
    const kept = toUpsertPresetModel({ ...createMainModel(), activeSkills: from.activeSkills.map(() => 0), passiveSkills: levels } as any, from) as any;
    const to = new SoulLinker();
    const next: any = applyClassSwitch(kept, [], to);

    expect(next.passiveSkillMap).toMatchObject({ Power: 5 });
    expect(to.matchesSavedSkillCount('passive', kept.passiveSkills.length)).toBe(true); // the trap
    expect(to.matchesSavedSkillCount('passive', next.passiveSkills.length)).toBe(false);
  });
});
