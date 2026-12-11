import { useCallback, useContext } from 'react';
import { ToastContext, type ShowToast } from './toast-context';

export function useToast(): ShowToast {
  const showToast = useContext(ToastContext);
  if (!showToast) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return showToast;
}

export function useComingSoon(): (feature: string) => void {
  const showToast = useToast();
  return useCallback(
    (feature: string) =>
      showToast({
        title: `${feature} em breve`,
        description: 'Este recurso ainda está em desenvolvimento.',
      }),
    [showToast],
  );
}
