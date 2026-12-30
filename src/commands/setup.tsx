import { render } from 'ink';
import { getConfigPath, loadRawConfig } from '../core/config';
import type { EzdictConfig } from '../core/types';
import { SetupApp } from '../tui/SetupApp';

export async function runSetupWizard(opts: { pendingQuery?: string } = {}): Promise<EzdictConfig | null> {
  const configPath = getConfigPath();

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('Interactive setup requires a terminal (TTY).');
    console.error('Configure ezdict non-interactively instead:');
    console.error('  ezdict config init <openai|anthropic|openrouter|ollama|magpie|custom>');
    console.error('  ezdict model <model-name>');
    console.error(`  # or edit ${configPath}`);
    return null;
  }

  const initialConfig = loadRawConfig(configPath);
  let savedConfig: EzdictConfig | null = null;

  const instance = render(
    <SetupApp
      initialConfig={initialConfig}
      pendingQuery={opts.pendingQuery}
      onComplete={(cfg) => {
        savedConfig = cfg;
        instance.unmount();
      }}
      onCancel={() => {
        instance.unmount();
      }}
    />,
  );
  await instance.waitUntilExit();
  return savedConfig;
}

export async function runSetupCommand(): Promise<number> {
  const saved = await runSetupWizard();
  if (!saved) return process.stdin.isTTY ? 0 : 1;

  console.log('');
  console.log(`✓ Saved config to ${getConfigPath()}`);
  console.log(`  provider: ${saved.provider} (${saved.protocol}) · model: ${saved.model}`);
  console.log(`  langs   : ${saved.nativeLang} ⇄ ${saved.secondaryLang} · theme: ${saved.theme}`);
  console.log('');
  console.log('Try it now: ezdict no cap');
  return 0;
}
