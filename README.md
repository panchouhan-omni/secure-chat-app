## Secure Messenger Desktop — Chat List + Sync Simulator

### Setup & Run

**Quick Start:**
```bash
# 1. Install system dependencies (see INSTALLATION.md for details)
# Linux: sudo apt-get install build-essential python3
# macOS: xcode-select --install
# Windows: npm install -g windows-build-tools

# 2. Install project dependencies
cd "chat app"
npm install

# 3. Build and run
npm start
```

**Important Notes:**
- **SQLite is NOT required** - it's bundled with `better-sqlite3`
- **Build tools ARE required** - needed to compile `better-sqlite3` native module
- See [INSTALLATION.md](./INSTALLATION.md) for detailed step-by-step instructions

**Prerequisites:**
- Node.js v18+ (check with `node --version`)
- Build tools for native dependencies:
  - **Linux**: `build-essential`, `python3`
  - **macOS**: Xcode Command Line Tools
  - **Windows**: Visual Studio Build Tools or `windows-build-tools`

This will compile the Electron main/preload process and the React renderer with esbuild, then launch the desktop app.

Tested on a recent Linux environment; Electron should run on macOS/Windows/Linux as a typical Electron app.

### Architecture Overview

- **Electron Main (`src/main`)**
  - `main.ts`: Creates the `BrowserWindow`, wires IPC handlers for DB queries (`getChats`, `getMessages`, `searchMessages`, `markChatRead`, `saveIncomingMessage`) and WebSocket simulation (`simulateDrop`), and starts the internal WebSocket server on port `3499`.
  - `preload.ts`: Exposes a minimal, type-safe `window.secureMessenger` bridge with `db` and `ws` namespaces so the renderer cannot access Node APIs directly.
  - `db.ts`: Manages the SQLite database using `better-sqlite3`, defines schema, indices, seeding, and query helpers.
  - `security/SecurityService.ts`: Defines the placeholder `encrypt` / `decrypt` boundary.
  - `wsServer.ts`: Runs a local `ws` server that periodically emits synthetic “new message” events.

- **Renderer (`src/renderer`)**
  - `index.tsx`: React entry point; defines the layout (left chat list + right message view), pagination, search, unread handling, and connects to the preload bridge.
  - `store/connectionSlice.ts`: Redux Toolkit slice that tracks connection status (`connected | reconnecting | offline`) and last heartbeat.
  - `store/index.ts`: Creates the Redux store.
  - `wsClient.ts`: WebSocket client living in the renderer; maintains connection with heartbeat and exponential backoff reconnection.

- **Build & Config**
  - `scripts/esbuild.js`: Bundles main+preload for Node and renderer for the browser and copies `index.html` into `dist/renderer`.
  - `tsconfig.json`: Shared TypeScript config for main and renderer.

### Data Model & SQLite Usage

- **Schema**
  - `chats(id, title, lastMessageAt, unreadCount)`
  - `messages(id, chatId, ts, sender, body)`
- **Indices**
  - `CREATE INDEX idx_chats_lastMessageAt ON chats(lastMessageAt DESC)`
  - `CREATE INDEX idx_messages_chat_ts ON messages(chatId, ts DESC)`
  - `CREATE INDEX idx_messages_chat_body ON messages(chatId, body)`

- **Seeding**
  - On first launch (when `chats` is empty), a transaction seeds:
    - `200` chats with synthetic titles and staggered `lastMessageAt`.
    - `~20,000` messages (200 × 100) distributed across chats, alternating senders and timestamps.

- **Queries**
  - **Chat list** (`getChats(offset, limit)`):
    - `SELECT ... FROM chats ORDER BY lastMessageAt DESC LIMIT ? OFFSET ?`
    - Used with a page size of `50`; the virtualized chat list requests more pages as you scroll.
  - **Messages view** (`getMessagesForChat(chatId, beforeTs, limit)`):
    - Fetches the most recent messages ordered by `ts DESC`, with optional `ts < beforeTs` filter for “load older”.
  - **Search** (`searchMessagesInChat(chatId, term, limit)`):
    - `SELECT ... FROM messages WHERE chatId = ? AND body LIKE ? ORDER BY ts DESC LIMIT ?`
  - All queries are executed directly in SQLite; the renderer never loads the full tables into memory or does in-JS sorting/filtering.

### WebSocket Sync Simulator

- **Server (`wsServer.ts`)**
  - Uses `ws` in the main process.
  - Every `1–3s`, selects a random chat (`ORDER BY RANDOM() LIMIT 1`), computes a new `messageId`, and broadcasts:
    - `{ chatId, messageId, ts, sender, body }`
  - Provides a `simulateDrop()` function which force-closes all client connections; invoked via an IPC-bound button in the UI.

- **Client (`wsClient.ts`)**
  - Connects to `ws://127.0.0.1:3499`.
  - **Connection handling**
    - Tracks status in Redux (`connected`, `reconnecting`, `offline`).
    - On `open`: resets backoff, starts heartbeat & ping timers.
    - On `close`: sets `offline`, schedules reconnect with exponential backoff.
  - **Heartbeat / ping**
    - Every ~10s, dispatches `heartbeat()` into Redux so the UI could expose last ping time if desired.
    - Also sends JSON `{ type: "ping", ts }` frames over WebSocket when connected.
  - **Incoming messages**
    - Parses JSON events and forwards them to the main process via `window.secureMessenger.db.saveIncomingMessage`.
    - Does not log message contents.

### UI & Performance (React)

- **Layout**
  - Left column (fixed width ~320px): **Chat List**.
  - Right column: **Message View** with search and “Load older messages” control.

- **State management**
  - Redux Toolkit is used only for connection state.
  - Local component state manages chat/message collections for simplicity; they are always pulled from SQLite via preload, avoiding stale in-memory caches.

- **Chat List**
  - Implemented with `react-window`’s `FixedSizeList`.
  - Item count is `chats.length + (hasMore ? 1 : 0)`, where the last “row” auto-loads the next page.
  - Each row shows:
    - Title
    - `lastMessageAt` (localized time)
    - Unread badge when `unreadCount > 0`

- **Message View**
  - When a chat is selected:
    - Fetches the latest 50 messages.
    - Calls `markChatRead` and updates the corresponding chat in the list (unread → 0).
  - “Load older messages”:
    - Fetches messages older than the current oldest (`beforeTs`) and prepends them.
  - **Search**
    - Searches messages by substring in the currently selected chat (`LIKE %term% LIMIT 50`).
    - When results are present, they temporarily replace the visible message list.
  - Message list is DOM-based but optimized via simple flex layout and minimal component tree; for the 20–50 visible messages typical in this view it performs well. Virtualization of messages is a clear next step (see below).

### Security Hygiene & Encryption Boundary

- **SecurityService**
  - `SecurityService` defines:
    - `encrypt(plainText: string): { cipherText: string }`
    - `decrypt(payload: { cipherText: string }): string`
  - In this assessment it simply passes through the text, but all DB writes of `messages.body` go through this boundary. Reads also pass through `decrypt`.

- **No message bodies in logs**
  - WebSocket server and client intentionally avoid logging event payloads or message text.
  - Error handlers swallow or generalize errors without including sensitive content.

- **Where real encryption would live**
  - In a production system, `SecurityService` would:
    - Hold and manage per-user or per-device keys.
    - Encrypt message bodies (and possibly titles) before persisting to SQLite.
    - Decrypt only in memory on the client side, with zero logging of plaintext.
  - To reduce leakage risk:
    - Ensure logging framework is configured to exclude message bodies.
    - Avoid devtools exposure of raw DB rows (e.g., don’t expose direct SQLite handles to the renderer).
    - Use crash reporting filters/redaction to strip message content from crash dumps.

### Trade-offs & Future Improvements

- **What’s implemented**
  - Efficient SQLite usage with indices and server-side pagination for chats and messages.
  - Local WebSocket sync simulator with periodic new-message events and a “simulate drop” button.
  - Connection health indicator + heartbeat + exponential backoff.
  - Virtualized chat list (`react-window`) and responsive two-pane UI.
  - Basic in-chat message search limited to 50 results.
  - Clear encryption boundary (`SecurityService`) and hygiene around logs.

- **If I had more time**
  - **Message list virtualization**: Replace the current DOM mapping with `react-window` or `react-virtual` for truly large histories.
  - **Richer state management**: Move chats/messages into Redux slices with normalized entities and selectors, while still treating SQLite as the source of truth.
  - **Better sync semantics**: Emit and handle explicit event types (e.g., `message.created`, `chat.updated`), implement optimistic updates, and show in-flight state.
  - **Tests**
    - Add unit tests for the DB query helpers (pagination, search).
    - Add tests for the connection reducer and backoff behavior.
  - **Security**
    - Implement real encryption using a vetted library, plus a secure key management story.
    - Add redaction utilities to guarantee no logs/crash dumps include message text.

