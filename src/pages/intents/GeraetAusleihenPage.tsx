/**
 * Gerät ausleihen — 4-Schritt-Wizard.
 * Steps: 1) Freies Gerät wählen → 2) Person eintragen → 3) Datum bestätigen & Notiz → 4) Prüfen & speichern.
 * Reads: geraete (nur zustand = frei). Writes: ausleihen (anlegen), geraete (zustand = verliehen).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useRef, useState } from 'react';
import { format } from 'date-fns';
import { IconCalendar } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { combineFilters, fieldLookup, fieldText, refFilter } from '@/lib/journey';
import { useGeraetAusleihenFlow } from '@/lib/journey/flows/GeraetAusleihen';
import { tx } from '@/i18n';

export default function GeraetAusleihenPage() {
  const [step, setStep] = useState(1);
  const pickedId = useRef<string | null>(null);

  const flow = useGeraetAusleihenFlow({
    steps: { geraete: 1, person_vorname: 2, person_nachname: 2, notiz: 3 },
    items: {
      geraete: r => ({ id: r.id, title: fieldText(r, 'bezeichnung'), subtitle: fieldLookup(r, 'zustand')?.label }),
    },
    where: { geraete: r => fieldLookup(r, 'zustand')?.key === 'frei' },
    check: async ctx => {
      const id = pickedId.current;
      if (!id) return null;
      const open = await ctx.port.list('ausleihen', {
        filter: combineFilters(refFilter('geraet', id), tx('r.v_rueckgabedatum is None')),
        limit: 1,
      });
      return open.length > 0 ? tx('Dieses Gerät ist im gewählten Zeitraum bereits verliehen.') : null;
    },
  });

  const geraetPick = flow.pick('geraete');
  const today = format(new Date(), 'dd.MM.yyyy');

  return (
    <IntentWizardShell
      title={tx('Gerät ausleihen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Ein freies Gerät an eine Person verleihen.'),
        needs: [tx('Ein freies Gerät'), tx('Vor- und Nachname der Person')],
      }}
    >
      <WizardStep label={tx('Gerät')} description={tx('Welches freie Gerät wird verliehen?')}>
        <EntitySelectStep
          {...flow.picks.geraete.select}
          {...geraetPick}
          onSelect={id => {
            pickedId.current = id;
            geraetPick.onSelect(id);
          }}
          searchPlaceholder={tx('Bezeichnung suchen …')}
          emptyText={tx('Zurzeit ist kein Gerät frei.')}
        />
      </WizardStep>

      <WizardStep label={tx('Person')} description={tx('Wer bekommt das Gerät?')} needs={['geraete']}>
        <div className="space-y-4">
          <Bound form={flow.forms.ausleihen} name="person_vorname" />
          <Bound form={flow.forms.ausleihen} name="person_nachname" />
          <StepNav
            onBack={() => setStep(1)}
            onNext={() => flow.validateStep(2)}
            nextStepLabel={tx('Datum & Notiz')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Datum & Notiz')} description={tx('Ausleihdatum prüfen und bei Bedarf eine Notiz ergänzen.')}>
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-muted p-3 text-sm">
            <IconCalendar size={18} className="shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              {tx('Ausleihdatum')}: <b>{today}</b>
            </span>
          </div>
          <Bound form={flow.forms.ausleihen} name="notiz" rows={3} />
          <StepNav
            onBack={() => setStep(2)}
            onNext={() => flow.validateStep(3)}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')} description={tx('Alles richtig? Dann speichern.')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[
              { key: 'ausleihdatum', label: tx('Ausleihdatum'), value: today },
              { key: 'zustand', label: tx('Neuer Gerätezustand'), value: tx('Verliehen') },
            ]}
            whatHappensNext={tx('Die Ausleihe wird angelegt und das Gerät auf „Verliehen“ gesetzt.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          next={[
            { label: tx('Weiteres Gerät ausleihen') },
            { label: tx('Gerät zurücknehmen'), href: '#/intents/geraet-zuruecknehmen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
