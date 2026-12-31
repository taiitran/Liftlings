import { DOTS_DIVISIONS, KG_PER_LB } from '../training/weighIn.js';
import { esc } from './kit.js';

export function renderWeighInFields(trainer) {
  const kg = trainer.bodyweightLbs > 550;
  const weight = trainer.bodyweightLbs == null ? '' : Number((trainer.bodyweightLbs * (kg ? KG_PER_LB : 1)).toFixed(4));
  return `<fieldset class="creator-fieldset weigh-in"><legend>Fitathlon weigh-in</legend>
    <div class="weigh-in-fields">
      <label>Bodyweight<input type="number" step="any" inputmode="decimal" name="bodyweight" value="${esc(weight)}"></label>
      <label>Unit<select name="weightUnit"><option value="lbs"${kg ? '' : ' selected'}>lbs</option>
        <option value="kg"${kg ? ' selected' : ''}>kg</option></select></label>
      <label>DOTS division<select name="dotsDivision"${trainer.dotsDivisionChosen ? ' data-chosen="true"' : ''}>${Object.entries(DOTS_DIVISIONS).map(([value, label]) =>
        `<option value="${value}"${trainer.dotsDivision === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
    </div>
    <p class="small-note">66–550 lbs or 30–250 kg. A weigh-in is required for DOTS events.</p>
  </fieldset>`;
}

export function renderWeighInForm(trainer) {
  return `<form class="card" data-weigh-in>${renderWeighInFields(trainer)}
    <p class="warn" data-weigh-in-error role="status"></p>
    <button class="btn" type="submit">Save weigh-in</button>
  </form>`;
}
