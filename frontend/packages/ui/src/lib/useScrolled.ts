import { useCallback, useState, type UIEvent } from 'react';

/**
 * For a list whose rows scroll under a bar that stays put: `scrolled` turns true once the rows have
 * moved, so the bar can float (`shadow-float`). `reset` is for a new list, such as another tab.
 */
export function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  const onScroll = useCallback(
    (event: UIEvent<HTMLElement>) => setScrolled(event.currentTarget.scrollTop > 0),
    [],
  );
  const reset = useCallback(() => setScrolled(false), []);
  return { scrolled, onScroll, reset };
}
