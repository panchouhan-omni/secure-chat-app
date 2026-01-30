import path from "path";
import { app } from "electron";
import Database from "better-sqlite3";
import { SecurityService } from "./security/SecurityService";

export interface ChatRow {
  id: number;
  title: string;
  lastMessageAt: number;
  unreadCount: number;
}

export interface MessageRow {
  id: number;
  chatId: number;
  ts: number;
  sender: string;
  body: string;
}

let db: Database.Database | null = null;

export function getDb() {
  if (!db) {
    try {
      const userData = app.getPath("userData");
      const dbPath = path.join(userData, "secure-messenger.sqlite");
      db = new Database(dbPath);
      initSchema(db);
    } catch (err) {
      console.error("Failed to initialize database:", err);
      throw err;
    }
  }
  return db;
}

function initSchema(database: Database.Database) {
  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS chats (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        lastMessageAt INTEGER NOT NULL,
        unreadCount INTEGER NOT NULL DEFAULT 0
      )`
    )
    .run();

  database
    .prepare(
      `CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY,
        chatId INTEGER NOT NULL,
        ts INTEGER NOT NULL,
        sender TEXT NOT NULL,
        body TEXT NOT NULL,
        FOREIGN KEY (chatId) REFERENCES chats(id)
      )`
    )
    .run();

  database
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_chats_lastMessageAt ON chats(lastMessageAt DESC)`
    )
    .run();

  database
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_messages_chat_ts ON messages(chatId, ts DESC)`
    )
    .run();

  database
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_messages_chat_body ON messages(chatId, body)`
    )
    .run();

  const chatCount = database.prepare(`SELECT COUNT(*) as c FROM chats`).get() as {
    c: number;
  };
  if (chatCount.c === 0) {
    seed(database);
  }
}

function seed(database: Database.Database) {
  const chatCount = 200;
  const messagesPerChat = 100; // 200 * 100 = 20,000
  const now = Date.now();

  const insertChat = database.prepare(
    `INSERT INTO chats (id, title, lastMessageAt, unreadCount)
     VALUES (@id, @title, @lastMessageAt, @unreadCount)`
  );
  const insertMessage = database.prepare(
    `INSERT INTO messages (chatId, ts, sender, body)
     VALUES (@chatId, @ts, @sender, @body)`
  );

  const transaction = database.transaction(() => {
    for (let i = 1; i <= chatCount; i++) {
      const lastMessageAt = now - (chatCount - i) * 60_000;
      insertChat.run({
        id: i,
        title: `Chat #${i}`,
        lastMessageAt,
        unreadCount: Math.floor(Math.random() * 10),
      });

      for (let j = 0; j < messagesPerChat; j++) {
        const ts = lastMessageAt - j * 30_000;
        const sender = j % 2 === 0 ? "Alice" : "Bob";
        const bodyPlain = `Sample message ${j + 1} in chat ${i}`;
        const encrypted = SecurityService.encrypt(bodyPlain);
        insertMessage.run({
          chatId: i,
          ts,
          sender,
          body: encrypted.cipherText,
        });
      }
    }
  });

  transaction();
}

export function getChats(offset: number, limit: number): ChatRow[] {
  const database = getDb();
  const stmt = database.prepare<unknown[], ChatRow>(
    `SELECT id, title, lastMessageAt, unreadCount
     FROM chats
     ORDER BY lastMessageAt DESC
     LIMIT ? OFFSET ?`
  );
  return stmt.all(limit, offset); // SQL LIMIT comes first, then OFFSET
}

export function getMessagesForChat(
  chatId: number,
  beforeTs: number | null,
  limit: number
): MessageRow[] {
  const database = getDb();
  let query = `SELECT id, chatId, ts, sender, body
               FROM messages
               WHERE chatId = ?
               `;
  const params: Array<number> = [chatId];
  if (beforeTs != null) {
    query += `AND ts < ?`;
    params.push(beforeTs);
  }
  query += ` ORDER BY ts DESC LIMIT ?`;
  params.push(limit);

  const stmt = database.prepare<any[], MessageRow>(query);
  const rows = stmt.all(...params);
  return rows.map((r: MessageRow) => ({
    ...r,
    body: SecurityService.decrypt({ cipherText: r.body }),
  }));
}

export function searchMessagesInChat(
  chatId: number,
  term: string,
  limit: number
): MessageRow[] {
  const database = getDb();
  const like = `%${term}%`;
  const stmt = database.prepare<any[], MessageRow>(
    `SELECT id, chatId, ts, sender, body
     FROM messages
     WHERE chatId = ? AND body LIKE ?
     ORDER BY ts DESC
     LIMIT ?`
  );
  const rows = stmt.all(chatId, like, limit);
  return rows.map((r: MessageRow) => ({
    ...r,
    body: SecurityService.decrypt({ cipherText: r.body }),
  }));
}

export function markChatRead(chatId: number): ChatRow | null {
  const database = getDb();
  const update = database.prepare(
    `UPDATE chats SET unreadCount = 0 WHERE id = ?`
  );
  update.run(chatId);
  const row = database
    .prepare<unknown[], ChatRow>(
      `SELECT id, title, lastMessageAt, unreadCount FROM chats WHERE id = ?`
    )
    .get(chatId) as ChatRow | undefined;
  return row ?? null;
}

export interface IncomingMessageEvent {
  chatId: number;
  messageId: number;
  ts: number;
  sender: string;
  body: string;
}

export function saveIncomingMessage(ev: IncomingMessageEvent): {
  chat: ChatRow;
  message: MessageRow;
} {
  const database = getDb();
  const tx = database.transaction(() => {
    const encrypted = SecurityService.encrypt(ev.body);
    const insert = database.prepare(
      `INSERT INTO messages (id, chatId, ts, sender, body)
       VALUES (@id, @chatId, @ts, @sender, @body)`
    );
    insert.run({
      id: ev.messageId,
      chatId: ev.chatId,
      ts: ev.ts,
      sender: ev.sender,
      body: encrypted.cipherText,
    });

    const updateChat = database.prepare(
      `UPDATE chats
       SET lastMessageAt = @lastMessageAt,
           unreadCount = unreadCount + 1
       WHERE id = @id`
    );
    updateChat.run({ id: ev.chatId, lastMessageAt: ev.ts });

    const chat = database
      .prepare<unknown[], ChatRow>(
        `SELECT id, title, lastMessageAt, unreadCount FROM chats WHERE id = ?`
      )
      .get(ev.chatId) as ChatRow;

    const message: MessageRow = {
      id: ev.messageId,
      chatId: ev.chatId,
      ts: ev.ts,
      sender: ev.sender,
      body: ev.body,
    };

    return { chat, message };
  });

  return tx();
}

