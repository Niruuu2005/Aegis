import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TECHNOLOGY_TYPES } from './constants/enums';

describe('enums', () => {
  it('uses lowercase technology types matching API validation', () => {
    expect(TECHNOLOGY_TYPES).toContain('linux');
    expect(TECHNOLOGY_TYPES).not.toContain('Linux');
  });
});

describe('api error parsing', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {}
    });
  });

  it('surfaces error.message from API envelope', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      status: 400,
      ok: false,
      json: async () => ({ error: { message: 'unsupported technology type', details: [{ field: 'technology_type', issue: 'unsupported' }] } })
    }));
    const { api } = await import('./api');
    await expect(api.get('/policies')).rejects.toThrow(/unsupported technology type/);
  });
});
