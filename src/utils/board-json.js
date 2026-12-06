import { THRESHOLD_DIRECTIONS } from './kpi';
import { historyPeriod } from './status-history';
import { MAX_CARD_DESCRIPTION_LENGTH, MAX_HERO_KPIS } from '../constants';

// Board import/export. Exports are wrapped in a typed, versioned envelope so an
// import can tell a Nexus board from arbitrary JSON (and so the format can
// evolve). Imports are rebuilt field-by-field from an allowlist — nothing from
// the file is written verbatim — and identity fields (id, createdBy,
// createdAt) are never taken from the file; the caller supplies them.

export const BOARD_JSON_TYPE = 'nexus-board';
export const BOARD_JSON_VERSION = 1;

// NerdStorage caps a document at 64 KiB. Files are allowed to be larger since
// exports are pretty-printed; the rebuilt document is checked against the cap.
export const MAX_BOARD_DOC_BYTES = 64 * 1024;
export const MAX_BOARD_FILE_BYTES = 512 * 1024;

// Keys that must never be used as map keys built from imported data.
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const isPlainObject = (v) =>
  v !== null &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  Object.getPrototypeOf(v) === Object.prototype;
const isFiniteNumber = (n) => typeof n === 'number' && Number.isFinite(n);
const isSafeKey = (k) => typeof k === 'string' && k && !UNSAFE_KEYS.has(k);

const byteLength = (str) => new Blob([str]).size;

// Shape of a board file, mirroring what sanitizeBoard keeps. Used to flag
// unsupported keys (which an import ignores) and to highlight the JSON view.
//   leaf   — a value whose contents aren't inspected further
//   object — fixed, known field names
//   map    — arbitrary keys (workload guids, KPI ids), each a `value`
//   array  — items of shape `item`
const LEAF = { kind: 'leaf' };
const obj = (fields) => ({ kind: 'object', fields });
const map = (value) => ({ kind: 'map', value });
const arr = (item) => ({ kind: 'array', item });

export const BOARD_SCHEMA = obj({
  title: LEAF,
  description: LEAF,
  hideUnacknowledged: LEAF,
  showStatusHistory: LEAF,
  statusHistoryHours: LEAF,
  autoRefreshMinutes: LEAF,
  start: arr(obj({ accountId: LEAF, guid: LEAF, name: LEAF })),
  kpis: map(
    obj({
      id: LEAF,
      label: LEAF,
      accountId: LEAF,
      query: LEAF,
      unit: LEAF,
      thresholds: obj({ direction: LEAF, warning: LEAF, critical: LEAF }),
    })
  ),
  cardKpis: map(LEAF),
  cardHeroKpis: map(LEAF),
  cardPinnedKpis: map(LEAF),
  cardDescriptions: map(LEAF),
});

// Identity fields are expected on a board (so not flagged) even though an
// import never uses them — the caller supplies its own.
const BOARD_WITH_IDENTITY_SCHEMA = obj({
  ...BOARD_SCHEMA.fields,
  id: LEAF,
  createdBy: LEAF,
  createdAt: LEAF,
});

export const BOARD_FILE_SCHEMA = obj({
  type: LEAF,
  version: LEAF,
  exportedAt: LEAF,
  board: BOARD_WITH_IDENTITY_SCHEMA,
});

// How a key inside a value of `schema` is treated: 'known' (a supported field),
// 'dynamic' (a map key, e.g. a guid), 'unknown' (unsupported — dropped on
// import) or 'plain' (inside a leaf/unsupported value; not checked). Returns
// the child's schema alongside, null for anything below an unsupported key.
export const childSchema = (schema, key) => {
  if (schema?.kind === 'object') {
    return schema.fields[key]
      ? { keyType: 'known', schema: schema.fields[key] }
      : { keyType: 'unknown', schema: null };
  }
  if (schema?.kind === 'map')
    return { keyType: 'dynamic', schema: schema.value };
  return { keyType: 'plain', schema: schema?.kind === 'leaf' ? LEAF : null };
};

// Dotted paths of every unsupported key in `value` (e.g. "board.cardKpiLimits").
export const findUnsupportedKeys = (value, schema = BOARD_FILE_SCHEMA) => {
  const out = [];
  const walk = (v, s, path) => {
    if (!s || s.kind === 'leaf' || v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      v.forEach((item, i) =>
        walk(item, s.kind === 'array' ? s.item : null, `${path}[${i}]`)
      );
      return;
    }
    Object.entries(v).forEach(([k, child]) => {
      const next = childSchema(s, k);
      const childPath = path ? `${path}.${k}` : k;
      if (next.keyType === 'unknown') out.push(childPath);
      else walk(child, next.schema, childPath);
    });
  };
  walk(value, schema, '');
  return out;
};

// The board's content fields, without identity/metadata. This is what gets
// exported and what an import is rebuilt into.
export const boardContent = (doc = {}) => {
  const {
    id, // eslint-disable-line no-unused-vars
    createdBy, // eslint-disable-line no-unused-vars
    createdAt, // eslint-disable-line no-unused-vars
    ...content
  } = doc;
  return content;
};

// Serialize a board document for download/display. Identity and creator
// details (including the creator's email) are left out.
export const serializeBoard = (doc) =>
  JSON.stringify(
    {
      type: BOARD_JSON_TYPE,
      version: BOARD_JSON_VERSION,
      exportedAt: new Date().toISOString(),
      board: boardContent(doc),
    },
    null,
    2
  );

// "nexus-board-payments-platform-2026-12-05.json"
export const boardFileName = (title, now = new Date()) => {
  const slug = (title || 'board')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const date = now.toISOString().slice(0, 10);
  return `nexus-board-${slug || 'board'}-${date}.json`;
};

// Trigger a browser download of `text` as a JSON file.
export const downloadJson = (fileName, text) => {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'application/json' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

// Read a user-picked/dropped File as text, refusing anything over the cap
// before reading it into memory.
export const readBoardFile = (file) =>
  new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No file selected.'));
    if (file.size > MAX_BOARD_FILE_BYTES) {
      return reject(
        new Error(
          `That file is too large (${Math.ceil(
            file.size / 1024
          )} KB). Board files are at most ${MAX_BOARD_FILE_BYTES / 1024} KB.`
        )
      );
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Couldn’t read that file.'));
    reader.readAsText(file);
  });

// readBoardFile + parseBoardJson, folding read failures into `errors`.
export const parseBoardFile = async (file) => {
  try {
    return parseBoardJson(await readBoardFile(file));
  } catch (e) {
    return { board: null, summary: null, ignored: [], errors: [e.message] };
  }
};

const sanitizeThresholds = (raw, where, errors) => {
  if (raw === undefined || raw === null) return undefined;
  if (!isPlainObject(raw)) {
    errors.push(`${where}: thresholds must be an object.`);
    return undefined;
  }
  const directions = Object.values(THRESHOLD_DIRECTIONS);
  if (!directions.includes(raw.direction)) {
    errors.push(
      `${where}: thresholds.direction must be one of ${directions.join(', ')}.`
    );
    return undefined;
  }
  const out = { direction: raw.direction };
  ['warning', 'critical'].forEach((k) => {
    if (raw[k] === undefined) return;
    if (isFiniteNumber(raw[k])) out[k] = raw[k];
    else errors.push(`${where}: thresholds.${k} must be a number.`);
  });
  return out.warning === undefined && out.critical === undefined
    ? undefined
    : out;
};

// guid -> [kpiId] maps (hero/pinned), restricted to ids that are on the card.
const sanitizeIdLists = (raw, name, cardKpis, errors, cap) => {
  const out = {};
  if (raw === undefined) return out;
  if (!isPlainObject(raw)) {
    errors.push(`${name} must be an object.`);
    return out;
  }
  Object.entries(raw).forEach(([guid, ids]) => {
    if (!isSafeKey(guid) || !cardKpis[guid]) return;
    // Boards saved before multiple heroes store a single id.
    const list = new Set(Array.isArray(ids) ? ids : [ids]);
    const kept = cardKpis[guid].filter((id) => list.has(id));
    const capped = cap ? kept.slice(0, cap) : kept;
    if (capped.length) out[guid] = capped;
  });
  return out;
};

// Rebuild a board's content from untrusted input. Returns { board, errors };
// `board` is only meaningful when `errors` is empty.
export const sanitizeBoard = (raw) => {
  const errors = [];
  if (!isPlainObject(raw)) {
    return { board: null, errors: ['The board must be a JSON object.'] };
  }

  const str = (key, { max } = {}) => {
    const v = raw[key];
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') {
      errors.push(`${key} must be a string.`);
      return '';
    }
    return max ? v.trim().slice(0, max) : v.trim();
  };
  const bool = (key) => {
    const v = raw[key];
    if (v === undefined || v === null) return false;
    if (typeof v !== 'boolean') errors.push(`${key} must be true or false.`);
    return v === true;
  };

  const board = {
    title: str('title', { max: 200 }),
    description: str('description', { max: 2000 }),
    hideUnacknowledged: bool('hideUnacknowledged'),
    showStatusHistory: bool('showStatusHistory'),
  };

  if (raw.statusHistoryHours !== undefined) {
    board.statusHistoryHours = historyPeriod(raw.statusHistoryHours).hours;
  }
  if (raw.autoRefreshMinutes !== undefined) {
    if (isFiniteNumber(raw.autoRefreshMinutes) && raw.autoRefreshMinutes >= 0)
      board.autoRefreshMinutes = raw.autoRefreshMinutes;
    else errors.push('autoRefreshMinutes must be a number of minutes.');
  }

  // Workloads.
  const start = [];
  const seenGuids = new Set();
  if (raw.start !== undefined && !Array.isArray(raw.start)) {
    errors.push('start (the workload list) must be an array.');
  }
  (Array.isArray(raw.start) ? raw.start : []).forEach((w, i) => {
    const where = `Workload ${i + 1}`;
    if (!isPlainObject(w)) return errors.push(`${where} must be an object.`);
    if (!isSafeKey(w.guid)) return errors.push(`${where} is missing a guid.`);
    if (!Number.isInteger(w.accountId))
      return errors.push(`${where} needs a numeric accountId.`);
    if (seenGuids.has(w.guid)) return;
    seenGuids.add(w.guid);
    start.push({
      accountId: w.accountId,
      guid: w.guid,
      name: typeof w.name === 'string' ? w.name : '',
    });
  });
  board.start = start;

  // KPI definitions.
  const defs = {};
  if (raw.kpis !== undefined && !isPlainObject(raw.kpis)) {
    errors.push('kpis must be an object.');
  }
  Object.entries(isPlainObject(raw.kpis) ? raw.kpis : {}).forEach(([id, k]) => {
    const where = `KPI "${k?.label || id}"`;
    if (!isSafeKey(id)) return errors.push(`${where} has an invalid id.`);
    if (!isPlainObject(k)) return errors.push(`${where} must be an object.`);
    if (typeof k.label !== 'string' || !k.label.trim())
      return errors.push(`${where} needs a label.`);
    if (typeof k.query !== 'string' || !k.query.trim())
      return errors.push(`${where} needs a query.`);
    if (!Number.isInteger(k.accountId))
      return errors.push(`${where} needs a numeric accountId.`);
    if (k.unit !== undefined && typeof k.unit !== 'string')
      return errors.push(`${where}: unit must be a string.`);
    const thresholds = sanitizeThresholds(k.thresholds, where, errors);
    defs[id] = {
      id,
      label: k.label.trim(),
      accountId: k.accountId,
      query: k.query.trim(),
      ...(k.unit ? { unit: k.unit } : {}),
      ...(thresholds ? { thresholds } : {}),
    };
  });

  // Per-card KPI ordering; dangling ids are dropped, as the board does on read.
  const cardKpis = {};
  if (raw.cardKpis !== undefined && !isPlainObject(raw.cardKpis)) {
    errors.push('cardKpis must be an object.');
  }
  Object.entries(isPlainObject(raw.cardKpis) ? raw.cardKpis : {}).forEach(
    ([guid, ids]) => {
      if (!isSafeKey(guid)) return;
      if (!Array.isArray(ids))
        return errors.push(`cardKpis for ${guid} must be an array.`);
      const kept = [...new Set(ids)].filter((id) => defs[id]);
      if (kept.length) cardKpis[guid] = kept;
    }
  );

  // Only keep definitions some card references, as saving card settings does.
  const referenced = new Set(Object.values(cardKpis).flat());
  const kpis = {};
  Object.keys(defs).forEach((id) => {
    if (referenced.has(id)) kpis[id] = defs[id];
  });

  const cardDescriptions = {};
  if (
    raw.cardDescriptions !== undefined &&
    !isPlainObject(raw.cardDescriptions)
  )
    errors.push('cardDescriptions must be an object.');
  Object.entries(
    isPlainObject(raw.cardDescriptions) ? raw.cardDescriptions : {}
  ).forEach(([guid, text]) => {
    if (!isSafeKey(guid) || typeof text !== 'string' || !text.trim()) return;
    cardDescriptions[guid] = text.trim().slice(0, MAX_CARD_DESCRIPTION_LENGTH);
  });

  board.kpis = kpis;
  board.cardKpis = cardKpis;
  board.cardHeroKpis = sanitizeIdLists(
    raw.cardHeroKpis,
    'cardHeroKpis',
    cardKpis,
    errors,
    MAX_HERO_KPIS
  );
  board.cardPinnedKpis = sanitizeIdLists(
    raw.cardPinnedKpis,
    'cardPinnedKpis',
    cardKpis,
    errors
  );
  board.cardDescriptions = cardDescriptions;

  return { board, errors };
};

// Counts shown before an import is applied.
export const summarizeBoard = (board) => {
  const kpis = Object.values(board?.kpis || {});
  return {
    workloadCount: board?.start?.length || 0,
    kpiCount: kpis.length,
    kpiAccountIds: [...new Set(kpis.map((k) => k.accountId))].sort(
      (a, b) => a - b
    ),
  };
};

// Parse and validate board JSON text (an export envelope, or a bare board
// document). Returns { board, summary, ignored, errors }: `ignored` lists the
// paths of unsupported keys that were dropped; `board` is null on failure.
export const parseBoardJson = (text) => {
  const fail = (...errors) => ({
    board: null,
    summary: null,
    ignored: [],
    errors,
  });
  if (typeof text !== 'string' || !text.trim())
    return fail('The file is empty.');
  if (byteLength(text) > MAX_BOARD_FILE_BYTES)
    return fail(
      `That file is too large. Board files are at most ${
        MAX_BOARD_FILE_BYTES / 1024
      } KB.`
    );

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return fail(`That isn’t valid JSON (${e.message}).`);
  }

  let raw;
  let ignored;
  if (isPlainObject(parsed) && parsed.type === BOARD_JSON_TYPE) {
    ignored = findUnsupportedKeys(parsed);
    if (!isFiniteNumber(parsed.version) || parsed.version > BOARD_JSON_VERSION)
      return fail(
        'This board file was made by a newer version of Nexus. Update the app and try again.'
      );
    raw = parsed.board;
  } else if (isPlainObject(parsed) && Array.isArray(parsed.start)) {
    raw = parsed; // a bare board document
    ignored = findUnsupportedKeys(parsed, BOARD_WITH_IDENTITY_SCHEMA);
  } else {
    return fail('This doesn’t look like a Nexus board file.');
  }

  const { board, errors } = sanitizeBoard(raw);
  if (errors.length) return fail(...errors);
  if (byteLength(JSON.stringify(board)) > MAX_BOARD_DOC_BYTES)
    return fail(
      `This board is too large to save (NerdStorage allows ${
        MAX_BOARD_DOC_BYTES / 1024
      } KB per board).`
    );
  return { board, summary: summarizeBoard(board), ignored, errors: [] };
};

// Full board document from imported content plus caller-supplied identity.
export const buildBoardDoc = (content, { id, createdBy, createdAt }) => ({
  ...content,
  id,
  createdBy: createdBy ?? null,
  createdAt: createdAt ?? new Date().toISOString(),
});

// Human-readable list of what replacing `current` with `next` would change.
export const describeBoardChanges = (current = {}, next = {}) => {
  const changes = [];
  const before = summarizeBoard(current);
  const after = summarizeBoard(next);
  if ((current.title || '') !== (next.title || ''))
    changes.push(
      `Title: “${current.title || 'Untitled'}” → “${next.title || 'Untitled'}”`
    );
  if ((current.description || '') !== (next.description || ''))
    changes.push('Description changes');
  if (before.workloadCount !== after.workloadCount)
    changes.push(`Workloads: ${before.workloadCount} → ${after.workloadCount}`);
  else {
    const guids = (b) =>
      (b.start || [])
        .map((w) => w.guid)
        .sort()
        .join('|');
    if (guids(current) !== guids(next))
      changes.push(`Workloads: ${after.workloadCount} (different workloads)`);
  }
  if (before.kpiCount !== after.kpiCount)
    changes.push(`KPIs: ${before.kpiCount} → ${after.kpiCount}`);
  else if (
    JSON.stringify(current.kpis || {}) !== JSON.stringify(next.kpis || {})
  )
    changes.push(`KPIs: ${after.kpiCount} (definitions change)`);
  const settings = (b) => [
    !!b.hideUnacknowledged,
    !!b.showStatusHistory,
    historyPeriod(b.statusHistoryHours).hours,
    b.autoRefreshMinutes ?? null,
  ];
  if (settings(current).some((v, i) => v !== settings(next)[i]))
    changes.push('Board settings change');
  const layoutKeys = [
    'cardKpis',
    'cardHeroKpis',
    'cardPinnedKpis',
    'cardDescriptions',
  ];
  if (
    layoutKeys.some(
      (k) => JSON.stringify(current[k] || {}) !== JSON.stringify(next[k] || {})
    )
  )
    changes.push('Card KPIs, pins or descriptions change');
  // A replace writes only supported fields, so anything else on the current
  // board is lost.
  const dropped = findUnsupportedKeys(current, BOARD_WITH_IDENTITY_SCHEMA);
  if (dropped.length)
    changes.push(`Removes unsupported fields: ${dropped.join(', ')}`);
  return changes;
};
