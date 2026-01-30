import { store } from "./store";
import { heartbeat, setStatus } from "./store/connectionSlice";

const WS_URL = "ws://127.0.0.1:3499";

let socket: WebSocket | null = null;
let reconnectAttempts = 0;
let heartbeatTimer: number | null = null;
let pingTimer: number | null = null;

type IncomingMessageEvent = {
  chatId: number;
  messageId: number;
  ts: number;
  sender: string;
  body: string;
};

function scheduleReconnect() {
  reconnectAttempts += 1;
  const base = 1000;
  const max = 15000;
  const delay = Math.min(base * Math.pow(2, reconnectAttempts), max);
  store.dispatch(setStatus("reconnecting"));
  window.setTimeout(connect, delay);
}

function startHeartbeat() {
  if (heartbeatTimer != null) {
    window.clearInterval(heartbeatTimer);
  }
  heartbeatTimer = window.setInterval(() => {
    store.dispatch(heartbeat());
  }, 10_000);
}

function startPing() {
  if (pingTimer != null) {
    window.clearInterval(pingTimer);
  }
  pingTimer = window.setInterval(() => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      try {
        socket.send(JSON.stringify({ type: "ping", ts: Date.now() }));
      } catch {
        // avoid logging sensitive data
      }
    }
  }, 10_000);
}

export function connect() {
  if (socket && socket.readyState === WebSocket.OPEN) {
    return;
  }

  try {
    socket = new WebSocket(WS_URL);
  } catch {
    store.dispatch(setStatus("offline"));
    scheduleReconnect();
    return;
  }

  socket.onopen = () => {
    reconnectAttempts = 0;
    store.dispatch(setStatus("connected"));
    startHeartbeat();
    startPing();
  };

  socket.onclose = () => {
    store.dispatch(setStatus("offline"));
    scheduleReconnect();
  };

  socket.onerror = () => {
    store.dispatch(setStatus("offline"));
  };

  socket.onmessage = async (event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data as string) as IncomingMessageEvent;
      // Persist directly via preload bridge; do not log body
      await window.secureMessenger.db.saveIncomingMessage(data);
    } catch {
      // swallow to avoid leaking message content
    }
  };
}

