import { Button, EmptyState } from '@nihasdesk/ui';
import { render, screen } from '@testing-library/react';
import { Package } from 'lucide-react';
import { describe, expect, it } from 'vitest';

describe('EmptyState', () => {
  it('shows a heading, the line under it and the next step, with the art hidden from screen readers', () => {
    const { container } = render(
      <EmptyState icon={Package} title="No products yet" description="Add your products by hand.">
        <Button>Add product</Button>
      </EmptyState>,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'No products yet' })).toBeInTheDocument();
    expect(screen.getByText('Add your products by hand.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add product' })).toBeInTheDocument();
    for (const svg of container.querySelectorAll('svg')) {
      expect(svg.closest('[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('can sit inside a card as one row, with the title as plain text', () => {
    render(<EmptyState size="sm" as="p" icon={Package} title="No orders yet" />);

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.getByText('No orders yet').tagName).toBe('P');
  });
});
