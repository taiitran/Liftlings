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
  summarizeWorkoutHistory
} from '../training/workoutLog.js';
import { computePlayerTrainingPower } from '../training/versusPower.js';
import { esc } from './kit.js';

export const newWorkoutExercise = () => ({ name: '', mode: 'weighted', sets: 3, reps: 10, weight: 0 });

export function createWorkoutDraft(split = 'push', session = null) {
  const safeSplit = normalizeSplitId(split);
  const template = session?.exercises ?? (split === 'freestyle' ? [newWorkoutExercise()] : SPLIT_TEMPLATES[safeSplit]);
  return {
    split: safeSplit,
    programName: session?.programName || '',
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
    return createWorkoutDraft(session.split, { ...session, programName });
  }
  const routine = routines.find(item => item.id === programId && !item.deleted);
  return routine ? createWorkoutDraft('full', { ...routine, programName: routine.name }) : null;
}

function renderPrograms(db, editor) {
  const routines = (db.workoutRoutines || []).filter(item => !item.deleted).sort((a, b) => a.name.localeCompare(b.name));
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
        </div>
      </section>
    `).join('')}
    <h3>Presets</h3>
    <div class="wl-program-grid">${WORKOUT_PROGRAM_PRESETS.map(program => `
      <section class="wl-program-card">
        <h4>${esc(program.name)}</h4>
        <div class="wl-program-actions">${program.sessions.map((session, index) => `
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

function renderHistory(logs) {
  const history = summarizeWorkoutHistory(logs);
  const recent = logs.slice(-20).reverse();
  return `
    <div class="wl-summary-bar">
      <div><span class="wl-sum-kicker">7-DAY VOLUME</span><strong>${formatVolume(history.volume7d)}</strong></div>
      <div><span class="wl-sum-kicker">LIFETIME VOLUME</span><strong>${formatVolume(history.lifetimeVolume)}</strong></div>
      <div><span class="wl-sum-kicker">CURRENT STREAK</span><strong>${history.streak} ${history.streak === 1 ? 'day' : 'days'}</strong></div>
    </div>
    <h3>Recent sessions <small>· ${history.totalWorkouts} total</small></h3>
    ${recent.length ? recent.map(log => `
      <details class="wl-program-card wl-history-entry">
        <summary>
          <strong>${esc(log.programName || getSplitMeta(log.split).label)}</strong>
          <span>${esc(log.date)} · ${formatVolume(log.tonnage)}${log.cardioMinutes ? ' · ' + log.cardioMinutes + ' min' : ''}</span>
        </summary>
        <ul>${log.exercises.map(ex => `<li>${esc(ex.name)} · ${ex.mode === 'cardio'
          ? ex.minutes + ' min' + (ex.distanceMiles ? ' · ' + ex.distanceMiles + ' mi' : '')
          : ex.sets + ' × ' + ex.reps + (ex.mode === 'weighted' ? ' × ' + ex.weight + ' lbs' : '')}</li>`).join('')}</ul>
      </details>`).join('') : '<p class="wl-empty">Your sessions will appear here after you log a workout.</p>'}`;
}

export function renderWorkoutLoggerModal(db = {}, draft = createWorkoutDraft('push'), { leagueMode = 'open', tab = 'log', editor = null } = {}) {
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
        ${Object.entries({ programs: 'Programs', log: 'Log Workout', history: 'History' }).map(([id, label]) => `
          <button type="button" class="col-tab ${tab === id ? 'is-active' : ''}" aria-pressed="${tab === id}" data-wl="tab:${id}">${label}</button>
        `).join('')}
      </nav>
      <div class="col-body wl-body">
        <div id="wl-status" role="status"></div>
        ${tab === 'programs' ? renderPrograms(db, editor) : tab === 'history'
          ? renderHistory(db.workoutLogs || []) : renderWorkoutLog(draft)}
      </div>
    </div>`;
}

function renderWorkoutLog(draft) {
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
              <button type="button" class="col-btn sm" data-wl="add:weighted" ${draft.exercises.length >= SANITY_CAPS.maxExercisesPerSession ? 'disabled' : ''}>+ Lift</button>
              <button type="button" class="col-btn sm" data-wl="add:cardio" ${draft.exercises.length >= SANITY_CAPS.maxExercisesPerSession ? 'disabled' : ''}>+ Cardio</button>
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
                      <option value="weighted"${ex.mode === 'weighted' ? ' selected' : ''}>Weighted (lbs)</option>
                      <option value="bodyweight"${ex.mode === 'bodyweight' ? ' selected' : ''}>Bodyweight</option>
                      <option value="cardio"${ex.mode === 'cardio' ? ' selected' : ''}>Cardio (min)</option>
                    </select>
                    <button type="button" class="wl-rm-btn" data-wl="remove:${idx}" aria-label="Remove exercise ${idx + 1}" ${draft.exercises.length <= 1 ? 'disabled' : ''}>✕</button>
                  </div>
                  ${isCardio
                    ? `<div class="wl-ex-nums is-cardio">
                        <label><span>Minutes</span><input type="number" class="wl-input" inputmode="numeric" min="1" max="${SANITY_CAPS.maxCardioMinutes}" data-wl-field="minutes" data-wl-idx="${idx}" value="${esc(ex.minutes ?? 30)}"></label>
                        <label><span>Distance (mi)</span><input type="number" class="wl-input" inputmode="decimal" min="0" max="${SANITY_CAPS.maxCardioDistanceMiles}" step="0.01" data-wl-field="distanceMiles" data-wl-idx="${idx}" value="${esc(ex.distanceMiles ?? '')}"></label>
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
