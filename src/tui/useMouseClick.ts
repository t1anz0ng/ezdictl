import { useEffect } from 'react';
import { useStdin } from 'ink';

export interface MouseClickEvent {
  col: number; // 1-indexed terminal column
  row: number; // 1-indexed terminal row
  button: number;
}

const SGR_MOUSE_RE = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g;

/**
 * Listen for SGR left-click press events when the terminal has ?1000h/?1006h enabled.
 */
export function useMouseClick(
  onClick: (event: MouseClickEvent) => void,
  opts: { isActive?: boolean } = {},
): void {
  const { stdin } = useStdin();
  const isActive = opts.isActive ?? true;

  useEffect(() => {
    if (!isActive || !stdin) return;

    const handleData = (chunk: Buffer | string) => {
      const str = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      if (!str.includes('\x1b[<')) return;
      SGR_MOUSE_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = SGR_MOUSE_RE.exec(str)) !== null) {
        const button = Number.parseInt(match[1]!, 10);
        const col = Number.parseInt(match[2]!, 10);
        const row = Number.parseInt(match[3]!, 10);
        const phase = match[4]!;
        // Trigger only on left mouse button press (button 0, 'M')
        if (phase === 'M' && button === 0) {
          onClick({ col, row, button });
        }
      }
    };

    const emitter = stdin as unknown as {
      on?: (event: string, listener: (chunk: Buffer | string) => void) => void;
      off?: (event: string, listener: (chunk: Buffer | string) => void) => void;
    };
    if (typeof emitter.on === 'function') {
      emitter.on('data', handleData);
      return () => {
        emitter.off?.('data', handleData);
      };
    }
    return undefined;
  }, [isActive, onClick, stdin]);
}
