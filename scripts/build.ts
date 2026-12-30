import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const readArg = (name: string) => {
  const prefix = `--${name}=`;
  const hit = args.find((a) => a.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return undefined;
};

const target = readArg('target') as Bun.Build.CompileTarget | undefined;
const outfile = readArg('outfile') ?? (target ? `dist/ezdict-${target.replace(/^bun-/, '')}` : 'dist/ezdict');
const version = (readArg('version') ?? process.env.EZDICT_BUILD_VERSION ?? '0.1.0').replace(/^v/, '');

mkdirSync('dist', { recursive: true });

const stubDevtoolsPlugin: Bun.BunPlugin = {
  name: 'stub-react-devtools-core',
  setup(build) {
    build.onResolve({ filter: /^react-devtools-core$/ }, () => ({
      path: 'react-devtools-core',
      namespace: 'ezdict-stub',
    }));
    build.onLoad({ filter: /.*/, namespace: 'ezdict-stub' }, () => ({
      contents: 'export default { initialize() {}, connectToDevTools() {} };',
      loader: 'js',
    }));
  },
};

const result = await Bun.build({
  entrypoints: ['src/index.tsx'],
  compile: target ? { target, outfile } : { outfile },
  define: {
    'process.env.EZDICT_BUILD_VERSION': JSON.stringify(version),
  },
  plugins: [stubDevtoolsPlugin],
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

console.log(`Built ${outfile} (v${version}${target ? `, ${target}` : ''})`);
