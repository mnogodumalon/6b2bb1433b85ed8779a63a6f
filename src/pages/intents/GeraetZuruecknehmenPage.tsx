/**
 * Gerät zurücknehmen — 3-Schritt-Wizard.
 * Steps: 1) Offene Ausleihe wählen → 2) Rückgabedatum bestätigen + Notiz → 3) Prüfen & speichern.
 * Reads: ausleihen (ohne Rückgabedatum), geraete. Writes: ausleihen (rueckgabedatum, notiz), geraete (zustand = frei).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format } from 'date-fns';
import { IconCalendarEvent } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldDate, fieldRef } from '@/lib/journey';
import { useGeraetZuruecknehmenFlow } from '@/lib/journey/flows/GeraetZuruecknehmen';
import { tx } from '@/i18n';

export default function GeraetZuruecknehmenPage() {
  const [step, setStep] = useState(1);
  const flow = useGeraetZuruecknehmenFlow({
    steps: { ausleihen: 1, geraete: 1, notiz: 2 },
    items: {
      ausleihen: (r, ctx) => ({
        id: r.id,
        title: `${fieldText(r, 'person_vorname')} ${fieldText(r, 'person_nachname')}`.trim(),
        subtitle: [ctx.ref('geraet'), fieldDate(r, 'ausleihdatum') ? tx`seit ${fieldDate(r, 'ausleihdatum') ?? ''}` : '']
          .filter(Boolean)
          .join(' · '),
      }),
    },
  });

  const today = format(new Date(), 'dd.MM.yyyy');
  const picked = flow.targets.ausleihen.selectedId;

  // The device lent out is the one the Ausleihe points at — take it along with the pick.
  const pickAusleihe = (id: string) => {
    flow.targets.ausleihen.onSelect(id);
    const rec = flow.picks.ausleihen.recordOf(id);
    const deviceId = rec ? fieldRef(rec, 'geraet') : null;
    if (deviceId) flow.targets.geraete.onSelect(deviceId);
    setStep(2);
  };

  return (
    <IntentWizardShell
      title={tx('Gerät zurücknehmen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine offene Ausleihe abschließen und das Gerät wieder freigeben.'),
        needs: [tx('Name der Person oder Gerät der Ausleihe')],
      }}
    >
      <WizardStep label={tx('Ausleihe')} description={tx('Welche offene Ausleihe wird zurückgegeben?')}>
        <EntitySelectStep
          {...flow.picks.ausleihen.select}
          selectedId={picked}
          onSelect={pickAusleihe}
          searchPlaceholder={tx('Vor- oder Nachname …')}
          emptyText={tx('Es gibt keine offene Ausleihe — alle Geräte sind zurück.')}
        />
      </WizardStep>

      <WizardStep label={tx('Rückgabe')} description={tx('Rückgabedatum prüfen und bei Bedarf eine Notiz ergänzen.')}>
        {picked ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-border bg-muted p-4">
              <IconCalendarEvent size={20} className="shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{tx('Rückgabedatum')}</p>
                <p className="font-medium text-foreground">{tx`Heute, ${today}`}</p>
              </div>
            </div>
            <Bound form={flow.forms.ausleihen} name="notiz" rows={3} hint={tx('z. B. Zustand bei der Rückgabe')} />
            <StepNav
              onBack={() => setStep(1)}
              onNext={() => flow.validateStep(2)}
              nextStepLabel={tx('Prüfen')}
            />
          </div>
        ) : (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl aus Schritt 1.')}
          </StepNav>
        )}
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'rueckgabe-heute', label: tx('Rückgabedatum'), value: today }]}
            whatHappensNext={tx('Die Ausleihe ist abgeschlossen und das Gerät steht wieder als „Frei“ zur Verfügung.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[
            { label: tx('Gerät ausleihen'), href: '#/intents/geraet-ausleihen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
