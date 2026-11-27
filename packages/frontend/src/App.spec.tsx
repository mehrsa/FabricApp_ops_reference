import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ claims: vi.fn() }));
vi.mock('@/hooks/auth.context', () => ({ useAuth: () => ({ session: { user: { id: 'test-user' } } }) }));
vi.mock('@/hooks/use-theme', () => ({ useAppTheme: () => ({ isDark: false, toggleTheme: vi.fn() }) }));
vi.mock('@/lib/rayfin-client', () => ({ getRayfinClient: async () => ({ auth: { getClaims: mocks.claims } }) }));
vi.mock('@/components/overview', () => ({ Overview: () => <p>Connected overview</p> }));
vi.mock('@/components/health', () => ({ Health: () => <p>Administrator health reports</p> }));

import App from '@/App';

describe('claim-gated navigation', () => {
  it('keeps administration hidden for an operator', async () => {
    mocks.claims.mockResolvedValue({ appRole: 'operator' });
    render(<App />);
    expect(await screen.findByText('Operator')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Administration' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');
  });

  it('lets an operator open the architecture reference without loading service data and return to the overview', async () => {
    mocks.claims.mockResolvedValue({ appRole: 'operator' });
    render(<App />);
    expect(await screen.findByText('Operator')).toBeVisible();
    const navigationToggle = screen.getByRole('button', { name: 'Toggle navigation' });
    expect(navigationToggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(navigationToggle);
    expect(navigationToggle).toHaveAttribute('aria-expanded', 'true');
    const architecture = screen.getByRole('button', { name: 'Architecture' });
    fireEvent.click(architecture);
    expect(navigationToggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('main')).toHaveFocus();
    expect(architecture).toHaveAttribute('aria-current', 'page');
    const diagram = screen.getByRole('img', { name: /Contoso Operations architecture flow/ });
    expect(diagram).toBeVisible();
    const analyticsRoutes = diagram.querySelectorAll('[data-flow*="connector to"]');
    expect(analyticsRoutes).toHaveLength(4);
    for (const route of analyticsRoutes) {
      expect(route.getAttribute('marker-end')).toMatch(/^url\(#.+-request\)$/);
    }
    expect(diagram.querySelector('[data-flow="Caller-scoped Function reads authorized WorkOrders"]')).not.toBeNull();
    expect(diagram.querySelector('[data-flow="AI assistant to Fabric IQ connector"]')).not.toBeNull();
    expect(diagram.querySelector('[data-flow="Fabric IQ connector queries selected Power BI model"]')).not.toBeNull();
    expect(diagram.querySelector('[data-flow="Function sends question and authorized snapshot to Azure OpenAI"]')?.getAttribute('marker-end')).toMatch(/^url\(#.+-external\)$/);
    expect(screen.getByRole('region', { name: /scroll horizontally/ })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('heading', { name: 'Rayfin services on Microsoft Fabric' })).toBeVisible();
    for (const name of ['Operational records', 'Shared analytics', 'Private documents', 'Grounded AI assistant']) {
      expect(screen.getByRole('heading', { name })).toBeVisible();
    }
    expect(screen.getByText('Architecture reference · not live health')).toBeVisible();
    expect(screen.queryByText('Connected overview')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Administration' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Operating picture' }));
    expect(screen.getByText('Connected overview')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Rayfin services on Microsoft Fabric' })).toBeNull();
  });

  it('shows administration only after a validated admin claim resolves', async () => {
    mocks.claims.mockResolvedValue({ appRole: 'admin' });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Administration' }));
    expect(screen.getByText('Verified administrator context')).toBeVisible();
    expect(await screen.findByText('Administrator health reports')).toBeVisible();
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
