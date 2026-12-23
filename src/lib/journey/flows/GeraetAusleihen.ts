/**
 * useGeraetAusleihenFlow — the plumbing of the flow « Gerät ausleihen », generated from the plan.
 *
 * Writes `ausleihen`: asks `notiz`, `geraet`, `person_vorname`, `person_nachname`; sets `ausleihdatum` itself.
Changes `geraete`: the record to change is picked (`flow.pick('geraete')`), the form is prefilled with its values; ; sets `zustand` itself.
 * The hook OWNS: the form(s) with exactly these fields and the plan's required
 * ingredients, one record search per picked field (columns and filter from
 * the plan), and the submit plan with its fixed and derived values. A page
 * that only calls `flow.submit.run()` cannot write a field the plan does not
 * know — there is no way to spell it.
 *
 * YOU decide what a person notices, through the options:
 *   steps     which wizard step asks which field (default: one step per pick,
 *             then one for the typed fields, then "Prüfen" = step 4)
 *   items     how a search hit is displayed per pick (title, subtitle, status …)
 *   initial   prefills for typed fields
 *   messages  the sentence for an empty required field, per field
 *
 *   const flow = useGeraetAusleihenFlow({
 *     steps: { geraete: 1, geraet: 2, notiz: 3, person_vorname: 3, person_nachname: 3 },
 *     items: { geraet: r => ({ id: r.id, title: fieldText(r, 'bezeichnung') }) },
 *   });
 *   <IntentWizardShell forms={flow.forms} draftKey={flow.draftKey} …>
 *     <EntitySelectStep {...flow.picks.geraet.select} {...flow.pick('geraet')} />
 *     // the record this flow changes: <EntitySelectStep {...flow.picks.geraete.select} {...flow.pick('geraete')} />
 *     <Bound form={flow.forms.ausleihen} name="notiz" />
 *     <Bound form={flow.forms.ausleihen} name="person_vorname" />
 *     <Bound form={flow.forms.ausleihen} name="person_nachname" />
 *     <StepNav onNext={() => flow.validateStep(n)} />
 *     {!flow.submit.done && <SummaryStep forms={flow.formList} submit={flow.submit} />}
 *     {flow.submit.result && <SuccessStep result={flow.submit.result} forms={flow.formList} submit={flow.submit} undo={flow.undo} />}
 *   </IntentWizardShell>
 */
import { replaceRoute, routeHash } from '@/lib/host';
import { useEffect, useRef, useState } from 'react';
import { readJourneyExtra, writeJourneyExtra } from '@/lib/journey/draft';
import { DOOR_PARENTS, nounOne } from '@/config/plan';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import {
  useStepForm, useJourneySubmit, useRecordSearch,
  fieldText, fieldLookup, fieldLookups, fieldNumber, fieldDate, fieldRef,
  todayIso, nowIso, isEmptyValue, policyFixedValue, withPickPolicy, usePolicyVersion,  type StepForm, type JourneyRecord, type RefContext, type SelectItemLike, type FormValues, type PlanStep, type PlanContext, type SummaryItem,} from '@/lib/journey';
import { servicePort } from '@/services/journeyPort';
import { readOnly } from '@/lib/journey/port';
import { requestWizardStep } from '@/lib/journey/useStepForm';
import { reportReadFailure } from '@/lib/journey/readFailures';
import { pickHint, whereSentence, type PickWhere } from '@/lib/journey/policy';
import { labelOf, optionsOf, type EntityKey } from '@/lib/journey/rules';
import { entityLabel } from '@/lib/journey/rules';

export type GeraetAusleihenFieldKey = 'geraet' | 'geraete' | 'notiz' | 'person_nachname' | 'person_vorname';

export interface GeraetAusleihenForms {
  ausleihen: StepForm<'ausleihen'>;
  geraete: StepForm<'geraete'>;
}

// Alias so the option generics stay readable.
type Key = GeraetAusleihenFieldKey;

export interface GeraetAusleihenFlowOptions {
  /** field → wizard step that asks it; drives „Ändern“ links and answer chips. */
  steps?: Partial<Record<Key, number>>;
  initial?: Partial<Record<Key, unknown>>;
  messages?: Partial<Record<Key, string>>;
  /** How a search hit reads — the card's title/subtitle/status per pick. */
  items?: {
    geraet?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
    geraete?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
  };
  /** A page-side narrowing per pick, on top of the plan's filter (J-3): the
   *  questions of the picked event, the open ones — `r => fieldRef(r, 'veranstaltung') === eventId`. */
  where?: {
    geraet?: (record: JourneyRecord) => boolean;
    geraete?: (record: JourneyRecord) => boolean;
  };
  /** The plan's checks BEFORE the write (custom-block spec, step 2: they had no way into the send — the page may
   *  not call useJourneySubmit next to its hook): fresh reads, the sentence that refuses, or null. */
  check?: (ctx: PlanContext) => Promise<string | null | undefined> | string | null | undefined;
}

const DEFAULT_STEPS: Record<string, number> = {"geraet": 2, "geraete": 1, "notiz": 3, "person_nachname": 3, "person_vorname": 3};
/** The door a page of this flow reads through — one stable object, no write on it. */
const flowReadPort = readOnly(servicePort);

export const GERAETAUSLEIHEN_REVIEW_STEP = 4;
// a label of the plan in the page's language
function labelIn(m: Record<string, string>): string {
  const l = (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'de';
  return m[l.slice(0, 2)] ?? m.de ?? Object.values(m)[0] ?? '';
}
// the counter-action (plan: undo) — what puts the changed record back
const UNDO_SETS: Record<string, unknown> = {"zustand": "frei"};

function fromPick<T>(pick: { recordOf(id: string): JourneyRecord | undefined }, form: StepForm, field: string, read: (r: JourneyRecord) => T): T | undefined {
  const id = form.get(field);
  const rec = typeof id === 'string' && id ? pick.recordOf(id) : undefined;
  return rec ? read(rec) : undefined;
}
// local calendar day — the ISO-string of a Date is UTC and flips the date in the evening (J-7)
function isoDaysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Returns T, not Partial<T>: a Record's index signature is already "maybe
// absent", and Partial<Record<string, string>> does not assign to the
// Record<string, string> useStepForm wants (tsc, live 23.09.2026 — eight
// errors, one per hook, caught only in the sandbox build).
function only<T extends Record<string, unknown>>(obj: T | undefined, keys: string[]): T | undefined {
  if (!obj) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out as T;
}

function hasValues(form: StepForm, keys: readonly string[] = form.keys): boolean {
  return keys.some(k => !isEmptyValue(form.values[k]));
}
// The picked record as `?record=<id>` in the address — a reload or a shared
// address opens the flow on the same record (J-8). replaceState: no navigation.
function mirrorRecordParam(id: string | null): void {
  try {
    const [base, query = ''] = routeHash().split('?');
    const q = new URLSearchParams(query);
    if (id) q.set('record', id); else q.delete('record');
    const qs = q.toString();
    replaceRoute(`${base.slice(1)}${qs ? `?${qs}` : ''}`);
  } catch {
    /* ignore */
  }
}

export function useGeraetAusleihenFlow(options: GeraetAusleihenFlowOptions = {}) {
  const steps = { ...DEFAULT_STEPS, ...(options.steps ?? {}) } as Record<string, number>;
  const [geraeteTargetId, setGeraeteTargetId] = useState<string | null>(null);
  const ausleihen = useStepForm('ausleihen', {
    fields: ["notiz", "geraet", "person_vorname", "person_nachname"],
    steps: only(steps, ["notiz", "geraet", "person_vorname", "person_nachname"]) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, ["notiz", "geraet", "person_vorname", "person_nachname"]),
    messages: only(options.messages as Record<string, string> | undefined, ["notiz", "geraet", "person_vorname", "person_nachname"]),
  });
  const geraete = useStepForm('geraete', {
    fields: [],
    steps: only(steps, []) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, []),
    messages: only(options.messages as Record<string, string> | undefined, []),
  });
  const forms: GeraetAusleihenForms = { ausleihen, geraete };
  // the editor of a list is not a record of its own: the review and the success
  // page read the entries (PlanStep.review), never the half-filled editor
  const formList: StepForm[] = [ausleihen, geraete];
  // The owner's rules after the build (intent-policies.json): a fixed value
  // for a field this flow sets itself, a narrower or wider pick — read at
  // render time, so a change works on the running application.
  usePolicyVersion();
  const searches = {
    geraet: useRecordSearch(servicePort, 'geraete', withPickPolicy('geraet', {
      searchFields: ["bezeichnung"] as never,
      filter: "r.v_zustand == 'frei'",
      where: (r: JourneyRecord) => ((fieldLookup(r, "zustand")?.key ?? null) === "frei") && (options.where?.geraet?.(r) ?? true),
      toItem: options.items?.geraet as never,
      claim: 'ausleihen.geraet',
    })),
    geraete: useRecordSearch(servicePort, 'geraete', withPickPolicy('geraete', {
      searchFields: ["bezeichnung"] as never,
      filter: "r.v_zustand == 'frei'",
      where: (r: JourneyRecord) => ((fieldLookup(r, "zustand")?.key ?? null) === "frei") && (options.where?.geraete?.(r) ?? true),
      toItem: options.items?.geraete as never,
      includeTaken: true,
    })),
  };
  // Whether a pick offers „Neu anlegen“ is the plan's call: off for the record
  // this flow changes, for multi picks, for a catalogue entity and for an
  // entity with its own flow. The page spreads `.select` and writes no `create=`.
  // what the person sees under the search field: the rule that narrows the
  // pick (the owner's, else the plan's) — and the link that changes it
  const hintFor = (key: string, entity: EntityKey, planned: PickWhere | null) => pickHint(key, planned,
    w => whereSentence(w, f => labelOf(entity, f), (f, v) => optionsOf(entity, f).find(o => o.key === String(v))?.label ?? String(v)),
    `#/verwaltung/anwendung?line=intent:geraet-ausleihen:read:${entity}`);
  // a fixed value the flow sets itself, as a review row with the link that changes it
  const setting = (entity: EntityKey, field: string, value: unknown): SummaryItem => ({
    key: `setting:${entity}.${field}`, label: labelOf(entity, field),
    value: optionsOf(entity, field).find(o => o.key === String(value))?.label ?? String(value ?? ''),
    href: `#/verwaltung/anwendung?line=intent:geraet-ausleihen:write:${entity}.${field}`,
  });
  const picks = {
    geraet: { ...searches.geraet, select: { ...searches.geraet.select, create: true as boolean, hint: hintFor('geraet', 'geraete', {"conditions": [{"field": "zustand", "op": "eq", "value": "frei"}], "mode": "all"} as PickWhere | null) } },
    geraete: { ...searches.geraete, select: { ...searches.geraete.select, create: false as boolean, hint: hintFor('geraete', 'geraete', {"conditions": [{"field": "zustand", "op": "eq", "value": "frei"}], "mode": "all"} as PickWhere | null) } },
  };

  const plan: PlanStep[] = [
    {
      key: 'ausleihen', entity: 'ausleihen', form: ausleihen, label: nounOne('ausleihen', entityLabel('ausleihen')), primary: true,
      values: (): FormValues => ({
        ausleihdatum: policyFixedValue('ausleihen', 'ausleihdatum') ?? todayIso(),
      }),

      // the planner's assumptions that first act here — shown once with „Passt“ / „ändern“
      notices: () => [{"assumed": "heutiges Datum", "id": "ausleihdatum-heute", "question": "Welches Ausleihdatum gilt beim Ausleihen?"}],
    },
    {
      key: 'geraete', entity: 'geraete', form: geraete, label: nounOne('geraete', entityLabel('geraete')),
      updates: () => geraeteTargetId ?? undefined,
      // the review names the record this step changes; "Ändern" leads back to its pick
      target: () => geraeteTargetId
        ? { key: 'target:geraete', label: nounOne('geraete', entityLabel('geraete')), value: picks.geraete.labelOf(geraeteTargetId) ?? geraeteTargetId, step: steps.geraete }
        : undefined,
      values: (): FormValues => ({
        zustand: policyFixedValue('geraete', 'zustand') ?? "verliehen",
      }),

      // the review shows what this step sets itself — changeable on „Deine Anwendung“, not here
      settings: () => [setting('geraete', 'zustand', policyFixedValue('geraete', 'zustand') ?? "verliehen")],
    },
  ];

  const submit = useJourneySubmit(servicePort, plan, { draftKey: 'geraet-ausleihen', ...(options.check ? { check: options.check } : {}), onSuccess: (r) => {
    // EF-51: a created or changed parent record keeps its pair of doors in step (made, closed, reopened)
    for (const [k, rec] of Object.entries(r.records)) {
      const ent = plan.find(s => s.key === k)?.entity;
      if (ent && Object.values(DOOR_PARENTS).some(d => d.entity === ent)) void syncDoorsAfterWrite(ent, rec.id, rec.fields);
    }
  } });

  // A typed field the plan prefills from the picked record (`user:from_pick`),
  // still the person's to change: filled once, only while empty (PV-12)
  const prefillFrom = (pickKey: string, rec: JourneyRecord) => {
    void pickKey; void rec;
  };

  // Opened with `?<field>=<value>` for a field this flow asks — a dashboard
  // link that pre-picks the event, a form that hands the question on (J-2):
  // a typed field takes the value while it is empty (a draft wins), a pick
  // loads the record, takes it into the pick and selects it WITH its name.
  // `initial` with a bare record id gets its name the same way.
  const [linkedParams] = useState(() => new URLSearchParams(routeHash().split('?')[1] ?? ''));
  useEffect(() => {
    let on = true;
    const coerce = (form: StepForm, key: string, raw: string): unknown => {
      const kind = form.rules[key]?.kind;
      if (kind === 'number') { const n = Number(raw); return Number.isFinite(n) ? n : raw; }
      if (kind === 'bool') return raw === 'true' || raw === '1' || raw === 'ja';
      return raw;
    };
    { const v = linkedParams.get('notiz'); if (v !== null && isEmptyValue(ausleihen.get('notiz'))) (ausleihen.set as (k: string, v: unknown) => void)('notiz', coerce(ausleihen, 'notiz', v)); }
    { const v = linkedParams.get('person_vorname'); if (v !== null && isEmptyValue(ausleihen.get('person_vorname'))) (ausleihen.set as (k: string, v: unknown) => void)('person_vorname', coerce(ausleihen, 'person_vorname', v)); }
    { const v = linkedParams.get('person_nachname'); if (v !== null && isEmptyValue(ausleihen.get('person_nachname'))) (ausleihen.set as (k: string, v: unknown) => void)('person_nachname', coerce(ausleihen, 'person_nachname', v)); }
    {
      const cur = forms.ausleihen.get('geraet');
      const fromLink = linkedParams.get('geraet');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.ausleihen.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('geraete', id).then(rec => {
        if (!on || !rec) return;
        picks.geraet.adopt(rec);
        const name = picks.geraet.labelOf(rec.id) ?? rec.id;
        (forms.ausleihen.set as (k: string, v: unknown, l?: string) => void)('geraet', rec.id, name);
        prefillFrom('geraet', rec);
      }).catch(() => undefined);
    }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, []);

  /** The record(s) this flow CHANGES: picked through {...flow.picks.<entity>.select} {...flow.pick('<entity>')};
   *  picking prefills the form with the record's current values, and the plan step updates that record. */
  const targets = {
    geraete: {
      selectedId: geraeteTargetId,
      onSelect: (id: string) => {
        setGeraeteTargetId(id);
        const rec = picks.geraete.recordOf(id);
        if (rec) geraete.reset({ });
        // survives a reload: in the draft's side data, and as `?record=` in the address (J-8)
        writeJourneyExtra('geraet-ausleihen', 'target:geraete', id);
        mirrorRecordParam(id);
      },
      get record(): JourneyRecord | undefined { return geraeteTargetId ? picks.geraete.recordOf(geraeteTargetId) : undefined; },
    },
  };
  // Opened for one record — `#/intents/geraet-ausleihen?record=<id>`, the dashboard's
  // flowActionFor(): that record is the one to change. Loaded, taken into the
  // pick and selected — when this flow may change it at all (the pick's rule).
  // After a reload the pick comes back the same way: from the address, else
  // from the draft's side data (J-8).
  const [linkedId] = useState(() => new URLSearchParams(routeHash().split('?')[1] ?? '').get('record')
    ?? readJourneyExtra<string>('geraet-ausleihen', 'target:geraete'));
  useEffect(() => {
    if (!linkedId) return;
    let on = true;
    void servicePort.get('geraete', linkedId).then(rec => {
      if (!on || !rec || !((r: JourneyRecord) => (fieldLookup(r, "zustand")?.key ?? null) === "frei")(rec)) return;
      reportReadFailure('geraet-ausleihen:linked', null);
      picks.geraete.adopt(rec);
      targets.geraete.onSelect(rec.id);
      // the link named the record — start after the steps that pick it, without the start screen
      const after = Math.max(...Object.keys(targets).map(k => steps[k] ?? 1)) + 1;
      if (new URLSearchParams(routeHash().split('?')[1] ?? '').get('record') === linkedId) requestWizardStep(after);
    }).catch(() => { if (on) reportReadFailure('geraet-ausleihen:linked', 'geraete'); });
    return () => { on = false; reportReadFailure('geraet-ausleihen:linked', null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, [linkedId]);
  /** Props for a single-record pick step: {...flow.picks.x.select} {...flow.pick('x')} */
  const pick = (field: GeraetAusleihenFieldKey) => {
    if (field in targets) {
      const t = targets[field as keyof typeof targets];
      return { selectedId: t.selectedId, onSelect: t.onSelect };
    }
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined; recordOf?(id: string): JourneyRecord | undefined }>)[field];
    return {
      selectedId: (typeof owner.get(field) === 'string' ? (owner.get(field) as string) : null) || null,
      // `field as never` collapsed the conditional SetArgs<E, never> to never and
      // no argument was assignable any more (tsc, live 23.09.2026); widen `set`
      // itself instead — the label stays a required third argument.
      onSelect: (id: string) => {
        (owner.set as (k: string, v: unknown, l?: string) => void)(field, id, search?.labelOf(id));
        const rec = search?.recordOf?.(id);
        if (rec) prefillFrom(field, rec);
      },
    };
  };
  /** Props for a multi-record pick step: {...flow.picks.x.select} {...flow.pickMany('x')} */
  const pickMany = (field: GeraetAusleihenFieldKey) => {
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined }>)[field];
    return owner.records(field, id => search?.labelOf(id));
  };
  /** Validate every field the wizard asks in step `n` — for StepNav.onNext. */
  const validateStep = (n: number): boolean =>
    formList.every(f => f.validate(f.keys.filter(k => steps[k] === n)))    && Object.entries(targets).every(([k, t]) => steps[k] !== n || !!t.selectedId);
  const reset = () => { submit.reset(); formList.forEach(f => f.reset()); setGeraeteTargetId(null); writeJourneyExtra('geraet-ausleihen', 'target:geraete', null); mirrorRecordParam(null); };

  /** The counter-action of the changed record — `undo={flow.undo}` on <SuccessStep> (PV-15). */
  const flowUndo = geraeteTargetId
    ? { label: labelIn({"de": "Ausleihe zur\u00fccknehmen", "en": "Undo lending"}), run: async () => {
        const id = geraeteTargetId;
        await servicePort.update('geraete', id, UNDO_SETS);
        // the way back is a write like any other: the record's doors follow (a reopened record
        // takes submissions again, EF-58) and the overview re-reads
        if (Object.values(DOOR_PARENTS).some(d => d.entity === 'geraete')) await syncDoorsAfterWrite('geraete', id, UNDO_SETS);
        window.dispatchEvent(new CustomEvent('assistant:data-changed'));
      } }
    : undefined;
  return {
    slug: 'geraet-ausleihen' as const,
    draftKey: 'geraet-ausleihen' as const,    undo: flowUndo,    entity: 'ausleihen' as const,
    form: ausleihen,
    forms, formList, picks, submit, steps, targets,    reviewStep: GERAETAUSLEIHEN_REVIEW_STEP,
    pick, pickMany, validateStep, reset,    // the door the hook reads through — for what it does not own: availability
    // (useOccupancy(flow.port, …)), a count (useRecordCount(flow.port, …)). A page
    // importing servicePort next to the hook fails gate 3 (fewo 05.10.2026: the
    // gate taught useOccupancy(servicePort, …) and forbade servicePort at once)
    // READ ONLY (list, count, get): the hook's submit plan is the one way this flow
    // writes — `flow.port.create` / `.update` do not exist, in the type or at runtime.
    port: flowReadPort,
  };
}

export type GeraetAusleihenFlow = ReturnType<typeof useGeraetAusleihenFlow>;
