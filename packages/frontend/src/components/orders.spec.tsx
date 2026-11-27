import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ inventory: vi.fn(), orders: vi.fn(), create: vi.fn() }));
vi.mock('@/hooks/auth.context', () => ({
  useAuth: () => ({ session: { user: { id: 'test-owner' } } }),
}));
vi.mock('@/lib/rayfin-client', () => ({
  getRayfinClient: async () => ({
    connectors: {
      inventory: { Inventory: { select: () => ({ first: () => ({ execute: mocks.inventory }) }) } },
    },
    data: {
      WorkOrder: {
        select: () => ({ orderBy: () => ({ first: () => ({ executePaginated: mocks.orders }) }) }),
        create: mocks.create,
      },
    },
  }),
}));

import { Orders } from './orders';

function suggestedValues(input: HTMLElement) {
  const list = document.getElementById(input.getAttribute('list')!);
  return [...list!.querySelectorAll('option')].map(option => option.value);
}

function submitProduct(product: string) {
  fireEvent.change(screen.getByLabelText('Customer', { exact: true }), { target: { value: 'Contoso customer' } });
  fireEvent.change(screen.getByLabelText('Product', { exact: true }), { target: { value: product } });
  fireEvent.change(screen.getByLabelText('Amount (USD)', { exact: true }), { target: { value: '125' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create order' }));
}

describe('order product suggestions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.orders.mockResolvedValue({ items: [], hasNextPage: false });
    mocks.create.mockResolvedValue({});
    mocks.inventory.mockResolvedValue([
      { product: 'Gateway' }, { product: 'Field sensor' }, { product: 'Gateway' }, { product: '  ' },
    ]);
  });

  it('offers unique inventory products and saves a suggested product', async () => {
    render(<Orders admin={false} />);
    await screen.findByText(/Suggestions come from Inventory watch/);
    const input = screen.getByRole('combobox', { name: 'Product' });
    expect(suggestedValues(input)).toEqual(['Field sensor', 'Gateway']);
    submitProduct('Field sensor');
    await screen.findByText('Order saved to the operational SQL database.');
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ product: 'Field sensor', owner_id: 'test-owner' }));
    expect(input).toHaveValue('');
  });

  it('allows custom products while suggestions are still loading', async () => {
    mocks.inventory.mockReturnValue(new Promise(() => {}));
    render(<Orders admin={false} />);
    expect(screen.getByText('Loading product suggestions. You can also type a product name.')).toBeVisible();
    submitProduct('Custom control panel');
    await screen.findByText('Order saved to the operational SQL database.');
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ product: 'Custom control panel' }));
  });

  it('explains empty suggestions without preventing manual input', async () => {
    mocks.inventory.mockResolvedValue([]);
    render(<Orders admin={false} />);
    await screen.findByText('No product suggestions are available. Enter a product name.');
    expect(suggestedValues(screen.getByLabelText('Product', { exact: true }))).toEqual([]);
    expect(screen.getByRole('button', { name: 'Create order' })).toBeEnabled();
  });

  it('surfaces inventory failure and retries without losing the typed product', async () => {
    mocks.inventory.mockRejectedValueOnce(new Error('Inventory access denied.'));
    render(<Orders admin={false} />);
    await screen.findByText(/Product suggestions unavailable: Inventory access denied/);
    const input = screen.getByLabelText('Product', { exact: true });
    fireEvent.change(input, { target: { value: 'Custom gateway' } });
    fireEvent.click(screen.getByRole('button', { name: 'Retry suggestions' }));
    await screen.findByText(/Suggestions come from Inventory watch/);
    await waitFor(() => expect(mocks.inventory).toHaveBeenCalledTimes(2));
    expect(input).toHaveValue('Custom gateway');
  });
});
