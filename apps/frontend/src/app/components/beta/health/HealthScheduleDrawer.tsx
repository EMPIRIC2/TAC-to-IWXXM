/**
 * Station health "Expected schedules" drawer: set, change or delete the
 * expected METAR and TAF schedule of a station (sign-in to write), and the
 * list of saved schedules.
 * [Corpus: ui-style §Dialogs] [Corpus: fr FR-090..FR-097] [Corpus: api]
 */

import { useEffect, useState } from 'react';

import { Button } from '@/app/components/ui/button';
import { isAbortError } from '@/utils/betaApi';
import {
  deleteSchedule,
  fetchSchedules,
  saveSchedule,
  type HealthSchedule,
} from '@/utils/stationHealthOverviewApi';
import { fill } from '@/utils/stationHealthPageCopy';
import { SH_LOCK, SH_SCHEDULE } from '@/utils/stationHealthPageCopyForms';
import {
  apiErrorText,
  draftFromSchedule,
  emptyScheduleDraft,
  isClean,
  scheduleBody,
  scheduleErrors,
} from '@/utils/stationHealthPageForms';
import { BetaAlert, BetaAlertCancelButton, BetaDrawer } from '../BetaDialogs';
import { HealthScheduleForm } from './HealthScheduleForm';
import { HealthScheduleList } from './HealthScheduleList';
import { HealthSignIn } from './HealthSignIn';
import { useSingleFlight } from './useSingleFlight';

/**
 * Props for {@link HealthScheduleDrawer}.
 * @example
 * const _ = true;
 */
export interface HealthScheduleDrawerProps {
  /** Whether the drawer is open. */
  open: boolean;
  /** Close the drawer. */
  onClose: () => void;
  /** Bearer token; undefined for a guest. */
  token?: string;
  /** Stations of the overview. */
  stations: readonly { icao: string; name: string }[];
  /** Open the sign-in page. */
  onSignIn: () => void;
  /** Tell the page that schedules changed. */
  onChanged: () => void;
}

/**
 * Schedule drawer.
 *
 * @param props - See {@link HealthScheduleDrawerProps}
 * @example
 * const _ = true;
 */
export function HealthScheduleDrawer(props: HealthScheduleDrawerProps) {
  return (
    <BetaDrawer
      open={props.open}
      onClose={props.onClose}
      title={SH_SCHEDULE.title}
      testId="health-schedules"
    >
      <p className="bp-fg-secondary" style={{ margin: 0 }}>
        {SH_SCHEDULE.intro}
      </p>
      {props.token ? (
        <ScheduleEditor {...props} token={props.token} />
      ) : (
        <HealthSignIn
          title={SH_LOCK.schedules}
          text={SH_LOCK.schedulesSub}
          onSignIn={props.onSignIn}
          testId="health-schedules-lock"
        />
      )}
    </BetaDrawer>
  );
}

/**
 * Form and list for a signed-in operator.
 *
 * @param props - Drawer props with a token
 * @example
 * const _ = true;
 */
function ScheduleEditor({
  token,
  stations,
  onChanged,
}: HealthScheduleDrawerProps & { token: string }) {
  const [saved, setSaved] = useState<HealthSchedule[] | null>(null);
  const [failed, setFailed] = useState<{ tick: number; text: string } | null>(null);
  const [draft, setDraft] = useState(emptyScheduleDraft(''));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [tick, setTick] = useState(0);
  const once = useSingleFlight();

  useEffect(() => {
    const controller = new AbortController();
    fetchSchedules(token, controller.signal)
      .then(setSaved)
      .catch((caught: unknown) => {
        if (!isAbortError(caught)) {
          setFailed({ tick, text: apiErrorText(caught) });
        }
      });
    return () => controller.abort();
  }, [token, tick]);

  const loadError = failed?.tick === tick ? failed.text : '';

  const list = saved ?? [];
  const current = list.find((s) => s.icao === draft.icao);
  const errors = tried ? scheduleErrors(draft) : {};

  const pickStation = (icao: string) => {
    const found = list.find((s) => s.icao === icao);
    setDraft(found ? draftFromSchedule(found) : emptyScheduleDraft(icao));
    setTried(false);
    setMessage('');
    setError('');
  };

  const run = (work: () => Promise<unknown>, done: string) =>
    once(async () => {
      setBusy(true);
      setError('');
      setMessage('');
      try {
        await work();
        setMessage(done);
        setTick((n) => n + 1);
        onChanged();
      } catch (caught) {
        setError(apiErrorText(caught));
      } finally {
        setBusy(false);
      }
    });

  const save = () => {
    setTried(true);
    if (isClean(scheduleErrors(draft))) {
      void run(
        () => saveSchedule(draft.icao, scheduleBody(draft), token),
        fill(SH_SCHEDULE.saved, { id: draft.icao }),
      );
    }
  };

  const remove = () => {
    setConfirm(false);
    const icao = draft.icao;
    void run(
      async () => {
        await deleteSchedule(icao, token);
        setDraft(emptyScheduleDraft(''));
      },
      fill(SH_SCHEDULE.deleted, { id: icao }),
    );
  };

  const extra = list
    .filter((x) => !stations.some((s) => s.icao === x.icao))
    .map((x) => ({ icao: x.icao, name: '' }));
  const options = [...stations, ...extra].map((s) => ({
    ...s,
    saved: list.some((x) => x.icao === s.icao),
  }));
  return (
    <>
      <HealthScheduleForm
        draft={draft}
        onChange={setDraft}
        onStation={pickStation}
        stations={options}
        errors={errors}
      />
      <div className="bp-actions">
        <Button
          disabled={busy}
          aria-busy={busy}
          onClick={save}
          data-testid="health-sched-save"
        >
          {busy ? SH_SCHEDULE.saving : SH_SCHEDULE.save}
        </Button>
        {current?.set_by_me ? (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setConfirm(true)}
            data-testid="health-sched-delete"
          >
            {SH_SCHEDULE.remove}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p
          className="bp-err"
          role="alert"
          style={{ margin: 0 }}
          data-testid="health-sched-error"
        >
          {error}
        </p>
      ) : null}
      {message ? (
        <p
          role="status"
          className="bp-fg-ok"
          style={{ margin: 0 }}
          data-testid="health-sched-done"
        >
          <span aria-hidden="true">✓ </span>
          {message}
        </p>
      ) : null}
      <HealthScheduleList
        schedules={saved}
        error={loadError}
        onEdit={pickStation}
        onRetry={() => setTick((n) => n + 1)}
      />
      <BetaAlert
        open={confirm}
        onClose={() => setConfirm(false)}
        title={SH_SCHEDULE.confirmTitle}
        description={fill(SH_SCHEDULE.confirmText, { id: draft.icao })}
        narrow
        testId="health-sched-confirm"
        actions={
          <>
            <BetaAlertCancelButton testId="health-sched-confirm-cancel">
              {SH_SCHEDULE.cancel}
            </BetaAlertCancelButton>
            <Button onClick={remove} data-testid="health-sched-confirm-delete">
              {SH_SCHEDULE.confirmDelete}
            </Button>
          </>
        }
      />
    </>
  );
}
