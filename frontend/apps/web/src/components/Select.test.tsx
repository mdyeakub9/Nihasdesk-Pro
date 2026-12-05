import { Select, type SelectOption } from '@nihasdesk/ui';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { chooseOption } from '../test/select';

function Harness({
  options,
  initial = '',
  onChange = () => {},
  placeholder,
}: {
  options: SelectOption[];
  initial?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="status">Status</label>
      <Select
        id="status"
        value={value}
        placeholder={placeholder}
        options={options}
        onValueChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    </>
  );
}

const statuses: SelectOption[] = [
  {
    value: 'active',
    label: 'Active',
    description: 'Customers and the AI see it',
    dot: 'bg-success-foreground',
  },
  { value: 'draft', label: 'Draft', description: 'Only your team sees it', dot: 'bg-muted-foreground' },
];

// The shared Select (design canvas "Dropdowns"): a labelled combobox that opens a list of options.
describe('Select', () => {
  it('is a labelled combobox that shows the chosen option and picks another', async () => {
    const onChange = vi.fn();
    render(<Harness options={statuses} initial="active" onChange={onChange} />);

    const field = screen.getByRole('combobox', { name: 'Status' });
    expect(field).toHaveTextContent('Active');

    await userEvent.click(field);
    const active = await screen.findByRole('option', { name: 'Active' });
    expect(active).toHaveAttribute('aria-selected', 'true');
    // The line under the label is shown in the list.
    expect(screen.getByText('Only your team sees it')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('option', { name: 'Draft' }));
    expect(onChange).toHaveBeenCalledWith('draft');
    expect(field).toHaveTextContent('Draft');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows the placeholder until something is chosen', async () => {
    render(<Harness options={[{ value: 'z-1', label: 'Sardegna' }]} placeholder="Choose a zone" />);

    const field = screen.getByRole('combobox', { name: 'Status' });
    expect(field).toHaveTextContent('Choose a zone');
    await chooseOption(field, 'Sardegna');
    expect(field).toHaveTextContent('Sardegna');
  });

  it('offers an option whose value is empty, such as "Use the main photo"', async () => {
    const onChange = vi.fn();
    render(
      <Harness
        options={[
          { value: '', label: 'Use the main photo' },
          { value: 'p-2', label: 'Photo 2' },
        ]}
        initial="p-2"
        onChange={onChange}
      />,
    );

    const field = screen.getByRole('combobox', { name: 'Status' });
    await chooseOption(field, 'Use the main photo');
    expect(onChange).toHaveBeenCalledWith('');
    expect(field).toHaveTextContent('Use the main photo');
  });
});
