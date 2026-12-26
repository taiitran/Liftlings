import { PATTERNS, EQUIPMENT, searchExercises, findExerciseById } from '../data/exerciseDb.js';
import { REGION_THEMES, generateBadgesForWeeks, normalizeCartridge, slugify, validateCartridge } from '../data/plans/cartridge.js';
import { shortDateISO } from '../state/selectors.js';
import { button, esc } from './kit.js';

const SESSION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function createBuilderDraft(sourceRegion = null) {
  if (sourceRegion) {
    const clone = JSON.parse(JSON.stringify(normalizeCartridge(sourceRegion)));
    const isCustom = !['back-to-bodybuilding-v1', 'cinderforge-ppl-v1', 'gale-coast-ul-v1', 'timber-trail-bw-v1'].includes(clone.id);
    const baseName = isCustom ? clone.regionName : `${clone.regionName} Copy`;
    const newId = isCustom ? clone.id : `${slugify(baseName, 'custom')}-${Date.now().toString(36).slice(-4)}`;
    return {
      isEditingExisting: isCustom,
      id: newId,
      regionName: baseName,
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
    regionName: 'My Custom Region',
    theme: 'starlit',
    weightUnit: 'lb',
    weekCount: 4,
    sessions: [
      {
        id: 'A',
        name: 'Session A',
        optional: false,
        exercises: [
          { id: 'incline-machine-press', name: 'Incline machine press', sets: 2, repRange: [8, 12], swapOrNote: '' },
          { id: 'chest-supported-t-bar-row', name: 'Chest-supported T-bar row', sets: 2, repRange: [8, 12], swapOrNote: '' },
          { id: 'leg-press', name: 'Leg press', sets: 2, repRange: [10, 15], swapOrNote: '' }
        ]
      },
      {
        id: 'B',
        name: 'Session B',
        optional: false,
        exercises: [
          { id: 'close-grip-lat-pulldown', name: 'Close-grip lat pulldown', sets: 2, repRange: [8, 12], swapOrNote: '' },
          { id: 'flat-machine-chest-press', name: 'Flat machine chest press', sets: 2, repRange: [8, 12], swapOrNote: '' },
          { id: 'dumbbell-romanian-deadlift', name: 'Dumbbell Romanian deadlift', sets: 2, repRange: [8, 12], swapOrNote: '' }
        ]
      }
    ],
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

export function addBuilderSession(draft) {
  if (draft.sessions.length >= SESSION_LETTERS.length) return false;
  const used = new Set(draft.sessions.map(s => s.id));
  const nextId = SESSION_LETTERS.find(l => !used.has(l));
  if (!nextId) return false;
  draft.sessions.push({
    id: nextId,
    name: `Session ${nextId}`,
    optional: draft.sessions.length >= 2,
    exercises: []
  });
  draft.activeSessionIdx = draft.sessions.length - 1;
  return true;
}

export function addExerciseToBuilderSession(draft, exIdOrName) {
  const s = draft.sessions[draft.activeSessionIdx];
  if (!s) return false;
  const found = findExerciseById(exIdOrName);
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
    sets: 2,
    repRange: [8, 12],
    swapOrNote: ''
  });
  return true;
}

export function renderBuilderHTML(draft, allRegions) {
  const activeS = draft.sessions[draft.activeSessionIdx] || draft.sessions[0];
  const results = searchExercises({
    query: draft.query,
    pattern: draft.pattern,
    equipment: draft.equipment
  }).slice(0, 14);

  const cloneOpts = allRegions.map(r =>
    `<option value="${esc(r.id)}">${esc(r.regionName)}</option>`
  ).join('');

  return `
    <p>Create your own Region from scratch or duplicate an existing program. Short rules and Badge Case milestones are generated automatically.</p>
    <div class="card">
      <label>Duplicate an existing Region (optional)
        <div class="stack-row" style="margin-top:4px">
          <select id="b-clone">${cloneOpts}</select>
          ${button('bclone', 'Duplicate', 'btn sm')}
        </div>
      </label>
      <label>Region name
        <input id="b-name" maxlength="48" value="${esc(draft.regionName)}" placeholder="e.g. Harbor Strength">
      </label>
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
        `).join('') : '<p class="small-note">No exercises yet. Pick from the library or add a custom lift below.</p>'}
      ` : ''}
    </div>

    <div class="card">
      <h3>Add from Exercise Library</h3>
      <input id="b-search" placeholder="Search press, row, squat, band..." value="${esc(draft.query)}" maxlength="60">
      <div class="grid2">
        <select id="b-pat" aria-label="Filter by pattern">
          <option value="">All patterns</option>
          ${PATTERNS.map(p => `<option value="${p}" ${draft.pattern === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select>
        <select id="b-eq" aria-label="Filter by equipment">
          <option value="">All equipment</option>
          ${EQUIPMENT.map(e => `<option value="${e}" ${draft.equipment === e ? 'selected' : ''}>${e}</option>`).join('')}
        </select>
      </div>
      <div class="swap-list" id="b-results">
        ${results.length ? results.map(ex => `
          <button type="button" class="swap-item" data-act="baddex:${esc(ex.id)}">
            <div class="line"><b>${esc(ex.name)}</b><span class="pill">+ Add</span></div>
            <div class="meta-row">
              <span class="pill">${esc(ex.pattern)}</span>
              <span class="pill">${esc(ex.equipment)}</span>
              <span class="pill">${esc(ex.primaryMuscle)}</span>
            </div>
          </button>
        `).join('') : '<p class="small-note">No matching exercises. Try clearing filters or add a custom lift below.</p>'}
      </div>
      <label>Or add a custom movement
        <div class="actions wrap" style="margin-top:4px">
          <input id="b-custom" maxlength="65" placeholder="e.g. Sled push" value="${esc(draft.customLift)}" style="flex:1;margin:0">
          ${button('baddcustom', 'Add lift', 'btn sm')}
        </div>
      </label>
    </div>

    <div class="card">
      <h3>Import Cartridge JSON</h3>
      <p class="small-note">Imports only the workout program. Your workout logs and pet stay untouched.</p>
      <input type="file" id="b-import-file" accept=".json,application/json" aria-label="Import cartridge JSON file">
      ${draft.importError ? `<p style="color:#8f211a"><strong>${esc(draft.importError)}</strong></p>` : ''}
    </div>

    <div class="foot">
      <div class="region-actions">
        ${button('bsave', 'Save Region', 'btn gold')}
        ${button('bexport', 'Export JSON', 'btn')}
      </div>
      ${button('regions', 'Back to Regions', 'btn wide')}
    </div>
  `;
}
