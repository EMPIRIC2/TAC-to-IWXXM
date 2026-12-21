/**
 * Station health forms: schedule and incident checks, bodies, API errors.
 * [Corpus: tests] [Corpus: api]
 */
import { describe, expect, it } from 'vitest';

import { incident, schedule } from '@/test/stationHealthFixtures';
import { BetaApiError } from './betaApi';
import {
  apiErrorText,
  draftFromIncident,
  draftFromSchedule,
  emptyScheduleDraft,
  incidentErrors,
  isClean,
  scheduleBody,
  scheduleErrors,
  scheduleSummary,
  TEXT_MAX,
  TITLE_MAX,
} from './stationHealthPageForms';

describe('apiErrorText', () => {
  it('names each status in words', () => {
    expect(apiErrorText(new BetaApiError(0, 'x'))).toContain('did not answer');
    expect(apiErrorText(new BetaApiError(400, 'bad range'))).toContain('bad range');
    expect(apiErrorText(new BetaApiError(401, 'x'))).toContain('Sign in again');
    expect(apiErrorText(new BetaApiError(403, 'x'))).toContain('cannot make');
    expect(apiErrorText(new BetaApiError(404, 'x'))).toContain('another operator');
    expect(apiErrorText(new BetaApiError(413, 'x'))).toContain('too long');
    expect(apiErrorText(new BetaApiError(422, 'icao bad'))).toContain('icao bad');
    expect(apiErrorText(new BetaApiError(500, 'boom'))).toBe('Could not save. boom');
    expect(apiErrorText('weird')).toContain('did not answer');
    expect(apiErrorText(new Error('plain'))).toContain('did not answer');
  });

  it('M9: a 401 says "session ended" only when a token was sent', () => {
    expect(apiErrorText(new BetaApiError(401, 'x'), true)).toBe(
      'Your session has ended. Sign in again.',
    );
    expect(apiErrorText(new BetaApiError(401, 'x'), false)).toBe(
      'Sign in to see this.',
    );
  });

  it('409: shows the API sentence, or a plain fallback', () => {
    expect(apiErrorText(new BetaApiError(409, 'Try again tomorrow.'))).toBe(
      'Try again tomorrow.',
    );
    expect(apiErrorText(new BetaApiError(409, ''))).toContain('limit for incidents');
  });
});

describe('schedule form', () => {
  it('makes drafts from nothing and from a saved schedule', () => {
    expect(emptyScheduleDraft('TTPP')).toEqual({
      icao: 'TTPP',
      interval: '30',
      operating: 'F',
      from: '',
      to: '',
      taf: '24',
    });
    expect(
      draftFromSchedule(
        schedule('TTPP', {
          metar_interval_minutes: 60,
          operating: 'P',
          operating_hours_utc: [[10, 22]],
          taf_type_hours: null,
        }),
      ),
    ).toEqual({
      icao: 'TTPP',
      interval: '60',
      operating: 'P',
      from: '10',
      to: '22',
      taf: '',
    });
    expect(draftFromSchedule(schedule('TTPP'))).toMatchObject({
      interval: '30',
      from: '',
      taf: '24',
    });
  });

  it('checks the station and the hours', () => {
    const base = emptyScheduleDraft('TTPP');
    expect(scheduleErrors(base)).toEqual({});
    expect(scheduleErrors({ ...base, icao: '' }).icao).toBe('Choose a station.');
    const part = { ...base, operating: 'P' as const };
    expect(scheduleErrors({ ...part, from: 'x', to: '25' })).toEqual({
      from: 'Enter a whole hour from 0 to 23.',
      to: 'Enter a whole hour from 1 to 24.',
    });
    expect(scheduleErrors({ ...part, from: '12', to: '10' }).to).toBe(
      'The end hour must be after the start hour.',
    );
    expect(scheduleErrors({ ...part, from: '', to: '10' })).toEqual({
      from: 'Enter a whole hour from 0 to 23.',
    });
    expect(isClean(scheduleErrors({ ...part, from: '0', to: '24' }))).toBe(true);
  });

  it('builds bodies and summaries', () => {
    const base = emptyScheduleDraft('TTPP');
    expect(scheduleBody(base)).toEqual({
      metar_interval_minutes: 30,
      operating: 'F',
      operating_hours_utc: null,
      taf_type_hours: 24,
    });
    expect(
      scheduleBody({
        ...base,
        interval: '60',
        operating: 'P',
        from: '6',
        to: '18',
        taf: '',
      }),
    ).toEqual({
      metar_interval_minutes: 60,
      operating: 'P',
      operating_hours_utc: [[6, 18]],
      taf_type_hours: null,
    });
    expect(scheduleSummary(schedule('TTPP'))).toBe(
      'METAR every 30 min · full time · 24-hour TAF',
    );
    expect(
      scheduleSummary(
        schedule('TTPP', {
          operating: 'P',
          operating_hours_utc: [[10, 22]],
          taf_type_hours: null,
        }),
      ),
    ).toBe('METAR every 30 min · part time 10–22 UTC · No TAF');
  });
});

describe('incident form', () => {
  it('makes a draft and checks it', () => {
    const d = draftFromIncident(incident('1'));
    expect(d).toEqual({
      icao: 'TTPP',
      metric: 'taf_timeliness',
      title: 'TAF late',
      detail: 'Link down',
      action: 'Backup line',
    });
    expect(incidentErrors(d)).toEqual({});
    expect(
      incidentErrors({ icao: '', metric: '', title: ' ', detail: '', action: '' }),
    ).toEqual({
      icao: 'Choose a station.',
      metric: 'Choose a metric.',
      title: 'Enter a title.',
    });
    const long = 'x'.repeat(TEXT_MAX + 1);
    expect(
      incidentErrors({
        ...d,
        title: 'x'.repeat(TITLE_MAX + 1),
        detail: long,
        action: long,
      }),
    ).toEqual({
      title: 'Use 160 characters or fewer.',
      detail: 'Use 2000 characters or fewer.',
      action: 'Use 2000 characters or fewer.',
    });
  });
});
