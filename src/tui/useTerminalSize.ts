import { useEffect, useState } from 'react';
import { useStdout } from 'ink';

export interface TerminalSize {
  columns: number;
  rows: number;
}

function readSize(stdout?: unknown): TerminalSize {
  const s = stdout as { columns?: number; rows?: number } | undefined;
  return {
    columns: Math.max(20, s?.columns || process.stdout.columns || 80),
    rows: Math.max(10, s?.rows || process.stdout.rows || 24),
  };
}

export function useTerminalSize(): TerminalSize {
  const { stdout } = useStdout();
  const [size, setSize] = useState<TerminalSize>(() => readSize(stdout));

  useEffect(() => {
    const update = () => {
      setSize((prev) => {
        const next = readSize(stdout);
        return prev.columns === next.columns && prev.rows === next.rows ? prev : next;
      });
    };

    update();
    const emitter = stdout as unknown as {
      on?: (event: string, listener: () => void) => void;
      off?: (event: string, listener: () => void) => void;
    };
    if (emitter && typeof emitter.on === 'function') {
      emitter.on('resize', update);
      return () => {
        emitter.off?.('resize', update);
      };
    }
    return undefined;
  }, [stdout]);

  return size;
}
