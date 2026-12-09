import * as React from 'react';

export function useBarcodeScanner(
  onScan: (code: string) => void,
  enabled = true
): void {
  const onScanRef = React.useRef(onScan);
  onScanRef.current = onScan;

  React.useEffect(() => {
    if (!enabled) return;

    let buffer = '';
    let lastTime = 0;

    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return;
      }

      const now = Date.now();
      if (now - lastTime > 80) {
        buffer = '';
      }
      lastTime = now;

      if (event.key === 'Enter') {
        if (buffer.length >= 3) {
          event.preventDefault();
          onScanRef.current(buffer);
        }
        buffer = '';
        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
        buffer += event.key;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
