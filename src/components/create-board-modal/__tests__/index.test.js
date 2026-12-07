import React from 'react';
import {
  render,
  screen,
  fireEvent,
  act,
  waitFor,
} from '@testing-library/react';

import * as nr1 from 'nr1';
import CreateBoardModal from '../index';
import { AppContext } from '../../../contexts';

const renderModal = (props = {}) =>
  render(
    <CreateBoardModal
      isOpen
      accountId={42}
      onClose={jest.fn()}
      onCreated={jest.fn()}
      {...props}
    />
  );

const boardFile = (board, name = 'board.json') =>
  new File([JSON.stringify({ type: 'nexus-board', version: 1, board })], name, {
    type: 'application/json',
  });

const importedBoard = {
  id: 'someone-elses-id',
  createdBy: { name: 'Mallory', email: 'm@example.com' },
  title: 'Imported',
  description: 'From a file',
  start: [{ accountId: 7, guid: 'w-1', name: 'Checkout' }],
  kpis: {
    k1: { id: 'k1', label: 'Errors', accountId: 99, query: 'SELECT 1' },
  },
  cardKpis: { 'w-1': ['k1'] },
};

const pickFile = async (file) => {
  await act(async () => {
    fireEvent.change(screen.getByTestId('board-file-input'), {
      target: { files: [file] },
    });
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  nr1.useEntitiesByGuidsQuery.mockReturnValue({
    loading: false,
    data: { entities: [] },
  });
});

describe('CreateBoardModal', () => {
  it('disables the create button until a title is entered', () => {
    renderModal();
    const createBtn = screen.getByText('Create board');
    expect(createBtn).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'My board' },
    });
    expect(createBtn).not.toBeDisabled();
  });

  it('writes a uuid board document and reports the new id on save', async () => {
    const onCreated = jest.fn();
    renderModal({ onCreated });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: '  My board  ' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Covers everything' },
    });
    await act(async () => {
      fireEvent.click(screen.getByText('Create board'));
    });

    expect(nr1.__docWriteFn).toHaveBeenCalledTimes(1);
    const call = nr1.__docWriteFn.mock.calls[0][0];
    expect(call.accountId).toBe(42);
    expect(call.collection).toBe('nexus');
    expect(call.documentId).toBe(call.document.id); // documentId === the uuid stored in the doc
    expect(call.document.title).toBe('My board'); // trimmed
    expect(call.document.description).toBe('Covers everything');
    expect(call.document.createdBy).toEqual({
      id: 'u-1',
      name: 'Test User',
      email: 'test@example.com',
    });
    expect(call.document.start).toEqual([]);
    expect(onCreated).toHaveBeenCalledWith(call.document.id);
  });

  it('surfaces a save error and does not report creation', async () => {
    nr1.__docWriteFn.mockResolvedValueOnce({ error: { message: 'nope' } });
    const onCreated = jest.fn();
    renderModal({ onCreated });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'My board' },
    });
    await act(async () => {
      fireEvent.click(screen.getByText('Create board'));
    });
    expect(screen.getByTestId('nr1-SectionMessage-title').textContent).toBe(
      'Couldn’t create board'
    );
    expect(
      screen.getByTestId('nr1-SectionMessage-description').textContent
    ).toBe('nope');
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('prefills from an uploaded board file and creates it with a fresh id and the current user', async () => {
    const onCreated = jest.fn();
    renderModal({ onCreated });
    await pickFile(boardFile(importedBoard));

    await waitFor(() =>
      expect(screen.getByLabelText('Title').value).toBe('Imported')
    );
    expect(screen.getByLabelText('Description').value).toBe('From a file');
    expect(screen.getByText('1 workload · 1 KPI')).toBeInTheDocument();
    // No entity came back for the workload's guid → cross-account warning.
    expect(
      screen.getByText('1 workload couldn’t be found')
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Checkout\. It may have been deleted/)
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText('Create board'));
    });
    const call = nr1.__docWriteFn.mock.calls[0][0];
    expect(call.document.id).not.toBe('someone-elses-id');
    expect(call.documentId).toBe(call.document.id);
    expect(call.document.createdBy).toEqual({
      id: 'u-1',
      name: 'Test User',
      email: 'test@example.com',
    });
    expect(call.document.start).toEqual(importedBoard.start);
    expect(call.document.cardKpis).toEqual({ 'w-1': ['k1'] });
    expect(onCreated).toHaveBeenCalledWith(call.document.id);
  });

  it('shows validation errors for an invalid file and imports nothing', async () => {
    renderModal();
    await pickFile(new File(['not json'], 'bad.json'));
    await waitFor(() =>
      expect(screen.getByText('Couldn’t import bad.json')).toBeInTheDocument()
    );
    expect(screen.getByText(/isn’t valid JSON/)).toBeInTheDocument();
    expect(screen.getByLabelText('Title').value).toBe('');
  });

  it('warns about KPI accounts the user cannot access', async () => {
    render(
      <AppContext.Provider value={{ accounts: [{ id: 7, name: 'Seven' }] }}>
        <CreateBoardModal isOpen accountId={42} />
      </AppContext.Provider>
    );
    await pickFile(boardFile(importedBoard));
    await waitFor(() =>
      expect(
        screen.getByText('They query an account you don’t have access to: 99.')
      ).toBeInTheDocument()
    );
  });

  it('duplicates a template board as "Copy of …"', async () => {
    const onCreated = jest.fn();
    renderModal({
      onCreated,
      template: { title: 'Payments', description: 'Desc', start: [] },
    });
    expect(
      screen.getByText('Duplicate board', { selector: 'h2' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Title').value).toBe('Copy of Payments');
    expect(screen.queryByTestId('board-file-input')).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(
        screen.getByText('Duplicate board', { selector: 'button' })
      );
    });
    const call = nr1.__docWriteFn.mock.calls[0][0];
    expect(call.document.title).toBe('Copy of Payments');
    expect(call.document.description).toBe('Desc');
    expect(onCreated).toHaveBeenCalledWith(call.document.id);
  });
});
