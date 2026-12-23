#!/usr/bin/env node
// Keep the field placeholders of a dashboard across an UPDATE.
//
//   node scripts/keep-placeholders.mjs <dir of the dashboard as it was>
//
// An update writes every dialog fresh, and the generator leaves `placeholder=""` — the texts
// („Welches Fahrrad?") are made once, in the first build, and applied by apply-placeholders.mjs from
// `.placeholder-suggestions.json`. The update neither brought that file along nor ran the applier, so
// every update emptied every dialog's placeholders (found 23.12.2026; it had always been so).
//
// This script collects what the dashboard HAD, from two sources, and writes it as the suggestions
// file of the new tree (so the next update finds it too); apply-placeholders.mjs runs right after.
//   1. the old dialogs themselves — what people saw; wins
//   2. the old `.placeholder-suggestions.json` — for fields the old dialog had not shown
// It invents nothing. A dashboard that has neither is reported as such (last line, read by the update).

import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const SUGGESTIONS_FILE = '.placeholder-suggestions.json';
const DIALOGS_DIR = 'src/components/dialogs';
const ID_PATTERN = /id="([a-z_][a-z0-9_]*)"/gi;
const FILLED_PATTERN = /placeholder="([^"]+)"/g;
const MAX_BACKSCAN = 250;       // the applier's own distance: a text is read back where it was put

/** `{ key: text }` of one dialog source: every filled placeholder with the nearest id before it. */
export function harvest(src) {
  const ids = [...src.matchAll(ID_PATTERN)].map(m => ({ offset: m.index, key: m[1] }));
  const out = {};
  for (const m of src.matchAll(FILLED_PATTERN)) {
    let owner = null;
    for (let i = ids.length - 1; i >= 0; i--) {
      if (ids[i].offset >= m.index) continue;
      if (m.index - ids[i].offset <= MAX_BACKSCAN) owner = ids[i].key;
      break;
    }
    if (owner && !(owner in out)) out[owner] = m[1];
  }
  return out;
}

async function main() {
  const old = process.argv[2];
  if (!old) { console.log('[keep-placeholders] usage: keep-placeholders.mjs <old dashboard dir>'); return; }

  let stored = {};
  try {
    const parsed = JSON.parse(await readFile(join(old, SUGGESTIONS_FILE), 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) stored = parsed;
  } catch { /* no file, or not JSON: the dialogs are the other source */ }

  let names = [];
  try { names = (await readdir(join(old, DIALOGS_DIR))).filter(n => n.endsWith('Dialog.tsx')).sort(); } catch { /* no dialogs */ }

  const kept = {};
  let fromDialogs = 0, fromFile = 0;
  for (const name of new Set([...names, ...Object.keys(stored).filter(n => n.endsWith('.tsx'))])) {
    let seen = {};
    if (names.includes(name)) {
      try { seen = harvest(await readFile(join(old, DIALOGS_DIR, name), 'utf8')); } catch { /* unreadable: the file's entry stands */ }
    }
    const filed = stored[name] && typeof stored[name] === 'object' ? stored[name] : {};
    const fields = {};
    for (const [k, v] of Object.entries(filed)) if (typeof v === 'string' && v.trim() && !(k in seen)) { fields[k] = v; fromFile++; }
    for (const [k, v] of Object.entries(seen)) { fields[k] = v; fromDialogs++; }
    if (Object.keys(fields).length) kept[name] = fields;
  }

  const total = fromDialogs + fromFile;
  if (total > 0) await writeFile(SUGGESTIONS_FILE, JSON.stringify(kept, null, 2), 'utf8');
  // one line the update reads: how many texts, from where, over how many dialogs it looked at
  console.log(`[keep-placeholders] kept=${total} from_dialogs=${fromDialogs} from_file=${fromFile} dialogs=${names.length}`);
}

if (process.argv[1] && process.argv[1].endsWith('keep-placeholders.mjs')) {
  main().catch(err => { console.log(`[keep-placeholders] failed: ${String(err && err.message || err).slice(0, 200)}`); });
}
