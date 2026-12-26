import { createContext, useRef, useState } from 'react';

export const DialogPending = createContext(false);

export function useDialogRequest() {
  const locked = useRef(false);
  const [pending, setPending] = useState(false);

  function begin() {
    if (locked.current) return false;
    locked.current = true;
    setPending(true);
    return true;
  }

  function finish() {
    locked.current = false;
    setPending(false);
  }

  return { pending, begin, finish };
}
