import {
  buildMenus,
  menuCode,
  newDraft,
  sizes,
  toppings,
  cents,
  dollars,
  minimum,
  groupSizes,
  priceValue,
  checkToppings,
  checkPrices,
  checkCombo,
  submission,
} from './menu.js';
import { subscriptionForm } from './subscription.js';

const $ = (id) => document.getElementById(id);
const all = (selector) => [...document.querySelectorAll(selector)];
const show = (node, visible) => node.classList.toggle('is-hidden', !visible);
const screens = {
  menu: 'menu-page',
  toppings: 'toppings-screen',
  pricing: 'drink-pricing-screen',
  combo: 'combo-screen',
  verify: 'subscription-screen',
};
const cards = all('.plan');
const options = {
  expressCocktail: 'express-cocktail',
  latte: 'signature-tea-latte',
  signatureCocktail: 'signature-cocktail',
};
const storageKey = 'sipod.menu-selector.production.v1';
const defaults = () => ({
  step: 'menu',
  plan: 'express',
  options: { latte: true },
  accepted: false,
  drafts: {},
});
let menus, state, verification;
const current = () => menus[menuCode(state.plan, state.options)];
const draft = () => (state.drafts[state.plan] ??= newDraft());

function save() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    /* Continue in memory if storage is blocked. */
  }
}
function clearDraft() {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    /* No persistent copy. */
  }
}
function restore() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (
      saved?.version === current().version &&
      Object.hasOwn(screens, saved.step) &&
      cards.some((card) => card.dataset.plan === saved.plan) &&
      saved.options &&
      saved.drafts &&
      Object.values(saved.drafts).every(
        (d) =>
          ['S5', 'S7', 'S5,S7'].includes(d.sizes.join(',')) &&
          d.sizes.every((size) => size === 'S5' || size === 'S7') &&
          Array.isArray(d.toppings) &&
          d.prices &&
          typeof d.prices === 'object',
      )
    )
      state = saved;
  } catch {
    /* Discard unreadable data. */
  }
}

function navigate(step) {
  verification.reset();
  const menu = current(),
    data = draft();
  if (step !== 'menu' && !state.accepted) step = 'menu';
  if (menu.classic && step === 'toppings') step = 'pricing';
  if (['pricing', 'combo', 'verify'].includes(step) && checkToppings(menu, data)) step = 'toppings';
  if (['combo', 'verify'].includes(step) && checkPrices(menu, data)) step = 'pricing';
  if (step === 'verify' && checkCombo(menu, data)) step = 'combo';
  state.step = step;
  for (const [key, id] of Object.entries(screens)) show($(id), step === key);
  show($('bottom-bar'), step === 'menu');
  const render = {
    menu: renderMenu,
    toppings: renderToppings,
    pricing: renderPricing,
    combo: renderCombo,
    verify: renderSummary,
  };
  render[step]();
  save();
  window.scrollTo(0, 0);
}

function renderMenu() {
  const menu = current();
  for (const [key, id] of Object.entries(options)) $(id).checked = !!state.options[key];
  for (const card of cards) {
    const plan = card.dataset.plan;
    const selected = plan === state.plan;
    const variant = menus[menuCode(plan, state.options)];
    card.classList.toggle('selected', selected);
    card.querySelector('.plan-select').setAttribute('aria-pressed', String(selected));
    const image = card.querySelector('.plan-menu-image');
    image.src = variant.image;
    image.alt = variant.name + ' menu preview';
    card.querySelector('.plan-menu-name').textContent = variant.shortName;
    const code = card.querySelector('.plan-menu-code');
    if (code) code.textContent = variant.code;
  }
  $('menu-image').src = menu.image;
  $('menu-image').alt = menu.name + ' menu preview';
  $('preview-title').textContent = cards
    .find((c) => c.dataset.plan === state.plan)
    .querySelector('strong').textContent;
  $('preview-menu-name').textContent = menu.shortName;
  $('preview-code').textContent = menu.code;
  $('preview-caffeine').textContent = ['express', 'classic-cocktail'].includes(state.plan)
    ? 'Caffeine-free'
    : 'Caffeinated';
  $('preview-summary').textContent = menu.summary;
  show(
    $('alcohol-notice'),
    menu.groups.some((g) => g.standard),
  );
  $('selected-menu').textContent = menu.shortName;
  $('acknowledge').checked = state.accepted;
  $('confirm').textContent = 'Continue with ' + menu.shortName;
  $('confirm').disabled = !state.accepted;
  $('confirm').classList.toggle('ready', state.accepted);
  if (matchMedia('(max-width:620px)').matches)
    document.querySelector('.plan.selected').scrollIntoView({ block: 'nearest', inline: 'center' });
}

function setupMenu() {
  let opener;
  function preview(button, image) {
    opener = button;
    $('modal-image').src = image.src;
    $('modal-image').alt = image.alt;
    show($('image-modal'), true);
    $('modal-close').focus();
  }
  function close() {
    show($('image-modal'), false);
    opener?.focus();
  }
  $('modal-close').onclick = close;
  $('image-modal').onclick = (e) => {
    if (e.target === $('image-modal')) close();
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('image-modal').classList.contains('is-hidden')) close();
  });
  $('view-menu').onclick = (e) => preview(e.currentTarget, $('menu-image'));
  for (const card of cards) {
    card.querySelector('.plan-select').onclick = () => {
      if (state.plan !== card.dataset.plan) state.accepted = false;
      state.plan = card.dataset.plan;
      renderMenu();
      save();
    };
    card.querySelector('.plan-view-menu').onclick = (e) =>
      preview(e.currentTarget, card.querySelector('.plan-menu-image'));
  }
  for (const [key, id] of Object.entries(options))
    $(id).onchange = () => {
      state.options[key] = $(id).checked;
      state.accepted = false;
      renderMenu();
      save();
    };
  $('acknowledge').onchange = () => {
    state.accepted = $('acknowledge').checked;
    renderMenu();
    save();
  };
  $('confirm').onclick = () => navigate(current().classic ? 'pricing' : 'toppings');
}

function renderToppings() {
  const menu = current(),
    data = draft();
  $('toppings-menu').textContent = menu.shortName;
  $('topping-price').value = data.toppingPrice;
  $('topping-grid').innerHTML = menu.toppings
    .map(
      (name) =>
        `<label class="topping-card"><input type="checkbox" value="${name}"><img src="assets/toppings/generated/${toppings[name]}.png" alt=""><i class="selected-mark">✓</i><span>${name}</span></label>`,
    )
    .join('');
  for (const input of all('input[name=offer-toppings]'))
    input.checked = (input.value === 'yes') === data.offerToppings;
  for (const input of all('#topping-grid input')) input.checked = data.toppings.includes(input.value);
  updateToppings();
}

function updateToppings() {
  const data = draft();
  data.offerToppings = document.querySelector('[name=offer-toppings]:checked').value === 'yes';
  data.toppings = all('#topping-grid :checked').map((input) => input.value);
  data.toppingPrice = $('topping-price').value;
  for (const input of all('#topping-grid input'))
    input.disabled = !input.checked && data.toppings.length >= 2;
  show($('toppings-config'), data.offerToppings);
  const error = checkToppings(current(), data);
  $('topping-count').textContent = error || data.toppings.length + ' of 2 toppings selected.';
  $('topping-count').classList.toggle('invalid', !!error && data.toppings.length > 0);
  $('continue-to-pricing').disabled = !!error;
  save();
}

function priceField(group, size, bulk = false) {
  const min = minimum(group, size);
  const label = group.standard ? 'Price' : sizes[size];
  const name = bulk ? group.category : group.label;
  return `<div><p class="price-label">${label}</p>
    <input type="number" class="${bulk ? 'compact-price' : 'drink-price'}" min="${min / 100}" max="999.99" step="0.01" inputmode="decimal"
      data-role="${bulk ? 'category' : 'drink'}" data-category="${group.category}" data-size="${size}"
      data-group="${bulk ? '' : group.id}" aria-label="${name} ${group.standard ? '' : label + ' '}price">
    ${min ? '<p class="price-floor-note">Min. ' + dollars(min) + '</p>' : ''}</div>`;
}

function renderPricing() {
  const menu = current(),
    data = draft();
  $('pricing-step').textContent = menu.classic ? 'Step 2 of 4' : 'Step 3 of 5';
  $('drink-pricing-title').textContent = menu.classic
    ? 'Set up drink pricing'
    : 'Set up drink sizes & pricing';
  document.querySelector('.drink-pricing-wrap .toppings-intro').textContent = menu.classic
    ? 'Classic cocktails use one standard serving size. Enter a category price or customize individual drinks.'
    : 'Choose the sizes you’ll sell. A category price applies to every drink in that category. Expand it to adjust individual prices.';
  $('back-to-toppings').textContent = menu.classic ? 'Back to menu' : 'Back';
  show(document.querySelector('.size-choice'), !menu.classic);
  for (const button of all('.size-choice button')) {
    const active =
      button.dataset.size === (data.sizes.length === 2 ? 'both' : data.sizes[0] === 'S5' ? '16' : '22');
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('active', active);
  }
  const expanded = all('.customize-row[aria-expanded=true]').map(
    (b) => b.parentElement.dataset.categoryCard,
  );
  const categories = [...new Set(menu.groups.map((g) => g.category))];
  $('category-list').innerHTML = categories
    .map((category) => {
      const groups = menu.groups.filter((g) => g.category === category);
      const fields = groupSizes(groups[0], data);
      const open = expanded.includes(category);
      const rows = groups
        .map((g) => {
          const image = g.image ? 'assets/drinks/' + g.image + '.png' : menu.image;
          return `<div class="drink-row"><div class="drink-title"><img loading="lazy" class="drink-image" src="${image}" alt=""><span>${g.label}</span></div>
        ${fields.map((size) => priceField(g, size)).join('')}</div>`;
        })
        .join('');
      return `<article class="category-card ${fields.length === 1 ? 'single-size' : ''}" data-category-card="${category}">
      <div class="category-summary"><div class="category-name"><i class="category-icon">◒</i><div>${category}<small>${groups.length} drinks</small></div></div>
      ${fields.map((size) => priceField(groups[0], size, true)).join('')}</div>
      ${category === 'Cocktail' ? '<p class="category-note">Cocktails have one standard serving size.</p>' : ''}
      <button class="customize-row" type="button" aria-expanded="${open}">Customize individual drinks (${groups.length}) <span>${open ? '⌃' : '⌄'}</span></button>
      <div class="drink-list ${open ? '' : 'is-hidden'}">${rows}</div></article>`;
    })
    .join('');
  for (const input of all('.drink-price')) {
    const group = menu.groups.find((g) => g.id === input.dataset.group);
    input.value = priceValue(data, group, input.dataset.size);
  }
  for (const card of all('.category-card')) syncCategory(card);
  validatePrices();
}

function syncCategory(card) {
  for (const field of card.querySelectorAll('.compact-price')) {
    const inputs = [...card.querySelectorAll(`.drink-price[data-size="${field.dataset.size}"]`)];
    const same = inputs.every((input) => cents(input.value) === cents(inputs[0].value));
    field.value = same ? inputs[0].value : '';
    field.placeholder = same ? '' : 'Mixed';
  }
}

function validatePrices() {
  const issue = checkPrices(current(), draft());
  $('continue-to-combo').disabled = !!issue;
  $('pricing-validation').textContent = issue?.message ?? '';
  for (const card of all('.category-card')) {
    const invalid = issue?.group.category === card.dataset.categoryCard;
    card.querySelector('.customize-row').classList.toggle('invalid', invalid);
    for (const input of card.querySelectorAll('.drink-price')) {
      input.setAttribute('aria-invalid', String(issue?.group.id === input.dataset.group));
    }
  }
}

function setupPricing() {
  for (const button of all('.size-choice button'))
    button.onclick = () => {
      const data = draft();
      data.sizes =
        button.dataset.size === 'both' ? ['S5', 'S7'] : [button.dataset.size === '16' ? 'S5' : 'S7'];
      if (!data.sizes.includes(data.comboSize)) data.comboSize = data.sizes[0];
      renderPricing();
      save();
    };
  $('category-list').onclick = (e) => {
    const button = e.target.closest('.customize-row');
    if (!button) return;
    const open = button.nextElementSibling.classList.toggle('is-hidden') === false;
    button.setAttribute('aria-expanded', String(open));
    button.querySelector('span').textContent = open ? '⌃' : '⌄';
  };
  $('category-list').oninput = (e) => {
    const field = e.target,
      card = field.closest('.category-card');
    const { role, size } = field.dataset;
    const inputs =
      role === 'category' ? card.querySelectorAll(`.drink-price[data-size="${size}"]`) : [field];
    for (const input of inputs) {
      if (input !== field) input.value = field.value;
      const prices = (draft().prices[input.dataset.group] ??= {});
      prices[size] = field.value;
    }
    if (role === 'drink') syncCategory(card);
    validatePrices();
    save();
  };
}

function renderCombo() {
  const menu = current(),
    data = draft();
  $('combo-step').textContent = menu.classic ? 'Step 3 of 4' : 'Step 4 of 5';
  $('offer-combo-yes').disabled = menu.classic;
  $('offer-combo-yes').checked = !menu.classic && data.offerCombo;
  $('offer-combo-no').checked = menu.classic || !data.offerCombo;
  show($('combo-unavailable'), menu.classic);
  $('combo-drink').replaceChildren(...menu.combos.map((g) => new Option(g.label, g.id)));
  $('combo-drink').value = data.comboId;
  $('combo-size').replaceChildren(...data.sizes.map((size) => new Option(sizes[size], size)));
  $('combo-size').value = data.comboSize;
  $('combo-price').value = data.comboPrice;
  const recommended = menu.combos.find((g) => g.id === 'passionfruit_lemonade');
  if (recommended)
    $('combo-description').textContent =
      'Recommended: add a ' + sizes[data.sizes.at(-1)] + ' ' + recommended.label + ' for $3.99.';
  updateCombo();
}

function updateCombo() {
  const data = draft();
  data.offerCombo = $('offer-combo-yes').checked;
  data.comboId = $('combo-drink').value;
  data.comboSize = $('combo-size').value;
  data.comboPrice = $('combo-price').value;
  show($('combo-config'), data.offerCombo);
  const error = checkCombo(current(), data);
  $('combo-validation').textContent = error;
  $('continue-to-subscription').disabled = !!error;
  save();
}

function renderSummary() {
  const menu = current(),
    data = draft();
  const payload = submission(menu, data, 0);
  $('subscription-step').textContent = menu.classic ? 'Final step · 4 of 4' : 'Final step · 5 of 5';
  $('submission-menu').textContent = menu.name;
  $('submission-toppings').textContent = payload.toppings.length
    ? 'Toppings: ' + payload.toppings.join(', ') + ' · ' + dollars(payload.topping_price_cents) + ' each'
    : 'No toppings';
  show($('submission-toppings'), !menu.classic);
  $('submission-pricing').textContent = menu.classic
    ? 'Standard cocktail size'
    : 'Selling sizes: ' + data.sizes.map((s) => sizes[s]).join(' + ');
  const combo = menu.combos.find((g) => g.id === data.comboId);
  $('submission-combo').textContent = payload.combo
    ? 'Combo: ' +
      combo.label +
      ' · ' +
      sizes[data.comboSize] +
      ' · ' +
      dollars(payload.combo.price_cents)
    : 'No combo';
  show($('submission-combo'), !menu.classic);
  $('price-review').open = false;
  $('price-review-rows').replaceChildren(
    ...menu.groups.map((group) => {
      const row = document.createElement('tr');
      row.insertCell().textContent = group.label;
      const cell = row.insertCell();
      for (const size of groupSizes(group, data)) {
        const applied = payload.combo && group.id === data.comboId && size === data.comboSize;
        const regular = dollars(cents(priceValue(data, group, size)));
        const line = document.createElement('div');
        line.textContent = group.standard ? '' : sizes[size] + ' · ';
        if (applied) {
          const original = document.createElement('s');
          original.textContent = regular;
          const comboPrice = document.createElement('strong');
          comboPrice.textContent = 'Combo ' + dollars(payload.combo.price_cents);
          line.append('Regular ', original, document.createElement('br'), comboPrice);
        } else {
          line.append(regular);
        }
        cell.append(line);
      }
      return row;
    }),
  );
}

async function start() {
  const response = await fetch('./menu-code-mapping.json');
  if (!response.ok) throw new Error('Menu mapping unavailable');
  menus = buildMenus(await response.json());
  state = defaults();
  state.version = current().version;
  restore();
  verification = subscriptionForm(
    (revision) => submission(current(), draft(), revision),
    () => {
      clearDraft();
      return current().name;
    },
  );
  setupMenu();
  setupPricing();
  $('toppings-screen').oninput = updateToppings;
  $('combo-screen').oninput = updateCombo;
  $('back-to-menu-from-toppings').onclick = () => navigate('menu');
  $('continue-to-pricing').onclick = () => navigate('pricing');
  $('back-to-toppings').onclick = () => navigate(current().classic ? 'menu' : 'toppings');
  $('continue-to-combo').onclick = () => navigate('combo');
  $('back-to-pricing').onclick = () => navigate('pricing');
  $('continue-to-subscription').onclick = () => navigate('verify');
  $('back-to-menu').onclick = () => navigate('combo');
  $('start-over').onclick = () => location.reload();
  navigate(state.step);
}

start().catch((err) => {
  console.error(err);
  show($('menu-page'), true);
  show($('load-error'), true);
  $('load-error').textContent = 'We couldn’t load your menu. Refresh the page to try again.';
});
