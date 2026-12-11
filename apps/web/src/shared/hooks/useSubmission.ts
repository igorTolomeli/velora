import { useCallback, useRef, useState } from 'react';

/**
 * Runs one async submission at a time. The ref blocks a second submit that arrives before React
 * re-renders the disabled button (double click, Enter pressed twice).
 */
export function useSubmission(): {
  isSubmitting: boolean;
  run: (task: () => Promise<void>) => Promise<void>;
} {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inFlight = useRef(false);

  const run = useCallback(async (task: () => Promise<void>) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setIsSubmitting(true);
    try {
      await task();
    } finally {
      inFlight.current = false;
      setIsSubmitting(false);
    }
  }, []);

  return { isSubmitting, run };
}
