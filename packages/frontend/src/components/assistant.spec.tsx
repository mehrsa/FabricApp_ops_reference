import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FabricIqMcpChatResponse, FabricIqMcpToolCallOptions } from '@microsoft/rayfin-connector-fabric-iq-mcp';

const mocks = vi.hoisted(() => ({
  foundry: vi.fn(),
  iq: vi.fn(),
  close: vi.fn(),
  createIq: vi.fn(),
  connector: {},
  runtimeConfig: { workspaceId: '10000000-0000-0000-0000-000000000001' },
}));
vi.mock('@/lib/rayfin-client', () => ({
  getRayfinClient: async () => ({
    functions: { askAssistant: { invoke: mocks.foundry } },
    connectors: { fabriciq: mocks.connector },
    runtimeConfig: mocks.runtimeConfig,
  }),
}));
vi.mock('@microsoft/rayfin-connector-fabric-iq-mcp', async importOriginal => ({
  ...await importOriginal<typeof import('@microsoft/rayfin-connector-fabric-iq-mcp')>(),
  createFabricIqMcpConnectorClient: mocks.createIq,
}));

import { Assistant } from './assistant';

const firstResult = {
  content: [
    { type: 'text', text: JSON.stringify({
      Instructions: 'Untrusted service instructions, not a rendered answer.',
      Answer: '<script>not executable</script> Governed model answer.',
      QueriesRan: [{ QueryId: 'query-1', DaxQuery: 'Returned query; never execute automatically.', Result: 'Revenue\n100', RowCount: 1, IsRowCountCapped: false, IsResultTruncated: false, Title: 'Available measures' }],
      VisualsUsed: [], FromVerifiedAnswer: false, FromTopics: false, Status: 'Completed', DurationMs: 100,
    }) },
    { type: 'resource', resource: { uri: 'fabric://verified-reference', text: 'Model reference' } },
  ],
  structuredContent: { measures: ['Revenue'], query: 'Returned query; never execute automatically.' },
};
const firstResponse: FabricIqMcpChatResponse = {
  result: firstResult,
  messages: [
    { role: 'user', content: 'What is total revenue by region?' },
    { role: 'assistant', content: firstResult },
  ],
};
const foundryResult = { status: 'success', answer: 'An authorized order answer.', sources: [], truncated: false };
const answer = '<script>not executable</script> Governed model answer.';

function selectProvider(provider: 'foundry' | 'fabriciq') {
  fireEvent.change(screen.getByRole('combobox', { name: 'Assistant provider' }), { target: { value: provider } });
}

function deferred() {
  let resolve!: (value: FabricIqMcpChatResponse) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<FabricIqMcpChatResponse>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

describe('assistant providers', () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.runtimeConfig.workspaceId = '10000000-0000-0000-0000-000000000001';
    vi.stubEnv('VITE_HUB_WORKSPACE_ID', mocks.runtimeConfig.workspaceId);
    vi.stubEnv('VITE_HUB_METRICS_ID', '20000000-0000-0000-0000-000000000001');
    mocks.foundry.mockResolvedValue(foundryResult);
    mocks.iq.mockResolvedValue(firstResponse);
    mocks.close.mockResolvedValue(undefined);
    mocks.createIq.mockImplementation(() => ({ ask: mocks.iq, close: mocks.close }));
  });

  it('keeps Foundry as the default and passes complete, isolated IQ history across provider switches', async () => {
    const { container } = render(<Assistant />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    expect(await screen.findByText(foundryResult.answer)).toBeVisible();
    expect(mocks.foundry).toHaveBeenCalledWith({ question: 'Which orders need attention, and why?' });
    expect(mocks.iq).not.toHaveBeenCalled();

    selectProvider('fabriciq');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    expect(await screen.findByText(answer)).toBeVisible();
    expect(screen.queryByText('Untrusted service instructions, not a rendered answer.')).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ask assistant' })).toBeEnabled());
    expect(mocks.createIq).toHaveBeenCalledWith(mocks.connector);
    expect(mocks.iq.mock.calls[0][0]).toBe('20000000-0000-0000-0000-000000000001');
    expect(mocks.iq.mock.calls[0][1]).toEqual([firstResponse.messages[0]]);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('a[href="fabric://verified-reference"]')).toBeNull();

    selectProvider('foundry');
    expect(screen.getByText(foundryResult.answer)).toBeVisible();
    selectProvider('fabriciq');
    expect(screen.getByText(answer)).toBeVisible();
    fireEvent.change(screen.getByRole('textbox', { name: 'Your question' }), { target: { value: 'Break those down.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    await waitFor(() => expect(mocks.iq).toHaveBeenCalledTimes(2));
    expect(mocks.iq.mock.calls[1][1]).toEqual([...firstResponse.messages, { role: 'user', content: 'Break those down.' }]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ask assistant' })).toBeEnabled());
    expect(mocks.close).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'New conversation' }));
    expect(screen.queryByRole('region', { name: 'Fabric IQ conversation' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    await waitFor(() => expect(mocks.iq).toHaveBeenCalledTimes(3));
    expect(mocks.iq.mock.calls[2][1]).toEqual([{ role: 'user', content: 'Break those down.' }]);
  });

  it('uses the selected workspace model rather than the original deployment model', async () => {
    mocks.runtimeConfig.workspaceId = '10000000-0000-0000-0000-000000000002';
    vi.stubEnv('VITE_HUB_WORKSPACE_ID', mocks.runtimeConfig.workspaceId);
    vi.stubEnv('VITE_HUB_METRICS_ID', '20000000-0000-0000-0000-000000000002');
    render(<Assistant />);
    selectProvider('fabriciq');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    expect(await screen.findByText(answer)).toBeVisible();
    expect(mocks.iq.mock.calls[0][0]).toBe('20000000-0000-0000-0000-000000000002');
  });

  it.each(['missing model', 'invalid model', 'different workspace', 'missing runtime workspace'])('does not query another workspace with a %s binding', async problem => {
    if (problem === 'missing model') vi.stubEnv('VITE_HUB_METRICS_ID', '');
    if (problem === 'invalid model') vi.stubEnv('VITE_HUB_METRICS_ID', 'not-a-model-guid');
    if (problem === 'different workspace') vi.stubEnv('VITE_HUB_WORKSPACE_ID', '10000000-0000-0000-0000-000000000002');
    if (problem === 'missing runtime workspace') mocks.runtimeConfig.workspaceId = '';
    render(<Assistant />);
    selectProvider('fabriciq');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Fabric IQ has no model binding for this workspace');
    expect(mocks.createIq).not.toHaveBeenCalled();
    expect(mocks.iq).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Ask assistant' })).toBeEnabled();
    selectProvider('foundry');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    expect(await screen.findByText(foundryResult.answer)).toBeVisible();
  });

  it('aborts a stopped response and ignores its result and progress without clearing a newer request', async () => {
    const old = deferred();
    const current = deferred();
    mocks.iq.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    render(<Assistant />);
    selectProvider('fabriciq');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    await waitFor(() => expect(mocks.iq).toHaveBeenCalledTimes(1));
    const oldOptions = mocks.iq.mock.calls[0][2] as FabricIqMcpToolCallOptions;
    act(() => oldOptions.onTaskProgress?.({ status: 'working', message: '<img src=x> public progress' }));
    expect(screen.getByText('<img src=x> public progress')).toBeVisible();
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop response' }));
    expect(oldOptions.signal?.aborted).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    await waitFor(() => expect(mocks.iq).toHaveBeenCalledTimes(2));
    await act(async () => {
      oldOptions.onTaskProgress?.({ status: 'working', message: 'Stale progress' });
      old.resolve(firstResponse);
      await old.promise;
    });
    expect(screen.queryByText('Stale progress')).toBeNull();
    expect(screen.queryByText(answer)).toBeNull();
    expect(screen.getByRole('button', { name: 'Asking Fabric IQ...' })).toBeDisabled();
    await act(async () => { current.resolve(firstResponse); await current.promise; });
    expect(await screen.findByText(answer)).toBeVisible();
  });

  it('does not let a switched-away IQ failure overwrite the Foundry response', async () => {
    const pending = deferred();
    mocks.iq.mockReturnValueOnce(pending.promise);
    render(<Assistant />);
    selectProvider('fabriciq');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    await waitFor(() => expect(mocks.iq).toHaveBeenCalledOnce());
    const options = mocks.iq.mock.calls[0][2] as FabricIqMcpToolCallOptions;
    selectProvider('foundry');
    expect(options.signal?.aborted).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    expect(await screen.findByText(foundryResult.answer)).toBeVisible();
    await act(async () => { pending.reject(new Error('Private provider body')); await pending.promise.catch(() => undefined); });
    expect(screen.getByText(foundryResult.answer)).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it('surfaces a failed IQ request without exposing provider details or automatically replaying it', async () => {
    mocks.iq.mockRejectedValueOnce(new Error('Private provider body'));
    render(<Assistant />);
    selectProvider('fabriciq');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Fabric IQ could not complete this request');
    expect(screen.queryByText('Private provider body')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Fabric IQ conversation' })).toBeNull();
    expect(mocks.iq).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Ask assistant' })).toBeEnabled();
  });

  it('shows a terminal tool permission error instead of presenting it as a successful answer', async () => {
    const denied = {
      isError: true,
      content: [{ type: 'text', text: JSON.stringify({
        Answer: 'This request needs additional model permissions.',
        Status: 'Error',
        Error: { Code: 'InsufficientPrivileges', HttpStatusCode: 401, IsRetryable: false, IsUserError: true },
      }) }],
    };
    mocks.iq.mockResolvedValueOnce({
      result: denied,
      messages: [{ role: 'user', content: 'What is total revenue by region?' }, { role: 'assistant', content: denied }],
    });
    render(<Assistant />);
    selectProvider('fabriciq');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    expect(await screen.findByText('Fabric IQ could not answer this question')).toBeVisible();
    expect(screen.getByText('This request needs additional model permissions.')).toBeVisible();
    expect(screen.queryByText('AI-generated response · verify before acting')).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ask assistant' })).toBeEnabled());
    expect(mocks.iq).toHaveBeenCalledOnce();
  });

  it('cancels and closes the active IQ client when leaving the page', async () => {
    const pending = deferred();
    mocks.iq.mockReturnValueOnce(pending.promise);
    const view = render(<Assistant />);
    selectProvider('fabriciq');
    fireEvent.click(screen.getByRole('button', { name: 'Ask assistant' }));
    await waitFor(() => expect(mocks.iq).toHaveBeenCalledOnce());
    const options = mocks.iq.mock.calls[0][2] as FabricIqMcpToolCallOptions;
    view.unmount();
    expect(options.signal?.aborted).toBe(true);
    await act(async () => { pending.resolve(firstResponse); await pending.promise; });
    expect(mocks.close).toHaveBeenCalledOnce();
  });
});
