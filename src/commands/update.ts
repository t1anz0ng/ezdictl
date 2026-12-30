import { checkForUpdate, performSelfUpdate } from '../core/updater';
import type { EzdictConfig } from '../core/types';
import { VERSION } from '../version';

export async function runUpdateCommand(args: string[], config: EzdictConfig): Promise<number> {
  const checkOnly = args.includes('--check');
  const repo = config.update.repo;

  try {
    const info = await checkForUpdate(repo, { useCache: false });
    if (!info.hasUpdate) {
      console.log(`✓ ezdict v${VERSION} is up to date (latest: v${info.latestVersion}).`);
      return 0;
    }

    console.log(`↑ Update available: v${VERSION} → v${info.latestVersion}`);
    console.log(`  Release: ${info.releaseUrl}`);

    if (checkOnly) return 0;

    const updated = await performSelfUpdate(info);
    console.log(`✓ Updated ${updated.targetPath} to v${updated.updatedTo}`);
    return 0;
  } catch (err) {
    console.error(`✕ ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}
