import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useResource } from './use-resource';

describe('useResource', () => {
  it('clears stale values while refreshing and surfaces failures', async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValueOnce('page one')
      .mockRejectedValueOnce(new Error('Permission denied'));
    const { result } = renderHook(() => useResource(load));
    await waitFor(() => expect(result.current.data).toBe('page one'));
    act(() => result.current.refresh());
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.error).toBe('Permission denied'));
    expect(result.current.loading).toBe(false);
  });

  it('does not replace a new page with an older request finishing late', async () => {
    let finishOld: (value: string) => void = () => {};
    const oldPage = () => new Promise<string>(resolve => { finishOld = resolve; });
    const newPage = () => Promise.resolve('current page');
    const { result, rerender } = renderHook(({ load }) => useResource(load), { initialProps: { load: oldPage } });
    await act(async () => {});
    rerender({ load: newPage });
    await waitFor(() => expect(result.current.data).toBe('current page'));
    await act(async () => finishOld('stale page'));
    expect(result.current.data).toBe('current page');
  });
});
