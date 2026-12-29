import { DamageFormulaCalc, DamageFormulaCalcRow } from '../models/damage-summary.model';
import { InfoForClass } from '../models/info-for-class.model';
import { SkillFormulaVersion } from '../skills/skill-formula-version';
import { floor, formatCalcNumber } from '../utils';
import { Taekwondo } from './Taekwondo';
import { ActiveSkillModel, AtkSkillModel, PassiveSkillModel } from './_character-base.abstract';
import { ClassName } from './_class-name';

/**
 * Calor Solar / Lunar / Estelar — the Mestre Taekwon's own attacks, next to the inherited kicks.
 *
 * A standing heat wave that hits whatever walks into it. The client's own table prints
 * duration and nothing else, so the ratio comes from bROWiki, which states it in words
 * for all three: "causa dano físico corpo a corpo equivalente a 100% do ATQ". It does not
 * change with the skill level — only the duration does (10 / 20 / 60 s) — so the picker
 * offers the single level the calculator can say anything about.
 *
 * The map restriction rides in `labelSuffix` because it decides whether the skill can be
 * used at all and the calculator has no map: each one works only on a SOLAR / LUNAR /
 * ESTELAR map, and none of them damages other players. It has to be the suffix and not
 * the label: `localize` replaces `label` wholesale with the pt-BR name from the client,
 * and only `labelSuffix` survives that swap.
 *
 * The client ships no cast or delay row for them, which fits a toggled field rather than
 * a cast: what paces the hits is the monster walking back in. That interval is not
 * published anywhere, so `timingUnknown` withholds a DPS rather than reading four zeros
 * as "spammable at full Vel.Atq." — damage per use is all this can honestly state.
 * https://browiki.org/wiki/Calor_Solar · /Calor_Lunar · /Calor_Estelar
 */
export const STAR_GLADIATOR_HEATS = [
  ['Solar Heat', 'SOLAR'],
  ['Lunar Heat', 'LUNAR'],
  ['Stellar Heat', 'ESTELAR'],
] as const;

const heat = ([name, map]: (typeof STAR_GLADIATOR_HEATS)[number]): AtkSkillModel => {
  const maxLv = 3;

  return {
    name,
    label: `${name} Nv${maxLv}`,
    labelSuffix: `mapa ${map}`,
    value: `${name}==${maxLv}`,
    acd: 0,
    fct: 0,
    vct: 0,
    cd: 0,
    timingUnknown: true,
    isMelee: true,
    formula: (): number => 100,
  };
};

const jobBonusTable: Record<number, [number, number, number, number, number, number]> = {
  1: [1, 0, 0, 0, 0, 0],
  2: [2, 0, 0, 0, 0, 0],
  3: [3, 0, 0, 0, 0, 0],
  4: [4, 0, 0, 0, 0, 0],
  5: [5, 0, 0, 0, 0, 0],
  6: [6, 0, 0, 0, 0, 0],
  7: [7, 0, 0, 0, 0, 0],
  8: [8, 0, 0, 0, 0, 0],
  9: [9, 0, 0, 0, 0, 0],
  10: [10, 0, 0, 0, 0, 0],
  11: [11, 0, 0, 0, 0, 0],
  12: [12, 0, 0, 0, 0, 0],
  13: [12, 0, 0, 0, 0, 0],
  14: [12, 0, 0, 0, 0, 0],
  15: [12, 0, 0, 0, 0, 0],
  16: [12, 0, 0, 0, 0, 0],
  17: [12, 0, 0, 0, 0, 0],
  18: [12, 0, 0, 0, 0, 0],
  19: [12, 0, 0, 0, 0, 0],
  20: [12, 0, 0, 0, 1, 0],
  21: [12, 0, 0, 0, 2, 0],
  22: [12, 0, 0, 0, 3, 0],
  23: [12, 0, 0, 0, 4, 0],
  24: [12, 0, 0, 0, 5, 0],
  25: [12, 0, 0, 0, 6, 0],
  26: [12, 0, 0, 0, 6, 0],
  27: [12, 0, 0, 0, 6, 0],
  28: [12, 0, 0, 0, 6, 0],
  29: [12, 0, 0, 0, 6, 0],
  30: [12, 0, 0, 0, 6, 0],
  31: [12, 0, 0, 0, 6, 0],
  32: [12, 0, 0, 0, 6, 0],
  33: [12, 0, 0, 0, 6, 0],
  34: [12, 0, 0, 0, 6, 0],
  35: [12, 0, 0, 0, 6, 0],
  36: [12, 0, 0, 0, 6, 0],
  37: [12, 0, 0, 0, 6, 0],
  38: [12, 0, 0, 0, 6, 0],
  39: [12, 1, 0, 0, 6, 0],
  40: [12, 2, 0, 0, 6, 0],
  41: [12, 3, 0, 0, 6, 0],
  42: [12, 4, 0, 0, 6, 0],
  43: [12, 5, 0, 0, 6, 0],
  44: [12, 6, 0, 0, 6, 0],
  45: [12, 7, 0, 0, 6, 0],
  46: [12, 8, 0, 0, 6, 0],
  47: [12, 9, 0, 0, 6, 0],
  48: [12, 10, 0, 0, 6, 0],
  49: [12, 11, 0, 0, 6, 0],
  50: [12, 12, 0, 0, 6, 0],
  51: [12, 12, 0, 0, 6, 0],
  52: [12, 12, 0, 0, 6, 0],
  53: [12, 12, 0, 0, 6, 0],
  54: [12, 12, 0, 0, 6, 0],
  55: [12, 12, 0, 0, 6, 0],
  56: [12, 12, 0, 0, 6, 0],
  57: [12, 12, 0, 0, 6, 0],
  58: [12, 12, 0, 0, 6, 0],
  59: [12, 12, 0, 0, 6, 0],
  60: [12, 12, 0, 0, 6, 0],
  61: [12, 12, 0, 0, 6, 0],
  62: [12, 12, 0, 0, 6, 0],
  63: [12, 12, 0, 0, 6, 0],
  64: [12, 12, 0, 0, 6, 0],
  65: [12, 12, 0, 0, 6, 0],
  66: [12, 12, 0, 0, 6, 0],
  67: [12, 12, 0, 0, 6, 0],
  68: [12, 12, 0, 0, 6, 0],
  69: [12, 12, 0, 0, 6, 0],
  70: [12, 12, 0, 0, 6, 0],
};

export class StarGladiator extends Taekwondo {
  protected override CLASS_NAME = ClassName.StarGladiator;
  protected override JobBonusTable = jobBonusTable;
  protected override initialStatusPoint = 40;

  protected readonly classNamesHi = [ClassName.StarGladiator];

  protected readonly atkSkillListHi: AtkSkillModel[] = STAR_GLADIATOR_HEATS.map(heat);

  protected readonly activeSkillListHi: ActiveSkillModel[] = [
    // Kihop does NOT belong here: the client describes it as "Tipo: Passiva" and it
    // already exists in the passive list below. While it was duplicated, the +85% ATK
    // only applied when picked on the active-skills tab — and replay import could never
    // do that, since it filters actives by an EFST being up and a passive has no EFST.
    //
    // The three Wrath skills: each one only applies to the target size that Oposição
    // (434) marks with that alignment — Sun/Small, Moon/Medium, Star/Large — so leaving
    // all three switched on is harmless, as at most one applies to any given monster.
    // The gate lives in resolveWrath, which is what knows the target.
    {
      label: 'Wrath of Sun',
      name: 'Wrath of Sun',
      inputType: 'selectButton',
      dropdown: [
        { label: 'Sim', value: 3, skillLv: 3, isUse: true },
        { label: 'Não', value: 0, isUse: false },
      ],
    },
    {
      label: 'Wrath of Moon',
      name: 'Wrath of Moon',
      inputType: 'selectButton',
      dropdown: [
        { label: 'Sim', value: 3, skillLv: 3, isUse: true },
        { label: 'Não', value: 0, isUse: false },
      ],
    },
    {
      label: 'Wrath of',
      name: 'Wrath of',
      inputType: 'selectButton',
      dropdown: [
        { label: 'Sim', value: 3, skillLv: 3, isUse: true },
        { label: 'Não', value: 0, isUse: false },
      ],
    },
  ];
  protected readonly passiveSkillListHi: PassiveSkillModel[] = [
    {
      label: 'Power',
      name: 'Power',
      inputType: 'dropdown',
      dropdown: [
        { label: '-', value: 0, isUse: false },
        { label: 'Nv 1', value: 1, isUse: true },
        { label: 'Nv 2', value: 2, isUse: true },
        { label: 'Nv 3', value: 3, isUse: true },
        { label: 'Nv 4', value: 4, isUse: true },
        { label: 'Nv 5', value: 5, isUse: true },
      ],
    },
    {
      label: 'Knowledge of Sun',
      name: 'Knowledge of Sun, Moon and Star',
      inputType: 'dropdown',
      dropdown: [
        { label: '-', value: 0, isUse: false },
        { label: 'Nv 1', value: 1, isUse: true },
        { label: 'Nv 2', value: 2, isUse: true },
        { label: 'Nv 3', value: 3, isUse: true },
        { label: 'Nv 4', value: 4, isUse: true },
        { label: 'Nv 5', value: 5, isUse: true },
        { label: 'Nv 6', value: 6, isUse: true },
        { label: 'Nv 7', value: 7, isUse: true },
        { label: 'Nv 8', value: 8, isUse: true },
        { label: 'Nv 9', value: 9, isUse: true },
        { label: 'Nv 10', value: 10, isUse: true },
      ],
    },
  ];

  constructor() {
    super();

    this.inheritSkills({
      activeSkillList: this.activeSkillListHi,
      atkSkillList: this.atkSkillListHi,
      passiveSkillList: this.passiveSkillListHi,
      classNames: this.classNamesHi,
    });
  }

  /**
   * The three Wrath skills (Fúria Solar 435, Fúria Lunar 436, Fúria Estelar 437) — an
   * ATK multiplier applied in modifyFinalAtk.
   *
   * **They are not three flavours of one bonus: each reaches only one target size.**
   * That is decided by Oposição Solar, Lunar e Estelar (434), which permanently marks
   * the target with a sun/moon/star alignment *according to its Size*:
   *
   *   [Lv 1] Sun  l Small  l min HP —
   *   [Lv 2] Moon l Medium l min HP 6,000
   *   [Lv 3] Star l Large  l min HP 20,000
   *
   * So a Medium-sized boss is a Moon target and Fúria Lunar is what applies to it, not
   * Fúria Estelar. Against players there is no gate at all — the description says other
   * characters can be aligned "with no size or HP restriction".
   *
   * STR enters only the Star one. The descriptions are explicit and differ: Sun and Moon
   * read "based on your LUK, DEX and base level"; Star reads "based on STR, LUK, DEX and
   * base level".
   *
   * The divisor 3 is the Lv3 one, the only level the toggles offer (yes/no). External
   * sources give (12 − 3×level) across the three levels — 9, 6, 3.
   *
   * None of this is measured on its own. The only recordings with a Wrath up are the two
   * party Firmamentos on Betelgeuse (Estelar, in
   * SkyEmperor.betelgeuse-firmamento-replay.spec.ts), where it cannot be told apart from
   * the other buffs; Solar and Lunar have none. A recording hitting Small, Medium and
   * Large targets with the three of them is what would settle it.
   *
   * The 21/12/2022 kRO rebalance caps the bonus at (skill level × 25)%. LATAM's client
   * prints no ceiling, so only that version applies one. From base level 225 up the level
   * alone already fills the 75% of Lv3, and SOR, DES and FOR stop feeding the Fúria.
   */
  private static readonly WRATH_BY_ALIGNMENT = [
    { skill: 'Wrath of Sun' as const, size: 's', minHp: 0, withStr: false, name: 'Fúria Solar', wiki: 'https://browiki.org/wiki/F%C3%BAria_Solar' },
    { skill: 'Wrath of Moon' as const, size: 'm', minHp: 6000, withStr: false, name: 'Fúria Lunar', wiki: 'https://browiki.org/wiki/F%C3%BAria_Lunar' },
    { skill: 'Wrath of' as const, size: 'l', minHp: 20000, withStr: true, name: 'Fúria Estelar', wiki: 'https://browiki.org/wiki/F%C3%BAria_Estelar' },
  ];

  /** The one Wrath that reaches this target, with the bonus it pays. At most one can:
   *  the alignment follows the target's Size, so ticking all three still leaves a single
   *  match. Null when none applies. */
  private resolveWrath(info: InfoForClass) {
    const { model, status, monster } = info;
    const { level } = model;
    const { totalLuk, totalDex, totalStr } = status;
    // Any alignment is allowed on a player, so no size/HP gate.
    const isPlayerTarget = !!monster?.isPlayerTarget;

    for (const wrath of StarGladiator.WRATH_BY_ALIGNMENT) {
      const { skill, size, minHp, withStr } = wrath;
      if (!this.isSkillActive(skill)) continue;
      if (!isPlayerTarget && (monster?.size !== size || (monster?.data?.hp ?? 0) < minHp)) continue;

      const str = withStr ? totalStr : 0;
      const uncapped = Math.floor((level + totalLuk + totalDex + str) / 3);
      const cap = model.skillFormulaVersion === 'rebalance-2026-02' ? this.activeSkillLv(skill) * 25 : Infinity;

      return { wrath, bonus: Math.min(uncapped, cap), uncapped, level, totalLuk, totalDex, str };
    }

    return null;
  }

  getWrathAtkBonus(info: InfoForClass): number {
    return this.resolveWrath(info)?.bonus ?? 0;
  }

  /**
   * Kihop's ATK %, by level: 25/40/55/70/85 on LATAM's client and 20/40/60/80/100 after the
   * 21/12/2022 kRO rebalance. The announcement prints only Lv5; the rest of the column is
   * the kROM client's (https://www.divine-pride.net/database/skill/424).
   */
  private static kihopPercent(powerLv: number, version?: SkillFormulaVersion): number {
    return version === 'rebalance-2026-02' ? powerLv * 20 : powerLv * 15 + 10;
  }

  override modifyFinalAtk(currentAtk: number, _params: InfoForClass) {
    // LEARNED level: Kihop is passive (see passiveSkillListHi).
    const powerLv = this.learnLv('Power');
    const wratBonus = (100 + this.getWrathAtkBonus(_params)) / 100;

    // ATK is an integer in game before the percentage stages: Kihop multiplies the
    // already-floored ATK, not the fraction P.ATK leaves behind (calcTotalAtk deliberately
    // does not round that step). Without this floor the weaponless recording comes out at
    // 4,194 instead of 4,193 — see SkyEmperor.replay.spec.ts.
    let totalAtk = floor(currentAtk);
    if (powerLv >= 1) totalAtk = totalAtk + floor(totalAtk * StarGladiator.kihopPercent(powerLv, _params.model.skillFormulaVersion) * 0.01);
    totalAtk = totalAtk * wratBonus;

    return totalAtk;
  }

  /**
   * Spells out the two multipliers modifyFinalAtk just applied, in its own order.
   *
   * The step is worth explaining here and nowhere else in the graph: it is the only place
   * a Fúria pays, and which of the three pays is decided by the *target's* Size rather
   * than by anything on the character sheet — so a reader comparing two builds can watch
   * the number swing on a stat that appears nowhere else in the chain (Fúria Solar and
   * Lunar read SOR and DES but not FOR; only Estelar adds FOR). The link points at the
   * page for whichever one actually applied.
   */
  override getFinalAtkCalc(currentAtk: number, params: InfoForClass): DamageFormulaCalc | undefined {
    const powerLv = this.learnLv('Power');
    const resolved = this.resolveWrath(params);
    if (powerLv < 1 && !resolved) return undefined;

    const fmt = formatCalcNumber;
    const rows: DamageFormulaCalcRow[] = [{ label: 'ATQ arredondado p/ baixo', display: fmt(floor(currentAtk)) }];

    let totalAtk = floor(currentAtk);
    if (powerLv >= 1) {
      const percent = StarGladiator.kihopPercent(powerLv, params.model.skillFormulaVersion);
      totalAtk = totalAtk + floor(totalAtk * percent * 0.01);
      rows.push({ label: `Kihop Nv ${powerLv} (+${percent}%)`, display: fmt(totalAtk) });
    }

    if (resolved) {
      const { wrath, bonus, uncapped, level, totalLuk, totalDex, str } = resolved;
      const terms = `nível ${level} + SOR ${totalLuk} + DES ${totalDex}${wrath.withStr ? ` + FOR ${str}` : ''}`;
      const ceiling = bonus < uncapped ? ` = ${fmt(uncapped)}%, limitado a ${fmt(bonus)}%` : '';
      rows.push({ label: `${wrath.name}: (${terms}) ÷ 3${ceiling}`, display: `+${fmt(bonus)}%` });
      totalAtk = totalAtk * ((100 + bonus) / 100);
      rows.push({ label: `× ${wrath.name}`, display: fmt(totalAtk) });
    }

    rows.push({ label: 'ATQ (ajuste de classe)', display: fmt(floor(totalAtk)), emphasis: true });

    return {
      rows,
      note: resolved
        ? `Só uma das três Fúrias vale contra o mesmo alvo: a Oposição alinha o alvo pelo Tamanho dele, e é esse alinhamento que escolhe qual delas entra. Neste alvo é a ${resolved.wrath.name}.`
        : undefined,
      link: resolved ? { label: `${resolved.wrath.name} no bROWiki`, url: resolved.wrath.wiki } : undefined,
    };
  }
}
