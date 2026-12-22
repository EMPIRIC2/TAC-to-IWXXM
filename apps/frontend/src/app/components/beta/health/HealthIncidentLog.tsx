/**
 * Station health incident log drawer: open, closed or all incidents with
 * what happened and the corrective action. Reading works signed out;
 * editing is for the operator who opened the incident.
 * [Corpus: ui-style §Dialogs] [Corpus: fr FR-090..FR-097] [Corpus: api]
 */

import { useEffect, useState } from 'react';

import { Button } from '@/app/components/ui/button';
import { isAbortError } from '@/utils/betaApi';
import { BETA_LOADING_LABEL, BETA_RETRY_LABEL } from '@/utils/betaPagesCopy';
import {
  fetchIncidents,
  type HealthIncident,
  type HealthIncidentStatus,
} from '@/utils/stationHealthOverviewApi';
import { fill, SH_METRIC_NAMES } from '@/utils/stationHealthPageCopy';
import { SH_INCIDENT, SH_LOG } from '@/utils/stationHealthPageCopyForms';
import { apiErrorText } from '@/utils/stationHealthPageForms';
import { utcStamp } from '@/utils/stationHealthPageRange';
import { BetaDrawer } from '../BetaDialogs';
import { BetaSegGroup } from '../BetaPrimitives';
import { WRAP_STYLE } from './healthDom';

/**
 * Props for {@link HealthIncidentLog}.
 * @example
 * const _ = true;
 */
export interface HealthIncidentLogProps {
  /** Whether the drawer is open. */
  open: boolean;
  /** Close the drawer. */
  onClose: () => void;
  /** Bearer token; undefined for a guest. */
  token?: string;
  /** Change counter; a new value loads the log again. */
  version: number;
  /** Edit an incident. */
  onEdit: (incident: HealthIncident) => void;
  /** Open the sign-in page. */
  onSignIn: () => void;
}

/**
 * Incident log drawer.
 *
 * @param props - See {@link HealthIncidentLogProps}
 * @example
 * const _ = true;
 */
export function HealthIncidentLog(props: HealthIncidentLogProps) {
  return (
    <BetaDrawer
      open={props.open}
      onClose={props.onClose}
      title={SH_LOG.title}
      testId="health-log"
    >
      {props.open ? <LogBody {...props} /> : null}
    </BetaDrawer>
  );
}

/**
 * One finished load of the log.
 * @example
 * const _ = true;
 */
interface LogResult {
  /** Request key. */
  req: string;
  /** Incidents, or null after an error. */
  items: HealthIncident[] | null;
  /** Error, or empty. */
  error: string;
}

/**
 * Status choice, list and guest line.
 *
 * @param props - See {@link HealthIncidentLogProps}
 * @example
 * const _ = true;
 */
function LogBody({ token, version, onEdit, onSignIn }: HealthIncidentLogProps) {
  const [status, setStatus] = useState<HealthIncidentStatus>('open');
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<LogResult | null>(null);
  const req = `${status}|${token ?? ''}|${version}|${tick}`;

  useEffect(() => {
    const id = `${status}|${token ?? ''}|${version}|${tick}`;
    const controller = new AbortController();
    fetchIncidents(status, token, controller.signal)
      .then((items) => setResult({ req: id, items, error: '' }))
      .catch((caught: unknown) => {
        if (!isAbortError(caught)) {
          setResult({
            req: id,
            items: null,
            error: apiErrorText(caught, Boolean(token)),
          });
        }
      });
    return () => controller.abort();
  }, [status, token, version, tick]);

  const current = result?.req === req ? result : null;
  const items = current ? current.items : null;
  const error = current ? current.error : '';

  return (
    <>
      <BetaSegGroup
        label={SH_LOG.show}
        options={[
          { value: 'open', label: SH_LOG.open },
          { value: 'closed', label: SH_LOG.closed },
          { value: 'all', label: SH_LOG.all },
        ]}
        value={status}
        onChange={setStatus}
        testIdPrefix="health-log-status"
      />
      {token ? null : (
        <p className="bp-small" style={{ margin: 0 }} data-testid="health-log-guest">
          {SH_LOG.guest}{' '}
          <button
            type="button"
            className="bp-linkbtn bp-linkbtn--inline"
            onClick={onSignIn}
            data-testid="health-log-sign-in"
          >
            {SH_LOG.signIn}
          </button>
        </p>
      )}
      <LogList
        items={items}
        error={error}
        canEdit={Boolean(token)}
        onEdit={onEdit}
        onRetry={() => setTick((n) => n + 1)}
      />
    </>
  );
}

/**
 * Error, loading, empty or the incidents.
 *
 * @param props.items - Incidents, or null while loading
 * @param props.error - Load error
 * @param props.canEdit - Whether the operator is signed in
 * @param props.onEdit - Edit an incident
 * @param props.onRetry - Load again
 * @example
 * const _ = true;
 */
function LogList({
  items,
  error,
  canEdit,
  onEdit,
  onRetry,
}: {
  items: HealthIncident[] | null;
  error: string;
  canEdit: boolean;
  onEdit: (incident: HealthIncident) => void;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <div className="bp-actions" data-testid="health-log-error">
        <span className="bp-err" role="alert" style={{ marginTop: 0 }}>
          {error}
        </span>
        <Button variant="outline" onClick={onRetry} data-testid="health-log-retry">
          {BETA_RETRY_LABEL}
        </Button>
      </div>
    );
  }
  if (items === null) {
    return (
      <p
        role="status"
        className="bp-small"
        style={{ margin: 0 }}
        data-testid="health-log-loading"
      >
        {BETA_LOADING_LABEL}
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <p className="bp-small" style={{ margin: 0 }} data-testid="health-log-empty">
        {SH_LOG.empty}
      </p>
    );
  }
  return (
    <ul
      style={{ listStyle: 'none', margin: 0, padding: 0 }}
      data-testid="health-log-list"
    >
      {items.map((i) => (
        <LogItem key={i.id} incident={i} canEdit={canEdit} onEdit={onEdit} />
      ))}
    </ul>
  );
}

/**
 * One incident of the log.
 *
 * @param props.incident - Incident
 * @param props.canEdit - Whether the operator is signed in
 * @param props.onEdit - Edit the incident
 * @example
 * const _ = true;
 */
function LogItem({
  incident,
  canEdit,
  onEdit,
}: {
  incident: HealthIncident;
  canEdit: boolean;
  onEdit: (incident: HealthIncident) => void;
}) {
  const open = incident.status === 'open';
  return (
    <li
      className="bp-rule-top"
      style={{ ...WRAP_STYLE, padding: 'calc(12 * var(--px)) 0' }}
      data-testid={`health-log-item-${incident.id}`}
    >
      <div className="bp-actions" style={{ justifyContent: 'space-between' }}>
        <span className={`bp-tag bp-tone-${open ? 'bad' : 'ok'}`}>
          {open ? SH_INCIDENT.statusOpen : SH_INCIDENT.statusClosed}
        </span>
        {canEdit && incident.opened_by_me ? (
          <Button
            variant="ghost"
            aria-label={fill(SH_LOG.editLabel, { title: incident.title })}
            onClick={() => onEdit(incident)}
            data-testid={`health-log-edit-${incident.id}`}
          >
            {SH_LOG.edit}
          </Button>
        ) : null}
      </div>
      <div style={{ marginTop: 'calc(8 * var(--px))', fontWeight: 600 }}>
        <span className="bp-mono">{incident.icao}</span>
        {` · ${SH_METRIC_NAMES[incident.metric_id]}`}
      </div>
      <div>
        <bdi>{incident.title}</bdi>
      </div>
      {incident.detail ? (
        <p style={{ margin: 'calc(6 * var(--px)) 0 0' }}>
          <span className="bp-sub">{SH_INCIDENT.detail}</span>
          <bdi>{incident.detail}</bdi>
        </p>
      ) : null}
      {incident.corrective_action ? (
        <p style={{ margin: 'calc(6 * var(--px)) 0 0' }}>
          <span className="bp-sub">{SH_INCIDENT.action}</span>
          <bdi>{incident.corrective_action}</bdi>
        </p>
      ) : null}
      <span className="bp-sub" style={{ marginTop: 'calc(6 * var(--px))' }}>
        {fill(SH_LOG.openedAt, { at: utcStamp(incident.opened_at) })}
        {incident.closed_at
          ? ` · ${fill(SH_LOG.closedAt, { at: utcStamp(incident.closed_at) })}`
          : ''}
        {incident.opened_by_me ? '' : ` · ${SH_LOG.byOther}`}
      </span>
    </li>
  );
}
