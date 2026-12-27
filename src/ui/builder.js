import { BODY_PARTS, CATEGORIES, pickerExercises, exercises, searchExercises, findExerciseById } from '../data/exerciseDb.js';
import { REGION_THEMES, generateBadgesForWeeks, normalizeCartridge, slugify, validateCartridge } from '../data/plans/cartridge.js';
import { shortDateISO } from '../state/selectors.js';
import { button, esc } from './kit.js';

const SESSION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function createBuilderDraft(sourceRegion = null, { duplicate = false } = {}) {
  if (sourceRegion) {
    const clone = JSON.parse(JSON.stringify(normalizeCartridge(sourceRegion)));
    const isCustom = !['back-to-bodybuilding-v1', 'cinderforge-ppl-v1', 'gale-coast-ul-v1', 'timber-trail-bw-v1', 'iron-summit-v1', 'obsidian-foundry-v1'].includes(clone.id);
    const baseName = isCustom && !duplicate ? clone.regionName : `${clone.regionName} Copy`;
    const newId = isCustom && !duplicate ? clone.id : `${slugify(baseName, 'custom')}-${Date.now().toString(36).slice(-4)}`;
    return {
      isEditingExisting: isCustom && !duplicate,
      id: newId,
      regionName: baseName,
      splitType: clone.splitType || 'Custom',
      theme: clone.theme || 'verdant',
      weightUnit: clone.weightUnit || 'lb',
      weekCount: clone.weeks.length,
      sessions: clone.weeks[0].sessions.map(s => ({
        id: s.id,
        name: s.name,
        optional: !!s.optional,
        exercises: s.exercises.map(e => ({ ...e }))
      })),
      activeSessionIdx: 0,
      query: '',
      pattern: '',
      equipment: '',
      customLift: '',
      importError: ''
    };
  }
  return {
    isEditingExisting: false,
    id: `custom-${Date.now().toString(36)}`,
    regionName: '',
    splitType: 'Custom',
    theme: 'starlit',
    weightUnit: 'lb',
    weekCount: 4,
    sessions: [{ id: 'A', name: 'Session A', optional: false, exercises: [] }],
    activeSessionIdx: 0,
    query: '',
    pattern: '',
    equipment: '',
    customLift: '',
    importError: ''
  };
}

export function buildCartridgeFromDraft(draft) {
  const weekCount = Math.max(1, Math.min(12, Math.round(Number(draft.weekCount) || 4)));
  const cleanName = String(draft.regionName || '').trim() || 'Custom Region';
  const id = draft.isEditingExisting
    ? draft.id
    : `${slugify(cleanName, 'custom')}-${slugify(draft.id, 'r1').slice(-6)}`;
  const coreIds = draft.sessions.filter(s => !s.optional).map(s => s.id);
  const weeklyGoal = coreIds.length ? coreIds : [draft.sessions[0]?.id || 'A'];

  const weeks = Array.from({ length: weekCount }, (_, wi) => ({
    week: wi + 1,
    tab: `W${wi + 1}`,
    year: '',
    focus: wi === 0 ? 'Find an easy starting weight' : wi === weekCount - 1 ? 'Keep the lifts you loved' : 'Steady reps, calm control',
    effort: 'Leave 2–4 clean reps in reserve. Short visits (first 3 lifts, 1 set each) count equally.',
    warmup: 'Warm up for 5–10 minutes and do light practice sets.',
    reflection: wi === weekCount - 1 ? 'What will you keep for your next Region?' : 'What felt fun this week?',
    notes: [['Short session', 'One set of the first three exercises counts equally toward XP and Badges.']],
    sessions: draft.sessions.map(s => ({
      id: s.id,
      name: String(s.name || `Session ${s.id}`).trim(),
      optional: !!s.optional,
      exercises: s.exercises.map(e => ({
        id: e.id || slugify(e.name, 'custom-lift'),
        name: String(e.name || 'Custom lift').trim().slice(0, 65),
        sets: Math.max(1, Math.min(8, Math.round(Number(e.sets) || 1))),
        repRange: [
          Math.max(1, Math.min(120, Math.round(Number(e.repRange?.[0]) || 8))),
          Math.max(1, Math.min(120, Math.round(Number(e.repRange?.[1]) || Number(e.repRange?.[0]) || 12)))
        ],
        swapOrNote: String(e.swapOrNote || '')
      }))
    }))
  }));

  const raw = {
    schemaVersion: 1,
    id,
    title: cleanName,
    regionName: cleanName,
    kind: 'region',
    theme: REGION_THEMES[draft.theme] ? draft.theme : 'starlit',
    splitType: draft.splitType || 'Custom',
    tagline: `Custom ${weeklyGoal.join('/')} · ${weekCount} week${weekCount === 1 ? '' : 's'}`,
    weightUnit: draft.weightUnit === 'kg' ? 'kg' : 'lb',
    defaultStart: shortDateISO(new Date()),
    weeklyGoal,
    shortVersion: {
      workouts: weeklyGoal,
      exerciseCount: 3,
      setsPerExercise: 1
    },
    badges: generateBadgesForWeeks(weeks, cleanName),
    weeks
  };

  return validateCartridge(raw);
}

function reindexBuilderSessions(draft) {
  draft.sessions.forEach((session, index) => {
    const oldId = session.id;
    const newId = SESSION_LETTERS[index];
    if (session.name === `Session ${oldId}`) session.name = `Session ${newId}`;
    session.id = newId;
  });
}

export function addBuilderSession(draft) {
  if (draft.sessions.length >= SESSION_LETTERS.length) return false;
  reindexBuilderSessions(draft);
  const nextId = SESSION_LETTERS[draft.sessions.length];
  draft.sessions.push({ id: nextId, name: `Session ${nextId}`, optional: draft.sessions.length >= 2, exercises: [] });
  draft.activeSessionIdx = draft.sessions.length - 1;
  return true;
}

export function removeBuilderSession(draft, index) {
  if (draft.sessions.length <= 1 || index < 0 || index >= draft.sessions.length) return false;
  draft.sessions.splice(index, 1);
  if (draft.activeSessionIdx > index) draft.activeSessionIdx--;
  else if (draft.activeSessionIdx === index) draft.activeSessionIdx = Math.min(index, draft.sessions.length - 1);
  reindexBuilderSessions(draft);
  return true;
}

export function addExerciseToBuilderSession(draft, exIdOrName, customOptions = {}) {
  const s = draft.sessions[draft.activeSessionIdx];
  if (!s) return false;
  const found = typeof exIdOrName === 'object' ? exIdOrName : findExerciseById(exIdOrName);
  if (found) {
    s.exercises.push({
      id: found.id,
      name: found.name,
      sets: 2,
      repRange: [...found.defaultRepRange],
      swapOrNote: found.cue || ''
    });
    return true;
  }
  const custom = String(exIdOrName || '').trim().slice(0, 65);
  if (!custom) return false;
  s.exercises.push({
    id: slugify(custom, 'custom-lift'),
    name: custom,
    sets: Math.max(1, Math.min(8, Math.round(Number(customOptions.sets) || 2))),
    repRange: [Math.max(1, Math.min(120, Math.round(Number(customOptions.minReps) || 8))), Math.max(1, Math.min(120, Math.round(Number(customOptions.maxReps) || 12)))],
    swapOrNote: ''
  });
  return true;
}

export function renderBuilderResults(draft) {
  const results = searchExercises({ query: draft.query, pattern: draft.pattern, equipment: draft.equipment });
  const key = { muscle: 'primaryMuscle', pattern: 'pattern', equipment: 'equipment' }[draft.sort];
  results.sort((a, b) => (key ? a[key].localeCompare(b[key]) : 0) || a.name.localeCompare(b.name));
  return `<p class="small-note" aria-live="polite">Showing ${results.length} of ${exercises.length} exercises</p>` + (results.length ? results.map(ex => `
    <button type="button" class="swap-item" data-act="baddex:${esc(ex.id)}">
      <div class="line"><b>${esc(ex.name)}</b><span class="pill">${draft.addedExerciseId === ex.id ? 'Added ✓' : '+ Add'}</span></div>
      <div class="meta-row"><span class="pill">${esc(ex.primaryMuscle)}</span><span class="pill">${esc(ex.pattern)}</span><span class="pill">${esc(ex.equipment)}</span><span class="pill">${esc(ex.difficulty)}</span></div>
      <span class="exercise-details">Secondary: ${esc(ex.secondaryMuscles.join(', ') || 'none')} · ${esc(ex.defaultRepRange.join('–'))} reps<br>${esc(ex.cue)}</span>
    </button>`).join('') : '<p class="small-note">No matching exercises. Try clearing filters or add a custom lift below.</p>');
}

export function renderBuilderHTML(draft) {
  const activeS = draft.sessions[draft.activeSessionIdx] || draft.sessions[0];


  return `
    <p>Build a workout program for your Region. Short rules and Badge Case milestones are generated automatically.</p>
    <div class="card">
      <label>Region name
        <input id="b-name" maxlength="48" value="${esc(draft.regionName)}" placeholder="e.g. Upper / Lower Split">
      </label>
      <label>Split Type<select id="b-split">${['Full Body', 'Push / Pull / Legs', 'Upper / Lower', 'Arnold Split', 'Body-Part / Bro Split', 'Strength', 'Custom'].map(x => `<option ${draft.splitType === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <div class="grid-meta">
        <label>Weeks
          <input id="b-weeks" type="number" min="1" max="12" value="${esc(draft.weekCount)}">
        </label>
        <label>Unit
          <select id="b-unit">
            <option value="lb" ${draft.weightUnit === 'lb' ? 'selected' : ''}>lb</option>
            <option value="kg" ${draft.weightUnit === 'kg' ? 'selected' : ''}>kg</option>
          </select>
        </label>
        <label>Theme
          <select id="b-theme">
            ${Object.entries(REGION_THEMES).map(([k, v]) => `<option value="${k}" ${draft.theme === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}
          </select>
        </label>
      </div>
    </div>

    <div class="card">
      <div class="line wrap">
        <h3>Weekly sessions</h3>
        ${draft.sessions.length < 6 ? button('baddsession', '+ Session', 'btn sm') : ''}
      </div>
      <div class="tabs">
        ${draft.sessions.map((s, idx) =>
          button(`bsel:${idx}`, `${s.id}${s.optional ? ' (opt)' : ''}`, `chip sm ${idx === draft.activeSessionIdx ? 'selected' : ''}`)
        ).join('')}
      </div>
      ${activeS ? `
        <div class="grid2">
          <label>Session ${esc(activeS.id)} title
            <input id="b-sname" maxlength="36" value="${esc(activeS.name)}">
          </label>
          <label class="checkline" style="margin-top:26px">
            <input id="b-sopt" type="checkbox" ${activeS.optional ? 'checked' : ''}>
            <span>Optional bonus session</span>
          </label>
        </div>
        ${draft.sessions.length > 1 ? button(`bremsession:${draft.activeSessionIdx}`, `Remove session ${activeS.id}`, 'link') : ''}

        <h3>Exercises (${activeS.exercises.length})</h3>
        ${activeS.exercises.length ? activeS.exercises.map((ex, ei) => `
          <div class="builder-ex">
            <div class="line">
              <b>${ei + 1}. ${esc(ex.name)}</b>
              <div class="row-btns">
                ${ei > 0 ? button(`bmove:${ei}:-1`, '↑', 'chip sm') : ''}
                ${ei < activeS.exercises.length - 1 ? button(`bmove:${ei}:1`, '↓', 'chip sm') : ''}
                ${button(`bremex:${ei}`, '✕', 'chip sm')}
              </div>
            </div>
            <div class="grid3">
              <label>Sets
                <input data-bex="${ei}" data-bf="sets" type="number" min="1" max="8" value="${esc(ex.sets)}">
              </label>
              <label>Min reps
                <input data-bex="${ei}" data-bf="r0" type="number" min="1" max="120" value="${esc(ex.repRange[0])}">
              </label>
              <label>Max reps
                <input data-bex="${ei}" data-bf="r1" type="number" min="1" max="120" value="${esc(ex.repRange[1])}">
              </label>
            </div>
          </div>
        `).join('') : '<p class="small-note">No exercises yet. Add exercises to get started.</p>'}
        ${button('bopenpicker', 'Add Exercises', 'btn gold wide')}
      ` : ''}
    </div>

    <div class="card">
      <h3>Import Cartridge JSON</h3>
      <p class="small-note">Imports only the workout program. Your workout logs and pet stay untouched.</p>
      <input type="file" id="b-import-file" accept=".json,application/json" aria-label="Import cartridge JSON file">
      ${draft.importError ? `<p style="color:#8f211a"><strong>${esc(draft.importError)}</strong></p>` : ''}
    </div>

    <div class="foot">
      <div class="region-actions">
        ${button('bexport', 'Export JSON', 'btn')}
      </div>
    </div>
  `;
}

export function renderExercisePicker(draft, custom = []) {
  const list = pickerExercises(custom, { query: draft.query || '', bodyPart: draft.bodyPart || '', category: draft.category || '', sort: draft.pickerSort || 'A–Z' });
  const selected = draft.selectedExercises || [];
  const groups = new Map();
  for (const ex of list) {
    const group = draft.pickerSort === 'Body Part' ? ex.bodyPart : draft.pickerSort === 'Category' ? ex.category : ex.name[0].toUpperCase();
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(ex);
  }
  return `<div class="picker-toolbar">${button('bpnew', 'New', 'chip')}<strong>Select exercises</strong><button type="button" class="btn gold sm" data-act="bpadd" ${selected.length ? '' : 'disabled'}>Add (${selected.length})</button></div>
    <input id="bp-search" aria-label="Search exercises" placeholder="Search exercises..." value="${esc(draft.query || '')}">
    <div class="picker-filters"><select id="bp-body" aria-label="Body Part"><option value="">Any Body Part</option>${BODY_PARTS.map(x => `<option ${draft.bodyPart === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><select id="bp-category" aria-label="Category"><option value="">Any Category</option>${CATEGORIES.map(x => `<option ${draft.category === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>${button('bpsort', `↑↓ ${draft.pickerSort || 'A–Z'}`, 'chip sm')}</div>
    <p class="small-note" aria-live="polite">${list.length} exercises</p><div class="picker-list">${[...groups].map(([group, entries]) => `<section id="letter-${esc(group)}"><h3 class="picker-group">${esc(group)}</h3>${entries.map(ex => `<div class="picker-row ${selected.includes(ex.id) ? 'selected' : ''}"><button type="button" class="picker-choice" data-act="bptoggle:${esc(ex.id)}" aria-pressed="${selected.includes(ex.id)}"><span class="picker-badge">${selected.includes(ex.id) ? '✓' : esc(ex.category[0])}</span><span><strong>${esc(ex.name)}</strong><small>${esc(ex.bodyPart)}</small></span></button>${button(`bpinfo:${ex.id}`, '?', 'chip sm')}</div>`).join('')}</section>`).join('')}</div>${(!draft.pickerSort || draft.pickerSort === 'A–Z') ? `<nav class="letter-rail" aria-label="Jump to letter">${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => `<a href="#letter-${c}">${c}</a>`).join('')}</nav>` : ''}`;
}

export function renderNewExercise(draft) {
  return `<label>Name<input id="bp-new-name" placeholder="Add Name" maxlength="65" value="${esc(draft.newExerciseName || '')}"></label><h3>Body Part</h3><div class="body-pills">${BODY_PARTS.map(x => button(`bpbody:${x}`, esc(x), `chip ${draft.newExerciseBody === x ? 'selected' : ''}`)).join('')}</div><label>Category<select id="bp-new-category"><option value="">Select a category</option>${CATEGORIES.map(x => `<option ${draft.newExerciseCategory === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
}
