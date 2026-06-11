import { useEffect, useRef } from "react";

export function useNotificationStream(token: string | null, onNotification: () => void) {
  const callbackRef = useRef(onNotification);
  callbackRef.current = onNotification;

  useEffect(() => {
    if (!token) return;

    let abortController: AbortController | null = null;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 3000;
    let active = true;

    async function connect() {
      abortController = new AbortController();

      try {
        const response = await fetch("/api/notifications/me/stream", {
          headers: { Authorization: `Bearer ${token}` },
          signal: abortController.signal
        });

        if (!response.ok || !response.body) {
          throw new Error(`SSE connection failed: ${response.status}`);
        }

        retryDelay = 3000;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (active) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.slice(6)) as { type: string };
                if (data.type === "notification") {
                  callbackRef.current();
                }
              } catch {
                // ignore parse errors
              }
            }
          }
        }
      } catch (err) {
        if (!active) return;
        const isAbort = err instanceof DOMException && err.name === "AbortError";
        if (isAbort) return;

        retryTimeout = setTimeout(() => {
          retryDelay = Math.min(retryDelay * 1.5, 30000);
          if (active) connect();
        }, retryDelay);
      }
    }

    connect();

    return () => {
      active = false;
      if (retryTimeout !== null) clearTimeout(retryTimeout);
      abortController?.abort();
    };
  }, [token]);
}
