import { describe, expect, it } from 'vitest';
import {
  conversionStatusHasMessage,
  conversionStatusTitle,
} from './fileConverterStatusUi';

describe('fileConverterStatusUi', () => {
  it('maps each status kind to a title', () => {
    expect(conversionStatusTitle('loading')).toBe('Converting...');
    expect(conversionStatusTitle('timeout')).toBe('Conversion Timeout');
    expect(conversionStatusTitle('send_error')).toBe('Send Error');
    expect(conversionStatusTitle('error')).toBe('Conversion Error');
    expect(conversionStatusTitle('idle')).toBe('Conversion Error');
  });

  it('detects optional status messages', () => {
    expect(conversionStatusHasMessage(undefined)).toBe(false);
    expect(conversionStatusHasMessage('')).toBe(false);
    expect(conversionStatusHasMessage('oops')).toBe(true);
  });

  it('surfaces SIGMET convert failure titles for operator UX (CMO T035/T037)', () => {
    // Error banner title must stay explicit — testers reported unclear validation UX.
    expect(conversionStatusTitle('error')).toBe('Conversion Error');
    expect(conversionStatusHasMessage('SIGMET body missing location / geometry')).toBe(
      true,
    );
  });
});
