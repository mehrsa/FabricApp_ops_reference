import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ sales: vi.fn(), metrics: vi.fn(), fulfillment: vi.fn(), inventory: vi.fn() }));
vi.mock('@/lib/rayfin-client', () => {
  const entity = (execute: () => Promise<unknown>) => ({
    select: () => ({ first: () => ({ execute }) }),
  });
  return {
    getRayfinClient: async () => ({
      connectors: {
        warehouse: { MonthlySales: entity(mocks.sales) },
        metrics: { executeQuery: mocks.metrics },
        lakehouse: { Fulfillment: entity(mocks.fulfillment) },
        inventory: { Inventory: entity(mocks.inventory) },
      },
    }),
  };
});

import { Overview } from './overview';

describe('warehouse revenue presentation', () => {
  beforeEach(() => {
    mocks.metrics.mockResolvedValue({ status: 'success', table: { rows: [] } });
    mocks.fulfillment.mockResolvedValue([]);
    mocks.inventory.mockResolvedValue([]);
  });

  it('totals only returned warehouse rows across regions and months', async () => {
    mocks.sales.mockResolvedValue([
      { id: '1', month: '2026-01', region: 'North', revenue: 1200, orders: 2 },
      { id: '2', month: '2026-01', region: 'South', revenue: 800, orders: 1 },
      { id: '3', month: '2026-02', region: 'North', revenue: 3000, orders: 3 },
    ]);
    render(<Overview />);
    expect(await screen.findByText('$5,000')).toBeVisible();
    expect(screen.getByText('Revenue across returned months')).toBeVisible();
    expect(screen.getByRole('img', { name: 'Monthly revenue from the Fabric warehouse' })).toBeVisible();
  });

  it('shows an honest empty state instead of an empty chart or a zero-revenue claim', async () => {
    mocks.sales.mockResolvedValue([]);
    render(<Overview />);
    expect(await screen.findByText('No warehouse rows returned.')).toBeVisible();
    expect(screen.queryByRole('img', { name: 'Monthly revenue from the Fabric warehouse' })).toBeNull();
    expect(screen.queryByText('Revenue across returned months')).toBeNull();
  });
});
