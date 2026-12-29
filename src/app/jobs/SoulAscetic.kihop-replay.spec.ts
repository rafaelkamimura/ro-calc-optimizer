import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeReplay } from 'rrfparser';
import { Calculator } from 'src/app/core/calculator';
import { CalculatorController } from 'src/app/core/calculator-controller';
import { parseOptionScripts } from 'src/app/core/option-scripts';
import { loadReplayFixture } from 'src/app/replay/__tests__/load-fixture';
import { replayToModel } from 'src/app/replay/replay-to-model';
import { SKILL_ID_BY_NAME } from 'src/app/skills';
import { SoulAscetic } from './SoulAscetic';

/**
 * Kihop (424) on the Espiritualista line, measured.
 *
 * The client describes it as a passive that "amplifica seu ataque físico" and names no class,
 * but this line was never offered it here. Two things in the repo's own recordings settle
 * that it is learned and that it pays:
 *
 *  - every Asceta das Almas recording carries skill 424 at Lv5 in its learned list;
 *  - `sa-fenix-jabuti-autocast.rrf` holds a single ordinary basic attack, 1.048 on the
 *    Training Dummy at t=46,6 s, between two talismans. At that moment the character wears
 *    the Cajado Vivatus Fides +10 (550064) and nothing else, and the status window sent when
 *    it went on fixes everything else the hit is made of: ATQ 102 + 240, P.ATQ 21.
 *
 * Without Kihop that build cannot pass 558. With it the range is 895..1.074.
 */
const read = (file: string) => JSON.parse(readFileSync(`src/assets/demo/data/${file}`, 'utf8'));
const items = read('item.json');
const monsters = read('monster.json');
const hpSpTable = read('hp_sp_table.json');

const KIHOP_ID = 424;
const HIT_AT = 46_595;

const replay: any = decodeReplay(loadReplayFixture('sa-fenix-jabuti-autocast.rrf'));
const aid = replay.sessionInfo.aid;
const basics = replay.damage.filter((d: any) => d.source === aid && !d.skillId);

/** The build worn when the hit lands: every equip change up to it, on the t=0 snapshot. */
function wornAtTheHit(): any {
  const inv = new Map<any, any>([...replay.initialInventory].map(([slot, r]: any) => [slot, { ...r, cards: [...(r.cards ?? [])] }]));
  for (const e of replay.equipChanges ?? []) {
    if (e.time > HIT_AT) break;
    const rec = inv.get(e.slot) ?? { slot: e.slot, qty: 1, options: [] };
    inv.set(e.slot, {
      ...rec, itemId: e.itemId, refine: e.refine, grade: e.grade, cards: [...(e.cards ?? [])],
      options: e.options?.length ? e.options : rec.options ?? [], equipped: e.equipped ? e.location : 0,
    });
  }

  return replayToModel({ ...replay, initialInventory: inv }, items);
}

function basicAttack(kihop: number) {
  const { model }: any = wornAtTheHit();
  const cls = new SoulAscetic();
  const job = cls.getJobBonusStatus(model.jobLevel);
  Object.assign(model, {
    jobStr: job.str, jobAgi: job.agi, jobVit: job.vit, jobInt: job.int, jobDex: job.dex, jobLuk: job.luk,
    jobPow: job.pow, jobSta: job.sta, jobWis: job.wis, jobSpl: job.spl, jobCon: job.con, jobCrt: job.crt,
    selectedAtkSkill: 'Talisman of Red Phoenix==5', // any skill: only the basic attack is read
  });
  const learned = (name: string) => replay.learnedSkills.get(SKILL_ID_BY_NAME[name]) ?? 0;
  const { equipAtks, masteryAtks, activeSkillNames, learnedSkillMap } = cls
    .setLearnSkills({
      activeSkillIds: cls.activeSkills.map(() => 0),
      passiveSkillIds: cls.passiveSkills.map(({ name }) => (name === 'Power' ? kihop : learned(name))),
    })
    .getSkillBonusAndName();
  const calc = new Calculator().setMasterItems(items).setHpSpTable(hpSpTable).setClass(cls);
  calc.loadItemFromModel(model);
  new CalculatorController().runChain(calc, {
    monster: monsters[replay.entities.get(basics[0].target).view], equipAtks, masteryAtks, buffEquips: {}, buffMasterys: {},
    consumeData: [], aspdPotion: model.aspdPotion, extraOptionScripts: parseOptionScripts((model.rawOptionTxts ?? []).filter(Boolean)),
    activeSkillNames, learnedSkillMap, selectedAtkSkill: model.selectedAtkSkill, selectedChances: [], usedHpL: false,
  } as any);
  const total: any = calc.getTotalSummary();

  return {
    min: total.dmg.basicMinDamage as number,
    max: total.dmg.basicMaxDamage as number,
    statusAtk: total.calc.totalStatusAtk as number,
    gearAtk: (total.weapon.baseWeaponAtk + total.weapon.refineBonus + total.calc.totalEquipAtk) as number,
    pAtk: total.dmg.pAtk as number,
  };
}

/** The last value the status window sent for `sp` before the hit. */
const windowAt = (sp: number): number =>
  Number(replay.paramChanges.filter((p: any) => p.type === sp && p.time <= HIT_AT).at(-1).value);

describe('Asceta das Almas — Kihop in the recordings', () => {
  it.each(['sa-fenix-jabuti-autocast.rrf', 'sa-exorcismo-gear-states.rrf', 'soa-exorcismo.rrf'])('%s has it learned at Lv5', (file) => {
    expect((decodeReplay(loadReplayFixture(file)) as any).learnedSkills.get(KIHOP_ID)).toBe(5);
  });

  it('holds one ordinary basic attack, 1.048, with only the staff on', () => {
    expect(basics.map((d: any) => [d.time, d.damage, d.hits, d.hitType])).toEqual([[HIT_AT, 1048, 1, 'normal']]);
    expect(wornAtTheHit().summary.equippedCount).toBe(1);
  });

  it('starts from the ATQ and P.ATQ the status window printed', () => {
    const { statusAtk, gearAtk, pAtk } = basicAttack(5);

    expect([statusAtk, gearAtk, pAtk]).toEqual([windowAt(41), windowAt(42), windowAt(225)]);
    expect([statusAtk, gearAtk, pAtk]).toEqual([102, 240, 21]);
  });

  it('only reaches the recorded hit with Kihop on', () => {
    const off = basicAttack(0);
    const on = basicAttack(5);

    expect([off.min, off.max]).toEqual([461, 558]);
    expect([on.min, on.max]).toEqual([895, 1074]);
    expect(basics[0].damage).toBeGreaterThan(off.max);
    expect(basics[0].damage).toBeGreaterThanOrEqual(on.min);
    expect(basics[0].damage).toBeLessThanOrEqual(on.max);
  });
});
