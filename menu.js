// All money in the API is integer cents. Keep raw input strings until validation.
export const sizes = { S5: '16 oz', S7: '22 oz', O10: 'Standard' };
export const toppings = {
  'Crystal Boba': 'original-crystal-boba',
  'Strawberry Popping Boba': 'strawberry-popping',
  'Mango Popping Boba': 'mango-popping',
  'Lychee Jelly': 'lychee-coconut',
  'Brown Sugar Crystal Boba': 'brown-sugar-agar-boba',
};

export const variants = {
  A0: ['Menu Exp', 'express', 'Base menu'],
  A0C: ['Menu Exp.S', 'express-cocktail', 'Cocktail add-on'],
  'A0T-NL': ['Menu Sig', 'signature', 'Base menu'],
  A0T: ['Menu Sig.T', 'signature-tea-latte', 'Tea Latte add-on'],
  'A0TC-NL': ['Menu Sig.S', 'signature-cocktail', 'Cocktail add-on'],
  A0TC: ['Menu Sig.T.S', 'signature-tea-latte-cocktail', 'Tea Latte + Cocktail'],
  'A0T+': ['Craft.T', 'craft', 'Base menu'],
  C: ['Classic Cocktail', 'classic-cocktail', 'Base menu'],
};

export function menuCode(plan, options) {
  switch (plan) {
    case 'express':
      return options.expressCocktail ? 'A0C' : 'A0';
    case 'signature':
      return (options.signatureCocktail ? 'A0TC' : 'A0T') + (options.latte ? '' : '-NL');
    case 'craft':
      return 'A0T+';
    case 'classic-cocktail':
      return 'C';
    default:
      throw new Error('Unknown plan');
  }
}

const classicCategories = {
  Highball: ['vodka_soda', 'whisky_highball', 'tequila_highball', 'americano', 'tom_collins'],
  Stirred: ['sweet_martini', 'old_fashioned', 'negroni', 'boulevardier'],
  Shaken: ['whisky_sour', 'gin_sour', 'daiquiri', 'margarita'],
  Layered: ['bourbon_sidecar', 'tequila_sunrise', 'campari_soda', 'vermouth_soda'],
};

function describeGroup(component, group) {
  const { group_id: id, client_label: label, database_items: items } = group;
  const slug = id.replaceAll('_', '-');
  if (component === 'classic_cocktails') {
    const category = Object.keys(classicCategories).find((key) => classicCategories[key].includes(id));
    if (!category) throw new Error('Missing cocktail category');
    return { id, label, category, image: 'classic-named/' + label };
  }
  if (component === 'soju_cocktails') return { id, label, category: 'Cocktail', image: 'soju/' + slug };
  if (component.endsWith('tea_lattes')) {
    const image = [
      'strawberry_tea_latte',
      'peach_tea_latte',
      'mango_tea_latte',
      'jasmine_tea_latte',
    ].includes(id)
      ? slug
      : null;
    return {
      id,
      label: component === 'craft_tea_lattes' ? items[0].item_name : label,
      category: 'Tea Latte',
      image,
    };
  }
  // Signature and Craft price both items together, but their combo is the tea item only.
  const tea = component === 'signature_craft_core';
  const item = items.find((entry) => entry.item_code.startsWith(tea ? '01LT' : '00LT'));
  if (!item) throw new Error('Missing combo code');
  return {
    id,
    label: item.item_name.replace('Cirtus', 'Citrus'),
    image: slug,
    category: id.endsWith('_refresher') ? 'Refreshers' : tea ? 'Lemon Tea' : 'Lemonade',
    comboCode: item.item_code,
  };
}

export function buildMenus(mapping) {
  return Object.fromEntries(
    mapping.menu_selections.map((menu) => {
      const groups = menu.pricing_components.flatMap((key) => {
        const component = mapping.pricing_components[key];
        return component.price_groups.map((group) => ({
          ...describeGroup(key, group),
          standard: component.customer_size_codes.standard,
        }));
      });
      const code = menu.menu_code;
      const [shortName, image, summary] = variants[code];
      return [
        code,
        {
          code,
          name: menu.display_name,
          shortName,
          image: 'assets/' + image + '.png',
          summary,
          version: mapping.schema_version,
          classic: code === 'C',
          groups,
          combos: groups.filter((g) => g.comboCode),
          toppings: Object.keys(toppings).slice(0, code === 'C' ? 0 : code === 'A0T+' ? 5 : 4),
        },
      ];
    }),
  );
}

export function newDraft() {
  return {
    sizes: ['S5', 'S7'],
    prices: {},
    offerToppings: false,
    toppings: [],
    toppingPrice: '1.00',
    offerCombo: true,
    comboId: 'passionfruit_lemonade',
    comboSize: 'S7',
    comboPrice: '3.99',
  };
}

export function cents(value) {
  if (typeof value !== 'string' || !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return amount <= 99999 ? amount : null;
}

export const dollars = (amount) => '$' + (amount / 100).toFixed(2);
export const groupSizes = (group, draft) => (group.standard ? [group.standard] : draft.sizes);

export function minimum(group, size) {
  if (group.standard) return 0;
  return (size === 'S7' ? 499 : 399) + (group.category === 'Tea Latte' ? 100 : 0);
}

export function priceValue(draft, group, size) {
  return (
    draft.prices[group.id]?.[size] ??
    (group.standard ? '15.00' : (minimum(group, size) / 100 + 1).toFixed(2))
  );
}

export function checkToppings(menu, draft) {
  if (menu.classic || !draft.offerToppings) return '';
  if (
    !draft.toppings.length ||
    draft.toppings.length > 2 ||
    draft.toppings.some((t) => !menu.toppings.includes(t))
  )
    return 'Choose one or two toppings.';
  return cents(draft.toppingPrice) === null
    ? 'Enter a topping price from $0 to $999.99, with up to two decimal places.'
    : '';
}

export function checkPrices(menu, draft) {
  for (const group of menu.groups) {
    const regular = {};
    for (const size of groupSizes(group, draft)) {
      const amount = cents(priceValue(draft, group, size));
      const min = minimum(group, size);
      if (amount === null || amount < min)
        return {
          group,
          message:
            group.label +
            ' (' +
            (group.standard ? 'standard' : sizes[size]) +
            ') needs a price from ' +
            dollars(min) +
            ' to $999.99, with up to two decimal places.',
        };
      regular[size] = amount;
    }
    if (regular.S5 > regular.S7)
      return { group, message: group.label + ' must cost at least as much for 22 oz as for 16 oz.' };
  }
  return null;
}

export function checkCombo(menu, draft) {
  if (menu.classic || !draft.offerCombo) return '';
  if (!menu.combos.some((g) => g.id === draft.comboId) || !draft.sizes.includes(draft.comboSize))
    return 'Choose an available drink and size.';
  if ((cents(draft.comboPrice) ?? 0) < 299)
    return 'Enter a combo price from $2.99 to $999.99, with up to two decimal places.';
  return '';
}

export function submission(menu, draft, revision) {
  const error =
    checkToppings(menu, draft) || checkPrices(menu, draft)?.message || checkCombo(menu, draft);
  if (error) throw new Error(error);
  const selected = !menu.classic && draft.offerToppings ? draft.toppings : [];
  const combo =
    !menu.classic && draft.offerCombo ? menu.combos.find((g) => g.id === draft.comboId) : null;
  return {
    catalog_version: menu.version,
    revision,
    menu_code: menu.code,
    sizes: menu.classic ? [] : draft.sizes,
    toppings: selected,
    topping_price_cents: selected.length ? cents(draft.toppingPrice) : null,
    price_groups: menu.groups.map((group) => ({
      group_id: group.id,
      prices: Object.fromEntries(
        groupSizes(group, draft).map((size) => [size, cents(priceValue(draft, group, size))]),
      ),
    })),
    combo: combo
      ? { drink_code: combo.comboCode, size_code: draft.comboSize, price_cents: cents(draft.comboPrice) }
      : null,
  };
}
