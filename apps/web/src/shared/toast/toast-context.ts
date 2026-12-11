import { createContext } from 'react';

export interface ToastOptions {
  title: string;
  description?: string;
}

export type ShowToast = (options: ToastOptions) => void;

export const ToastContext = createContext<ShowToast | null>(null);
