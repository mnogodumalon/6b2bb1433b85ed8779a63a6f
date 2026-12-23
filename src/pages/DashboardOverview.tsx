import { useMemo } from 'react';
import { format, parseISO, differenceInCalendarDays } from 'date-fns';
import { IconAlertTriangle, IconPlus, IconArrowRight } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, countOf } from '@/config/plan';
import type { EnrichedAusleihen } from '@/types/enriched';
import { LOOKUP_OPTIONS } from '@/types/app';
import { lookupKey, formatDate } from '@/lib/formatters';
import { tx, appLabel } from '@/i18n';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { HeroBanner } from '@/components/HeroBanner';
import { KanbanWidget, type KanbanCard, type KanbanColumn, type KanbanTone } from '@/components/widgets/KanbanWidget';

const OVERDUE_DAYS = 14;

function personOf(a: EnrichedAusleihen): string {
  return [a.fields.person_vorname, a.fields.person_nachname].filter(Boolean).join(' ') || '—';
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { geraete } = data;
  const crud = useEntityCrud(data, {
    footer: (top) => {
      if (top.type === 'geraete') {
        const g = top.record;
        const z = lookupKey(g.fields.zustand);
        if (z === 'frei') {
          const go = flowActionFor('geraete', 'zustand', g.record_id, 'verliehen');
          return go ? { label: tx('Ausleihen'), onClick: go } : undefined;
        }
        if (z === 'verliehen') {
          const open = openByGeraet.get(g.record_id);
          const go = open ? flowActionFor('ausleihen', 'rueckgabedatum', open.record_id) : null;
          return go ? { label: tx('Zurücknehmen'), onClick: go } : undefined;
        }
        return undefined;
      }
      if (top.type === 'ausleihen' && !top.record.fields.rueckgabedatum) {
        const go = flowActionFor('ausleihen', 'rueckgabedatum', top.record.record_id);
        return go ? { label: tx('Zurücknehmen'), onClick: go } : undefined;
      }
      return undefined;
    },
  });
  const enrichedAusleihen = crud.enriched.ausleihen;
  const clock = useClock();
  const today = format(clock, 'yyyy-MM-dd');

  const open = useMemo(
    () => enrichedAusleihen
      .filter(a => !a.fields.rueckgabedatum)
      .sort((a, b) => (a.fields.ausleihdatum ?? '').localeCompare(b.fields.ausleihdatum ?? '')),
    [enrichedAusleihen],
  );
  const openByGeraet = useMemo(() => {
    const m = new Map<string, EnrichedAusleihen>();
    open.forEach(a => {
      const id = a.fields.geraet?.split('/').pop();
      if (id) m.set(id, a);
    });
    return m;
  }, [open]);

  const daysOut = (a: EnrichedAusleihen) =>
    a.fields.ausleihdatum ? differenceInCalendarDays(parseISO(today), parseISO(a.fields.ausleihdatum)) : 0;
  const overdue = open.filter(a => daysOut(a) > OVERDUE_DAYS);

  const frei = geraete.filter(g => lookupKey(g.fields.zustand) === 'frei');
  const defekt = geraete.filter(g => lookupKey(g.fields.zustand) === 'defekt');

  const recent = useMemo(
    () => [...enrichedAusleihen]
      .sort((a, b) => (b.fields.ausleihdatum ?? '').localeCompare(a.fields.ausleihdatum ?? ''))
      .slice(0, 6),
    [enrichedAusleihen],
  );

  const columns: KanbanColumn[] = (LOOKUP_OPTIONS['geraete']?.['zustand'] ?? []).map(o => ({ key: o.key, label: o.label }));
  const toneFor = (z: string): KanbanTone => z === 'frei' ? 'success' : z === 'defekt' ? 'warning' : 'primary';
  const cards: KanbanCard[] = geraete.map(g => {
    const z = lookupKey(g.fields.zustand) ?? columns[0]?.key ?? '';
    const loan = openByGeraet.get(g.record_id);
    return {
      id: `geraet:${g.record_id}`,
      column: z,
      title: g.fields.bezeichnung ?? '—',
      subtitle: loan ? personOf(loan) : undefined,
      tone: toneFor(z),
    };
  });

  const moveCard = (cardId: string, col: string): string | void => {
    const id = cardId.split(':')[1];
    if (!id) return;
    if (col === 'verliehen') {
      const go = flowActionFor('geraete', 'zustand', id, 'verliehen');
      go?.();
      undoToast(tx('Ablauf „Gerät ausleihen“ gestartet'));
      return;
    }
    if (col === 'frei') {
      const loan = openByGeraet.get(id);
      const go = loan ? flowActionFor('ausleihen', 'rueckgabedatum', loan.record_id) : null;
      if (go) { go(); undoToast(tx('Ablauf „Gerät zurücknehmen“ gestartet')); return; }
      return tx('Dieses Gerät ist nicht verliehen.');
    }
    return tx('Den Zustand „defekt“ setzt du über Bearbeiten im Gerät.');
  };

  const returnAction = (a: EnrichedAusleihen) => {
    const go = flowActionFor('ausleihen', 'rueckgabedatum', a.record_id);
    return go ? { label: tx('Zurücknehmen'), onClick: go } : undefined;
  };

  const openItems = (list: EnrichedAusleihen[]) => list.map(a => ({
    id: a.record_id,
    title: a.geraetName || '—',
    secondLine: (
      <>
        <span className="font-medium">{personOf(a)}</span>
        <span className="text-muted-foreground"> · {tx`seit ${daysOut(a)} Tagen`}</span>
      </>
    ),
    action: returnAction(a),
  }));

  const clickAusleihe = (id: string) => {
    const r = enrichedAusleihen.find(x => x.record_id === id);
    if (r) crud.ausleihen.openDetail(r);
  };

  const context = overdue.length > 0
    ? tx`${namen(overdue.map(a => personOf(a)))} hat noch Geräte — längst Zeit für die Rückgabe.`
    : open.length > 0
      ? tx`Unterwegs sind: ${namen(open.map(a => `${a.geraetName}`))}.`
      : frei.length > 0
        ? tx`Alles zurück — frei sind ${namen(frei.map(g => g.fields.bezeichnung ?? ''))}.`
        : tx`Noch kein Gerät frei.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <a href="#/intents/geraet-ausleihen"><IconArrowRight size={16} className="shrink-0" />{tx('Gerät ausleihen')}</a>
          </Button>
          <Button asChild variant="outline">
            <a href="#/intents/geraet-zuruecknehmen">{tx('Gerät zurücknehmen')}</a>
          </Button>
          {crud.geraete.canWrite && (
            <Button variant="outline" onClick={() => crud.geraete.openCreate({ zustand: 'frei' })}>
              <IconPlus size={16} className="shrink-0" />{tx('Neues Gerät')}
            </Button>
          )}
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        hero={overdue.length > 0 && (
          <HeroBanner
            icon={<IconAlertTriangle size={18} />}
            action={returnAction(overdue[0]) ?? { label: tx('Ausleihe öffnen'), onClick: () => clickAusleihe(overdue[0].record_id) }}
          >
            <b>{countOf('ausleihen', overdue.length, appLabel('ausleihen'))}</b>{' '}
            {tx`seit über ${OVERDUE_DAYS} Tagen offen — zuerst ${overdue[0].geraetName} bei ${personOf(overdue[0])} (seit ${formatDate(overdue[0].fields.ausleihdatum)}).`}
          </HeroBanner>
        )}
        kpis={
          <StatStrip>
            <StatStripItem title={tx('Frei')} value={frei.length} tone={frei.length > 0 ? 'success' : 'default'} />
            <StatStripItem title={tx('Verliehen')} value={open.length} />
            <StatStripItem title={tx('Defekt')} value={defekt.length} tone={defekt.length > 0 ? 'warning' : 'default'} />
          </StatStrip>
        }
        primary={
          <KanbanWidget
            cards={cards}
            columns={columns}
            onCardClick={card => {
              const g = geraete.find(x => x.record_id === card.id.split(':')[1]);
              if (g) crud.geraete.openDetail(g);
            }}
            onCardMove={moveCard}
            onAddCard={crud.geraete.canWrite ? (col => crud.geraete.openCreate({ zustand: col })) : undefined}
          />
        }
        aside={
          <>
            <WorkList
              title={tx('Offene Ausleihen')}
              items={openItems(open)}
              max={6}
              onItemClick={clickAusleihe}
              empty={{ text: frei.length > 0 ? tx`Alles zurück — frei: ${namen(frei.map(g => g.fields.bezeichnung ?? ''))}` : tx('Keine offenen Ausleihen.') }}
            />
            <WorkList
              title={tx('Zuletzt ausgeliehen')}
              items={recent.map(a => ({
                id: a.record_id,
                title: a.geraetName || '—',
                secondLine: (
                  <>
                    <span className="font-medium">{personOf(a)}</span>
                    <span className="text-muted-foreground"> · {formatDate(a.fields.ausleihdatum)}{a.fields.rueckgabedatum ? '' : ` · ${tx('offen')}`}</span>
                  </>
                ),
              }))}
              max={6}
              onItemClick={clickAusleihe}
              empty={{ text: tx('Noch keine Ausleihen erfasst.') }}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
