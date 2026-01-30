import { WebSocketServer, WebSocket } from "ws";
import { getDb } from "./db";

export interface OutgoingMessageEvent {
  chatId: number;
  messageId: number;
  ts: number;
  sender: string;
  body: string;
}

let wss: WebSocketServer | null = null;

export function startWsServer(port: number) {
  if (wss) return wss;

  wss = new WebSocketServer({ port });

  wss.on("connection", (ws) => {
    ws.on("error", () => {
      // avoid logging message content; errors are generic
    });
  });

  scheduleEmit();
  return wss;
}

function scheduleEmit() {
  if (!wss) return;
  const delay = 1000 + Math.random() * 2000;
  setTimeout(() => {
    emitRandomMessage();
    scheduleEmit();
  }, delay);
}

function emitRandomMessage() {
  if (!wss) return;
  const db = getDb();
  const chatRow = db
    .prepare(`SELECT id FROM chats ORDER BY RANDOM() LIMIT 1`)
    .get() as { id: number } | undefined;
  if (!chatRow) return;

  const chatId = chatRow.id;
  const ts = Date.now();
  const sender = Math.random() > 0.5 ? "Alice" : "Bob";
  const body = "New incoming message"; // do not log this anywhere

  const messageIdRow = db
    .prepare(`SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM messages`)
    .get() as { nextId: number };

  const ev: OutgoingMessageEvent = {
    chatId,
    messageId: messageIdRow.nextId,
    ts,
    sender,
    body,
  };

  const payload = JSON.stringify(ev);
  wss.clients.forEach((client: WebSocket) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

export function simulateDrop() {
  if (!wss) return;
  wss.clients.forEach((client) => {
    try {
      client.close();
    } catch {
      // ignore
    }
  });
}

