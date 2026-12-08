import { describe, expect, it } from 'vitest';

import tcaA22 from '@/fixtures/examples/bodies/tca_a2_2.tac?raw';
import vaaA72 from '@/fixtures/examples/bodies/vaa_a7_2.tac?raw';

import { redateAdvisoryExample } from './redateAdvisoryExample';

const NOW = new Date(Date.UTC(2026, 11, 7, 15, 30)); // 2026-12-07T15:30Z

describe('redateAdvisoryExample', () => {
  it('moves the TCA DTG to today and keeps hours and day spacing', () => {
    const out = redateAdvisoryExample(tcaA22, NOW);
    expect(out).toMatch(/^DTG:\s+20261207\/1900Z$/m);
    expect(out).toMatch(/^NXT MSG:\s+20261207\/2000Z$/m);
    expect(out).toMatch(/^ADVISORY NR:\s+2026\/13$/m);
    // OBS on the DTG day, forecasts +6/+12/+18/+24 h roll into the next day.
    expect(out).toMatch(/^OBS PSN:\s+07\/1800Z N2706 W07306$/m);
    expect(out).toMatch(/^FCST PSN \+6 HR:\s+07\/2200Z/m);
    expect(out).toMatch(/^FCST PSN \+12 HR:\s+08\/0400Z/m);
    expect(out).toMatch(/^FCST PSN \+24 HR:\s+08\/1600Z/m);
    expect(out).not.toContain('2004');
  });

  it('handles a month boundary in the shifted stamps', () => {
    const eom = new Date(Date.UTC(2026, 0, 31, 12)); // 2026-01-31
    const out = redateAdvisoryExample(tcaA22, eom);
    expect(out).toMatch(/^DTG:\s+20260131\/1900Z$/m);
    expect(out).toMatch(/^FCST PSN \+12 HR:\s+01\/0400Z/m);
    expect(out).toMatch(/^NXT MSG:\s+20260131\/2000Z$/m);
  });

  it('re-dates the VAA eruption and observation stamps consistently', () => {
    const out = redateAdvisoryExample(vaaA72, NOW);
    expect(out).toMatch(/^DTG:\s+20261207\/0130Z$/m);
    expect(out).not.toContain('2024');
  });

  it('returns bodies without a full DTG unchanged', () => {
    const metar =
      'METAR YUDO 221630Z 24004MPS 0600 R12/1000U DZ FG SCT010 OVC020 17/16 Q1018=';
    expect(redateAdvisoryExample(metar, NOW)).toBe(metar);
    const shortDtg = 'TC ADVISORY\nDTG: 25/1900Z\n';
    expect(redateAdvisoryExample(shortDtg, NOW)).toBe(shortDtg);
  });

  it('resolves a day stamp from the month before the DTG', () => {
    // DTG on 2 Jan; a 31/ stamp is 31 Dec (observation a few days earlier).
    const body = 'TC ADVISORY\nDTG: 20240102/0600Z\nOBS PSN: 31/1800Z N2706 W07306\n';
    const out = redateAdvisoryExample(body, NOW);
    expect(out).toContain('DTG: 20261207/0600Z');
    expect(out).toContain('OBS PSN: 05/1800Z');
  });

  it('resolves a day stamp from the month after the DTG', () => {
    // DTG on 30 Jan; a 01/ stamp is 1 Feb (forecast two days ahead).
    const body =
      'TC ADVISORY\nDTG: 20240130/0600Z\nFCST PSN +24 HR: 01/0600Z N2706 W07306\n';
    const out = redateAdvisoryExample(body, NOW);
    expect(out).toContain('DTG: 20261207/0600Z');
    expect(out).toContain('FCST PSN +24 HR: 09/0600Z');
  });

  it('is a no-op when the DTG already falls on today', () => {
    const sameDay = new Date(Date.UTC(2004, 8, 25, 23));
    expect(redateAdvisoryExample(tcaA22, sameDay)).toBe(tcaA22);
  });
});
