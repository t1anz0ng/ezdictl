import { render } from 'ink';
import { getConfigPath, loadConfig, loadRawConfig, saveConfig } from '../core/config';
import { fetchAvailableModels, filterModels } from '../core/models';
import { ModelPicker } from '../tui/ModelPicker';

export async function runModelCommand(args: string[]): Promise<number> {
  const cfg = loadConfig();
  const isList = args.includes('--list') || args.includes('-l');
  const queryArgs = args.filter((a) => a !== '--list' && a !== '-l' && a !== '--json');
  const asJson = args.includes('--json');

  if (isList) {
    const catalog = await fetchAvailableModels(cfg);
    const matches = filterModels(catalog.models, queryArgs.join(' '));
    if (asJson) {
      console.log(
        JSON.stringify(
          { provider: cfg.provider, source: catalog.source, current: cfg.model, models: matches, meta: catalog.meta },
          null,
          2,
        ),
      );
      return 0;
    }
    for (const m of matches) {
      const marker = m === cfg.model ? '●' : ' ';
      const info = catalog.meta?.[m];
      const tags: string[] = [];
      if (info?.ownedBy) tags.push(info.ownedBy);
      if (info?.isRoutingGroup) tags.push('routing');
      if (info?.promptPerM !== undefined && info?.completionPerM !== undefined) {
        tags.push(`$${info.promptPerM}/$${info.completionPerM}`);
      }
      const suffix = tags.length > 0 ? `  (${tags.join(' · ')})` : '';
      console.log(`${marker} ${m}${suffix}`);
    }
    return 0;
  }

  const directModel = queryArgs.join(' ').trim();
  if (directModel) {
    const raw = loadRawConfig();
    raw.model = directModel;
    saveConfig(raw);
    console.log(`✓ Switched model to "${directModel}" (${getConfigPath()})`);
    return 0;
  }

  if (!process.stdout.isTTY) {
    console.log(cfg.model);
    return 0;
  }

  let selected: string | null = null;
  const instance = render(
    <ModelPicker
      config={cfg}
      onSelect={(model) => {
        selected = model;
        instance.unmount();
      }}
      onCancel={() => {
        instance.unmount();
      }}
    />,
  );
  await instance.waitUntilExit();

  if (selected) {
    const raw = loadRawConfig();
    raw.model = selected;
    saveConfig(raw);
    console.log(`✓ Switched model to "${selected}" (${getConfigPath()})`);
  }
  return 0;
}
