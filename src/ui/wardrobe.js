import { ACCENTS, ARCHETYPE_BY_BUILD, BUILDS, GEAR, HAIR, HAIR_COLORS, GENDERS, EYES, OUTFITS, PANTS, SKIN, SLOTS, appearance, hairFor } from '../data/wardrobe.js';
import { CHARACTERS, LIFTLINGS } from '../data/sprites.js';
import { wardrobe } from '../state/wardrobe.js';
import { getLeadLiftling, getLevel } from '../state/selectors.js';
import { getEvolvedSpeciesId, getSpecies } from '../data/creatures.js';
import { actorFrame, dressed, createAtlas, drawEmoteBubble } from '../world/sprites.js';
import { onDollLoad } from '../world/doll.js';
import { onLiftlingLoad } from '../world/partnerArt.js';
import { button, esc, npcAvatar, partnerImage, renderTrainerAvatar } from './kit.js';

// One shared portrait clock. Detached modals retain no animation callbacks.
export function startPortraits() {
  const atlas = createAtlas(128);
  const painted = new WeakMap();
  function draw() {
    if (document.hidden) return;
    for (const bubble of document.querySelectorAll('canvas[data-emote]')) {
      if (painted.has(bubble)) continue;
      drawEmoteBubble(bubble.getContext('2d'), 0, 50, bubble.dataset.emote);
      painted.set(bubble, true);
    }
    for (const canvas of document.querySelectorAll('canvas[data-look],canvas[data-pet-art]')) {
      if (!canvas.getClientRects().length) continue;
      const { sprite, look, petArt, item, dir = 'down' } = canvas.dataset;
      const key = (look || item) + dir + (sprite || petArt);
      if (painted.get(canvas) === key) continue;
      const base = petArt ? LIFTLINGS[petArt] : CHARACTERS[sprite];
      if (!base?.facing) continue;
      const img = actorFrame(atlas, dressed(base, petArt ? item : JSON.parse(look)), dir);
      if (!img) continue;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      painted.set(canvas, key);
    }
  }
  const timer = setInterval(draw, 85);
  const unsubscribeDoll = onDollLoad(draw);
  const unsubscribeLiftling = onLiftlingLoad(draw);
  document.addEventListener('input', draw);
  if (import.meta.hot) import.meta.hot.dispose(() => {
    clearInterval(timer);
    unsubscribeDoll();
    unsubscribeLiftling();
    document.removeEventListener('input', draw);
  });
}

function stage(markup) {
  return `<div class="fitting">
    <button type="button" data-turn="-1" aria-label="Rotate left">◀</button>
    <div class="fitting-model">${markup}</div>
    <button type="button" data-turn="1" aria-label="Rotate right">▶</button>
  </div>`;
}

export function tabs(options, selected) {
  return `<div class="look-tabs">${Object.entries(options).map(([id, label]) =>
    `<button type="button" data-panel="${id}" aria-pressed="${id === selected}">${label}</button>`).join('')}</div>`;
}

const dice = `<svg viewBox="0 0 16 16" width="23" height="23" aria-hidden="true" shape-rendering="crispEdges">
  <path fill="#1d2439" d="M3 0h10v1h2v2h1v10h-1v2h-2v1H3v-1H1v-2H0V3h1V1h2z"/>
  <path fill="#fffef2" d="M3 1h10v1h1v1h1v9h-1v1H2v-1H1V3h1V2h1z"/>
  <path fill="#a0acc5" d="M2 12h12v2H3v-1H2z"/>
  <path fill="#29304b" d="M3 3h3v3H3zm7 0h3v3h-3zM3 8h3v3H3zm7 0h3v3h-3z"/>
  <path fill="#de5348" d="M7 6h2v2H7z"/></svg>`;
const titleCase = text => text[0].toUpperCase() + text.slice(1);
const directions = ['down', 'right', 'up', 'left'];

function gearChoices(slot, locks, gender) {
  const opts = slot === 'outfit' ? {} : { none: 'None' };
  for (const [id, item] of Object.entries(GEAR)) {
    const available = locks ? !locks[id] : !item.cost && !item.badges && !item.visits && !item.stamps && !item.chapters && !item.fitathlon;
    if (slot === item.slot && available) opts[id] = OUTFITS[gender][id] || item.label;
  }
  return opts;
}

export function editor(person, basics, locks) {
  const rival = Boolean(person.archetype);
  const prefix = rival ? 'rival' : 'trainer';
  const look = appearance(person.appearance, person);
  if (rival) look.bodyType = Object.keys(BUILDS).find(build => ARCHETYPE_BY_BUILD[build] === person.archetype);
  const model = rival ? npcAvatar('rival', person) : renderTrainerAvatar(person);
  const stepper = (key, title, options = gearChoices(key, locks, look.gender)) => {
    const current = look.equipped?.[key] ?? look[key];
    const ids = Object.keys(options);
    const arrow = n => `<button type="button" data-step="${n}" aria-label="${n < 0 ? 'Previous' : 'Next'} ${title}">${n < 0 ? '◀' : '▶'}</button>`;
    return `<div class="look-step">
      <label for="${prefix}-${key}">${title}</label>${arrow(-1)}
      <div><select ${key === 'skinTone' ? `style="--skin:${SKIN[current]}"` : ''} id="${prefix}-${key}" name="${prefix}.${key}">
        ${ids.map(id => `<option value="${id}"${id === current ? ' selected' : ''}>${options[id]}</option>`).join('')}
      </select><small>${ids.indexOf(current) + 1} / ${ids.length}</small></div>${arrow(1)}</div>`;
  };
  const colors = (key, title, palette) => `<fieldset class="creator-fieldset tones">
    <legend>${title} <span>${titleCase(look[key])}</span></legend>
    <div>${Object.entries(palette).map(([id, hex]) => `<label title="${titleCase(id)}">
      <input type="radio" name="${prefix}.${key}" value="${id}" aria-label="${titleCase(id)}" ${look[key] === id ? 'checked' : ''}>
      <span style="--tone:${hex}"></span></label>`).join('')}</div>
    </fieldset>`;
  return `<div class="look-editor" data-editor="${prefix}">
    <div class="look-top">
      <div class="portrait-controls">
        <div class="portrait-box">
          <div class="fitting-model">${model}</div>
          <button type="button" data-roll aria-label="Randomize ${prefix} appearance" title="Randomize">${dice}</button>
          <div class="rotation"><button type="button" data-turn="-1" aria-label="Rotate left">◀</button>
            <span aria-live="polite">Front</span><button type="button" data-turn="1" aria-label="Rotate right">▶</button></div>
        </div>
        <fieldset class="creator-fieldset gender-toggle"><legend class="sr-only">Gender</legend>
          ${Object.entries(GENDERS).map(([id, label]) => `<label>
            <input type="radio" name="${prefix}.gender" value="${id}" ${look.gender === id ? 'checked' : ''}>
            <span><b aria-hidden="true">${id === 'boy' ? '♂' : '♀'}</b>${label}</span></label>`).join('')}
        </fieldset>
      </div>
      <div class="look-identity">${basics}</div>
    </div>
    <div class="look-steps">
      ${rival ? stepper('bodyType', 'Style', BUILDS) : ''}
      ${stepper('skinTone', 'Skin', Object.fromEntries(Object.keys(SKIN).map(id => [id, titleCase(id)])))}
      ${stepper('hairStyle', 'Hair', HAIR[look.gender])}
      ${rival ? '' : stepper('outfit', 'Outfit') + stepper('hat', 'Hat') + stepper('eyewear', 'Face') + stepper('back', 'Acc.')}
    </div>
    <div class="look-colors">
      ${colors('eyeColor', 'Eyes', EYES)}
      ${colors('hairColor', 'Hair', HAIR_COLORS)}
      ${colors('shirtColor', 'Shirt', ACCENTS)}
      ${colors('pantsColor', 'Pants', PANTS)}
      ${colors('accentColor', 'Acc. Color', ACCENTS)}
    </div>
  </div>`;
}

export function readLook(fields, prefix) {
  const values = Object.fromEntries(Object.entries(fields).filter(([name]) => name.startsWith(prefix + '.'))
    .map(([name, value]) => [name.split('.')[1], value]));
  return appearance(values, prefix === 'trainer' ? {} : { archetype: ARCHETYPE_BY_BUILD[values.bodyType] || 'lifter' });
}

export function updatePreview(form, input) {
  const area = input.closest('[data-editor]');
  if (!area) return;
  if (input.matches('.identity-choice select')) input.nextElementSibling.textContent = input.selectedOptions[0].textContent;
  const role = area.dataset.editor;
  const model = area.querySelector('.fitting-model canvas');
  if (input.name === role + '.gender') {
    const hair = area.querySelector('select[name$=".hairStyle"]');
    const selected = hairFor(input.value, hair.value);
    hair.replaceChildren(...Object.entries(HAIR[input.value]).map(([id, label]) => new Option(label, id, false, id === selected)));
    const outfit = area.querySelector('select[name$=".outfit"]');
    if (outfit) {
      for (const option of outfit.options) option.textContent = OUTFITS[input.value][option.value] || GEAR[option.value]?.label || option.textContent;
    }
  }
  const fields = Object.fromEntries(new FormData(form));
  const look = readLook(fields, role);
  for (const select of area.querySelectorAll('.look-step select')) {
    select.nextElementSibling.textContent = (select.selectedIndex + 1) + ' / ' + select.length;
    if (select.name.endsWith('.skinTone')) select.style.setProperty('--skin', SKIN[look.skinTone]);
  }
  for (const row of area.querySelectorAll('.tones')) {
    row.querySelector('legend span').textContent = titleCase(row.querySelector(':checked').value);
  }
  model.dataset.look = JSON.stringify(look);
  if (role === 'rival') model.dataset.sprite = ARCHETYPE_BY_BUILD[look.bodyType];
}

export function fittingClick(target) {
  const tab = target.closest('[data-panel]');
  if (tab) {
    const row = tab.parentElement;
    for (const btn of row.children) btn.setAttribute('aria-pressed', String(btn === tab));
    for (const pane of row.parentElement.querySelectorAll(':scope > [data-pane]')) pane.hidden = pane.dataset.pane !== tab.dataset.panel;
  }
  const turn = target.closest('[data-turn]');
  if (turn) {
    const stage = turn.closest('.portrait-box,.fitting');
    for (const canvas of stage.querySelectorAll('canvas')) {
      const idx = directions.indexOf(canvas.dataset.dir || 'down');
      const dir = canvas.dataset.dir = directions[(idx + Number(turn.dataset.turn) + 4) % 4];
      const caption = stage.querySelector('.rotation span');
      if (caption) caption.textContent = ({ down: 'Front', right: 'Right', up: 'Back', left: 'Left' })[dir];
    }
  }
  const step = target.closest('[data-step]');
  if (step) {
    const select = step.parentElement.querySelector('select');
    select.selectedIndex = (select.selectedIndex + Number(step.dataset.step) + select.length) % select.length;
    select.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const roll = target.closest('[data-roll]');
  if (roll) {
    const area = roll.closest('[data-editor]');
    // Only roll visible, owned choices. Keep names, gender and Guild roles.
    const index = length => Math.floor(Math.random() * length);
    for (const select of area.querySelectorAll('.look-step select')) select.selectedIndex = index(select.length);
    for (const row of area.querySelectorAll('.tones')) {
      const inputs = row.querySelectorAll('input');
      inputs[index(inputs.length)].checked = true;
    }
    updatePreview(roll.form, roll);
  }
}

export function renderWardrobe(db, slot = 'hat') {
  const lead = getLeadLiftling(db);
  const { locks, balance } = wardrobe(db);
  const active = slot === 'partner' ? lead?.accessory || 'none' : db.trainer.appearance.equipped[slot];
  const model = id => slot === 'partner' ? partnerImage({ ...lead, accessory: id }, lead?.nickname)
    : renderTrainerAvatar({ ...db.trainer, appearance: { ...db.trainer.appearance, equipped: { ...db.trainer.appearance.equipped, [slot]: id } } });
  const ids = Object.keys(GEAR).filter(id => GEAR[id].slot === slot);
  if (slot !== 'outfit') ids.unshift('none');
  return `<div class="gear-room">
    ${stage(renderTrainerAvatar(db.trainer) + (lead ? partnerImage(lead, lead.nickname, '', true) : ''))}
    <div class="line wrap"><strong>${slot === 'partner' ? esc(lead?.nickname) : esc(db.trainer.name)}</strong>
      <span class="pill accent">${balance} Guild Stamp${balance === 1 ? '' : 's'} left</span></div>
    <div class="look-tabs">${Object.entries(SLOTS).map(([id, label]) =>
      `<button type="button" aria-pressed="${slot === id}" data-act="wardrobe:${id}">${label}</button>`).join('')}</div>
    <div class="gear-list">${ids.map(id => {
      const item = GEAR[id];
      const locked = locks[id];
      const buy = locked && item.cost && balance >= item.cost;
      const action = id === active ? 'Equipped' : buy ? 'Buy · ' + item.cost + (item.cost === 1 ? ' Stamp' : ' Stamps') : locked || 'Equip';
      return `<button type="button" class="gear-item" aria-pressed="${id === active}"
        data-act="${buy ? 'buygear' : 'equipgear'}:${slot}:${id}" ${id === active || locked && !buy ? 'disabled' : ''}>
        ${model(id)}<strong>${OUTFITS[db.trainer.appearance.gender][id] || item?.label || 'None'}</strong><small>${action}</small></button>`;
    }).join('')}</div>
    <p class="small-note">Earn Guild Stamps from Story chapters. Gear is cosmetic and never changes battle stats.</p>
    ${slot === 'partner' && lead && getSpecies(lead.speciesId)?.evolvesTo ? `
      <div class="line wrap" style="margin-top:10px">
        <span class="small-note">${lead.preventEvolution ? 'Evolution is paused for ' + esc(lead.nickname || 'your partner') + '.' : 'Evolve automatically when reaching the next stage.'}</span>
        <div class="party-btns tight">
          ${!lead.preventEvolution && getEvolvedSpeciesId(lead.speciesId, getLevel(db)) !== lead.speciesId
            ? button(`pevonow:${lead.uid}`, 'Evolve Now', 'btn gold sm')
            : ''}
          ${button(`pevolock:${lead.uid}`, lead.preventEvolution ? 'Unlock Evolution' : 'Prevent Evolution', 'btn sm')}
        </div>
      </div>
    ` : ''}
  </div>`;
}
