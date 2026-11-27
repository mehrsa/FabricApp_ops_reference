import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OperationsNetwork } from './operations-network';

describe('operations network', () => {
  it('lets users explore a stage without implying live operational data', () => {
    render(<OperationsNetwork />);
    const orders = screen.getByRole('button', { name: 'Order coordination' });
    const depots = screen.getByRole('button', { name: 'Regional depots' });
    expect(orders).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(depots);
    expect(orders).toHaveAttribute('aria-pressed', 'false');
    expect(depots).toHaveAttribute('aria-pressed', 'true');
    const details = screen.getByRole('region', { name: 'Selected operations stage' });
    expect(depots).toHaveAttribute('aria-controls', details.id);
    expect(within(details).getByRole('heading', { name: 'A regional view of fulfillment.' })).toBeVisible();
    expect(within(details).getByText(/changing an order does not update depot statistics/)).toBeVisible();
    expect(screen.getByText('Illustrative workflow · not live shipment tracking')).toBeVisible();
  });

  it('pauses and resumes animation without resetting the explored stage', () => {
    render(<OperationsNetwork />);
    fireEvent.click(screen.getByRole('button', { name: 'Customer delivery' }));
    const toggle = screen.getByRole('button', { name: 'Pause animation' });
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Resume animation' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('img', { name: /Contoso operations network/ }).closest('section')).toHaveAttribute('data-paused', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Resume animation' }));
    expect(screen.getByRole('button', { name: 'Pause animation' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Customer delivery' })).toHaveAttribute('aria-pressed', 'true');
  });
});
