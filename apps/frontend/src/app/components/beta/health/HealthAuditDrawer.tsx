/**
 * Station health audit report drawer: period, measures, parts, PDF or CSV,
 * then a file download from the API.
 * [Corpus: ui-style §Dialogs] [Corpus: fr FR-090..FR-097] [Corpus: api]
 */

import { useState } from 'react';

import { Button } from '@/app/components/ui/button';
import {
  fetchAuditReport,
  type AuditReportQuery,
} from '@/utils/stationHealthOverviewApi';
import { formatPct } from '@/utils/stationHealthPageCells';
import { confirmNote, fill } from '@/utils/stationHealthPageCopy';
import { SH_AUDIT } from '@/utils/stationHealthPageCopyForms';
import { saveBlob } from '@/utils/stationHealthPageCsv';
import { apiErrorText } from '@/utils/stationHealthPageForms';
import { BetaDrawer } from '../BetaDialogs';
import { useSingleFlight } from './useSingleFlight';

/**
 * Props for {@link HealthAuditDrawer}.
 * @example
 * const _ = true;
 */
export interface HealthAuditDrawerProps {
  /** Whether the drawer is open. */
  open: boolean;
  /** Close the drawer. */
  onClose: () => void;
  /** Target percent. */
  target: number;
  /** CMO criteria label and note. */
  cmo: { label: string; configured: boolean; note: string };
  /** Bearer token, if signed in. */
  token?: string;
}

const INCLUDE_KEYS = ['metrics', 'below_target', 'incidents', 'definitions'] as const;

/**
 * Add or remove a value of a list.
 *
 * @param list - List
 * @param value - Value
 * @param on - Add when true
 * @returns New list
 * @example
 * const _ = true;
 */
function setIn(list: readonly string[], value: string, on: boolean): string[] {
  return on
    ? [...list.filter((x) => x !== value), value]
    : list.filter((x) => x !== value);
}

/**
 * Props for {@link AuditChecks}.
 * @example
 * const _ = true;
 */
interface AuditChecksProps {
  /** Legend. */
  legend: string;
  /** Boxes: key and label. */
  items: readonly { key: string; label: string }[];
  /** Ticked keys. */
  value: readonly string[];
  /** Change the ticked keys. */
  onChange: (value: string[]) => void;
  /** Error, or empty. */
  error: string;
  /** Test id prefix. */
  testId: string;
}

/**
 * Group of checkboxes with an inline error.
 *
 * @param props - See {@link AuditChecksProps}
 * @example
 * const _ = true;
 */
function AuditChecks({
  legend,
  items,
  value,
  onChange,
  error,
  testId,
}: AuditChecksProps) {
  return (
    <fieldset
      className="bp-fieldset"
      aria-describedby={error ? `${testId}-error` : undefined}
    >
      <legend className="bp-lbl">{legend}</legend>
      {items.map(({ key, label }) => (
        <label className="bp-check" key={key}>
          <input
            type="checkbox"
            className="bp-ck"
            checked={value.includes(key)}
            onChange={(e) => onChange(setIn(value, key, e.target.checked))}
            data-testid={`${testId}-${key}`}
          />
          {label}
        </label>
      ))}
      {error ? (
        <span id={`${testId}-error`} className="bp-err" data-testid={`${testId}-error`}>
          {error}
        </span>
      ) : null}
    </fieldset>
  );
}

/**
 * Audit report drawer.
 *
 * @param props - See {@link HealthAuditDrawerProps}
 * @example
 * const _ = true;
 */
export function HealthAuditDrawer({
  open,
  onClose,
  target,
  cmo,
  token,
}: HealthAuditDrawerProps) {
  const [win, setWin] = useState<AuditReportQuery['window']>('30d');
  const [measures, setMeasures] = useState<string[]>(['icao_opmet', 'wdqms']);
  const [include, setInclude] = useState<string[]>([...INCLUDE_KEYS]);
  const [format, setFormat] = useState<AuditReportQuery['format']>('pdf');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const once = useSingleFlight();
  const measureErr = measures.length ? '' : SH_AUDIT.needMeasure;
  const includeErr = include.length ? '' : SH_AUDIT.needInclude;

  const generate = () =>
    once(async () => {
      setBusy(true);
      setError('');
      setDone('');
      try {
        const file = await fetchAuditReport(
          { window: win, format, measures, include },
          token,
        );
        saveBlob(file.blob, file.filename);
        setDone(fill(SH_AUDIT.done, { name: file.filename }));
      } catch (caught) {
        setError(apiErrorText(caught));
      } finally {
        setBusy(false);
      }
    });

  const measureItems = [
    { key: 'icao_opmet', label: fill(SH_AUDIT.icaoOpmet, { t: formatPct(target) }) },
    { key: 'wdqms', label: SH_AUDIT.wdqms },
    {
      key: 'cmo',
      label: cmo.label + (cmo.configured ? '' : confirmNote(cmo.note, false)),
    },
  ];

  return (
    <BetaDrawer
      open={open}
      onClose={onClose}
      title={SH_AUDIT.title}
      testId="health-audit"
    >
      <div>
        <label className="bp-lbl" htmlFor="health-audit-period">
          {SH_AUDIT.period}
        </label>
        <select
          id="health-audit-period"
          className="bp-in"
          value={win}
          onChange={(e) => setWin(e.target.value as AuditReportQuery['window'])}
          aria-describedby="health-audit-period-hint"
          data-testid="health-audit-period"
        >
          {(['30d', '90d'] as const).map((w) => (
            <option key={w} value={w}>
              {SH_AUDIT.periods[w]}
            </option>
          ))}
        </select>
        <span
          id="health-audit-period-hint"
          className="bp-hint"
          data-testid="health-audit-period-hint"
        >
          {SH_AUDIT.keeps}
        </span>
      </div>
      <AuditChecks
        legend={SH_AUDIT.measureAgainst}
        items={measureItems}
        value={measures}
        onChange={setMeasures}
        error={measureErr}
        testId="health-audit-measure"
      />
      <AuditChecks
        legend={SH_AUDIT.include}
        items={INCLUDE_KEYS.map((key) => ({ key, label: SH_AUDIT.includes[key] }))}
        value={include}
        onChange={setInclude}
        error={includeErr}
        testId="health-audit-include"
      />
      <div
        role="radiogroup"
        aria-label={SH_AUDIT.format}
        className="bp-actions"
        style={{ gap: 'calc(20 * var(--px))' }}
      >
        {(['pdf', 'csv'] as const).map((f) => (
          <label className="bp-check" key={f}>
            <input
              type="radio"
              name="health-audit-format"
              checked={format === f}
              onChange={() => setFormat(f)}
              data-testid={`health-audit-format-${f}`}
            />
            {SH_AUDIT[f]}
          </label>
        ))}
      </div>
      <Button
        style={{ minHeight: 'calc(48 * var(--px))' }}
        disabled={busy || Boolean(measureErr || includeErr)}
        aria-busy={busy}
        onClick={() => void generate()}
        data-testid="health-audit-generate"
      >
        {busy ? SH_AUDIT.generating : SH_AUDIT.generate}
      </Button>
      {error ? (
        <p
          className="bp-err"
          role="alert"
          style={{ margin: 0 }}
          data-testid="health-audit-error"
        >
          {error}
        </p>
      ) : null}
      {done ? (
        <p
          role="status"
          className="bp-fg-ok"
          style={{ margin: 0 }}
          data-testid="health-audit-done"
        >
          <span aria-hidden="true">✓ </span>
          {done}
        </p>
      ) : null}
      <p className="bp-small" style={{ margin: 0 }}>
        {SH_AUDIT.qms}
      </p>
    </BetaDrawer>
  );
}
