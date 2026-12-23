import type { Ausleihen, Geraete } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface AusleihenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Ausleihen;
  /** N:1-Ziel „Geraete": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  geraeteList: Geraete[];
  /** Klick auf die Geraete-Relation → overlay.push auf dessen Detail. */
  onOpenGeraete?: (record: Geraete) => void;
}

export function AusleihenDetails({
  record,
  geraeteList,
  onOpenGeraete,
}: AusleihenDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const geraetTarget = geraeteList.find(r => r.record_id === extractRecordId(record.fields.geraet));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('ausleihen', 'person_vorname')} value={record.fields.person_vorname} format="text" />
        <RecordField label={fieldLabel('ausleihen', 'person_nachname')} value={record.fields.person_nachname} format="text" />
        <RecordField label={fieldLabel('ausleihen', 'ausleihdatum')} value={record.fields.ausleihdatum} format="date" />
        <RecordField label={fieldLabel('ausleihen', 'rueckgabedatum')} value={record.fields.rueckgabedatum} format="date" />
        <RecordField label={fieldLabel('ausleihen', 'notiz')} value={record.fields.notiz} format="longtext" className="md:col-span-2" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={1}>
        <RecordRelation
          label={fieldLabel('ausleihen', 'geraet')}
          name={geraetTarget ? (displayNameOf('geraete', geraetTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={undefined}
          onClick={geraetTarget && onOpenGeraete ? () => onOpenGeraete!(geraetTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.AUSLEIHEN} recordId={record.record_id} readOnly={!perms.canWrite('ausleihen')} />
    </>
  );
}
