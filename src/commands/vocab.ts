import { VocabStore } from '../core/store';
import type { EzdictConfig, VocabEntry } from '../core/types';
import { renderVocabList } from '../tui/renderPlain';

function readFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return undefined;
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function formatExport(entries: VocabEntry[], format: 'json' | 'csv' | 'md'): string {
  if (format === 'json') {
    return JSON.stringify(entries, null, 2);
  }
  if (format === 'csv') {
    const header = 'id,query,sourceLang,targetLang,kind,translation,phonetic,saved,tags,lookupCount,updatedAt';
    const rows = entries.map((e) =>
      [
        String(e.id),
        csvEscape(e.query),
        e.sourceLang,
        e.targetLang,
        e.kind,
        csvEscape(e.translation),
        csvEscape(e.phonetic ?? ''),
        String(e.saved),
        csvEscape(e.tags.join(';')),
        String(e.lookupCount),
        e.updatedAt,
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }
  const lines = ['# ezdict Vocabulary', ''];
  lines.push('| Word / Phrase | Lang | Kind | Translation | Tags |');
  lines.push('| :--- | :---: | :---: | :--- | :--- |');
  for (const e of entries) {
    lines.push(
      `| ${e.query.replace(/\|/g, '\\|')} | ${e.sourceLang}→${e.targetLang} | ${e.kind} | ${e.translation.replace(/\|/g, '\\|')} | ${e.tags.join(', ')} |`,
    );
  }
  return lines.join('\n');
}

export function runVocabCommand(
  cmd: string,
  args: string[],
  store: VocabStore,
  config: EzdictConfig,
): number {
  const asJson = args.includes('--json');
  const limitRaw = readFlagValue(args, '--limit');
  const limit = limitRaw ? Math.max(1, Number.parseInt(limitRaw, 10) || 30) : 30;
  const tag = readFlagValue(args, '--tag');
  const color = !args.includes('--no-color') && (args.includes('--color') || Boolean(process.stdout.isTTY));

  if (cmd === 'save') {
    const note = readFlagValue(args, '--note');
    const cleanArgs = args.filter((a, i) => {
      if (a === '--tag' || a === '--note' || a === '--json') return false;
      if (i > 0 && (args[i - 1] === '--tag' || args[i - 1] === '--note')) return false;
      return true;
    });
    const target = cleanArgs.join(' ').trim();
    const entry = target ? store.find(target) : store.getLast();
    if (!entry) {
      console.error(
        target
          ? `No entry found for "${target}". Look it up first with: ezdict ${target}`
          : 'No recent lookup found to save.',
      );
      return 1;
    }
    const updated = store.setSaved(entry.id, true);
    if (tag || note !== undefined) {
      try {
        const result = JSON.parse(entry.resultJson);
        store.record(result, {
          saved: true,
          tags: tag ? [tag] : undefined,
          note,
        });
      } catch {
        // Entry metadata already marked saved
      }
    }
    const finalEntry = store.getById(updated?.id ?? entry.id) ?? entry;
    if (asJson) {
      console.log(JSON.stringify(finalEntry, null, 2));
    } else {
      console.log(`★ Saved #${finalEntry.id} "${finalEntry.query}" → ${finalEntry.translation}`);
    }
    return 0;
  }

  if (cmd === 'list' || cmd === 'vocab' || cmd === 'saved') {
    const entries = store.list({ savedOnly: true, limit, tag });
    if (asJson) {
      console.log(JSON.stringify(entries, null, 2));
      return 0;
    }
    console.log(
      renderVocabList(entries, {
        color,
        themeName: config.theme,
        title: `Saved vocabulary (${entries.length})`,
      }),
    );
    return 0;
  }

  if (cmd === 'history') {
    const entries = store.list({ savedOnly: false, limit, tag });
    if (asJson) {
      console.log(JSON.stringify(entries, null, 2));
      return 0;
    }
    console.log(
      renderVocabList(entries, {
        color,
        themeName: config.theme,
        title: `Lookup history (${entries.length})`,
      }),
    );
    return 0;
  }

  if (cmd === 'search') {
    const savedOnly = args.includes('--saved');
    const query = args.filter((a) => !a.startsWith('--')).join(' ').trim();
    if (!query) {
      console.error('Usage: ezdict search <keyword> [--saved] [--json]');
      return 1;
    }
    const entries = store.search(query, { savedOnly, limit });
    if (asJson) {
      console.log(JSON.stringify(entries, null, 2));
      return 0;
    }
    console.log(
      renderVocabList(entries, {
        color,
        themeName: config.theme,
        title: `Search "${query}" (${entries.length})`,
      }),
    );
    return 0;
  }

  if (cmd === 'unsave') {
    const target = args.filter((a) => !a.startsWith('--')).join(' ').trim();
    if (!target) {
      console.error('Usage: ezdict unsave <id|query>');
      return 1;
    }
    const updated = store.setSaved(target, false);
    if (!updated) {
      console.error(`Entry not found: ${target}`);
      return 1;
    }
    console.log(`✓ Removed "${updated.query}" from saved vocabulary.`);
    return 0;
  }

  if (cmd === 'rm' || cmd === 'delete') {
    const target = args.filter((a) => !a.startsWith('--')).join(' ').trim();
    if (!target) {
      console.error('Usage: ezdict rm <id|query>');
      return 1;
    }
    if (!store.remove(target)) {
      console.error(`Entry not found: ${target}`);
      return 1;
    }
    console.log(`✓ Deleted "${target}".`);
    return 0;
  }

  if (cmd === 'clear-history') {
    const removed = store.clearHistory();
    console.log(`✓ Cleared ${removed} unsaved history entries (saved words kept).`);
    return 0;
  }

  if (cmd === 'export') {
    const fmtRaw = (readFlagValue(args, '--format') ?? 'json').toLowerCase();
    const format = fmtRaw === 'csv' || fmtRaw === 'md' ? fmtRaw : 'json';
    const savedOnly = !args.includes('--all');
    const entries = store.list({ savedOnly, limit: 10_000 });
    console.log(formatExport(entries, format));
    return 0;
  }

  return 1;
}
