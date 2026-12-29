/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  checkHealth,
  decodeTac,
  downloadBlob,
  fetchLintIssueCatalog,
  fetchCodeNameDictionary,
  type HealthResponse,
} from './api';

// Mock fetch globally
global.fetch = vi.fn();

describe('API Utils', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.resetModules();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // Helper function to mock fetch responses
  const mockFetchResponse = (data: any, ok = true, status = 200) => {
    (global.fetch as any).mockResolvedValueOnce({
      ok,
      status,
      statusText: ok ? 'OK' : 'Error',
      json: vi.fn().mockResolvedValueOnce(data),
      blob: vi.fn().mockResolvedValueOnce(new Blob([JSON.stringify(data)])),
    });
  };

  // ============= Health Check Tests =============
  describe('checkHealth', () => {
    it('should successfully check backend health', async () => {
      const mockHealth: HealthResponse = {
        status: 'healthy',
        version: '1.0.0',
        tac2iwxxm_available: true,
      };
      mockFetchResponse(mockHealth);

      const result = await checkHealth();
      expect(result.status).toBe('healthy');
      expect(result.version).toBe('1.0.0');
      expect(result.tac2iwxxm_available).toBe(true);
    });

    it('should handle degraded health status', async () => {
      const mockHealth: HealthResponse = {
        status: 'degraded',
        version: '1.0.0',
        tac2iwxxm_available: false,
      };
      mockFetchResponse(mockHealth);

      const result = await checkHealth();
      expect(result.status).toBe('degraded');
      expect(result.tac2iwxxm_available).toBe(false);
    });

    it('should throw error on health check failure', async () => {
      mockFetchResponse({ message: 'Internal error' }, false, 500);

      await expect(checkHealth()).rejects.toThrow();
    });

    it('should handle network errors during health check', async () => {
      (global.fetch as any).mockRejectedValueOnce(new Error('Network error'));

      await expect(checkHealth()).rejects.toThrow('Network error');
    });

    it('should handle malformed JSON in health response', async () => {
      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: vi.fn().mockRejectedValueOnce(new Error('Invalid JSON')),
      });

      await expect(checkHealth()).rejects.toThrow();
    });
  });

  // ============= Download Blob Tests =============
  describe('downloadBlob', () => {
    it('should create and trigger blob download', () => {
      // Mock DOM methods
      const mockLink = {
        href: '',
        download: '',
        click: vi.fn(),
      };

      vi.spyOn(document, 'createElement').mockReturnValue(mockLink as any);
      vi.spyOn(document, 'body', 'get').mockReturnValue({
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      } as any);
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      const blob = new Blob(['test'], { type: 'text/plain' });
      downloadBlob(blob, 'test.txt');

      expect(mockLink.download).toBe('test.txt');
      expect(mockLink.click).toHaveBeenCalled();
    });

    it('should handle large file downloads', () => {
      const mockLink = {
        href: '',
        download: '',
        click: vi.fn(),
      };

      vi.spyOn(document, 'createElement').mockReturnValue(mockLink as any);
      vi.spyOn(document, 'body', 'get').mockReturnValue({
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      } as any);
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      const largeData = new Array(1000000).fill('x').join('');
      const blob = new Blob([largeData], { type: 'application/octet-stream' });
      downloadBlob(blob, 'large-file.bin');

      expect(mockLink.download).toBe('large-file.bin');
    });

    it('should handle special characters in filename', () => {
      const mockLink = {
        href: '',
        download: '',
        click: vi.fn(),
      };

      vi.spyOn(document, 'createElement').mockReturnValue(mockLink as any);
      vi.spyOn(document, 'body', 'get').mockReturnValue({
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      } as any);
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      const blob = new Blob(['test'], { type: 'text/plain' });
      downloadBlob(blob, 'file-with-special-chars_@#$.txt');

      expect(mockLink.download).toBe('file-with-special-chars_@#$.txt');
    });
  });

  describe('decodeTac', () => {
    it('posts the report as JSON with the abort signal', async () => {
      const answer = { segments: [], residuals: [], summary: 'Nothing.' };
      mockFetchResponse(answer);
      const { signal } = new AbortController();
      await expect(
        decodeTac({ manualText: 'METAR KJFK', product: 'METAR', signal }),
      ).resolves.toEqual(answer);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/v1\/decode-tac$/),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{"tac":"METAR KJFK","product":"METAR"}',
          signal,
        },
      );
    });

    it.each([
      [{ code: 'not_tac', message: 'decode rejected', hint: null }, 'decode rejected'],
      [{ message: ['not text'] }, 'HTTP 422'],
      [{ message: '' }, 'HTTP 422'],
      [null, 'HTTP 422'],
    ])('reads the message of the refusal %j', async (body, message) => {
      mockFetchResponse(body, false, 422);
      await expect(
        decodeTac({ manualText: 'METAR', product: 'METAR' }),
      ).rejects.toThrow(message);
    });

    it('falls back when the error body is not JSON', async () => {
      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Server Error',
        json: vi.fn().mockRejectedValueOnce(new Error('not json')),
      });
      await expect(
        decodeTac({ manualText: 'METAR', product: 'METAR' }),
      ).rejects.toThrow('Decode failed: Server Error');
    });

    it('rejects when the service does not answer in time', async () => {
      vi.useFakeTimers();
      try {
        (global.fetch as any).mockReturnValueOnce(new Promise(() => undefined));
        const check = expect(
          decodeTac({ manualText: 'METAR', product: 'METAR' }),
        ).rejects.toThrow('Request timeout after 15s');
        await vi.advanceTimersByTimeAsync(15_000);
        await check;
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('fetchLintIssueCatalog', () => {
    it('gets the catalog', async () => {
      mockFetchResponse({ issues: [{ code: 'MISSING_TERMINATOR' }] });
      const { signal } = new AbortController();
      const result = await fetchLintIssueCatalog({ signal });
      expect(result.issues![0]!.code).toBe('MISSING_TERMINATOR');
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/lint-issue-catalog$/),
        { method: 'GET', signal },
      );
    });

    it('reads the message of a refusal', async () => {
      mockFetchResponse({ message: 'catalog unavailable' }, false, 503);
      await expect(fetchLintIssueCatalog()).rejects.toThrow('catalog unavailable');
    });

    it('falls back when the error body is not JSON', async () => {
      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        json: vi.fn().mockRejectedValueOnce(new Error('not json')),
      });
      await expect(fetchLintIssueCatalog()).rejects.toThrow('Bad Gateway');
    });
  });

  describe('fetchCodeNameDictionary', () => {
    it('gets the whole dictionary', async () => {
      const answer = {
        items: [{ id: 'TS', code: 'TS', meaning: 'thunderstorm' }],
        facets: { products: ['METAR'], countries: ['INTL'], wmo_amendments: [] },
      };
      mockFetchResponse(answer);
      await expect(fetchCodeNameDictionary()).resolves.toEqual(answer);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/code-name-dictionary$/),
        expect.objectContaining({ method: 'GET' }),
      );
    });

    it('throws when the request fails', async () => {
      mockFetchResponse({}, false, 500);
      await expect(fetchCodeNameDictionary()).rejects.toThrow(
        'code-name-dictionary failed: 500',
      );
    });
  });
});
