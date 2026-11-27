import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Architecture } from './architecture';

describe('architecture explorer', () => {
  it('spotlights one service route and explains its authorization without hiding other routes', () => {
    render(<Architecture />);
    const diagram = screen.getByRole('img', { name: /Contoso Operations architecture flow/ });
    const paths = screen.getByRole('group', { name: 'Architecture service paths' });
    const documents = within(paths).getByRole('button', { name: 'Private documents' });
    const all = within(paths).getByRole('button', { name: 'All service paths' });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(documents);
    expect(documents).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(diagram.querySelector('[data-route="03"]')).toHaveAttribute('data-active', 'true');
    expect(diagram.querySelector('[data-route="02"]')).toHaveAttribute('data-active', 'false');
    const details = screen.getByRole('region', { name: 'Selected architecture path' });
    expect(documents).toHaveAttribute('aria-controls', details.id);
    expect(within(details).getByText(/Files remain owner-only, including for administrators/)).toBeVisible();
    expect(diagram.querySelector('[data-flow="GraphQL connector to Warehouse"]')).not.toBeNull();
    fireEvent.click(all);
    expect(diagram.querySelectorAll('[data-route][data-active="true"]')).toHaveLength(4);
    expect(within(details).getByText(/Colored markers illustrate outgoing requests, not live traffic/)).toBeVisible();
  });

  it('keeps the chosen path when animation is paused or resumed', () => {
    render(<Architecture />);
    const paths = screen.getByRole('group', { name: 'Architecture service paths' });
    const assistant = within(paths).getByRole('button', { name: 'Grounded AI assistant' });
    fireEvent.click(assistant);
    const diagram = screen.getByRole('img', { name: /Contoso Operations architecture flow/ });
    fireEvent.click(screen.getByRole('button', { name: 'Pause animation' }));
    expect(diagram.closest('figure')).toHaveAttribute('data-paused', 'true');
    expect(screen.getByRole('button', { name: 'Resume animation' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Resume animation' }));
    expect(diagram.closest('figure')).toHaveAttribute('data-paused', 'false');
    expect(assistant).toHaveAttribute('aria-pressed', 'true');
    const details = screen.getByRole('region', { name: 'Selected architecture path' });
    expect(within(details).getByText(/Fabric IQ receives no WorkOrder snapshot or private documents/)).toBeVisible();
  });
});
