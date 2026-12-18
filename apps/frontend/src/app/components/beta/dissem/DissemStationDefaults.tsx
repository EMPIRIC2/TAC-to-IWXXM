/**
 * "Station defaults" table of step 2: the saved heading defaults per
 * station plus the stations of the chosen reports, each editable in its
 * row with Save and Cancel.
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import { useState } from 'react';

import { saveStationDefault, type StationDefault } from '@/utils/disseminationApi';
import {
  countLabel,
  describeError,
  shortDate,
  stationForm,
  stationInput,
  validateStationDefault,
  type FormErrors,
  type StationForm,
} from '@/utils/disseminationForms';
import { DC } from '@/utils/disseminationPageCopy';
import { Button } from '../../ui/button';
import { BetaTag } from '../BetaPrimitives';
import { MessageLine } from './DissemParts';

/**
 * Props for {@link DissemStationDefaults}.
 * @example
 * const _ = true;
 */
export interface DissemStationDefaultsProps {
  /** Bearer token. */
  token: string;
  /** Saved rows. */
  rows: StationDefault[];
  /** Stations of the chosen reports. */
  stations: string[];
  /** A row was saved. */
  onSaved: (row: StationDefault) => void;
}

const FIELDS: readonly { key: keyof StationForm; label: string }[] = [
  { key: 'metar', label: DC.defMetar },
  { key: 'taf', label: DC.defTaf },
  { key: 'cccc', label: DC.defCccc },
];

/**
 * Value cell text.
 *
 * @param value - Saved value
 * @returns Value, or "Not set"
 * @example
 * const _ = true;
 */
function shownValue(value: string): string {
  return value || DC.notSet;
}

/**
 * Props for {@link EditCells}.
 * @example
 * const _ = true;
 */
interface EditCellsProps {
  /** Station. */
  icao: string;
  /** Form. */
  form: StationForm;
  /** Errors. */
  errors: FormErrors<keyof StationForm>;
  /** Change the form. */
  onChange: (form: StationForm) => void;
}

/**
 * Input cells of the row being edited.
 *
 * @param props - See {@link EditCellsProps}
 * @example
 * const _ = true;
 */
function EditCells({ icao, form, errors, onChange }: EditCellsProps) {
  return (
    <>
      {FIELDS.map(({ key, label }) => (
        <td key={key}>
          <input
            className="bp-in bp-mono"
            aria-label={`${label} ${icao}`}
            aria-invalid={errors[key] ? true : undefined}
            value={form[key]}
            maxLength={key === 'cccc' ? 4 : 6}
            onChange={(e) => onChange({ ...form, [key]: e.target.value.toUpperCase() })}
            data-testid={`dissem-def-${icao}-${key}`}
          />
          {errors[key] ? (
            <span className="bp-err" data-testid={`dissem-def-${icao}-${key}-err`}>
              {errors[key]}
            </span>
          ) : null}
        </td>
      ))}
    </>
  );
}

/**
 * Rows to show: saved rows, then chosen stations without a row.
 *
 * @param rows - Saved rows
 * @param stations - Chosen stations
 * @returns Rows
 * @example
 * const _ = true;
 */
function tableRows(rows: StationDefault[], stations: string[]): StationDefault[] {
  const known = new Set(rows.map((row) => row.icao));
  const extra = [...new Set(stations)]
    .filter((icao) => !known.has(icao))
    .map((icao) => ({
      icao,
      metar_ttaaii: null,
      taf_ttaaii: null,
      cccc: null,
      updated_at: null,
    }));
  return [...rows, ...extra];
}

/**
 * Station defaults panel.
 *
 * @param props - See {@link DissemStationDefaultsProps}
 * @example
 * const _ = true;
 */
export function DissemStationDefaults({
  token,
  rows,
  stations,
  onSaved,
}: DissemStationDefaultsProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<StationForm>(stationForm(undefined));
  const [errors, setErrors] = useState<FormErrors<keyof StationForm>>({});
  const [message, setMessage] = useState<{
    kind: 'error' | 'status';
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const all = tableRows(rows, stations);

  const startEdit = (row: StationDefault) => {
    setEditing(row.icao);
    setForm(stationForm(row));
    setErrors({});
    setMessage(null);
  };
  const save = async (icao: string) => {
    const found = validateStationDefault(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setSaving(true);
    try {
      const saved = await saveStationDefault(token, icao, stationInput(form));
      onSaved(saved);
      setEditing(null);
      setMessage({ kind: 'status', text: DC.defaultSaved });
    } catch (error) {
      setMessage({ kind: 'error', text: describeError(error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <details
      className="bp-panel"
      style={{ borderColor: 'var(--rule)' }}
      data-testid="dissem-defaults"
    >
      <summary className="bp-summary" data-testid="dissem-defaults-toggle">
        {DC.defaults}
        <BetaTag tone="neutral" testId="dissem-defaults-count">
          {countLabel(all.length, DC.stationOne, DC.stations)}
        </BetaTag>
      </summary>
      <div className="bp-scroll">
        <table className="bp-t" style={{ minWidth: 'calc(720 * var(--px))' }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '16%' }}>
                {DC.station}
              </th>
              <th scope="col" style={{ width: '22%' }}>
                {DC.defMetar}
              </th>
              <th scope="col" style={{ width: '22%' }}>
                {DC.defTaf}
              </th>
              <th scope="col" style={{ width: '14%' }}>
                {DC.defCccc}
              </th>
              <th scope="col" style={{ width: '12%' }}>
                {DC.updated}
              </th>
              <th scope="col" style={{ width: '14%' }}>
                <span className="bp-sr">{DC.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {all.map((row) => (
              <tr key={row.icao} data-testid={`dissem-def-${row.icao}`}>
                <th scope="row">{row.icao}</th>
                {editing === row.icao ? (
                  <EditCells
                    icao={row.icao}
                    form={form}
                    errors={errors}
                    onChange={setForm}
                  />
                ) : (
                  <>
                    <td className="bp-mono">{shownValue(row.metar_ttaaii ?? '')}</td>
                    <td className="bp-mono">{shownValue(row.taf_ttaaii ?? '')}</td>
                    <td className="bp-mono">{row.cccc ?? row.icao}</td>
                  </>
                )}
                <td>{shortDate(row.updated_at)}</td>
                <td>
                  {editing === row.icao ? (
                    <div className="bp-actions">
                      <Button
                        size="sm"
                        disabled={saving}
                        onClick={() => void save(row.icao)}
                        data-testid={`dissem-def-${row.icao}-save`}
                      >
                        {saving ? DC.saving : DC.save}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditing(null)}
                        data-testid={`dissem-def-${row.icao}-cancel`}
                      >
                        {DC.cancel}
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="bp-linkbtn"
                      onClick={() => startEdit(row)}
                      data-testid={`dissem-def-${row.icao}-edit`}
                    >
                      {DC.edit}
                      <span className="bp-sr"> {row.icao}</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {message ? (
        <div style={{ padding: 'calc(12 * var(--px)) calc(16 * var(--px))' }}>
          <MessageLine kind={message.kind} testId={`dissem-defaults-${message.kind}`}>
            {message.text}
          </MessageLine>
        </div>
      ) : null}
    </details>
  );
}
