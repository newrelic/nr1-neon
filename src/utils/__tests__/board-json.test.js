import {
  BOARD_JSON_TYPE,
  BOARD_JSON_VERSION,
  MAX_BOARD_DOC_BYTES,
  boardFileName,
  buildBoardDoc,
  describeBoardChanges,
  findUnsupportedKeys,
  parseBoardFile,
  parseBoardJson,
  serializeBoard,
} from '../board-json';

const boardDoc = {
  id: 'b-1',
  title: 'Payments',
  description: 'Payment health',
  createdBy: { id: 'u-1', name: 'Ada', email: 'ada@example.com' },
  createdAt: '2026-01-02T00:00:00.000Z',
  start: [{ accountId: 1, guid: 'w-1', name: 'Checkout' }],
  hideUnacknowledged: true,
  showStatusHistory: true,
  statusHistoryHours: 24,
  kpis: {
    k1: {
      id: 'k1',
      label: 'Error rate',
      accountId: 1,
      query: 'SELECT percentage(count(*), WHERE error) FROM Transaction',
      unit: '%',
      thresholds: { direction: 'above', warning: 1, critical: 5 },
    },
  },
  cardKpis: { 'w-1': ['k1'] },
  cardHeroKpis: { 'w-1': ['k1'] },
  cardPinnedKpis: { 'w-1': ['k1'] },
  cardDescriptions: { 'w-1': 'Front door' },
};

const envelope = (board, extra = {}) =>
  JSON.stringify({
    type: BOARD_JSON_TYPE,
    version: BOARD_JSON_VERSION,
    board,
    ...extra,
  });

describe('serializeBoard', () => {
  it('wraps the board in a typed envelope without identity or creator details', () => {
    const out = JSON.parse(serializeBoard(boardDoc));
    expect(out.type).toBe(BOARD_JSON_TYPE);
    expect(out.version).toBe(BOARD_JSON_VERSION);
    expect(out.board.id).toBeUndefined();
    expect(out.board.createdBy).toBeUndefined();
    expect(out.board.createdAt).toBeUndefined();
    expect(serializeBoard(boardDoc)).not.toMatch(/ada@example\.com/);
    expect(out.board.title).toBe('Payments');
  });

  it('round-trips through parseBoardJson unchanged', () => {
    const { board, errors } = parseBoardJson(serializeBoard(boardDoc));
    expect(errors).toEqual([]);
    const {
      id, // eslint-disable-line no-unused-vars
      createdBy, // eslint-disable-line no-unused-vars
      createdAt, // eslint-disable-line no-unused-vars
      ...content
    } = boardDoc;
    expect(board).toEqual(content);
  });
});

describe('parseBoardJson', () => {
  it('rejects invalid JSON', () => {
    const { board, errors } = parseBoardJson('{ nope');
    expect(board).toBeNull();
    expect(errors[0]).toMatch(/isn’t valid JSON/);
  });

  it('rejects JSON that is not a board', () => {
    expect(parseBoardJson('{"hello": "world"}').errors[0]).toMatch(
      /doesn’t look like a Nexus board/
    );
    expect(parseBoardJson('[1, 2]').errors[0]).toMatch(
      /doesn’t look like a Nexus board/
    );
  });

  it('rejects files from a newer format version', () => {
    const { errors } = parseBoardJson(
      envelope(boardDoc, { version: BOARD_JSON_VERSION + 1 })
    );
    expect(errors[0]).toMatch(/newer version/);
  });

  it('accepts a bare board document', () => {
    const { board, summary } = parseBoardJson(JSON.stringify(boardDoc));
    expect(board.title).toBe('Payments');
    expect(summary).toEqual({
      workloadCount: 1,
      kpiCount: 1,
      kpiAccountIds: [1],
    });
  });

  it('never carries over id, createdBy, createdAt or unknown fields', () => {
    const { board } = parseBoardJson(
      envelope({ ...boardDoc, somethingElse: { evil: true } })
    );
    expect(board).not.toHaveProperty('id');
    expect(board).not.toHaveProperty('createdBy');
    expect(board).not.toHaveProperty('createdAt');
    expect(board).not.toHaveProperty('somethingElse');
  });

  it('drops prototype-polluting keys', () => {
    const text = envelope(boardDoc).replace(
      '"cardKpis":{',
      '"cardKpis":{"__proto__":["k1"],'
    );
    const { board, errors } = parseBoardJson(text);
    expect(errors).toEqual([]);
    expect(Object.keys(board.cardKpis)).toEqual(['w-1']);
    expect({}.polluted).toBeUndefined();
    expect(Object.getPrototypeOf(board.cardKpis)).toBe(Object.prototype);
  });

  it('reports type errors per field', () => {
    const { board, errors } = parseBoardJson(
      envelope({
        ...boardDoc,
        title: 42,
        start: [{ guid: 'w-1', accountId: '1' }],
        kpis: { k1: { ...boardDoc.kpis.k1, query: '' } },
      })
    );
    expect(board).toBeNull();
    expect(errors).toEqual(
      expect.arrayContaining([
        'title must be a string.',
        'Workload 1 needs a numeric accountId.',
        'KPI "Error rate" needs a query.',
      ])
    );
  });

  it('rejects invalid thresholds', () => {
    const { errors } = parseBoardJson(
      envelope({
        ...boardDoc,
        kpis: {
          k1: { ...boardDoc.kpis.k1, thresholds: { direction: 'sideways' } },
        },
      })
    );
    expect(errors[0]).toMatch(/thresholds.direction/);
  });

  it('drops dangling KPI references and unreferenced KPI definitions', () => {
    const { board } = parseBoardJson(
      envelope({
        ...boardDoc,
        kpis: {
          ...boardDoc.kpis,
          orphan: { ...boardDoc.kpis.k1, id: 'orphan' },
        },
        cardKpis: { 'w-1': ['k1', 'missing'] },
        cardHeroKpis: { 'w-1': ['k1', 'missing'] },
        cardPinnedKpis: { 'w-2': ['k1'] },
      })
    );
    expect(board.cardKpis).toEqual({ 'w-1': ['k1'] });
    expect(Object.keys(board.kpis)).toEqual(['k1']);
    expect(board.cardHeroKpis).toEqual({ 'w-1': ['k1'] });
    expect(board.cardPinnedKpis).toEqual({});
  });

  it('reads a legacy single hero id and caps heroes at the max', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const kpis = Object.fromEntries(
      ids.map((id) => [id, { ...boardDoc.kpis.k1, id }])
    );
    const legacy = parseBoardJson(
      envelope({
        ...boardDoc,
        kpis,
        cardKpis: { 'w-1': ids },
        cardHeroKpis: { 'w-1': 'b' },
      })
    );
    expect(legacy.board.cardHeroKpis).toEqual({ 'w-1': ['b'] });
    const many = parseBoardJson(
      envelope({
        ...boardDoc,
        kpis,
        cardKpis: { 'w-1': ids },
        cardHeroKpis: { 'w-1': ids },
      })
    );
    expect(many.board.cardHeroKpis['w-1']).toEqual(['a', 'b', 'c']);
  });

  it('de-duplicates workloads by guid', () => {
    const { board } = parseBoardJson(
      envelope({
        ...boardDoc,
        start: [boardDoc.start[0], { ...boardDoc.start[0], name: 'Dupe' }],
      })
    );
    expect(board.start).toEqual(boardDoc.start);
  });

  it('rejects boards too large for NerdStorage', () => {
    const { errors } = parseBoardJson(
      envelope({ ...boardDoc, description: '' }).replace(
        '"cardDescriptions":{',
        `"cardDescriptions":{${Array.from(
          { length: 600 },
          (_, i) => `"g${i}":"${'x'.repeat(130)}"`
        ).join(',')},`
      )
    );
    expect(errors[0]).toMatch(
      new RegExp(`allows ${MAX_BOARD_DOC_BYTES / 1024} KB`)
    );
  });
});

describe('findUnsupportedKeys', () => {
  it('finds nothing in an export of a supported board', () => {
    expect(findUnsupportedKeys(JSON.parse(serializeBoard(boardDoc)))).toEqual(
      []
    );
  });

  it('finds unsupported keys at any depth, but not map keys', () => {
    const file = JSON.parse(
      serializeBoard({
        ...boardDoc,
        cardKpiLimits: { 'w-1': 2 },
        start: [{ ...boardDoc.start[0], color: 'red' }],
        kpis: { k1: { ...boardDoc.kpis.k1, format: 'compact' } },
      })
    );
    expect(findUnsupportedKeys(file)).toEqual([
      'board.start[0].color',
      'board.kpis.k1.format',
      'board.cardKpiLimits',
    ]);
  });
});

describe('parseBoardJson auto-refresh', () => {
  it('keeps a supported interval, including Off', () => {
    expect(
      parseBoardJson(envelope({ ...boardDoc, autoRefreshMinutes: 0 })).board
        .autoRefreshMinutes
    ).toBe(0);
    expect(
      parseBoardJson(envelope({ ...boardDoc, autoRefreshMinutes: 15 })).board
        .autoRefreshMinutes
    ).toBe(15);
  });

  it('falls back to the default for an unsupported interval', () => {
    expect(
      parseBoardJson(envelope({ ...boardDoc, autoRefreshMinutes: 1 })).board
        .autoRefreshMinutes
    ).toBe(5);
  });

  it('treats a missing interval as the default when describing changes', () => {
    expect(
      describeBoardChanges(
        { title: 'A', start: [] },
        { title: 'A', start: [], autoRefreshMinutes: 5 }
      )
    ).toEqual([]);
    expect(
      describeBoardChanges(
        { title: 'A', start: [] },
        { title: 'A', start: [], autoRefreshMinutes: 0 }
      )
    ).toEqual(['Board settings change']);
  });
});

describe('parseBoardJson ignored keys', () => {
  it('reports unsupported keys it dropped', () => {
    const { board, ignored } = parseBoardJson(
      envelope({ ...boardDoc, cardKpiLimits: { 'w-1': 2 } })
    );
    expect(board).not.toHaveProperty('cardKpiLimits');
    expect(ignored).toEqual(['board.cardKpiLimits']);
  });

  it('does not flag identity fields on a bare board document', () => {
    const { ignored } = parseBoardJson(
      JSON.stringify({ ...boardDoc, extra: 1 })
    );
    expect(ignored).toEqual(['extra']);
  });
});

describe('parseBoardFile', () => {
  it('reads and parses a File', async () => {
    const file = new File([serializeBoard(boardDoc)], 'board.json', {
      type: 'application/json',
    });
    const { board } = await parseBoardFile(file);
    expect(board.title).toBe('Payments');
  });

  it('refuses oversized files before reading them', async () => {
    const file = new File(['{}'], 'big.json');
    Object.defineProperty(file, 'size', { value: 10 * 1024 * 1024 });
    const { board, errors } = await parseBoardFile(file);
    expect(board).toBeNull();
    expect(errors[0]).toMatch(/too large/);
  });
});

describe('buildBoardDoc', () => {
  it('applies caller-supplied identity over the content', () => {
    const doc = buildBoardDoc(
      { title: 'X', id: 'evil' },
      { id: 'b-9', createdBy: { name: 'Me' }, createdAt: 'then' }
    );
    expect(doc).toEqual({
      title: 'X',
      id: 'b-9',
      createdBy: { name: 'Me' },
      createdAt: 'then',
    });
  });
});

describe('describeBoardChanges', () => {
  it('lists title, workload and KPI changes', () => {
    const next = {
      ...boardDoc,
      title: 'Payments v2',
      start: [...boardDoc.start, { accountId: 1, guid: 'w-2', name: 'Pay' }],
      kpis: {},
      cardKpis: {},
    };
    expect(describeBoardChanges(boardDoc, next)).toEqual(
      expect.arrayContaining([
        'Title: “Payments” → “Payments v2”',
        'Workloads: 1 → 2',
        'KPIs: 1 → 0',
      ])
    );
  });

  it('warns that a replace drops the current board’s unsupported fields', () => {
    const { board: next } = parseBoardJson(serializeBoard(boardDoc));
    expect(
      describeBoardChanges({ ...boardDoc, cardKpiLimits: { 'w-1': 2 } }, next)
    ).toEqual(['Removes unsupported fields: cardKpiLimits']);
  });

  it('is empty when nothing changes, treating missing settings as defaults', () => {
    const current = { title: 'A', start: [] };
    const next = {
      title: 'A',
      start: [],
      hideUnacknowledged: false,
      showStatusHistory: false,
      kpis: {},
      cardKpis: {},
    };
    expect(describeBoardChanges(current, next)).toEqual([]);
  });
});

describe('boardFileName', () => {
  it('slugifies the title and dates the file', () => {
    expect(
      boardFileName('Payments / Platform!', new Date('2026-12-05T10:00:00Z'))
    ).toBe('nexus-board-payments-platform-2026-12-05.json');
    expect(boardFileName('', new Date('2026-12-05T10:00:00Z'))).toBe(
      'nexus-board-board-2026-12-05.json'
    );
  });
});
