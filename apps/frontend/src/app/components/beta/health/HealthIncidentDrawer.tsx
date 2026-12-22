/**
 * Station health incident drawer: open an incident for a metric below the
 * target, or edit, close and reopen one you opened (sign-in to write).
 * [Corpus: ui-style §Dialogs] [Corpus: fr FR-090..FR-097] [Corpus: api]
 */

import { useState } from 'react';

import { Button } from '@/app/components/ui/button';
import {
  createIncident,
  updateIncident,
  type HealthIncident,
  type HealthMetricId,
} from '@/utils/stationHealthOverviewApi';
import { fill, SH_METRIC_NAMES } from '@/utils/stationHealthPageCopy';
import { SH_INCIDENT, SH_LOCK, SH_LOG } from '@/utils/stationHealthPageCopyForms';
import {
  apiErrorText,
  draftFromIncident,
  incidentErrors,
  isClean,
  type IncidentDraft,
} from '@/utils/stationHealthPageForms';
import { BetaDrawer } from '../BetaDialogs';
import { IncidentText, IncidentWhere } from './HealthIncidentFields';
import { HealthSignIn } from './HealthSignIn';
import { WRAP_STYLE } from './healthDom';
import { useSingleFlight } from './useSingleFlight';

/**
 * What the drawer works on: a new incident (with a prefilled station and
 * metric) or a saved one.
 * @example
 * const _ = true;
 */
export type HealthIncidentTarget =
  | { kind: 'new'; icao: string; metric: HealthMetricId | '' }
  | { kind: 'edit'; incident: HealthIncident };

/**
 * Props for {@link HealthIncidentDrawer}.
 * @example
 * const _ = true;
 */
export interface HealthIncidentDrawerProps {
  /** Incident to work on, or null when closed. */
  target: HealthIncidentTarget | null;
  /** Close the drawer. */
  onClose: () => void;
  /** Bearer token; undefined for a guest. */
  token?: string;
  /** Station choices. */
  stations: readonly { icao: string; name: string }[];
  /** Open the sign-in page. */
  onSignIn: () => void;
  /** Tell the page that incidents changed. */
  onChanged: () => void;
  /** Open the incident log. */
  onShowLog: () => void;
}

/**
 * Incident drawer.
 *
 * @param props - See {@link HealthIncidentDrawerProps}
 * @example
 * const _ = true;
 */
export function HealthIncidentDrawer(props: HealthIncidentDrawerProps) {
  const { target, token } = props;
  const editing = target?.kind === 'edit';
  return (
    <BetaDrawer
      open={target !== null}
      onClose={props.onClose}
      title={editing ? SH_INCIDENT.editTitle : SH_INCIDENT.openTitle}
      testId="health-incident"
    >
      {target && token ? (
        <IncidentEditor {...props} target={target} token={token} />
      ) : (
        <HealthSignIn
          title={SH_LOCK.incident}
          text={SH_LOCK.incidentSub}
          onSignIn={props.onSignIn}
          testId="health-incident-lock"
        />
      )}
    </BetaDrawer>
  );
}

/**
 * Starting draft of the form.
 *
 * @param target - New or saved incident
 * @returns Draft
 * @example
 * const _ = true;
 */
function startDraft(target: HealthIncidentTarget): IncidentDraft {
  return target.kind === 'edit'
    ? draftFromIncident(target.incident)
    : { icao: target.icao, metric: target.metric, title: '', detail: '', action: '' };
}

/**
 * Form for a signed-in operator.
 *
 * @param props - Drawer props with a target and a token
 * @example
 * const _ = true;
 */
function IncidentEditor({
  target,
  token,
  stations,
  onChanged,
  onShowLog,
}: HealthIncidentDrawerProps & { target: HealthIncidentTarget; token: string }) {
  const [draft, setDraft] = useState(() => startDraft(target));
  const [saved, setSaved] = useState(target.kind === 'edit' ? target.incident : null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const once = useSingleFlight();
  const errors = tried ? incidentErrors(draft) : {};
  const opened = target.kind === 'new' && saved !== null;

  const run = (
    work: () => Promise<HealthIncident>,
    done: (i: HealthIncident) => string,
  ) =>
    once(async () => {
      setBusy(true);
      setError('');
      setMessage('');
      try {
        const answer = await work();
        setSaved(answer);
        setMessage(done(answer));
        onChanged();
      } catch (caught) {
        setError(apiErrorText(caught));
      } finally {
        setBusy(false);
      }
    });

  const submit = () => {
    setTried(true);
    if (!isClean(incidentErrors(draft))) {
      return;
    }
    if (saved) {
      void run(
        () =>
          updateIncident(
            saved.id,
            { detail: draft.detail, corrective_action: draft.action },
            token,
          ),
        () => SH_INCIDENT.changed,
      );
      return;
    }
    const body = {
      icao: draft.icao,
      metric_id: draft.metric as HealthMetricId,
      title: draft.title.trim(),
      detail: draft.detail,
      corrective_action: draft.action,
    };
    void run(
      () => createIncident(body, token),
      (i) => fill(SH_INCIDENT.opened, { id: i.icao }),
    );
  };

  const setStatus = (incident: HealthIncident) => {
    const next = incident.status === 'open' ? 'closed' : 'open';
    void run(
      () => updateIncident(incident.id, { status: next }, token),
      () => (next === 'closed' ? SH_INCIDENT.closed : SH_INCIDENT.reopened),
    );
  };

  return (
    <>
      {saved ? (
        <IncidentHeader incident={saved} />
      ) : (
        <>
          <IncidentWhere
            draft={draft}
            onChange={setDraft}
            stations={stations}
            errors={errors}
          />
          <IncidentText
            field="title"
            label={SH_INCIDENT.title}
            hint={SH_INCIDENT.titleHint}
            value={draft.title}
            onChange={(title) => setDraft({ ...draft, title })}
            error={errors.title}
          />
        </>
      )}
      {opened ? null : (
        <>
          <IncidentText
            field="detail"
            label={SH_INCIDENT.detail}
            multiline
            value={draft.detail}
            onChange={(detail) => setDraft({ ...draft, detail })}
            error={errors.detail}
          />
          <IncidentText
            field="action"
            label={SH_INCIDENT.action}
            multiline
            value={draft.action}
            onChange={(action) => setDraft({ ...draft, action })}
            error={errors.action}
          />
          <IncidentButtons
            saved={saved}
            busy={busy}
            onSubmit={submit}
            onStatus={setStatus}
          />
        </>
      )}
      {error ? (
        <p
          className="bp-err"
          role="alert"
          style={{ margin: 0 }}
          data-testid="health-inc-error"
        >
          {error}
        </p>
      ) : null}
      {message ? (
        <p
          role="status"
          className="bp-fg-ok"
          style={{ margin: 0 }}
          data-testid="health-inc-done"
        >
          <span aria-hidden="true">✓ </span>
          {message}
        </p>
      ) : null}
      {opened ? (
        <Button variant="outline" onClick={onShowLog} data-testid="health-inc-show-log">
          {SH_LOG.title}
        </Button>
      ) : null}
    </>
  );
}

/**
 * Station, metric, status and title of a saved incident.
 *
 * @param props.incident - Incident
 * @example
 * const _ = true;
 */
function IncidentHeader({ incident }: { incident: HealthIncident }) {
  const open = incident.status === 'open';
  return (
    <div style={WRAP_STYLE} data-testid="health-inc-header">
      <span className={`bp-tag bp-tone-${open ? 'bad' : 'ok'}`}>
        {open ? SH_INCIDENT.statusOpen : SH_INCIDENT.statusClosed}
      </span>
      <div style={{ marginTop: 'calc(8 * var(--px))', fontWeight: 600 }}>
        <span className="bp-mono">{incident.icao}</span>
        {` · ${SH_METRIC_NAMES[incident.metric_id]}`}
      </div>
      <div>
        <bdi>{incident.title}</bdi>
      </div>
    </div>
  );
}

/**
 * Submit and status buttons.
 *
 * @param props.saved - Saved incident, or null for a new one
 * @param props.busy - Whether a call runs
 * @param props.onSubmit - Open or save
 * @param props.onStatus - Close or reopen
 * @example
 * const _ = true;
 */
function IncidentButtons({
  saved,
  busy,
  onSubmit,
  onStatus,
}: {
  saved: HealthIncident | null;
  busy: boolean;
  onSubmit: () => void;
  onStatus: (incident: HealthIncident) => void;
}) {
  return (
    <div className="bp-actions">
      <Button
        disabled={busy}
        aria-busy={busy}
        onClick={onSubmit}
        data-testid="health-inc-submit"
      >
        {saved ? SH_INCIDENT.save : busy ? SH_INCIDENT.opening : SH_INCIDENT.open}
      </Button>
      {saved ? (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => onStatus(saved)}
          data-testid="health-inc-status"
        >
          {saved.status === 'open' ? SH_INCIDENT.closeIt : SH_INCIDENT.reopen}
        </Button>
      ) : null}
    </div>
  );
}
