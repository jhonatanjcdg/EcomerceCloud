import * as React from 'react';

export function useKeyboardShortcuts(
  handlers: Record<string, () => void>,
  enabled = true
): void {
  const handlersRef = React.useRef(handlers);
  handlersRef.current = handlers;

  React.useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent): void => {
      const fn = handlersRef.current[event.key];
      if (fn) {
        event.preventDefault();
        fn();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
