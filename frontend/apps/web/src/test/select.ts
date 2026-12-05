import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Opens a Select (design system, Radix) and picks one of its options by name. */
export async function chooseOption(field: HTMLElement, option: string | RegExp) {
  await userEvent.click(field);
  await userEvent.click(await screen.findByRole('option', { name: option }));
}
