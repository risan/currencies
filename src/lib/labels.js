// The names of values in the data. Called while a page renders, when its language is set.
import * as m from '../paraglide/messages.js';

export const kindLabels = () => ({
  fiat: m.kind_fiat(),
  retired: m.kind_retired(),
  sdr: m.kind_sdr(),
  metal: m.kind_metal(),
  crypto: m.kind_crypto(),
});

export const frequencyLabels = () => ({
  daily: m.freq_daily(),
  weekly: m.freq_weekly(),
  monthly: m.freq_monthly(),
});

// The colors of the tags, from the ones of global.css.
export const KIND_TONES = { fiat: 'bond', retired: 'other', sdr: 'global', metal: 'money', crypto: 'equity' };
