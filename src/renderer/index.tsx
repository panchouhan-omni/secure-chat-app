import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import { Provider, useSelector } from "react-redux";
import { FixedSizeList as List } from "react-window";
import { store, RootState } from "./store";
import { connect } from "./wsClient";

interface Chat {
  id: number;
  title: string;
  lastMessageAt: number;
  unreadCount: number;
}

interface Message {
  id: number;
  chatId: number;
  ts: number;
  sender: string;
  body: string;
}

const PAGE_SIZE = 50;

function useConnectionStatus() {
  return useSelector((s: RootState) => s.connection.status);
}

const App: React.FC = () => {
  const status = useConnectionStatus();
  const [chats, setChats] = useState<Chat[]>([]);
  const [chatPage, setChatPage] = useState(0);
  const [chatsHasMore, setChatsHasMore] = useState(true);
  const [selectedChatId, setSelectedChatId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesHasMore, setMessagesHasMore] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<Message[]>([]);
  const [chatSearchTerm, setChatSearchTerm] = useState("");
  const [isLoadingChats, setIsLoadingChats] = useState(false);

  useEffect(() => {
    connect();
  }, []);

  useEffect(() => {
    loadChats(0, true);
  }, []);

  async function loadChats(page: number, replace: boolean) {
    if (isLoadingChats) return; // Prevent multiple simultaneous loads
    
    setIsLoadingChats(true);
    try {
      const res = await window.secureMessenger.db.getChats(page, PAGE_SIZE);
      setChats((prev) => (replace ? res.items : [...prev, ...res.items]));
      setChatPage(page);
      setChatsHasMore(res.hasMore);
    } catch (err) {
      console.error("Failed to load chats:", err);
    } finally {
      setIsLoadingChats(false);
    }
  }

  async function selectChat(chatId: number) {
    try {
      setSelectedChatId(chatId);
      setSearchTerm("");
      setSearchResults([]);
      const res = await window.secureMessenger.db.getMessages(
        chatId,
        null,
        PAGE_SIZE
      );
      // Messages come DESC (newest first), but with column-reverse we want oldest at top
      // So we reverse to get oldest first, which will display correctly with column-reverse
      // Deduplicate by message ID
      const reversed = [...res.items].reverse();
      const uniqueMessages = Array.from(
        new Map(reversed.map((m) => [m.id, m])).values()
      );
      setMessages(uniqueMessages);
      setMessagesHasMore(res.hasMore);
      const updatedChat = await window.secureMessenger.db.markChatRead(chatId);
      if (updatedChat) {
        setChats((prev) =>
          prev.map((c) => (c.id === updatedChat.id ? updatedChat : c))
        );
      }
    } catch (err) {
      console.error("Failed to select chat:", err);
    }
  }

  async function loadOlder() {
    if (!selectedChatId || messages.length === 0) return;
    try {
      const oldest = messages[messages.length - 1]; // Get the actual oldest (last in DESC array)
      const res = await window.secureMessenger.db.getMessages(
        selectedChatId,
        oldest.ts,
        PAGE_SIZE
      );
      // res.items are DESC (newest first), but we want oldest at end for column-reverse display
      // So we reverse to get oldest first, then prepend
      const reversed = [...res.items].reverse();
      // Deduplicate: combine new messages with existing, remove duplicates by ID
      setMessages((prev) => {
        const combined = [...reversed, ...prev];
        const unique = Array.from(
          new Map(combined.map((m) => [m.id, m])).values()
        );
        return unique;
      });
      setMessagesHasMore(res.hasMore);
    } catch (err) {
      console.error("Failed to load older messages:", err);
    }
  }

  async function runSearch() {
    if (!selectedChatId || !searchTerm.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const items = await window.secureMessenger.db.searchMessages(
        selectedChatId,
        searchTerm.trim(),
        50
      );
      setSearchResults(items);
    } catch (err) {
      console.error("Failed to search messages:", err);
      setSearchResults([]);
    }
  }

  const visibleMessages = useMemo(() => {
    const source = searchResults.length ? searchResults : messages;
    // Ensure no duplicates by message ID
    return Array.from(new Map(source.map((m) => [m.id, m])).values());
  }, [messages, searchResults]);

  // Filter chats based on search term
  const filteredChats = useMemo(() => {
    if (!chatSearchTerm.trim()) {
      return chats;
    }
    const term = chatSearchTerm.toLowerCase().trim();
    return chats.filter((chat) =>
      chat.title.toLowerCase().includes(term)
    );
  }, [chats, chatSearchTerm]);

  const statusLabel = useMemo(() => {
    switch (status) {
      case "connected":
        return "Connected";
      case "reconnecting":
        return "Reconnecting…";
      case "offline":
      default:
        return "Offline";
    }
  }, [status]);

  const statusColor = useMemo(() => {
    switch (status) {
      case "connected":
        return "#22c55e";
      case "reconnecting":
        return "#eab308";
      case "offline":
      default:
        return "#ef4444";
    }
  }, [status]);

  // Helper to get initials from chat title
  const getInitials = (title: string) => {
    return title
      .split(" ")
      .map((word) => word[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  // Helper to format time
  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return date.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      });
    } else if (days === 1) {
      return "Yesterday";
    } else if (days < 7) {
      return date.toLocaleDateString(undefined, { weekday: "short" });
    } else {
      return date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      });
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        background: "#0a0e27",
        color: "#e5e7eb",
        overflow: "hidden",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 20px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          background: "linear-gradient(135deg, #1a1f3a 0%, #0f1429 100%)",
          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.3)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: "10px",
              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 16,
              fontWeight: 700,
              color: "#fff",
            }}
          >
            💬
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: 16 }}>Secure Messenger</div>
            <div
              style={{
                fontSize: 11,
                color: "#9ca3af",
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginTop: 2,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: statusColor,
                  display: "inline-block",
                }}
              />
              {statusLabel}
            </div>
          </div>
        </div>
        <button
          onClick={() => window.secureMessenger.ws.simulateDrop()}
          style={{
            borderRadius: 8,
            border: "1px solid rgba(255, 255, 255, 0.1)",
            background: "rgba(255, 255, 255, 0.05)",
            color: "#e5e7eb",
            fontSize: 12,
            padding: "6px 14px",
            cursor: "pointer",
            transition: "all 0.2s",
            fontWeight: 500,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "rgba(255, 255, 255, 0.1)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "rgba(255, 255, 255, 0.05)";
          }}
        >
          Simulate connection drop
        </button>
      </header>
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <div
          style={{
            width: 380,
            borderRight: "1px solid rgba(255, 255, 255, 0.08)",
            display: "flex",
            flexDirection: "column",
            background: "#0f1429",
          }}
        >
          <div
            style={{
              padding: "16px 20px",
              borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
              background: "#1a1f3a",
            }}
          >
            <div
              style={{
                fontSize: 20,
                fontWeight: 600,
                color: "#fff",
                marginBottom: 12,
              }}
            >
              Chats
            </div>
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  left: 12,
                  fontSize: 16,
                  color: "#6b7280",
                }}
              >
                🔍
              </span>
              <input
                type="text"
                placeholder="Search chats..."
                value={chatSearchTerm}
                onChange={(e) => setChatSearchTerm(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px 10px 36px",
                  borderRadius: 12,
                  border: "1px solid rgba(255, 255, 255, 0.1)",
                  background: "rgba(255, 255, 255, 0.05)",
                  color: "#e5e7eb",
                  fontSize: 14,
                  outline: "none",
                }}
                onFocus={(e) => {
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                  e.currentTarget.style.borderColor = "rgba(102, 126, 234, 0.5)";
                }}
                onBlur={(e) => {
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.05)";
                  e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.1)";
                }}
              />
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <List
              height={window.innerHeight - 140}
              itemCount={
                filteredChats.length +
                (chatSearchTerm.trim() ? 0 : chatsHasMore && !isLoadingChats ? 1 : 0)
              }
              itemSize={74}
              width={380}
              onItemsRendered={({ visibleStopIndex }) => {
                // Load more when user scrolls near the end (within 10 items of the end)
                if (
                  !chatSearchTerm.trim() &&
                  !isLoadingChats &&
                  chatsHasMore &&
                  visibleStopIndex >= filteredChats.length - 10
                ) {
                  loadChats(chatPage + 1, false);
                }
              }}
            >
              {({ index, style }: { index: number; style: React.CSSProperties }) => {
                // Show loading indicator at the bottom when loading more
                if (!chatSearchTerm.trim() && index === filteredChats.length) {
                  if (chatsHasMore) {
                    return (
                      <div
                        style={{
                          ...style,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          color: "#6b7280",
                          padding: "16px",
                        }}
                      >
                        {isLoadingChats ? "Loading more chats..." : "Scroll for more"}
                      </div>
                    );
                  }
                  return null;
                }
                
                // Show "no results" message when searching and no matches
                if (chatSearchTerm.trim() && filteredChats.length === 0 && index === 0) {
                  return (
                    <div
                      style={{
                        ...style,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 13,
                        color: "#6b7280",
                        padding: "40px 20px",
                        textAlign: "center",
                      }}
                    >
                      No chats found matching "{chatSearchTerm}"
                    </div>
                  );
                }
                
                // Show empty state when no chats at all
                if (!chatSearchTerm.trim() && filteredChats.length === 0 && index === 0) {
                  return (
                    <div
                      style={{
                        ...style,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 13,
                        color: "#6b7280",
                        padding: "40px 20px",
                        textAlign: "center",
                      }}
                    >
                      {isLoadingChats ? "Loading chats..." : "No chats yet"}
                    </div>
                  );
                }
                
                const chat = filteredChats[index];
                const isSelected = chat.id === selectedChatId;
                const initials = getInitials(chat.title);
                const chatColors = [
                  "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                  "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
                  "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)",
                  "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)",
                  "linear-gradient(135deg, #fa709a 0%, #fee140 100%)",
                ];
                const colorIndex = chat.id % chatColors.length;
                return (
                  <div
                    style={{
                      ...style,
                      padding: "12px 20px",
                      cursor: "pointer",
                      background: isSelected
                        ? "rgba(102, 126, 234, 0.15)"
                        : "transparent",
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      borderBottom: "1px solid rgba(255, 255, 255, 0.05)",
                      transition: "background 0.2s",
                    }}
                    onClick={() => selectChat(chat.id)}
                    onMouseEnter={(e) => {
                      if (!isSelected) {
                        e.currentTarget.style.background = "rgba(255, 255, 255, 0.03)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) {
                        e.currentTarget.style.background = "transparent";
                      }
                    }}
                  >
                    <div
                      style={{
                        width: 50,
                        height: 50,
                        borderRadius: "50%",
                        background: chatColors[colorIndex],
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 18,
                        fontWeight: 600,
                        color: "#fff",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(0, 0, 0, 0.2)",
                      }}
                    >
                      {initials}
                    </div>
                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            fontSize: 15,
                            fontWeight: 600,
                            color: isSelected ? "#fff" : "#e5e7eb",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {chat.title}
                        </span>
                        <span
                          style={{
                            fontSize: 12,
                            color: "#6b7280",
                            whiteSpace: "nowrap",
                            marginLeft: 8,
                          }}
                        >
                          {formatTime(chat.lastMessageAt)}
                        </span>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span
                          style={{
                            fontSize: 13,
                            color: "#9ca3af",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          Last message
                        </span>
                        {chat.unreadCount > 0 && (
                          <span
                            style={{
                              minWidth: 22,
                              height: 22,
                              padding: "0 7px",
                              borderRadius: 12,
                              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                              fontSize: 11,
                              fontWeight: 600,
                              textAlign: "center",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: "#fff",
                              boxShadow: "0 2px 4px rgba(102, 126, 234, 0.3)",
                            }}
                          >
                            {chat.unreadCount > 99 ? "99+" : chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }}
            </List>
          </div>
        </div>
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            background: "#0a0e27",
          }}
        >
          {selectedChatId && (
            <div
              style={{
                padding: "16px 24px",
                borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                background: "linear-gradient(135deg, #1a1f3a 0%, #0f1429 100%)",
                display: "flex",
                alignItems: "center",
                gap: 12,
              }}
            >
              <div
                style={{
                  position: "relative",
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    left: 14,
                    fontSize: 14,
                    color: "#6b7280",
                  }}
                >
                  🔍
                </span>
                <input
                  type="text"
                  placeholder="Search messages in this chat..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      runSearch();
                    }
                  }}
                  style={{
                    flex: 1,
                    padding: "10px 14px 10px 38px",
                    borderRadius: 12,
                    border: "1px solid rgba(255, 255, 255, 0.1)",
                    background: "rgba(255, 255, 255, 0.05)",
                    color: "#e5e7eb",
                    fontSize: 14,
                    outline: "none",
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                    e.currentTarget.style.borderColor = "rgba(102, 126, 234, 0.5)";
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.background = "rgba(255, 255, 255, 0.05)";
                    e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.1)";
                  }}
                />
              </div>
              {searchTerm && (
                <button
                  onClick={runSearch}
                  style={{
                    borderRadius: 10,
                    border: "none",
                    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 500,
                    padding: "10px 20px",
                    cursor: "pointer",
                    transition: "transform 0.2s, box-shadow 0.2s",
                    boxShadow: "0 2px 8px rgba(102, 126, 234, 0.3)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = "translateY(-1px)";
                    e.currentTarget.style.boxShadow = "0 4px 12px rgba(102, 126, 234, 0.4)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "translateY(0)";
                    e.currentTarget.style.boxShadow = "0 2px 8px rgba(102, 126, 234, 0.3)";
                  }}
                >
                  Search
                </button>
              )}
            </div>
          )}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              minHeight: 0,
            }}
          >
          {selectedChatId && (
            <div
              style={{
                padding: "12px 24px",
                borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                background: "#1a1f3a",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 16,
                    fontWeight: 600,
                    color: "#fff",
                  }}
                >
                  {getInitials(
                    chats.find((c) => c.id === selectedChatId)?.title || "Chat"
                  )}
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: "#fff" }}>
                    {chats.find((c) => c.id === selectedChatId)?.title || "Chat"}
                  </div>
                  <div style={{ fontSize: 12, color: "#9ca3af" }}>
                    {messages.length} messages
                  </div>
                </div>
              </div>
              {messagesHasMore && (
                <button
                  onClick={loadOlder}
                  style={{
                    borderRadius: 10,
                    border: "1px solid rgba(255, 255, 255, 0.1)",
                    background: "rgba(255, 255, 255, 0.05)",
                    color: "#e5e7eb",
                    fontSize: 12,
                    fontWeight: 500,
                    padding: "8px 16px",
                    cursor: "pointer",
                    transition: "all 0.2s",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(255, 255, 255, 0.1)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "rgba(255, 255, 255, 0.05)";
                  }}
                >
                  Load older
                </button>
              )}
            </div>
          )}
            <div
              style={{
                flex: 1,
                overflow: "auto",
                background: selectedChatId
                  ? "linear-gradient(180deg, #0a0e27 0%, #0f1429 100%)"
                  : "#0a0e27",
                position: "relative",
              }}
            >
              {selectedChatId == null ? (
                <div
                  style={{
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 16,
                    padding: 40,
                  }}
                >
                  <div
                    style={{
                      width: 120,
                      height: 120,
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 48,
                      boxShadow: "0 8px 32px rgba(102, 126, 234, 0.3)",
                    }}
                  >
                    💬
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 600,
                        color: "#fff",
                        marginBottom: 8,
                      }}
                    >
                      Welcome to Secure Messenger
                    </div>
                    <div
                      style={{
                        fontSize: 14,
                        color: "#9ca3af",
                        lineHeight: 1.6,
                      }}
                    >
                      Select a chat from the left to start messaging
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: "24px 24px 16px",
                    display: "flex",
                    flexDirection: "column-reverse",
                    gap: 12,
                    minHeight: "100%",
                  }}
                >
                  {visibleMessages.map((m, idx) => {
                    const isMe = m.sender !== "Alice";
                    const prevMessage = visibleMessages[idx + 1];
                    const showAvatar =
                      !prevMessage || prevMessage.sender !== m.sender;
                    const showTime =
                      !prevMessage ||
                      Math.abs(prevMessage.ts - m.ts) > 5 * 60 * 1000; // 5 minutes

                    return (
                      <div
                        key={`${m.chatId}-${m.id}-${m.ts}`}
                        style={{
                          display: "flex",
                          flexDirection: isMe ? "row-reverse" : "row",
                          alignItems: "flex-end",
                          gap: 8,
                          maxWidth: "75%",
                          alignSelf: isMe ? "flex-end" : "flex-start",
                        }}
                      >
                        {showAvatar && !isMe && (
                          <div
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: "50%",
                              background: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: 12,
                              fontWeight: 600,
                              color: "#fff",
                              flexShrink: 0,
                            }}
                          >
                            {m.sender[0].toUpperCase()}
                          </div>
                        )}
                        {showAvatar && isMe && <div style={{ width: 32 }} />}
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                            alignItems: isMe ? "flex-end" : "flex-start",
                          }}
                        >
                          {showTime && (
                            <div
                              style={{
                                fontSize: 11,
                                color: "#6b7280",
                                padding: "0 8px",
                                marginBottom: 4,
                              }}
                            >
                              {new Date(m.ts).toLocaleString(undefined, {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </div>
                          )}
                          <div
                            style={{
                              background: isMe
                                ? "linear-gradient(135deg, #667eea 0%, #764ba2 100%)"
                                : "rgba(255, 255, 255, 0.08)",
                              color: isMe ? "#fff" : "#e5e7eb",
                              padding: "10px 14px",
                              borderRadius: isMe
                                ? "18px 18px 4px 18px"
                                : "18px 18px 18px 4px",
                              fontSize: 14,
                              lineHeight: 1.5,
                              wordBreak: "break-word",
                              boxShadow: isMe
                                ? "0 2px 8px rgba(102, 126, 234, 0.3)"
                                : "0 2px 4px rgba(0, 0, 0, 0.2)",
                              border: isMe
                                ? "none"
                                : "1px solid rgba(255, 255, 255, 0.05)",
                            }}
                          >
                            {m.body}
                          </div>
                          {showAvatar && (
                            <div
                              style={{
                                fontSize: 11,
                                color: "#6b7280",
                                padding: "0 4px",
                                marginTop: 2,
                              }}
                            >
                              {m.sender}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const rootEl = document.getElementById("root");
if (rootEl) {
  const root = ReactDOM.createRoot(rootEl);
  root.render(
    <Provider store={store}>
      <App />
    </Provider>
  );
} else {
  console.error("Root element not found");
}

