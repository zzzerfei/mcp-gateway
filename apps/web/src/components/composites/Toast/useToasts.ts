// The toast queue. Lives beside the component rather than in the 对接层 so the
// several connectors that need to report a failed mutation share one queue
// instead of each growing its own copy of this state.

import { useCallback, useRef, useState } from "react";
import type { ToastMessage, ToastTone } from "./Toast.tsx";

/** How long a toast stays before dismissing itself. */
const AUTO_DISMISS_MS = 5000;

export interface ToastQueue {
  messages: ToastMessage[];
  show: (tone: ToastTone, message: string) => void;
  dismiss: (id: string) => void;
}

export function useToasts(): ToastQueue {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  // A counter rather than Date.now(): two failures in the same millisecond
  // would collide on a timestamp id and React would drop one of the rows.
  const nextId = useRef(0);

  const dismiss = useCallback((id: string) => {
    setMessages((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (tone: ToastTone, message: string) => {
      const id = `toast-${nextId.current++}`;
      setMessages((current) => [...current, { id, tone, message }]);
      setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
    },
    [dismiss],
  );

  return { messages, show, dismiss };
}
