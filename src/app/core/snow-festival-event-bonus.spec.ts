import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createMainModel } from 'src/app/utils/create-main-model';
import { equipStatusOf, makeCalculator } from './__tests__/make-calculator';

/**
 * [Visual] Homem de Neve (400232) and its "[Durante o Evento]" block, paid through 03/01/2027.
 *
 * "A cada 20 níveis de base: HP máx. +250. A cada 30 níveis de base: Dano físico e mágico +2%."
 * The client gives no end date. The event's own page (ro.gnjoyamericas.com, news/event/104) runs
 * the Festival da Neve from 24/11/2026 to 21/12/2026, and the patch notes of 21/12/2026
 * (news/notice/475) carry it on to 04/01/2027. It closes at that day's maintenance, so 03/01 is
 * the last whole day, as with the Baby Shark event (baby-shark-event-bonus.spec.ts).
 *
 *  - **Physical** is measured: +16% at Nv 240+ in the class group (`p_class_all`) is what
 *    closes seven sphere states of one Sky Emperor recording, four of them with the Super Pílula
 *    on. Without it all seven read 7% over the engine.
 *  - **HP máx.** is measured: se-betelgeuse-firmamento-240.rrf wears it, and its bar needs the
 *    +3.000 (SkyEmperor.betelgeuse-firmamento-replay.spec.ts).
 *  - **Magic** is the client's text only, on the key the Pílulas de Combate use for the same
 *    sentence. No recording has a caster wearing it.
 */

const items = JSON.parse(readFileSync('src/assets/demo/data/item.json', 'utf8'));

const SNOWMAN = 400232;
const PILULA = 12791;
const SUPER_PILULA = 12792;
const KEYS = ['hp', 'p_class_all', 'matkPercent'];

/** Midday in São Paulo on the given day. */
const saoPauloNoon = (day: string) => new Date(`${day}T12:00:00-03:00`);

/** What the costume adds to a bare character of `level` on `day`. */
function paid(day: string, level: number): Record<string, number> {
  const status = (model: Record<string, unknown>) =>
    equipStatusOf(makeCalculator(items).setClock(() => saoPauloNoon(day)), { ...createMainModel(), level, ...model });
  const [worn, bare] = [status({ costumeUpper: SNOWMAN }), status({})];

  return Object.fromEntries(KEYS.map((k) => [k, (worn[k] || 0) - (bare[k] || 0)]));
}

describe('[Visual] Homem de Neve — paid through 03/01/2027, gone from 04/01', () => {
  it.each([
    { level: 245, bonus: { hp: 3000, p_class_all: 16, matkPercent: 16 } },
    { level: 239, bonus: { hp: 2750, p_class_all: 14, matkPercent: 14 } },
    { level: 29, bonus: { hp: 250, p_class_all: 0, matkPercent: 0 } },
  ])('Nv $level: HP +250 every 20 levels, damage +2% every 30', ({ level, bonus }) => {
    expect(paid('2027-01-03', level)).toEqual(bonus);
  });

  it('pays nothing from 04/01/2027', () => {
    expect(paid('2027-01-04', 245)).toEqual({ hp: 0, p_class_all: 0, matkPercent: 0 });
  });
});

/**
 * The text reads "Dano físico e mágico +10%. HP e SP máx. -5%", and the game starts the plain
 * Pílula de Combate (12791) instead. Every use by the one recording lights EFST 662, which the
 * client names "Pílula de Combate"; 663, "Super Pílula", never shows up. The numbers are the
 * plain one's too: max HP goes 78.343 -> 75.992 and 77.343 -> 75.022 as it is taken, ×0,97 both
 * times, max SP goes 3546 -> 3421 with either pill, and the four sphere states above that have it
 * on need +5% in the class group (at 10% the engine is 2% over them, at 0% 2% under). ATQM has
 * no pair of hits behind it and follows from the rest.
 */
describe('Super Pílula de Combate — pays what the plain Pílula de Combate does', () => {
  it('has the same script as 12791', () => {
    expect(items[SUPER_PILULA].script).toEqual({ matkPercent: ['5'], p_class_all: ['5'], hpPercent: ['-3'], spPercent: ['-3'] });
    expect(items[SUPER_PILULA].script).toEqual(items[PILULA].script);
  });
});
