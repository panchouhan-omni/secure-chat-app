import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("secureMessenger", {
  db: {
    getChats: (page: number, pageSize: number) =>
      ipcRenderer.invoke("db:getChats", { page, pageSize }),
    getMessages: (chatId: number, beforeTs: number | null, limit: number) =>
      ipcRenderer.invoke("db:getMessages", { chatId, beforeTs, limit }),
    searchMessages: (chatId: number, term: string, limit: number) =>
      ipcRenderer.invoke("db:searchMessages", { chatId, term, limit }),
    markChatRead: (chatId: number) =>
      ipcRenderer.invoke("db:markChatRead", { chatId }),
    saveIncomingMessage: (payload: {
      chatId: number;
      messageId: number;
      ts: number;
      sender: string;
      body: string;
    }) => ipcRenderer.invoke("db:saveIncomingMessage", payload),
  },
  ws: {
    simulateDrop: () => ipcRenderer.invoke("ws:simulateDrop"),
  },
});

declare global {
  interface Window {
    secureMessenger: {
      db: {
        getChats: (
          page: number,
          pageSize: number
        ) => Promise<{
          items: Array<{
            id: number;
            title: string;
            lastMessageAt: number;
            unreadCount: number;
          }>;
          hasMore: boolean;
        }>;
        getMessages: (
          chatId: number,
          beforeTs: number | null,
          limit: number
        ) => Promise<{
          items: Array<{
            id: number;
            chatId: number;
            ts: number;
            sender: string;
            body: string;
          }>;
          hasMore: boolean;
        }>;
        searchMessages: (
          chatId: number,
          term: string,
          limit: number
        ) => Promise<
          Array<{
            id: number;
            chatId: number;
            ts: number;
            sender: string;
            body: string;
          }>
        >;
        markChatRead: (
          chatId: number
        ) => Promise<{
          id: number;
          title: string;
          lastMessageAt: number;
          unreadCount: number;
        } | null>;
        saveIncomingMessage: (payload: {
          chatId: number;
          messageId: number;
          ts: number;
          sender: string;
          body: string;
        }) => Promise<{
          chat: {
            id: number;
            title: string;
            lastMessageAt: number;
            unreadCount: number;
          };
          message: {
            id: number;
            chatId: number;
            ts: number;
            sender: string;
            body: string;
          };
        }>;
      };
      ws: {
        simulateDrop: () => Promise<void>;
      };
    };
  }
}

