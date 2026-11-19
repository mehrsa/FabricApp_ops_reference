import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ claims: vi.fn() }));
vi.mock('@/hooks/auth.context', () => ({ useAuth: () => ({ session: { user: { id: 'test-user' } } }) }));
vi.mock('@/hooks/use-theme', () => ({ useAppTheme: () => ({ isDark: false, toggleTheme: vi.fn() }) }));
vi.mock('@/lib/rayfin-client', () => ({ getRayfinClient: async () => ({ auth: { getClaims: mocks.claims } }) }));
vi.mock('@/components/overview', () => ({ Overview: () => <p>Connected overview</p> }));

import App from '@/App';

describe('claim-gated navigation', () => {
  it('keeps administration hidden for an operator', async () => {
    mocks.claims.mockResolvedValue({ appRole: 'operator' });
    render(<App />);
    expect(await screen.findByText('Operator')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Administration' })).toBeNull();
  });

  it('shows administration only after a validated admin claim resolves', async () => {
    mocks.claims.mockResolvedValue({ appRole: 'admin' });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Administration' }));
    expect(screen.getByText('Verified administrator context')).toBeVisible();
  });

  it('fails closed and shows the reason when claims cannot be loaded', async () => {
    mocks.claims.mockRejectedValue(new Error('Session expired'));
    render(<App />);
    expect(await screen.findByText(/Cannot validate custom claims: Session expired/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Administration' })).toBeNull();
  });

  it('surfaces unsupported custom-claim issuance instead of silently calling it an operator session', async () => {
    mocks.claims.mockResolvedValue({});
    render(<App />);
    expect(await screen.findByText(/The signed appRole claim is missing/)).toBeVisible();
    expect(screen.queryByText('Operator')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Administration' })).toBeNull();
  });
});
