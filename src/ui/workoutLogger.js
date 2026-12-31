import {
  CARDIO_PRESETS, POWER_LIFTS, STRENGTH_EQUIPMENT, VOLUME_PRESETS, fitathlonPowerLifts
} from '../training/fitathlonCourses.js';
import { fitathlonLogModes, FITATHLON_EVENTS } from '../training/fitathlon.js';
// Phase 6F.2: Fast Workout & Weight Logger Modal (UI builder + draft helpers).
// Pure rendering module — zero ctx.getImageData().

import {
  INTENSITY_LEVELS,
  MAX_ROUTINE_NAME,
  SANITY_CAPS,
  SPLIT_TEMPLATES,
  WORKOUT_SPLITS,
  WORKOUT_PROGRAM_PRESETS,
  calculateSessionTotals,
  formatVolume,
  getSplitMeta,
  normalizeSplitId,
  sanitizeExerciseEntry,
  summarizeWorkoutHistory,
  todaysWorkout,
  workoutProgress
} from '../training/workoutLog.js';
import { computePlayerTrainingPower } from '../training/versusPower.js';
import { esc } from './kit.js';

export const newWorkoutExercise = () => ({ name: '', mode: 'weighted', sets: 3, reps: 10, weight: 0 });
const formatRecordWeight = weight => `${weight.toLocaleString('en-US', { maximumFractionDigits: 1 })} lbs`;

export function fitathlonExerciseOptions(rules, course) {
  if (course === 'power') return Object.fromEntries(fitathlonPowerLifts(rules).map(id => [id, POWER_LIFTS[id].name]));
  if (course === 'stamina') return Object.fromEntries(Object.entries(CARDIO_PRESETS).map(([id, preset]) => [id, preset.name]));
  const lifts = Object.entries(VOLUME_PRESETS).filter(([, lift]) => rules.volumeEquipment !== 'free' || lift.equipment !== 'machine');
  return { ...Object.fromEntries(lifts.map(([id, lift]) => [id, lift.name])), custom: 'Custom strength lift' };
}

export function newFitathlonExercise(rules, course, choice = Object.keys(fitathlonExerciseOptions(rules, course))[0]) {
  if (course === 'stamina') {
    const { name, fields } = CARDIO_PRESETS[choice];
    return { name, mode: 'cardio', course, cardioPreset: choice, minutes: 25,
      ...Object.fromEntries(Object.entries(fields).map(([key, [, value]]) => [key, value])) };
  }
  const lift = VOLUME_PRESETS[choice];
  return { ...newWorkoutExercise(), course, preset: choice, name: lift?.name || '',
    equipment: lift?.equipment || 'free', reps: course === 'power' ? 1 : 10 };
}

export function createWorkoutDraft(split = 'push', session = null) {
  const safeSplit = normalizeSplitId(split);
  const template = session?.exercises ?? (split === 'freestyle' ? [newWorkoutExercise()] : SPLIT_TEMPLATES[safeSplit]);
  return {
    split: safeSplit,
    programName: session?.programName || '',
    ...(session?.programId ? { programId: session.programId, programSession: session.programSession } : {}),
    note: '',
    exercises: template.map(ex => ({
      ...newWorkoutExercise(),
      ...ex,
      weight: 0,
      minutes: ex.minutes ?? 25,
      intensity: ex.intensity || 'moderate'
    }))
  };
}

export function workoutProgramDraft(routines, programId, sessionIndex) {
  const preset = WORKOUT_PROGRAM_PRESETS.find(item => item.id === programId);
  const session = preset?.sessions[sessionIndex];
  if (session) {
    const programName = preset.sessions.length > 1 ? `${preset.name} · ${session.name}` : preset.name;
    return createWorkoutDraft(session.split, { ...session, programName, programId, programSession: sessionIndex });
  }
  const routine = routines.find(item => item.id === programId && !item.deleted);
  return routine ? createWorkoutDraft('full', { ...routine, programName: routine.name, programId, programSession: 0 }) : null;
}

export function todaysWorkoutDraft(db, now) {
  const session = todaysWorkout(db, now);
  return createWorkoutDraft(session.split, session);
}

export function workoutStationView(action, db) {
  switch (action) {
    case 'lab-today': return { tab: 'today' };
    case 'lab-coach': return { tab: 'programs' };
    case 'lab-progress': return { tab: 'progress' };
    case 'lab-lift': return { tab: 'log', draft: todaysWorkoutDraft(db) };
    case 'lab-cardio': return { tab: 'log', draft: createWorkoutDraft('cardio') };
    default: return null;
  }
}

function renderToday(db) {
  const logs = db.workoutLogs || [];
  const session = todaysWorkout(db);
  const { daily, daysTrained, recentRecords } = workoutProgress(logs);
  const { streak, totalWorkouts } = summarizeWorkoutHistory(logs);
  const milestone = Math.floor(totalWorkouts / 10) * 10 || 1;
  const recentMilestone = daily.some(day => day.date === logs[milestone - 1]?.date);
  return `
    <section class="wl-program-card wl-section">
      <h3>Today’s Scheduled Workout</h3>
      <strong>${esc(session.programName)}</strong>
      <ul>${session.exercises.map(ex => `<li>${esc(ex.name)} · ${ex.mode === 'cardio'
        ? ex.minutes + ' min' : ex.sets + ' × ' + ex.reps}</li>`).join('')}</ul>
      ${session.completedToday ? '<p>Today’s session is logged.</p>' : ''}
      <div class="wl-program-actions"><button type="button" class="col-btn gold" data-wl="start-today">Start Today’s Workout</button></div>
    </section>
    <section class="wl-program-card wl-section">
      <h3>What’s New</h3>
      <p>Current streak · ${streak} ${streak === 1 ? 'day' : 'days'}</p>
      <p>Weekly goal · ${daysTrained} / ${session.weeklyGoal} training days${daysTrained >= session.weeklyGoal ? ' · Goal reached' : ''}</p>
      ${recentMilestone ? `<p>${milestone === 1 ? 'First workout logged' : milestone + ' workouts logged'}</p>` : ''}
      ${recentRecords.length ? `<ul>${recentRecords.map(pr => `<li>New PR · ${esc(pr.name)} · heaviest ${formatRecordWeight(pr.heaviest)}</li>`).join('')}</ul>`
        : totalWorkouts ? '' : '<p>Your first workout starts your training history.</p>'}
    </section>`;
}

function renderPrograms(db, editor) {
  const routines = (db.workoutRoutines || []).filter(item => !item.deleted).sort((a, b) => a.name.localeCompare(b.name));
  const activeId = todaysWorkout(db).programId;
  const activate = id => id === activeId ? '<span class="wl-active-program">Active program</span>'
    : `<button type="button" class="col-btn" data-wl="activate:${id}">Set active</button>`;
  return `
    <div class="wl-sec-head">
      <h3>Custom routines</h3>
      <button type="button" class="col-btn gold" data-wl="routine-new">New routine</button>
    </div>
    ${editor ? renderRoutineEditor(editor) : ''}
    ${!editor && !routines.length ? '<p class="wl-empty">No custom routines yet.</p>' : ''}
    ${routines.map(routine => `
      <section class="wl-program-card">
        <h4>${esc(routine.name)}</h4>
        <p>${routine.exercises.map(ex => `${esc(ex.name)} · ${ex.sets} × ${ex.reps}`).join('<br>')}</p>
        <div class="wl-program-actions">
          <button type="button" class="col-btn gold" data-wl="program:${routine.id}" aria-label="Log ${esc(routine.name)}">Log workout</button>
          <button type="button" class="col-btn" data-wl="routine-edit:${routine.id}" aria-label="Edit ${esc(routine.name)}">Edit</button>
          ${activate(routine.id)}
        </div>
      </section>
    `).join('')}
    <h3>Presets</h3>
    <div class="wl-program-grid">${WORKOUT_PROGRAM_PRESETS.map(program => `
      <section class="wl-program-card">
        <h4>${esc(program.name)}</h4>
        <div class="wl-program-actions">${activate(program.id)}${program.sessions.map((session, index) => `
          <button type="button" class="col-btn" data-wl="program:${program.id}:${index}" aria-label="Log ${esc(program.name)}${program.sessions.length > 1 ? ' · ' + esc(session.name) : ''}">${esc(program.sessions.length === 1 ? 'Log workout' : session.name)}</button>
        `).join('')}</div>
      </section>
    `).join('')}</div>`;
}

function renderRoutineEditor(editor) {
  return `
    <form class="wl-program-card wl-routine-editor" data-wl-routine>
      <h4>${editor.id ? 'Edit routine' : 'New routine'}</h4>
      <label>Routine name<input class="wl-input" data-routine-name value="${esc(editor.name)}" maxlength="${MAX_ROUTINE_NAME}" required></label>
      ${editor.exercises.map((ex, index) => `
        <div class="wl-routine-row">
          <label>Exercise<input class="wl-input" data-routine-row="${index}" data-routine-field="name" value="${esc(ex.name)}" maxlength="${SANITY_CAPS.maxExerciseNameLen}" required></label>
          <label>Sets<input class="wl-input" data-routine-row="${index}" data-routine-field="sets" type="number" min="1" max="${SANITY_CAPS.maxSetsPerExercise}" value="${esc(ex.sets)}" required></label>
          <label>Reps<input class="wl-input" data-routine-row="${index}" data-routine-field="reps" type="number" min="1" max="${SANITY_CAPS.maxRepsPerSet}" value="${esc(ex.reps)}" required></label>
          <button type="button" class="wl-rm-btn" data-wl="routine-remove:${index}" aria-label="Remove target exercise ${index + 1}" ${editor.exercises.length <= 1 ? 'disabled' : ''}>✕</button>
        </div>
      `).join('')}
      <div class="wl-program-actions">
        <button type="button" class="col-btn" data-wl="routine-add" ${editor.exercises.length >= SANITY_CAPS.maxExercisesPerSession ? 'disabled' : ''}>Add exercise</button>
        <button type="button" class="col-btn" data-wl="routine-cancel">Cancel</button>
        <button type="submit" class="col-btn gold">Save routine</button>
        ${editor.id && !editor.confirmDelete ? '<button type="button" class="col-btn" data-wl="routine-delete">Delete routine</button>' : ''}
      </div>
      ${editor.confirmDelete ? `
        <p>Delete ${esc(editor.name)}? Your logged workouts will stay in History.</p>
        <div class="wl-program-actions">
          <button type="button" class="col-btn" data-wl="routine-keep">Keep routine</button>
          <button type="button" class="col-btn gold" data-wl="routine-confirm-delete">Delete routine</button>
        </div>` : ''}
    </form>`;
}

function renderHistory(logs, { summary = true } = {}) {
  const history = summarizeWorkoutHistory(logs);
  const entries = [...logs].reverse();
  const renderEntry = log => `
      <details class="wl-program-card wl-history-entry">
        <summary>
          <strong>${esc(log.programName || getSplitMeta(log.split).label)}</strong>
          <span>${esc(log.date)} · ${formatVolume(log.tonnage)}${log.cardioMinutes ? ' · ' + log.cardioMinutes + ' min' : ''}</span>
        </summary>
        <ul>${log.exercises.map(ex => `<li>${esc(ex.name)} · ${ex.mode === 'cardio'
          ? ex.minutes + ' min' + (ex.distanceMiles ? ' · ' + ex.distanceMiles + ' mi' : '') + (ex.calories ? ' · ' + ex.calories + ' kcal' : '')
          : ex.sets + ' × ' + ex.reps + (ex.mode === 'weighted' ? ' × ' + ex.weight + ' lbs' : '')}</li>`).join('')}</ul>
      </details>`;
  return `
    ${summary ? `<div class="wl-summary-bar">
      <div><span class="wl-sum-kicker">7-DAY VOLUME</span><strong>${formatVolume(history.volume7d)}</strong></div>
      <div><span class="wl-sum-kicker">LIFETIME VOLUME</span><strong>${formatVolume(history.lifetimeVolume)}</strong></div>
      <div><span class="wl-sum-kicker">CURRENT STREAK</span><strong>${history.streak} ${history.streak === 1 ? 'day' : 'days'}</strong></div>
    </div>` : ''}
    <h3>Recent sessions <small>· ${history.totalWorkouts} total</small></h3>
    ${entries.length ? entries.slice(0, 20).map(renderEntry).join('')
      : '<p class="wl-empty">Your sessions will appear here after you log a workout.</p>'}
    ${entries.length > 20 ? `<details class="wl-program-card wl-history-entry">
      <summary>Earlier sessions (${entries.length - 20})</summary>
      ${entries.slice(20).map(renderEntry).join('')}
    </details>` : ''}`;
}

function renderProgress(logs) {
  const { personalRecords, daily, lifetimeVolume, volume7d } = workoutProgress(logs);
  const max = Math.max(1, ...daily.map(day => day.volume));
  return `
    <h3>PRs &amp; Progress</h3>
    <div class="wl-summary-bar">
      <div><span class="wl-sum-kicker">7-DAY VOLUME</span><strong>${formatVolume(volume7d)}</strong></div>
      <div><span class="wl-sum-kicker">LIFETIME TONNAGE</span><strong>${formatVolume(lifetimeVolume)}</strong></div>
    </div>
    <section class="wl-program-card wl-section">
      <h4>Daily lifting volume</h4>
      <ul class="wl-volume-chart">
        ${daily.map(day => `<li><span>${day.date.slice(5).replace('-', '/')}</span>
          <meter min="0" max="${max}" value="${day.volume}" aria-label="${day.date} lifting volume"></meter>
          <span>${formatVolume(day.volume)}</span></li>`).join('')}
      </ul>
    </section>
    <h3>All-time lift records</h3>
    ${personalRecords.length ? `<div class="wl-program-grid">${personalRecords.map(pr => `
      <section class="wl-program-card wl-section">
        <h4>${esc(pr.name)}</h4>
        <p>Heaviest · ${formatRecordWeight(pr.heaviest)}<br>
        Best set volume · ${formatRecordWeight(pr.bestSetVolume)}<br>
        Estimated 1RM · ${formatRecordWeight(pr.estimated1RM)}</p>
      </section>`).join('')}</div>` : '<p class="wl-empty">Log a weighted lift to set your first record.</p>'}
    ${renderHistory(logs, { summary: false })}`;
}

const selectable = (choices, selected) => Object.entries(choices).map(([value, label]) =>
  `<option value="${esc(value)}"${selected === value ? ' selected' : ''}>${esc(label)}</option>`).join('');

function renderFitathlonLogger(draft, rules) {
  const course = rules.course || rules.events[0];
  const modes = fitathlonLogModes({ events: [course] });
  const presets = fitathlonExerciseOptions(rules, course);
  const helper = {
    power: 'Best set per preset lift counts. Use 1–8 reps and log the weight in pounds.',
    volume: 'Log up to 35 working sets per day. Enter dumbbell weight per hand.',
    stamina: 'Choose a cardio template and enter its duration and intensity.'
  }[course];
  const numeric = (idx, ex, field, label, step = 'any') =>
    `<label><span>${label}</span><input type="number" class="wl-input" inputmode="decimal" step="${step}"
      data-wl-field="${field}" data-wl-idx="${idx}" value="${esc(ex[field] ?? '')}"></label>`;
  return `<h3>${FITATHLON_EVENTS[course]}</h3>
    ${rules.events.length === 3 ? `<div class="wl-split-row" role="group" aria-label="Fitathlon course">
      ${rules.events.map(event => `<button class="col-btn sm" type="button" data-wl="course:${event}"
        aria-pressed="${event === course}">${FITATHLON_EVENTS[event]}</button>`).join('')}
    </div>` : ''}
    <p class="small-note">${helper}</p>
    <div class="wl-ex-list">${draft.exercises.map((ex, idx) => `<div class="wl-ex-row" data-wl-idx="${idx}">
      <div class="wl-ex-top"><label>Preset<select class="wl-input" data-wl-field="preset" data-wl-idx="${idx}"
        aria-label="${course === 'stamina' ? 'Cardio' : 'Lift'} preset ${idx + 1}">
        ${selectable(presets, ex.cardioPreset || ex.preset)}</select></label>
        <button type="button" class="wl-rm-btn" data-wl="remove:${idx}" aria-label="Remove exercise ${idx + 1}"
          ${draft.exercises.length === 1 ? 'disabled' : ''}>✕</button></div>
      ${ex.preset === 'custom' ? `<div class="wl-ex-nums">
        <label><span>Exercise name</span><input class="wl-input" data-wl-field="name" data-wl-idx="${idx}"
          maxlength="${SANITY_CAPS.maxExerciseNameLen}" value="${esc(ex.name)}"></label>
        <label><span>Equipment</span><select class="wl-input" data-wl-field="equipment" data-wl-idx="${idx}">
          ${selectable(Object.fromEntries(Object.entries(STRENGTH_EQUIPMENT).filter(([id]) => rules.volumeEquipment !== 'free' || id !== 'machine')), ex.equipment)}
        </select></label></div>` : ''}
      <div class="wl-ex-nums">
      ${modes.includes('cardio') ? numeric(idx, ex, 'minutes', 'Minutes') + Object.entries(CARDIO_PRESETS[ex.cardioPreset].fields)
        .map(([field, [label]]) => numeric(idx, ex, field, label)).join('') :
        numeric(idx, ex, 'sets', 'Sets', '1') + numeric(idx, ex, 'reps', 'Reps', '1') + numeric(idx, ex, 'weight', 'Weight (lbs)')}
      </div>
      <p class="wl-fit-error" data-wl-error="${idx}" role="alert" hidden></p>
    </div>`).join('')}</div>
    <div class="wl-actions">
      <button type="button" class="col-btn sm" data-wl="add:${modes[0]}" ${draft.exercises.length >= SANITY_CAPS.maxExercisesPerSession ? 'disabled' : ''}>
        ${modes.includes('cardio') ? '+ Cardio' : '+ Lift'}</button>
      <button type="button" class="col-btn" data-wl="close">Back to lobby</button>
      <button type="button" class="col-btn gold" data-wl="save">Save Workout Log →</button>
    </div>`;
}

export function renderWorkoutLoggerModal(db = {}, draft = createWorkoutDraft('push'), { leagueMode = 'open', tab = 'log', editor = null, courseFilter = null } = {}) {
  const power = computePlayerTrainingPower(db, { leagueMode });
  return `
    <div class="col-shell wl-shell">
      <header class="col-header">
        <div class="col-title-block"><h2 id="wl-title">Workout Lab</h2></div>
        <div class="col-stats-row">
          <span class="col-stat-chip ${power.prSurge ? 'is-trophy' : ''}">Versus PWR <b>${power.powerRating}</b></span>
          <button type="button" class="col-close-btn" data-wl="close" aria-label="Close Workout Lab">✕</button>
        </div>
      </header>
      <nav class="col-tabs wl-tabs" aria-label="Workout Lab">
        ${Object.entries(courseFilter ? { log: 'Log Workout' } : { today: 'Today', programs: 'Programs', log: 'Log Workout', progress: 'Progress', history: 'History' }).map(([id, label]) => `
          <button type="button" class="col-tab ${tab === id ? 'is-active' : ''}" aria-pressed="${tab === id}" data-wl="tab:${id}">${label}</button>
        `).join('')}
      </nav>
      <div class="col-body wl-body${courseFilter ? ' wl-fitathlon' : ''}">
        <div id="wl-status" role="status"></div>
        ${{
          today: () => renderToday(db),
          programs: () => renderPrograms(db, editor),
          history: () => renderHistory(db.workoutLogs || []),
          progress: () => renderProgress(db.workoutLogs || []),
          log: () => renderWorkoutLog(draft, courseFilter)
        }[tab]()}
      </div>
    </div>`;
}

function renderWorkoutLog(draft, courseFilter) {
  if (courseFilter) return renderFitathlonLogger(draft, courseFilter);
  const modes = ['weighted', 'bodyweight', 'cardio'];
  const totals = calculateSessionTotals(draft.exercises);
  return `
        <div class="wl-section">
          <div class="wl-sec-head"><div class="wl-label">${draft.programName ? esc(draft.programName) : 'Workout focus'}</div>
            <button type="button" class="col-btn sm" data-wl="split:freestyle">Freestyle</button></div>
          <div class="wl-split-row" role="group" aria-label="Workout split">
            ${WORKOUT_SPLITS.map(s => `
              <button type="button" class="wl-split-chip ${draft.split === s.id ? 'is-active' : ''}" data-wl="split:${esc(s.id)}">
                <strong>${esc(s.label)}</strong>
                <small>${esc(s.bonus)}</small>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="wl-section">
          <div class="wl-sec-head">
            <div class="wl-label">Exercises</div>
            <div class="wl-add-btns">
              ${modes.includes("weighted") ? `<button type="button" class="col-btn sm" data-wl="add:weighted" ${draft.exercises.length >= SANITY_CAPS.maxExercisesPerSession ? 'disabled' : ''}>+ Lift</button>` : ""}
              ${modes.includes("cardio") ? `<button type="button" class="col-btn sm" data-wl="add:cardio" ${draft.exercises.length >= SANITY_CAPS.maxExercisesPerSession ? 'disabled' : ''}>+ Cardio</button>` : ""}
            </div>
          </div>

          <div class="wl-ex-list">
            ${(draft.exercises || []).map((ex, idx) => {
              const isCardio = ex.mode === 'cardio';
              const isBw = ex.mode === 'bodyweight';
              const rowTonnage = isCardio ? `${sanitizeExerciseEntry(ex).minutes} min`
                : isBw ? 'Bodyweight' : formatVolume(sanitizeExerciseEntry(ex).tonnage);
              return `
                <div class="wl-ex-row" data-wl-idx="${idx}">
                  <div class="wl-ex-top">
                    <input type="text" class="wl-input wl-name" data-wl-field="name" data-wl-idx="${idx}" value="${esc(ex.name || '')}" placeholder="Exercise name" maxlength="${SANITY_CAPS.maxExerciseNameLen}" aria-label="Exercise name ${idx + 1}">
                    <select class="wl-input wl-mode" data-wl-field="mode" data-wl-idx="${idx}" aria-label="Mode for exercise ${idx + 1}">
                      ${modes.includes("weighted") ? `<option value="weighted"${ex.mode === 'weighted' ? ' selected' : ''}>Weighted (lbs)</option>` : ""}
                      ${modes.includes("bodyweight") ? `<option value="bodyweight"${ex.mode === 'bodyweight' ? ' selected' : ''}>Bodyweight</option>` : ""}
                      ${modes.includes("cardio") ? `<option value="cardio"${ex.mode === 'cardio' ? ' selected' : ''}>Cardio (min)</option>` : ""}
                    </select>
                    <button type="button" class="wl-rm-btn" data-wl="remove:${idx}" aria-label="Remove exercise ${idx + 1}" ${draft.exercises.length <= 1 ? 'disabled' : ''}>✕</button>
                  </div>
                  ${isCardio
                    ? `<div class="wl-ex-nums is-cardio">
                        <label><span>Minutes</span><input type="number" class="wl-input" inputmode="numeric" min="1" max="${SANITY_CAPS.maxCardioMinutes}" data-wl-field="minutes" data-wl-idx="${idx}" value="${esc(ex.minutes ?? 30)}"></label>
                        <label><span>Distance (mi)</span><input type="number" class="wl-input" inputmode="decimal" min="0" max="${SANITY_CAPS.maxCardioDistanceMiles}" step="0.01" data-wl-field="distanceMiles" data-wl-idx="${idx}" value="${esc(ex.distanceMiles ?? '')}"></label>
                        <label><span>Calories (kcal)</span><input type="number" class="wl-input" inputmode="numeric" min="0" max="${SANITY_CAPS.maxCardioCalories}" data-wl-field="calories" data-wl-idx="${idx}" value="${esc(ex.calories ?? '')}"></label>
                        <label><span>Intensity</span>
                          <select class="wl-input" data-wl-field="intensity" data-wl-idx="${idx}">
                            ${INTENSITY_LEVELS.map(lv => `<option value="${lv.id}"${ex.intensity === lv.id ? ' selected' : ''}>${lv.label}</option>`).join('')}
                          </select>
                        </label>
                        <div class="wl-row-total" data-wl-row-tonnage="${idx}">${esc(rowTonnage)}</div>
                      </div>`
                    : `<div class="wl-ex-nums">
                        <label><span>Sets</span><input type="number" class="wl-input" inputmode="numeric" min="1" max="${SANITY_CAPS.maxSetsPerExercise}" data-wl-field="sets" data-wl-idx="${idx}" value="${esc(ex.sets ?? 3)}"></label>
                        <label><span>Reps</span><input type="number" class="wl-input" inputmode="numeric" min="1" max="${SANITY_CAPS.maxRepsPerSet}" data-wl-field="reps" data-wl-idx="${idx}" value="${esc(ex.reps ?? 10)}"></label>
                        ${isBw
                          ? `<div class="wl-bw-pill">Bodyweight</div>`
                          : `<label><span>Weight (lbs)</span><input type="number" class="wl-input" inputmode="decimal" min="0" step="0.1" max="${SANITY_CAPS.maxWeightLb}" data-wl-field="weight" data-wl-idx="${idx}" value="${esc(ex.weight ?? 0)}"></label>`}
                        <div class="wl-row-total" data-wl-row-tonnage="${idx}">${esc(rowTonnage)}</div>
                      </div>`}
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="wl-summary-bar" aria-live="polite">
          <div>
            <span class="wl-sum-kicker">SESSION TONNAGE</span>
            <strong id="wl-live-tonnage">${esc(formatVolume(totals.tonnage))}</strong>
            <small id="wl-live-cardio" ${totals.cardioMinutes ? '' : 'hidden'}>${totals.cardioMinutes} min cardio</small>
          </div>
          <div>
            <span class="wl-sum-kicker">TOTAL SETS</span>
            <strong id="wl-live-sets">${totals.totalSets}</strong>
          </div>
          <div>
            <span class="wl-sum-kicker">ANTI-CHEAT CAPS</span>
            <small>Max ${SANITY_CAPS.maxWeightLb.toLocaleString()} lb · ${SANITY_CAPS.maxRepsPerSet} reps · ${SANITY_CAPS.maxCountedSessionsPerDay}/day</small>
          </div>
        </div>

        <div class="wl-actions">
          <button type="button" class="col-btn" data-wl="close">Cancel</button>
          <button type="button" class="col-btn gold" data-wl="save">Save Workout Log →</button>
        </div>

  `;
}
