const api = 'https://stagingcore.sipod.com/rest/v1/marketing/menu-selector';
const $ = (id) => document.getElementById(id);
const show = (node, visible) => node.classList.toggle('is-hidden', !visible);

async function request(path, method, body, controller) {
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(api + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok) {
      const error = new Error('Menu request failed');
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function errorMessage(status, writing) {
  if (status === 404)
    return 'This subscription is unavailable. Check the six-digit ID or contact SiPod.';
  if (status === 409)
    return 'The menu or its status has changed. Find the subscription again and review it before submitting.';
  if (status === 429) return 'Too many requests. Wait a minute, then find the subscription again.';
  if (status === 400)
    return writing
      ? 'Check your selections and prices, then try again.'
      : 'Enter a six-digit subscription ID.';
  return writing
    ? 'We couldn’t confirm whether your menu was saved. Find the subscription again before retrying.'
    : 'We couldn’t check your subscription. Check your connection and try again.';
}

export function subscriptionForm(getPayload, onSuccess) {
  const id = $('subscription-id'),
    lookup = $('lookup-subscription'),
    form = $('subscription-form');
  const submit = $('submit-selection'),
    confirm = $('details-confirmation'),
    overwrite = $('overwrite-confirmation');
  const status = $('lookup-status');
  let verified = null,
    pending = null,
    writing = false,
    complete = false;

  function update() {
    id.disabled = writing;
    lookup.disabled = writing || !!pending;
    lookup.textContent = pending ? 'Finding…' : 'Find subscription';
    $('back-to-menu').disabled = writing;
    const editable =
      verified?.can_edit && verified.subscription_id === id.value && !writing && !complete;
    confirm.disabled = !editable;
    overwrite.disabled = !editable || !verified?.has_submission;
    submit.disabled = !editable || !confirm.checked || (verified.has_submission && !overwrite.checked);
    submit.textContent = writing
      ? 'Submitting…'
      : verified?.has_submission && verified.can_edit
        ? 'Replace selection'
        : 'Submit selection';
  }

  function reset(message = '') {
    pending?.abort();
    pending = null;
    verified = null;
    show($('subscription-details'), false);
    confirm.checked = false;
    overwrite.checked = false;
    status.textContent = message;
    status.classList.remove('pending');
    update();
  }

  async function find() {
    if (writing || pending || complete) return;
    const value = id.value;
    if (!/^\d{6}$/.test(value)) {
      reset('Enter a six-digit subscription ID.');
      id.focus();
      return;
    }
    reset();
    const controller = new AbortController();
    pending = controller;
    update();
    status.classList.add('pending');
    status.textContent = 'Looking up your subscription…';
    try {
      const result = await request('/lookup', 'POST', { subscription_id: value }, controller);
      if (pending !== controller || id.value !== value) return;
      if (
        result?.subscription_id !== value ||
        !Number.isSafeInteger(result.revision) ||
        result.revision < 0 ||
        typeof result.can_edit !== 'boolean' ||
        result.has_submission !== Boolean(result.revision)
      )
        throw new Error('Invalid lookup response');
      verified = result;
      $('store-name').textContent = result.store_name || 'Unavailable';
      $('store-address').textContent = result.address || 'Unavailable';
      $('store-email').textContent = result.email || 'Unavailable';
      $('details-title').textContent = result.can_edit ? 'Confirm your subscription' : 'Menu locked';
      show($('subscription-details'), true);
      show(confirm.closest('label'), result.can_edit);
      show($('overwrite-warning'), result.can_edit && result.has_submission);
      status.textContent = result.can_edit
        ? ''
        : 'SiPod has confirmed this menu. Contact SiPod if you need to make changes.';
    } catch (error) {
      if (pending === controller) reset(errorMessage(error.status, false));
    } finally {
      if (pending === controller) {
        pending = null;
        status.classList.remove('pending');
        update();
      }
    }
  }

  window.addEventListener('pageshow', (event) => {
    if (event.persisted && !writing && !complete) reset();
  });
  id.oninput = () => reset();
  id.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      find();
    }
  };
  lookup.onclick = find;
  confirm.onchange = overwrite.onchange = update;
  form.onsubmit = async (e) => {
    e.preventDefault();
    update();
    if (submit.disabled || writing || complete) return;
    const { subscription_id, revision } = verified;
    writing = true;
    update();
    try {
      const payload = getPayload(revision);
      const result = await request(
        '/submissions/' + subscription_id,
        'PUT',
        payload,
        new AbortController(),
      );
      if (
        result?.success !== true ||
        result.subscription_id !== subscription_id ||
        result.menu_code !== payload.menu_code ||
        result.revision !== revision + 1 ||
        result.status !== 'PENDING'
      )
        throw new Error('Unconfirmed submission');
      complete = true;
      const name = onSuccess();
      $('receipt').textContent = name + ' was saved for subscription ' + subscription_id + '.';
      show(form, false);
      show($('submission-result'), true);
      $('submission-result').focus();
    } catch (error) {
      reset(errorMessage(error.status, true));
      status.scrollIntoView({ block: 'center' });
    } finally {
      writing = false;
      update();
    }
  };
  id.value = '';
  return { reset };
}
