// Auto-generated. Per-entity form-enhancements config for "Ausleihen".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["geraet", {"row": ["person_vorname", "person_nachname"]}, {"row": ["ausleihdatum", "rueckgabedatum"], "cols": "1fr 1fr"}, "notiz"],
  defaults: {
    'ausleihdatum': { kind: 'today' },
    'rueckgabedatum': { kind: 'todayOffset', days: 14 },
  },
  computed: {
    '_ausleihe_dauer_tage': { kind: 'dateDiff', from: 'ausleihdatum', to: 'rueckgabedatum', unit: 'days' },
  },
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
