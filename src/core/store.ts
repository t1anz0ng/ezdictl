import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { TextKind, TranslationResult, VocabEntry } from './types';

interface EntryRow {
  id: number;
  query: string;
  source_lang: string;
  target_lang: string;
  kind: string;
  translation: string;
  phonetic: string | null;
  register: string | null;
  saved: number;
  tags: string;
  note: string;
  lookup_count: number;
  result_json: string;
  created_at: string;
  updated_at: string;
}

function rowToEntry(row: EntryRow): VocabEntry {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags);
    if (Array.isArray(parsed)) tags = parsed.filter((t): t is string => typeof t === 'string');
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    query: row.query,
    sourceLang: row.source_lang,
    targetLang: row.target_lang,
    kind: row.kind as TextKind,
    translation: row.translation,
    phonetic: row.phonetic ?? undefined,
    register: row.register ?? undefined,
    saved: row.saved === 1,
    tags,
    note: row.note,
    lookupCount: row.lookup_count,
    resultJson: row.result_json,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class VocabStore {
  private db: Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new Database(dbPath, { create: true });
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        query TEXT NOT NULL,
        query_key TEXT NOT NULL,
        source_lang TEXT NOT NULL,
        target_lang TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'word',
        translation TEXT NOT NULL,
        phonetic TEXT,
        register TEXT,
        saved INTEGER NOT NULL DEFAULT 0,
        tags TEXT NOT NULL DEFAULT '[]',
        note TEXT NOT NULL DEFAULT '',
        lookup_count INTEGER NOT NULL DEFAULT 1,
        result_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(query_key, target_lang)
      );
      CREATE INDEX IF NOT EXISTS idx_entries_saved_updated ON entries(saved, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_entries_updated ON entries(updated_at DESC);
    `);
  }

  close(): void {
    this.db.close();
  }

  record(
    result: TranslationResult,
    opts: { saved?: boolean; tags?: string[]; note?: string; maxHistory?: number } = {},
  ): VocabEntry {
    const now = new Date().toISOString();
    const queryKey = result.query.trim().toLowerCase();
    const existing = this.db
      .query<EntryRow, [string, string]>(
        'SELECT * FROM entries WHERE query_key = ? AND target_lang = ?',
      )
      .get(queryKey, result.targetLang);

    const resultJson = JSON.stringify(result);

    if (existing) {
      const saved = opts.saved !== undefined ? (opts.saved ? 1 : 0) : existing.saved;
      const existingTags: string[] = (() => {
        try {
          return JSON.parse(existing.tags) as string[];
        } catch {
          return [];
        }
      })();
      const mergedTags = opts.tags
        ? Array.from(new Set([...existingTags, ...opts.tags.map((t) => t.trim()).filter(Boolean)]))
        : existingTags;
      const note = opts.note !== undefined ? opts.note : existing.note;

      this.db
        .query(
          `UPDATE entries
           SET query = ?, source_lang = ?, kind = ?, translation = ?, phonetic = ?, register = ?,
               saved = ?, tags = ?, note = ?, lookup_count = lookup_count + 1,
               result_json = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          result.query.trim(),
          result.sourceLang,
          result.kind,
          result.translation,
          result.phonetic ?? null,
          result.register ?? null,
          saved,
          JSON.stringify(mergedTags),
          note,
          resultJson,
          now,
          existing.id,
        );

      return rowToEntry(
        this.db.query<EntryRow, [number]>('SELECT * FROM entries WHERE id = ?').get(existing.id)!,
      );
    }

    const saved = opts.saved ? 1 : 0;
    const tags = Array.from(new Set((opts.tags ?? []).map((t) => t.trim()).filter(Boolean)));
    const note = opts.note ?? '';

    const info = this.db
      .query(
        `INSERT INTO entries (
          query, query_key, source_lang, target_lang, kind, translation, phonetic, register,
          saved, tags, note, lookup_count, result_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      )
      .run(
        result.query.trim(),
        queryKey,
        result.sourceLang,
        result.targetLang,
        result.kind,
        result.translation,
        result.phonetic ?? null,
        result.register ?? null,
        saved,
        JSON.stringify(tags),
        note,
        resultJson,
        now,
        now,
      );

    if (opts.maxHistory && opts.maxHistory > 0) {
      this.pruneHistory(opts.maxHistory);
    }

    return rowToEntry(
      this.db.query<EntryRow, [number]>('SELECT * FROM entries WHERE id = ?').get(Number(info.lastInsertRowid))!,
    );
  }

  getCached(query: string, targetLang: string): { entry: VocabEntry; result: TranslationResult } | null {
    const queryKey = query.trim().toLowerCase();
    const row = this.db
      .query<EntryRow, [string, string]>(
        'SELECT * FROM entries WHERE query_key = ? AND target_lang = ?',
      )
      .get(queryKey, targetLang);
    if (!row) return null;
    try {
      const result = JSON.parse(row.result_json) as TranslationResult;
      // Treat legacy poisoned cache rows containing raw truncated JSON as cache misses
      if (typeof result.translation === 'string' && /^\s*\{\s*"translation"\s*:/.test(result.translation)) {
        return null;
      }
      return { entry: rowToEntry(row), result };
    } catch {
      return null;
    }
  }

  getLast(): VocabEntry | null {
    const row = this.db
      .query<EntryRow, []>('SELECT * FROM entries ORDER BY updated_at DESC, id DESC LIMIT 1')
      .get();
    return row ? rowToEntry(row) : null;
  }

  setSaved(idOrQuery: number | string, saved: boolean): VocabEntry | null {
    const entry = this.find(idOrQuery);
    if (!entry) return null;
    const now = new Date().toISOString();
    this.db
      .query('UPDATE entries SET saved = ?, updated_at = ? WHERE id = ?')
      .run(saved ? 1 : 0, now, entry.id);
    return this.getById(entry.id);
  }

  getById(id: number): VocabEntry | null {
    const row = this.db.query<EntryRow, [number]>('SELECT * FROM entries WHERE id = ?').get(id);
    return row ? rowToEntry(row) : null;
  }

  find(idOrQuery: number | string): VocabEntry | null {
    if (typeof idOrQuery === 'number' || /^\d+$/.test(String(idOrQuery).trim())) {
      const byId = this.getById(Number(idOrQuery));
      if (byId) return byId;
    }
    const key = String(idOrQuery).trim().toLowerCase();
    const row = this.db
      .query<EntryRow, [string]>(
        'SELECT * FROM entries WHERE query_key = ? ORDER BY updated_at DESC LIMIT 1',
      )
      .get(key);
    return row ? rowToEntry(row) : null;
  }

  list(opts: { savedOnly?: boolean; limit?: number; tag?: string } = {}): VocabEntry[] {
    const limit = opts.limit ?? 50;
    const rows = opts.savedOnly
      ? this.db
          .query<EntryRow, [number]>(
            'SELECT * FROM entries WHERE saved = 1 ORDER BY updated_at DESC, id DESC LIMIT ?',
          )
          .all(limit)
      : this.db
          .query<EntryRow, [number]>(
            'SELECT * FROM entries ORDER BY updated_at DESC, id DESC LIMIT ?',
          )
          .all(limit);

    const entries = rows.map(rowToEntry);
    if (opts.tag && opts.tag.trim()) {
      const wanted = opts.tag.trim().toLowerCase();
      return entries.filter((e) => e.tags.some((t) => t.toLowerCase() === wanted));
    }
    return entries;
  }

  search(keyword: string, opts: { savedOnly?: boolean; limit?: number } = {}): VocabEntry[] {
    const like = `%${keyword.trim().toLowerCase()}%`;
    const limit = opts.limit ?? 50;
    const rows = opts.savedOnly
      ? this.db
          .query<EntryRow, [string, string, string, string, number]>(
            `SELECT * FROM entries
             WHERE saved = 1 AND (LOWER(query) LIKE ? OR LOWER(translation) LIKE ? OR LOWER(tags) LIKE ? OR LOWER(note) LIKE ?)
             ORDER BY updated_at DESC, id DESC LIMIT ?`,
          )
          .all(like, like, like, like, limit)
      : this.db
          .query<EntryRow, [string, string, string, string, number]>(
            `SELECT * FROM entries
             WHERE (LOWER(query) LIKE ? OR LOWER(translation) LIKE ? OR LOWER(tags) LIKE ? OR LOWER(note) LIKE ?)
             ORDER BY updated_at DESC, id DESC LIMIT ?`,
          )
          .all(like, like, like, like, limit);

    return rows.map(rowToEntry);
  }

  remove(idOrQuery: number | string): boolean {
    const entry = this.find(idOrQuery);
    if (!entry) return false;
    this.db.query('DELETE FROM entries WHERE id = ?').run(entry.id);
    return true;
  }

  clearHistory(): number {
    const res = this.db.query('DELETE FROM entries WHERE saved = 0').run();
    return res.changes;
  }

  stats(): { total: number; saved: number; history: number } {
    const total = (this.db.query<{ c: number }, []>('SELECT COUNT(*) as c FROM entries').get()?.c ?? 0);
    const saved = (this.db.query<{ c: number }, []>('SELECT COUNT(*) as c FROM entries WHERE saved = 1').get()?.c ?? 0);
    return { total, saved, history: total - saved };
  }

  private pruneHistory(maxHistory: number): void {
    this.db
      .query(
        `DELETE FROM entries
         WHERE saved = 0 AND id NOT IN (
           SELECT id FROM entries WHERE saved = 0 ORDER BY updated_at DESC, id DESC LIMIT ?
         )`,
      )
      .run(maxHistory);
  }
}
