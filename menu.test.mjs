import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMenus, menuCode, submission, newDraft, cents } from './menu.js';

const mapping = JSON.parse(readFileSync(new URL('./menu-code-mapping.json', import.meta.url)));
const menus = buildMenus(mapping);

for (const [plan, options, code, count] of [
  ['express', {}, 'A0', 11],
  ['express', { expressCocktail: true }, 'A0C', 17],
  ['signature', {}, 'A0T-NL', 11],
  ['signature', { latte: true }, 'A0T', 15],
  ['signature', { signatureCocktail: true }, 'A0TC-NL', 17],
  ['signature', { latte: true, signatureCocktail: true }, 'A0TC', 21],
  ['craft', {}, 'A0T+', 20],
  ['classic-cocktail', {}, 'C', 17],
]) {
  test(code + ' sends its complete list of pricing groups', () => {
    assert.equal(menuCode(plan, options), code);
    const menu = menus[code];
    const body = submission(menu, newDraft(), 7);
    assert.equal(body.revision, 7);
    assert.equal(body.menu_code, code);
    assert.equal(body.catalog_version, mapping.schema_version);
    assert.equal(body.price_groups.length, count);
    assert.equal(new Set(body.price_groups.map((g) => g.group_id)).size, count);
    if (code === 'C') {
      assert.deepEqual(body.sizes, []);
      assert.equal(body.combo, null);
      assert.ok(body.price_groups.every((g) => g.prices.O10 === 1500));
    } else {
      assert.deepEqual(body.combo, {
        drink_code: plan === 'express' ? '00LT000001010' : '01LT000001010',
        size_code: 'S7',
        price_cents: 399,
      });
      assert.deepEqual(body.price_groups.find((g) => g.group_id === 'passionfruit_lemonade').prices, {
        S5: 499,
        S7: 599,
      });
    }
  });
}

test('Soju uses S5 even when the only regular size is S7', () => {
  const draft = newDraft();
  draft.sizes = ['S7'];
  draft.prices.house_lemonade = { S5: '1.22', S7: '7.09' };
  const { price_groups } = submission(menus.A0C, draft, 0);
  assert.deepEqual(price_groups.find((g) => g.group_id === 'house_lemonade').prices, { S7: 709 });
  assert.deepEqual(price_groups.find((g) => g.group_id === 'lemonade_soju').prices, { S5: 1500 });
});

test('topping and combo choices are excluded when switched off', () => {
  const draft = {
    ...newDraft(),
    offerToppings: true,
    toppings: ['Brown Sugar Crystal Boba'],
    toppingPrice: '0.99',
  };
  assert.equal(submission(menus['A0T+'], draft, 0).topping_price_cents, 99);
  assert.throws(() => submission(menus.A0, draft, 0));
  const body = submission(menus.A0, { ...draft, offerToppings: false, offerCombo: false }, 0);
  assert.deepEqual(body.toppings, []);
  assert.equal(body.topping_price_cents, null);
  assert.equal(body.combo, null);
});

test('reject invalid precision, unsold combo sizes, underpriced lattes and reversed regular prices', () => {
  assert.equal(cents('.05'), 5);
  assert.equal(cents('999.99'), 99999);
  for (const amount of ['', '-1', '0.001', '1000', '5e2']) assert.equal(cents(amount), null);
  for (const changes of [
    { sizes: ['S5'] },
    { comboPrice: '2.98' },
    { comboId: 'jasmine_tea_latte' },
    { prices: { jasmine_tea_latte: { S5: '4.98' } } },
    { prices: { house_lemonade: { S5: '6.10' } } },
  ])
    assert.throws(() => submission(menus.A0T, { ...newDraft(), ...changes }, 0));
});
