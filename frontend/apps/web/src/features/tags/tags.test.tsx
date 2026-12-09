import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { callsTo, fakeApi, json, problem, testSession } from '../../test/fake-api';
import { renderApp } from '../../test/render-app';
import type { TagWithCount } from '../leads/api';

function fakeTagsApi(initial: TagWithCount[] = [], role: 'owner' | 'admin' | 'member' = 'owner') {
  let tags = [...initial];
  let next = 1;
  const taken = (name: string, except?: string) =>
    tags.some((tag) => tag.id !== except && tag.name.toLowerCase() === name.toLowerCase());
  return fakeApi({
    session: { ...testSession, role },
    routes: {
      'GET /api/v1/tags': () => json(tags),
      'POST /api/v1/tags': (body) => {
        const { name } = body as { name: string };
        if (taken(name)) return problem(409, 'tag.exists');
        const created = { id: `t-${next++}`, name, leads: 0 };
        tags.push(created);
        return json(created, 201);
      },
      'PUT /api/v1/tags/t-vip': (body) => {
        const { name } = body as { name: string };
        if (taken(name, 't-vip')) return problem(409, 'tag.exists');
        tags = tags.map((tag) => (tag.id === 't-vip' ? { ...tag, name } : tag));
        return json(tags.find((tag) => tag.id === 't-vip'));
      },
      'DELETE /api/v1/tags/t-vip': () => {
        tags = tags.filter((tag) => tag.id !== 't-vip');
        return new Response(null, { status: 204 });
      },
    },
  });
}

const vip: TagWithCount = { id: 't-vip', name: 'VIP', leads: 3 };
const wholesale: TagWithCount = { id: 't-wholesale', name: 'Wholesale', leads: 0 };

describe('Settings → Tags', () => {
  it('is in the workspace settings menu', async () => {
    fakeTagsApi([vip]);
    await renderApp('/settings/tags');

    expect(await screen.findByRole('link', { name: 'Tags' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Tags' });
    expect(within(list).getByText('VIP')).toBeInTheDocument();
    expect(within(list).getByText('3 leads')).toBeInTheDocument();
  });

  it('creates a tag and explains a name that exists', async () => {
    const fetchMock = fakeTagsApi([vip]);
    await renderApp('/settings/tags');

    await userEvent.click(await screen.findByRole('button', { name: 'New tag' }));
    let dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Tag name' }), 'vip');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create tag' }));
    expect(await within(dialog).findByText('A tag with this name already exists.')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'New tag' }));
    dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Tag name' }), 'Wholesale');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create tag' }));

    const list = await screen.findByRole('list', { name: 'Tags' });
    expect(await within(list).findByText('Wholesale')).toBeInTheDocument();
    expect(
      callsTo(fetchMock, '/api/v1/tags')
        .filter((c) => c.body)
        .at(-1)?.body,
    ).toEqual({
      name: 'Wholesale',
    });
  });

  it('renames a tag', async () => {
    const fetchMock = fakeTagsApi([vip, wholesale]);
    await renderApp('/settings/tags');

    const list = await screen.findByRole('list', { name: 'Tags' });
    await userEvent.click(within(list).getByRole('button', { name: 'Rename VIP' }));
    const input = within(list).getByRole('textbox', { name: 'Tag name' });
    await userEvent.clear(input);
    await userEvent.type(input, 'Wholesale');
    await userEvent.click(within(list).getByRole('button', { name: 'Save' }));
    expect(await within(list).findByText('A tag with this name already exists.')).toBeInTheDocument();

    await userEvent.clear(input);
    await userEvent.type(input, 'Top customer');
    await userEvent.click(within(list).getByRole('button', { name: 'Save' }));
    expect(await within(list).findByText('Top customer')).toBeInTheDocument();
    expect(callsTo(fetchMock, '/api/v1/tags/t-vip').at(-1)?.body).toEqual({ name: 'Top customer' });
  });

  it('deletes a tag after saying how many leads lose it', async () => {
    fakeTagsApi([vip]);
    await renderApp('/settings/tags');

    const list = await screen.findByRole('list', { name: 'Tags' });
    await userEvent.click(within(list).getByRole('button', { name: 'Delete VIP' }));
    expect(within(list).getByText('Delete this tag? It is removed from 3 leads.')).toBeInTheDocument();
    await userEvent.click(within(list).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No tags yet')).toBeInTheDocument();
  });

  it('lets members create tags but not rename or delete them', async () => {
    fakeTagsApi([vip], 'member');
    await renderApp('/settings/tags');

    const list = await screen.findByRole('list', { name: 'Tags' });
    expect(screen.getByRole('button', { name: 'New tag' })).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: 'Rename VIP' })).not.toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: 'Delete VIP' })).not.toBeInTheDocument();
  });
});
