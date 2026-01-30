import { app, BrowserWindow, ipcMain } from "electron";
import path from "path";
import {
  getChats,
  getMessagesForChat,
  markChatRead,
  saveIncomingMessage,
  searchMessagesInChat,
} from "./db";
import { simulateDrop, startWsServer } from "./wsServer";

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  const isDev = !app.isPackaged;
  const preloadPath = path.join(__dirname, "preload.js");

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const rendererIndex = path.join(__dirname, "..", "renderer", "index.html");
  mainWindow.loadFile(rendererIndex);

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: "detach" });
  }
}

app.whenReady().then(() => {
  createWindow();
  startWsServer(3499);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

// IPC handlers for DB access
ipcMain.handle(
  "db:getChats",
  async (_event, { page, pageSize }: { page: number; pageSize: number }) => {
    const offset = page * pageSize;
    const items = getChats(offset, pageSize);
    const hasMore = items.length === pageSize;
    return { items, hasMore };
  }
);

ipcMain.handle(
  "db:getMessages",
  async (
    _event,
    {
      chatId,
      beforeTs,
      limit,
    }: { chatId: number; beforeTs: number | null; limit: number }
  ) => {
    const items = getMessagesForChat(chatId, beforeTs, limit);
    const hasMore = items.length === limit;
    return { items, hasMore };
  }
);

ipcMain.handle(
  "db:searchMessages",
  async (
    _event,
    { chatId, term, limit }: { chatId: number; term: string; limit: number }
  ) => {
    const items = searchMessagesInChat(chatId, term, limit);
    return items;
  }
);

ipcMain.handle(
  "db:markChatRead",
  async (_event, { chatId }: { chatId: number }) => {
    const chat = markChatRead(chatId);
    return chat;
  }
);

ipcMain.handle(
  "db:saveIncomingMessage",
  async (
    _event,
    payload: {
      chatId: number;
      messageId: number;
      ts: number;
      sender: string;
      body: string;
    }
  ) => {
    const result = saveIncomingMessage(payload);
    return result;
  }
);

ipcMain.handle("ws:simulateDrop", async () => {
  simulateDrop();
});

