import React from 'react';
import {
  render,
  screen,
  fireEvent,
  act,
  waitFor,
} from '@testing-library/react';

import * as nr1 from 'nr1';
import BoardJsonModal from '../index';

const board = {
  id: 'b-1',
  title: 'Payments',
  description: '',
  createdBy: { name: 'Ada', email: 'ada@example.com' },
  createdAt: '2026-01-02T00:00:00.000Z',
  start: [{ accountId: 1, guid: 'w-1', name: 'Checkout' }],
};

const fileFor = (content, name = 'next.json') =>
  new File(
    [JSON.stringify({ type: 'nexus-board', version: 1, board: content })],
    name,
    { type: 'application/json' }
  );

const renderModal = (props = {}) =>
  render(
    <BoardJsonModal
      isOpen
      setIsOpen={jest.fn()}
      board={board}
      onReplace={jest.fn(async () => ({}))}
      {...props}
    />
  );

const drop = async (el, file) => {
  const dataTransfer = { types: ['Files'], files: [file], dropEffect: '' };
  await act(async () => {
    fireEvent.dragEnter(el, { dataTransfer });
    fireEvent.dragOver(el, { dataTransfer });
    fireEvent.drop(el, { dataTransfer });
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  nr1.useEntitiesByGuidsQuery.mockReturnValue({
    loading: false,
    data: { entities: [{ guid: 'w-1' }, { guid: 'w-2' }] },
  });
});

describe('BoardJsonModal', () => {
  it('shows the board JSON read-only, without identity or creator details', () => {
    renderModal();
    const source = screen.getByLabelText('Board JSON');
    expect(source).toHaveAttribute('aria-readonly', 'true');
    const parsed = JSON.parse(source.textContent);
    expect(parsed.type).toBe('nexus-board');
    expect(parsed.board.title).toBe('Payments');
    expect(source.textContent).not.toMatch(/ada@example\.com|"id": "b-1"/);
  });

  it('renders text identical to the downloaded file, so a manual copy matches', () => {
    renderModal({
      board: {
        ...board,
        kpis: {
          k1: {
            id: 'k1',
            label: 'Errors',
            accountId: 1,
            query: 'SELECT "quoted" FROM X',
            thresholds: { direction: 'above', warning: 1.5 },
          },
        },
        cardKpis: { 'w-1': ['k1'] },
        cardHeroKpis: {},
        hideUnacknowledged: false,
        statusHistoryHours: null,
      },
    });
    const text = screen.getByLabelText('Board JSON').textContent;
    expect(text).toBe(JSON.stringify(JSON.parse(text), null, 2));
  });

  it('highlights unsupported keys and lists them', () => {
    renderModal({
      board: { ...board, cardKpiLimits: { 'w-1': 2 }, start: [] },
    });
    const unknown = document.querySelector('.json-key-unknown');
    expect(unknown.textContent).toBe('"cardKpiLimits"');
    expect(unknown.getAttribute('title')).toMatch(/ignored/);
    // Map keys inside the unsupported value aren't separately classed.
    expect(
      document.querySelector('.json-unsupported .json-key-ignored').textContent
    ).toBe('"w-1"');
    expect(document.querySelector('.json-key-known').textContent).toBe(
      '"type"'
    );
    expect(screen.getByTestId('nr1-SectionMessage-title').textContent).toBe(
      '1 field on this board isn’t supported'
    );
    expect(
      screen.getByTestId('nr1-SectionMessage-description').textContent
    ).toMatch(/board\.cardKpiLimits/);
  });

  it('shows no unsupported-field warning for a fully supported board', () => {
    renderModal();
    expect(document.querySelector('.json-key-unknown')).toBeNull();
    expect(screen.queryByTestId('nr1-SectionMessage')).not.toBeInTheDocument();
  });

  it('Cmd+A inside the JSON selects just the JSON', () => {
    renderModal();
    fireEvent.keyDown(screen.getByLabelText('Board JSON'), {
      key: 'a',
      metaKey: true,
    });
    expect(window.getSelection().toString()).toBe(
      screen.getByLabelText('Board JSON').textContent
    );
  });

  it('downloads the JSON as a file', () => {
    const createObjectURL = jest.fn(() => 'blob:x');
    const revokeObjectURL = jest.fn();
    window.URL.createObjectURL = createObjectURL;
    window.URL.revokeObjectURL = revokeObjectURL;
    const click = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    renderModal();
    fireEvent.click(screen.getByText('Download'));
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('shows errors for a dropped invalid file and stays on the JSON view', async () => {
    renderModal();
    await drop(
      screen.getByLabelText('Board JSON'),
      new File(['{"hello":1}'], 'x.json')
    );
    await waitFor(() =>
      expect(screen.getByTestId('nr1-SectionMessage-title').textContent).toBe(
        'Couldn’t import x.json'
      )
    );
    expect(
      screen.getByTestId('nr1-SectionMessage-description').textContent
    ).toMatch(/doesn’t look like a Nexus board/);
    expect(screen.getByLabelText('Board JSON')).toBeInTheDocument();
  });

  it('confirms a dropped board with a summary of changes, then replaces it', async () => {
    const onReplace = jest.fn(async () => ({}));
    const setIsOpen = jest.fn();
    renderModal({ onReplace, setIsOpen });
    await drop(
      screen.getByLabelText('Board JSON'),
      fileFor({
        title: 'Payments v2',
        start: [...board.start, { accountId: 1, guid: 'w-2', name: 'Refunds' }],
      })
    );

    await waitFor(() =>
      expect(screen.getByText('Replace this board?')).toBeInTheDocument()
    );
    expect(screen.getByText('next.json')).toBeInTheDocument();
    expect(
      screen.getByText('Title: “Payments” → “Payments v2”')
    ).toBeInTheDocument();
    expect(screen.getByText('Workloads: 1 → 2')).toBeInTheDocument();
    expect(screen.queryByText(/couldn’t be found/)).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText('Replace board'));
    });
    expect(onReplace).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Payments v2' })
    );
    expect(onReplace.mock.calls[0][0]).not.toHaveProperty('id');
    expect(setIsOpen).toHaveBeenCalledWith(false);
  });

  it('cancelling the confirm returns to the JSON view without replacing', async () => {
    const onReplace = jest.fn();
    renderModal({ onReplace });
    await act(async () => {
      fireEvent.change(screen.getByTestId('board-file-input'), {
        target: { files: [fileFor({ title: 'Other', start: [] })] },
      });
    });
    await waitFor(() => screen.getByText('Replace this board?'));
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.getByLabelText('Board JSON')).toBeInTheDocument();
    expect(onReplace).not.toHaveBeenCalled();
  });

  it('keeps the confirm open and shows the error when replacing fails', async () => {
    const onReplace = jest.fn(async () => ({ error: { message: 'boom' } }));
    const setIsOpen = jest.fn();
    renderModal({ onReplace, setIsOpen });
    await drop(
      screen.getByLabelText('Board JSON'),
      fileFor({ title: 'Other', start: [] })
    );
    await waitFor(() => screen.getByText('Replace this board?'));
    await act(async () => {
      fireEvent.click(screen.getByText('Replace board'));
    });
    expect(
      screen.getByText('Couldn’t replace board', {
        selector: '[data-testid="nr1-SectionMessage-title"]',
      })
    ).toBeInTheDocument();
    expect(screen.getByText('boom')).toBeInTheDocument();
    expect(setIsOpen).not.toHaveBeenCalled();
  });

  it('disables Replace when the file matches the board', async () => {
    renderModal();
    await drop(
      screen.getByLabelText('Board JSON'),
      fileFor({ title: 'Payments', description: '', start: board.start })
    );
    await waitFor(() =>
      expect(screen.getByText(/nothing would change/)).toBeInTheDocument()
    );
    expect(screen.getByText('Replace board')).toBeDisabled();
  });
});
