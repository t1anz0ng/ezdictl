import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const EZDICT_SKILL_MD = `---
name: ezdict
description: Look up words, internet slang, idioms, phrases, and expressions with ezdict. When the user asks what a word or phrase means (e.g. "what does X mean", "X 是什么意思"), open the result in a Rex terminal split panel via ezdict --rex instead of dumping a long dictionary card inline in chat.
---

# ezdict

Use the \`ezdict\` CLI to translate and explain words, slang, idioms, and phrases.

## Preferred workflow inside Rex

When the user asks what a word, slang term, idiom, or phrase means inside a Rex session:

1. **Open the result in a Rex split panel** instead of printing a long explanation in chat:
   \`\`\`bash
   ezdict --rex --right "<query>"
   \`\`\`
   (Add \`--to <lang>\` if the user specifies a target language, or \`--below\` to split underneath.)
2. Reply in chat with one brief confirmation line, e.g.:
   \`Opened "<query>" in a Rex panel →\`

## When to use inline/structured output instead

- Only when you are not in Rex, or when you need structured data for another step:
  \`\`\`bash
  ezdict --json "<query>"
  \`\`\`
- To save a word to the user's vocabulary book:
  \`\`\`bash
  ezdict -s "<query>"
  \`\`\`
`;

export function runSkillCommand(args: string[]): number {
  const sub = args[0] ?? 'show';

  if (sub === 'install') {
    const dirArg = args.indexOf('--dir');
    const customDir = dirArg !== -1 && args[dirArg + 1] ? args[dirArg + 1]! : null;
    const targetDir = customDir ?? join(homedir(), '.agents', 'skills', 'ezdict');
    const targetFile = join(targetDir, 'SKILL.md');
    mkdirSync(targetDir, { recursive: true });
    writeFileSync(targetFile, EZDICT_SKILL_MD, 'utf8');
    console.log(`✓ Installed ezdict skill to ${targetFile}`);
    return 0;
  }

  if (sub === 'show' || sub === 'print') {
    process.stdout.write(EZDICT_SKILL_MD);
    return 0;
  }

  console.error('Usage: ezdict skill [show|install [--dir <path>]]');
  return 1;
}
