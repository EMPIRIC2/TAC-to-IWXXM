/**
 * Station health API calls: paths, methods, tokens, bodies, file names.
 * [Corpus: tests] [Corpus: api]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { overview } from '@/test/stationHealthFixtures';
import {
  createIncident,
  deleteSchedule,
  fetchAuditReport,
  fetchHealthOverview,
  fetchIncidents,
  fetchSchedules,
  fileNameFromDisposition,
  saveSchedule,
  updateIncident,
  type HealthStation,
} from './stationHealthOverviewApi';

const fetchMock = vi.fn();

/** JSON response. */
function json(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Last call: url, init. */
function last(): { url: string; init: RequestInit } {
  const call = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url: call[0], init: call[1] };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('overview and schedules', () => {
  it('loads the overview with the query and makes rows safe', async () => {
    const [a, b] = overview().stations as [HealthStation, HealthStation];
    const wire = [
      {
        ...a,
        name: null,
        country: null,
        top_issue: { code: 'VIS', label: null, count: 2 },
      },
      { ...b, top_issue: { code: 'VIS', label: 'Visibility group format', count: 3 } },
      { ...b, icao: 'TBPB', top_issue: null },
    ];
    fetchMock.mockResolvedValue(
      json(overview({ stations: wire as unknown as HealthStation[] })),
    );
    const data = await fetchHealthOverview({ window: '30d', product: 'taf' });
    expect(data.target_pct).toBe(95);
    expect(data.stations[0]).toMatchObject({ name: '', country: '', top_issue: 'VIS' });
    expect(data.stations[1]?.top_issue).toBe('Visibility group format');
    expect(data.stations[2]?.top_issue).toBeNull();
    expect(last().url).toContain(
      '/api/v1/station-health/overview?window=30d&product=taf&limit=5000',
    );
  });

  it('loads, saves and deletes schedules with the token', async () => {
    fetchMock.mockResolvedValueOnce(json({ schedules: [] }));
    expect(await fetchSchedules('tok')).toEqual([]);
    expect(last().url).toContain('/station-health/schedules');
    fetchMock.mockResolvedValueOnce(json({ icao: 'TTPP' }));
    await saveSchedule(
      'TTPP',
      {
        metar_interval_minutes: 30,
        operating: 'F',
        operating_hours_utc: null,
        taf_type_hours: 24,
      },
      'tok',
    );
    expect(last().init.method).toBe('PATCH');
    expect((last().init.headers as Record<string, string>).Authorization).toBe(
      'Bearer tok',
    );
    expect(JSON.parse(last().init.body as string)).toMatchObject({ operating: 'F' });
    fetchMock.mockResolvedValueOnce(json(null, 204));
    await deleteSchedule('TTPP', 'tok');
    expect(last().init.method).toBe('DELETE');
    expect(last().url).toContain('/station-health/schedules/TTPP');
  });
});

describe('incidents', () => {
  it('lists, opens and changes incidents', async () => {
    fetchMock.mockResolvedValueOnce(json({ incidents: [{ id: '1' }] }));
    expect(await fetchIncidents('all')).toEqual([{ id: '1' }]);
    expect(last().url).toContain('/station-health/incidents?status=all');
    fetchMock.mockResolvedValueOnce(json({ id: '2' }));
    await createIncident(
      {
        icao: 'TTPP',
        metric_id: 'taf_timeliness',
        title: 't',
        detail: '',
        corrective_action: '',
      },
      'tok',
    );
    expect(last().init.method).toBe('POST');
    fetchMock.mockResolvedValueOnce(json({ id: '2' }));
    await updateIncident('2', { status: 'closed' }, 'tok');
    expect(last().init.method).toBe('PATCH');
    expect(last().url).toContain('/station-health/incidents/2');
  });
});

describe('audit report', () => {
  it('reads the file name from the header', () => {
    expect(fileNameFromDisposition('attachment; filename="a.pdf"', 'x')).toBe('a.pdf');
    expect(fileNameFromDisposition('attachment; filename=b.csv', 'x')).toBe('b.csv');
    expect(fileNameFromDisposition("attachment; filename*=UTF-8''c%20d.pdf", 'x')).toBe(
      'c d.pdf',
    );
    expect(fileNameFromDisposition('attachment', 'x')).toBe('x');
    expect(fileNameFromDisposition(null, 'x')).toBe('x');
  });

  it('downloads the file with its name', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('%PDF', {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename="audit.pdf"' },
      }),
    );
    const file = await fetchAuditReport(
      {
        window: '90d',
        format: 'pdf',
        measures: ['icao_opmet', 'wdqms'],
        include: ['metrics'],
      },
      'tok',
    );
    expect(file.filename).toBe('audit.pdf');
    expect(await file.blob.text()).toBe('%PDF');
    expect(last().url).toContain(
      '/station-health/audit-report?window=90d&format=pdf&measures=icao_opmet%2Cwdqms&include=metrics',
    );
    fetchMock.mockResolvedValueOnce(new Response('a,b', { status: 200 }));
    const csv = await fetchAuditReport({
      window: '30d',
      format: 'csv',
      measures: ['x'],
      include: ['y'],
    });
    expect(csv.filename).toBe('station-health-audit-30d.csv');
  });
});
