import { describe, expect, it } from 'vitest';
import { DragonKnight } from './DragonKnight';
import { AdditionalBonusInput } from '../models/info-for-class.model';
import { EquipmentSummaryModel } from '../models/equipment-summary.model';
import { SkillFormulaVersion } from '../skills/skill-formula-version';

/**
 * Determinação (Vigor) Nv10 across the three formula versions.
 *
 * The June 2022 rebalance took it from 200/50 to 250/100 and the December 2022 one does
 * not mention it, so the later bundle keeps the raised pair. It used to fall back to the
 * pre-rebalance numbers there, because the raise was keyed to the LATAM baseline instead
 * of to "anything after the pre-rebalance build".
 */
function vigor(version?: SkillFormulaVersion, on = true) {
  const cls = new DragonKnight();
  cls
    .setLearnSkills({
      activeSkillIds: cls.activeSkills.map((s) => (s.name === 'Vigor' && on ? 10 : 0)),
      passiveSkillIds: cls.passiveSkills.map(() => 0),
    })
    .getSkillBonusAndName();
  const control = cls.activeSkills.find((s) => s.name === 'Vigor')!.dropdown.find((d) => d.isUse)!;
  const totalBonus = { ...(on ? control.bonus : {}) } as unknown as EquipmentSummaryModel;
  cls.setAdditionalBonus({
    model: { skillFormulaVersion: version },
    totalBonus,
    weapon: { isType: () => false, isSubType: () => false, data: {} },
    monster: {},
  } as unknown as AdditionalBonusInput);
  return [totalBonus.flatBasicDmg, totalBonus.vigorBasicRaceDmg];
}

describe('Determinação (Vigor) Nv10 — basic attack % and the extra against Human / Angel', () => {
  it.each([
    ['pre-rebalance', 200, 50],
    ['current', 250, 100],
    ['rebalance-2026-02', 250, 100],
    [undefined, 250, 100],
  ] as const)('%s: %i and %i', (version, basic, race) => {
    expect(vigor(version)).toEqual([basic, race]);
  });

  it('pays nothing while it is off', () => {
    expect(vigor('rebalance-2026-02', false)).toEqual([undefined, undefined]);
  });
});
