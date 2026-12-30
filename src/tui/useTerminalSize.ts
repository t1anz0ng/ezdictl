import { useEffect, useState } from 'react';
import { useStdout } from 'ink';

export interface TerminalSize {
  columns: number;
  rows: number;
}

function readSize(stdout?: { columns?: number; rows?: number }): TerminalSize {
  return {
    columns: Math.max(20, stdout?.columns || process.stdout.columns || 80),
    rows: Math.max(10, stdout?.rows || process.stdout.rows || 24),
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
    if (stdout && typeof stdout.on === 'function') {
      stdout.on('resize', update);
      return () => {
        stdout.off('resize', update);
      };
    }
    return undefined;
  }, [stdout]);

  return size;
}
