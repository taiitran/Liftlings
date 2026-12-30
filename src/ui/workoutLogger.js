// Phase 6F.2: Fast Workout & Weight Logger Modal (UI builder + draft helpers).
// Pure rendering module — zero ctx.getImageData().

import {
  INTENSITY_LEVELS,
  SANITY_CAPS,
  SPLIT_TEMPLATES,
  WORKOUT_SPLITS,
  calculateSessionTotals,
  formatVolume,
  getSplitMeta,
  normalizeSplitId
} from '../training/workoutLog.js';
import { computePlayerTrainingPower } from '../training/versusPower.js';
import { esc } from './kit.js';

export function createWorkoutDraft(split = 'push') {
  const safeSplit = normalizeSplitId(split);
  const template = SPLIT_TEMPLATES[safeSplit] || SPLIT_TEMPLATES.push;
  return {
    split: safeSplit,
    note: '',
    exercises: template.map(ex => ({
      name: ex.name,
      mode: ex.mode || (safeSplit === 'cardio' ? 'cardio' : 'weighted'),
      sets: ex.sets ?? 3,
      reps: ex.reps ?? 10,
      weight: ex.weight ?? 0,
      minutes: ex.minutes ?? 25,
      intensity: ex.intensity || 'moderate'
    }))
  };
}

export function renderWorkoutLoggerModal(db = {}, draft = createWorkoutDraft('push'), { leagueMode = 'open' } = {}) {
  const totals = calculateSessionTotals(draft.exercises || []);
  const power = computePlayerTrainingPower(db, { leagueMode });
  const recentLogs = (db.workoutLogs || []).slice(-5).reverse();

  return `
    <div class="col-shell wl-shell" role="dialog" aria-modal="true" aria-label="Log Workout">
      <header class="col-header">
        <div class="col-title-block">
          <div class="col-kicker">ROLLING 7-DAY TRAINING LOG</div>
          <h2>Log Workout</h2>
        </div>
        <div class="col-stats-row">
          <span class="col-stat-chip">7d Workouts <b>${power.workouts7d}</b></span>
          <span class="col-stat-chip">7d Vol <b>${esc(formatVolume(power.volume7d))}</b></span>
          <span class="col-stat-chip ${power.prSurge ? 'is-trophy' : ''}">PWR <b>${power.powerRating}</b></span>
          <button type="button" class="col-close-btn" data-wl="close" aria-label="Close Workout Logger">✕</button>
        </div>
      </header>

      <div class="col-body wl-body">
        <div class="wl-section">
          <div class="wl-label">1. Workout Focus / Split</div>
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
            <div class="wl-label">2. Exercises Logged</div>
            <div class="wl-add-btns">
              <button type="button" class="col-btn sm" data-wl="add:weighted">+ Lift</button>
              <button type="button" class="col-btn sm" data-wl="add:cardio">+ Cardio / BW</button>
            </div>
          </div>

          <div class="wl-ex-list">
            ${(draft.exercises || []).map((ex, idx) => {
              const isCardio = ex.mode === 'cardio';
              const isBw = ex.mode === 'bodyweight';
              const rowTonnage = isCardio || isBw
                ? `${ex.mode === 'cardio' ? `${ex.minutes || 20} min` : 'Bodyweight'}`
                : formatVolume((Number(ex.sets) || 0) * (Number(ex.reps) || 0) * (Number(ex.weight) || 0));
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
                          : `<label><span>Weight (lbs)</span><input type="number" class="wl-input" inputmode="decimal" min="0" max="${SANITY_CAPS.maxWeightLb}" data-wl-field="weight" data-wl-idx="${idx}" value="${esc(ex.weight ?? 0)}"></label>`}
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
            ${totals.cardioMinutes > 0 ? `<small>+ ${totals.cardioMinutes} min cardio</small>` : ''}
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

        ${recentLogs.length
          ? `<div class="wl-recent">
              <div class="wl-label">Recent Logged Sessions</div>
              <div class="wl-recent-list">
                ${recentLogs.map(l => {
                  const sm = getSplitMeta(l.split);
                  return `<div class="wl-recent-item">
                    <span class="wl-rec-split">${esc(sm.label)}</span>
                    <span class="wl-rec-date">${esc(l.date)}</span>
                    <strong>${l.tonnage > 0 ? esc(formatVolume(l.tonnage)) : `${l.cardioMinutes || 0} min`}</strong>
                  </div>`;
                }).join('')}
              </div>
            </div>`
          : ''}
      </div>
    </div>
  `;
}
