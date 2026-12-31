
import {
  useState,
  useEffect,
  useCallback,
  useRef
} from "react";

import {
  Eye,
  EyeOff,
  Lightbulb,
  Code2,
  BookOpen,
  Rocket,
  Search,
  X,
  MessageCircle,
  Pin,
  Pencil,
  Sun,
  Moon,
  LogOut,
  Menu,
  Mic,
  Square,
  ArrowUp,
  Check,
  Plus
} from "lucide-react";

import "./App.css";
import MessageContent from "./MessageContent";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// =========================
// SSE READER
// =========================

async function readSSEStream(response, onEvent) {
  if (!response.body) {
    throw new Error("Streaming is not supported.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";

  const processBlock = (block) => {
    const lines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"));

    if (!lines.length) return;

    try {
      const event = JSON.parse(
        lines.map((line) => line.slice(5).trim()).join("\n")
      );

      onEvent(event);
    } catch (error) {
      if (error instanceof SyntaxError) return;
      throw error;
    }
  };

  while (true) {
    const { value, done } = await reader.read();

    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || "";

    blocks.forEach(processBlock);
  }

  buffer += decoder.decode();

  if (buffer.trim()) {
    processBlock(buffer);
  }
}

// =========================
// APP
// =========================

function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem("sigma_token") || ""
  );

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sigma_user")) || null;
    } catch {
      return null;
    }
  });

  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // FORGOT PASSWORD & RESET PASSWORD STATES

  const [authMode, setAuthMode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("resetToken") ? "reset" : "login";
  });

  const [resetToken, setResetToken] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("resetToken") || "";
  });

  const [confirmPassword, setConfirmPassword] = useState("");
  const [forgotMessage, setForgotMessage] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [theme, setTheme] = useState(
    () => localStorage.getItem("sigma_theme") || "dark"
  );

  // =========================
  // CHAT STATES
  // =========================

  const [threads, setThreads] = useState([]);
  const [chatSearch, setChatSearch] = useState("");
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");

  const [editingMessageId, setEditingMessageId] = useState(null);

  // RENAME CHAT STATES

  const [openThreadMenuId, setOpenThreadMenuId] = useState(null);
  const [renamingThreadId, setRenamingThreadId] = useState(null);
  const [renameTitle, setRenameTitle] = useState("");

  // =========================
  // SIDEBAR STATES
  // =========================

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);

  // =========================
  // LOADING STATES
  // =========================

  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [hasReceivedToken, setHasReceivedToken] = useState(false);
  const [error, setError] = useState("");

  // =========================
  // VOICE INPUT STATES
  // =========================

  const [isListening, setIsListening] = useState(false);
  const speechRecognitionRef = useRef(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const streamAbortRef = useRef(null);

  const busy = sending || regenerating;

  // =========================
  // API REQUEST
  // =========================

  const request = useCallback(
    async (endpoint, options = {}) => {
      const response = await fetch(`${API}${endpoint}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(token
            ? { Authorization: `Bearer ${token}` }
            : {}),
          ...options.headers
        }
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.message || "Something went wrong."
        );
      }

      return data;
    },
    [token]
  );

  // =========================
  // THEME
  // =========================

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("sigma_theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((previous) =>
      previous === "dark" ? "light" : "dark"
    );
  };

  // =========================
  // AUTO SCROLL
  // =========================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages, loading]);

  // =========================
  // STOP GENERATION
  // =========================

  const stopGenerating = () => {
    streamAbortRef.current?.abort();
  };

  // =========================
  // PROFILE
  // =========================

  const loadProfile = useCallback(async () => {
    if (!token) return;

    try {
      const data = await request("/auth/profile");
      const profile = data.user || data;

      setUser(profile);

      localStorage.setItem(
        "sigma_user",
        JSON.stringify(profile)
      );
    } catch (err) {
      console.error("Profile error:", err);
    }
  }, [token, request]);

  // =========================
  // CHAT HISTORY
  // =========================

  const loadThreads = useCallback(async () => {
    if (!token) return;

    try {
      const data = await request("/chat/threads");
      setThreads(data.threads || []);
    } catch (err) {
      console.error("History error:", err);
    }
  }, [token, request]);

  useEffect(() => {
    if (token) {
      loadProfile();
      loadThreads();
    }
  }, [token, loadProfile, loadThreads]);

  // =========================
  // FORGOT PASSWORD
  // =========================

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError("");
    setForgotMessage("");
    setAuthLoading(true);

    try {
      const data = await request("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() })
      });

      setForgotMessage(
        data.message ||
          "If an account exists with this email, a password reset link has been sent."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // =========================
  // RESET PASSWORD
  // =========================

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError("");
    setForgotMessage("");

    if (!resetToken) {
      setError("This password reset link is invalid. Please request a new one.");
      return;
    }

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setAuthLoading(true);

    try {
      const data = await request("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          token: resetToken,
          password: newPassword
        })
      });

      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setResetToken("");
      setIsRegister(false);
      setAuthMode("login");

      setForgotMessage(
        data.message || "Your password has been reset successfully. Please sign in."
      );

      window.history.replaceState(
        {},
        document.title,
        window.location.pathname
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // =========================
  // AUTHENTICATION
  // =========================

  const handleAuth = async (e) => {
    e.preventDefault();

    setError("");
    setAuthLoading(true);

    try {
      const endpoint = isRegister
        ? "/auth/register"
        : "/auth/login";

      const body = isRegister
        ? { name, email, password }
        : { email, password };

      const data = await request(endpoint, {
        method: "POST",
        body: JSON.stringify(body)
      });

      if (!data.token) {
        throw new Error("Authentication token not received.");
      }

      localStorage.setItem("sigma_token", data.token);
      setToken(data.token);

      if (data.user) {
        localStorage.setItem(
          "sigma_user",
          JSON.stringify(data.user)
        );
        setUser(data.user);
      }

      setPassword("");
      setShowPassword(false);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // =========================
  // VOICE INPUT
  // =========================

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError(
        "Voice input is not supported in this browser. Please use Google Chrome or Microsoft Edge."
      );
      return;
    }

    if (isListening) {
      speechRecognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    setError("");

    const recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = true;
    recognition.interimResults = false;

    speechRecognitionRef.current = recognition;

    recognition.onresult = (event) => {
      let transcript = "";

      for (
        let i = event.resultIndex;
        i < event.results.length;
        i++
      ) {
        if (event.results[i].isFinal) {
          transcript += event.results[i][0].transcript;
        }
      }

      if (transcript.trim()) {
        setMessage((previous) =>
          previous
            ? `${previous.trim()} ${transcript.trim()}`
            : transcript.trim()
        );
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        setError(
          "Microphone permission denied. Please allow microphone access in your browser."
        );
      } else if (event.error === "no-speech") {
        setError("No speech detected. Please try again.");
      } else if (event.error !== "aborted") {
        setError("Voice input failed. Please try again.");
      }

      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setError("Unable to start voice input. Please try again.");
    }
  };

  useEffect(() => {
    return () => {
      speechRecognitionRef.current?.stop();
    };
  }, []);

  // =========================
  // LOGOUT
  // =========================

  const logout = () => {
    stopGenerating();

    speechRecognitionRef.current?.stop();
    setIsListening(false);

    setMobileSidebarOpen(false);

    localStorage.removeItem("sigma_token");
    localStorage.removeItem("sigma_user");

    setToken("");
    setUser(null);
    setThreads([]);
    setMessages([]);
    setActiveThreadId(null);
    setMessage("");
    setEditingMessageId(null);
    setChatSearch("");
    setOpenThreadMenuId(null);
    setRenamingThreadId(null);
    setRenameTitle("");
    setPassword("");
    setShowPassword(false);
    setError("");
  };

  // =========================
  // NEW CHAT
  // =========================

  const newChat = () => {
    if (busy) stopGenerating();

    setMobileSidebarOpen(false);

    setActiveThreadId(null);
    setMessages([]);
    setMessage("");
    setEditingMessageId(null);
    setOpenThreadMenuId(null);
    setRenamingThreadId(null);
    setRenameTitle("");
    setError("");

    textareaRef.current?.focus();
  };

  // =========================
  // OPEN EXISTING CHAT
  // =========================

  const openChat = async (threadId) => {
    if (!threadId) return;

    setMobileSidebarOpen(false);

    if (busy) stopGenerating();

    setOpenThreadMenuId(null);
    setRenamingThreadId(null);
    setRenameTitle("");

    setLoading(true);
    setActiveThreadId(threadId);
    setMessages([]);
    setMessage("");
    setEditingMessageId(null);
    setError("");

    try {
      const data = await request(`/chat/${threadId}`);
      setMessages(data.messages || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // =========================
  // UPDATE A MESSAGE
  // =========================

  const updateMessage = (id, updates) => {
    setMessages((previous) =>
      previous.map((item) =>
        item._id === id
          ? { ...item, ...updates }
          : item
      )
    );
  };

  // =========================
  // START EDITING
  // =========================

  const startEditing = (msg) => {
    if (busy) return;

    setEditingMessageId(msg._id);
    setMessage(msg.content || "");
    setError("");

    textareaRef.current?.focus();
  };

  const cancelEditing = () => {
    setEditingMessageId(null);
    setMessage("");
    textareaRef.current?.focus();
  };

  // =========================
  // STREAM REQUEST HANDLER
  // =========================

  const runStream = async ({
    endpoint,
    body,
    temporaryAssistantId,
    existingAssistantId = null,
    temporaryUser = null,
    mode = "send",
    previousMessages = null
  }) => {
    const controller = new AbortController();
    streamAbortRef.current = controller;

    let fullReply = "";
    let receivedDone = false;
    let streamThreadId = activeThreadId;

    const processEvent = (event) => {
      if (event.type === "meta") {
        if (event.threadId) {
          streamThreadId = event.threadId;
          setActiveThreadId(event.threadId);
        }
      }

      if (event.type === "token") {
        fullReply += event.content || "";
        setHasReceivedToken(true);

        const targetId =
          existingAssistantId || temporaryAssistantId;

        updateMessage(targetId, {
          content: fullReply
        });
      }

      if (event.type === "done") {
        receivedDone = true;

        if (event.threadId) {
          streamThreadId = event.threadId;
          setActiveThreadId(event.threadId);
        }

        const targetId =
          existingAssistantId || temporaryAssistantId;

        updateMessage(targetId, {
          _id: event.messageId || targetId,
          content: event.reply ?? fullReply
        });
      }

      if (event.type === "error") {
        throw new Error(event.message || "AI response failed.");
      }
    };

    try {
      const response = await fetch(`${API}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Request failed.");
      }

      await readSSEStream(response, processEvent);

      if (!receivedDone && !controller.signal.aborted) {
        throw new Error("The AI stream ended unexpectedly.");
      }

    } catch (err) {
      if (err.name === "AbortError") {
        if (!fullReply.trim()) {
          if (previousMessages) {
            setMessages(previousMessages);
          } else {
            setMessages((previous) =>
              previous.filter(
                (item) =>
                  item._id !== temporaryAssistantId &&
                  item._id !== temporaryUser?._id
              )
            );
          }
        }
      } else {
        console.error("Stream error:", err);

        if (previousMessages && !fullReply.trim()) {
          setMessages(previousMessages);
        }

        setError(err.message);
      }

    } finally {
      streamAbortRef.current = null;
      setSending(false);
      setRegenerating(false);
      setHasReceivedToken(false);

      await loadThreads();

      if (streamThreadId) {
        try {
          const data = await request(`/chat/${streamThreadId}`);
          setMessages(data.messages || []);
        } catch (refreshError) {
          console.error("Refresh error:", refreshError);
        }
      }

      textareaRef.current?.focus();
    }
  };

  // =========================
  // SEND / EDIT MESSAGE
  // =========================

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? message).trim();

    if (!text || busy) return;

    setError("");
    setSending(true);
    setHasReceivedToken(false);

    const previousMessages = [...messages];

    const temporaryUserId = `user-${Date.now()}`;
    const temporaryAssistantId = `assistant-${Date.now()}`;

    const temporaryUser = {
      _id: temporaryUserId,
      role: "user",
      content: text
    };

    const temporaryAssistant = {
      _id: temporaryAssistantId,
      role: "assistant",
      content: ""
    };

    const isEditing = Boolean(editingMessageId);

    if (isEditing) {
      const index = messages.findIndex(
        (item) => item._id === editingMessageId
      );

      if (index === -1) {
        setSending(false);
        setEditingMessageId(null);
        setMessage("");
        return;
      }

      const editedMessage = {
        ...messages[index],
        content: text
      };

      setMessages([
        ...messages.slice(0, index),
        editedMessage,
        temporaryAssistant
      ]);

    } else {
      setMessages((previous) => [
        ...previous,
        temporaryUser,
        temporaryAssistant
      ]);
    }

    setMessage("");
    setEditingMessageId(null);

    const endpoint = isEditing
      ? "/chat/edit-regenerate"
      : "/chat";

    const body = isEditing
      ? {
          threadId: activeThreadId,
          messageId: editingMessageId,
          content: text
        }
      : {
          message: text,
          ...(activeThreadId
            ? { threadId: activeThreadId }
            : {})
        };

    await runStream({
      endpoint,
      body,
      temporaryAssistantId,
      temporaryUser: isEditing ? null : temporaryUser,
      previousMessages
    });
  };

  // =========================
  // REGENERATE SPECIFIC RESPONSE
  // =========================

  const regenerateSpecificResponse = async (msg) => {
    if (busy || !msg?._id || !activeThreadId) return;

    const previousMessages = [...messages];

    setRegenerating(true);
    setError("");
    setHasReceivedToken(false);

    updateMessage(msg._id, {
      content: "",
      feedback: null
    });

    await runStream({
      endpoint: `/chat/regenerate/${msg._id}`,
      body: {},
      existingAssistantId: msg._id,
      previousMessages,
      mode: "regenerate"
    });
  };

  // =========================
  // REGENERATE LATEST RESPONSE
  // =========================

  const regenerateResponse = async () => {
    if (!activeThreadId || busy) return;

    const latestAssistant = [...messages]
      .reverse()
      .find((item) => item.role === "assistant");

    if (!latestAssistant) return;

    setRegenerating(true);
    setError("");
    setHasReceivedToken(false);

    const previousMessages = [...messages];

    updateMessage(latestAssistant._id, {
      content: "",
      feedback: null
    });

    await runStream({
      endpoint: "/chat/regenerate",
      body: { threadId: activeThreadId },
      existingAssistantId: latestAssistant._id,
      previousMessages,
      mode: "regenerate"
    });
  };

  // =========================
  // LIKE / DISLIKE
  // =========================

  const handleFeedback = async (msg, feedback) => {
    if (!msg?._id || busy) return;

    const previousFeedback = msg.feedback || null;

    updateMessage(msg._id, { feedback });

    try {
      const data = await request(
        `/chat/feedback/${msg._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ feedback })
        }
      );

      updateMessage(msg._id, {
        feedback: data.feedback
      });

    } catch (err) {
      updateMessage(msg._id, {
        feedback: previousFeedback
      });

      setError(err.message);
    }
  };

  // =========================
  // RENAME CHAT
  // =========================

  const startRenameChat = (thread) => {
    setOpenThreadMenuId(null);
    setRenamingThreadId(thread._id);
    setRenameTitle(getThreadTitle(thread));
    setError("");
  };

  const cancelRenameChat = () => {
    setRenamingThreadId(null);
    setRenameTitle("");
  };

  const saveRenameChat = async (threadId) => {
    const cleanTitle = renameTitle.trim();

    if (!cleanTitle) {
      setError("Chat title cannot be empty.");
      return;
    }

    if (cleanTitle.length > 60) {
      setError("Chat title cannot exceed 60 characters.");
      return;
    }

    try {
      const data = await request(
        `/chat/${threadId}/rename`,
        {
          method: "PATCH",
          body: JSON.stringify({
            title: cleanTitle
          })
        }
      );

      setThreads((previous) =>
        previous.map((thread) =>
          thread._id === threadId
            ? data.thread
            : thread
        )
      );

      cancelRenameChat();
      setOpenThreadMenuId(null);

    } catch (err) {
      setError(err.message);
    }
  };

  // =========================
  // PIN / UNPIN CHAT
  // =========================

  const togglePinChat = async (thread) => {
    if (!thread?._id) return;

    try {
      const data = await request(`/chat/${thread._id}/pin`, {
        method: "PATCH",
        body: JSON.stringify({
          isPinned: !thread.isPinned
        })
      });

      setThreads((previous) =>
        previous.map((item) =>
          item._id === thread._id ? data.thread : item
        )
      );

      setOpenThreadMenuId(null);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  };

  // =========================
  // DELETE CHAT
  // =========================

  const deleteChat = async (threadId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this conversation?"
    );

    if (!confirmed) return;

    if (activeThreadId === threadId && busy) {
      stopGenerating();
    }

    try {
      await request(`/chat/${threadId}`, {
        method: "DELETE"
      });

      setThreads((previous) =>
        previous.filter(
          (thread) => thread._id !== threadId
        )
      );

      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setMessages([]);
        setMessage("");
        setEditingMessageId(null);
      }

      if (renamingThreadId === threadId) {
        cancelRenameChat();
      }

      setOpenThreadMenuId(null);

    } catch (err) {
      setError(err.message);
    }
  };

  // =========================
  // SUGGESTIONS
  // =========================

  const suggestions = [
    {
      icon: <Lightbulb size={22} />,
      title: "Explain something",
      description: "Make complex topics simple",
      prompt: "Explain Artificial Intelligence in simple words."
    },
    {
      icon: <Code2 size={22} />,
      title: "Write code",
      description: "Generate and debug code",
      prompt: "Write a C++ program to reverse a linked list."
    },
    {
      icon: <BookOpen size={22} />,
      title: "Study help",
      description: "Learn concepts step by step",
      prompt: "Explain Dynamic Programming with an example."
    },
    {
      icon: <Rocket size={22} />,
      title: "Brainstorm ideas",
      description: "Explore creative possibilities",
      prompt: "Suggest some innovative AI and ML project ideas."
    }
  ];

  // =========================
  // KEYBOARD
  // =========================

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }

    if (e.key === "Escape" && editingMessageId) {
      cancelEditing();
    }

    if (e.key === "Escape" && mobileSidebarOpen) {
      setMobileSidebarOpen(false);
    }
  };

  // =========================
  // SIDEBAR TOGGLE
  // =========================

  const toggleSidebar = () => {
    if (window.innerWidth <= 650) {
      setMobileSidebarOpen((previous) => !previous);
    } else {
      setSidebarCollapsed((previous) => !previous);
    }
  };

  // =========================
  // THREAD TITLE
  // =========================

  const getThreadTitle = (thread) =>
    thread.title ||
    thread.name ||
    thread.firstMessage ||
    "New Conversation";

  // =========================
  // CHAT DATE FORMATTER
  // =========================

  const formatChatDate = (dateValue) => {
    if (!dateValue) return "";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return "";

    const today = new Date();

    if (date.toDateString() === today.toDateString()) {
      return `Today · ${date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      })}`;
    }

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === yesterday.toDateString()) {
      return "Yesterday";
    }

    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  };

  // =========================
  // FILTERED CHAT SEARCH
  // =========================

  const filteredThreads = threads
    .filter((thread) =>
      getThreadTitle(thread)
        .toLowerCase()
        .includes(chatSearch.trim().toLowerCase())
    )
    .sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }

      return (
        new Date(b.updatedAt || 0) -
        new Date(a.updatedAt || 0)
      );
    });

  // =========================
  // AUTH SCREEN
  // =========================

  if (!token || authMode === "reset") {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-logo">Σ</div>

          {authMode === "forgot" ? (
            <>
              <h1>Forgot password?</h1>

              <p className="auth-subtitle">
                Enter your registered email address and we'll send you a
                password reset link.
              </p>

              <form onSubmit={handleForgotPassword}>
                <div className="form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    placeholder="Enter your registered email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                {error && <p className="error-message">{error}</p>}

                {forgotMessage && (
                  <p
                    className="success-message"
                    role="status"
                    style={{
                      color: "#22a06b",
                      fontSize: "13px",
                      lineHeight: 1.5
                    }}
                  >
                    {forgotMessage}
                  </p>
                )}

                <button
                  type="submit"
                  className="auth-submit-btn"
                  disabled={authLoading}
                >
                  {authLoading ? "Sending..." : "Send Reset Link"}
                </button>
              </form>

              <p className="auth-switch">
                Remember your password?
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setIsRegister(false);
                    setError("");
                    setForgotMessage("");
                  }}
                >
                  {" "}Back to Sign In
                </button>
              </p>
            </>
          ) : authMode === "reset" ? (
            <>
              <h1>Reset your password</h1>

              <p className="auth-subtitle">
                Create a new password for your SIGMAgpt account.
              </p>

              <form onSubmit={handleResetPassword}>
                <div className="form-group">
                  <label>New Password</label>

                  <div className="password-input-wrapper">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      placeholder="Enter new password (minimum 8 characters)"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      minLength={8}
                      autoComplete="new-password"
                      required
                    />

                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() =>
                        setShowNewPassword((previous) => !previous)
                      }
                      aria-label={
                        showNewPassword ? "Hide password" : "Show password"
                      }
                      title={
                        showNewPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showNewPassword ? (
                        <Eye size={19} />
                      ) : (
                        <EyeOff size={19} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="form-group">
                  <label>Confirm New Password</label>

                  <div className="password-input-wrapper">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Confirm your new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      minLength={8}
                      autoComplete="new-password"
                      required
                    />

                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() =>
                        setShowConfirmPassword((previous) => !previous)
                      }
                      aria-label={
                        showConfirmPassword ? "Hide password" : "Show password"
                      }
                      title={
                        showConfirmPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showConfirmPassword ? (
                        <Eye size={19} />
                      ) : (
                        <EyeOff size={19} />
                      )}
                    </button>
                  </div>
                </div>

                {error && <p className="error-message">{error}</p>}

                <button
                  type="submit"
                  className="auth-submit-btn"
                  disabled={authLoading || !resetToken}
                >
                  {authLoading ? "Resetting..." : "Reset Password"}
                </button>
              </form>

              {!resetToken && (
                <p className="error-message">
                  This reset link is invalid. Please request a new password
                  reset link.
                </p>
              )}

              <p className="auth-switch">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("forgot");
                    setError("");
                    setForgotMessage("");
                  }}
                >
                  Request a new reset link
                </button>
              </p>
            </>
          ) : (
            <>
              <h1>
                {isRegister ? "Create your account" : "Welcome back"}
              </h1>

              <p className="auth-subtitle">
                {isRegister
                  ? "Join SIGMAgpt and start exploring."
                  : "Sign in to continue to SIGMAgpt."}
              </p>

              <form onSubmit={handleAuth}>
                {isRegister && (
                  <div className="form-group">
                    <label>Full Name</label>
                    <input
                      type="text"
                      placeholder="Enter your name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Password</label>

                  <div className="password-input-wrapper">
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />

                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() =>
                        setShowPassword((previous) => !previous)
                      }
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      title={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? (
                        <Eye size={19} />
                      ) : (
                        <EyeOff size={19} />
                      )}
                    </button>
                  </div>
                </div>

                {!isRegister && (
                  <div
                    style={{
                      textAlign: "right",
                      marginTop: "-8px",
                      marginBottom: "16px"
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode("forgot");
                        setError("");
                        setForgotMessage("");
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--accent-color, #8b7cff)",
                        cursor: "pointer",
                        font: "inherit",
                        fontSize: "13px",
                        padding: "4px 0"
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                {error && <p className="error-message">{error}</p>}

                {forgotMessage && (
                  <p
                    className="success-message"
                    role="status"
                    style={{
                      color: "#22a06b",
                      fontSize: "13px",
                      lineHeight: 1.5
                    }}
                  >
                    {forgotMessage}
                  </p>
                )}

                <button
                  type="submit"
                  className="auth-submit-btn"
                  disabled={authLoading}
                >
                  {authLoading
                    ? "Please wait..."
                    : isRegister
                      ? "Create Account"
                      : "Sign In"}
                </button>
              </form>

              <p className="auth-switch">
                {isRegister
                  ? "Already have an account?"
                  : "Don't have an account?"}

                <button
                  type="button"
                  onClick={() => {
                    setIsRegister(!isRegister);
                    setAuthMode(isRegister ? "login" : "register");
                    setShowPassword(false);
                    setPassword("");
                    setError("");
                    setForgotMessage("");
                  }}
                >
                  {isRegister ? " Sign In" : " Create Account"}
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  // =========================
  // MAIN APPLICATION
  // =========================

  return (
    <div className={`app-container ${theme}-theme`}>

      {/* COLLAPSIBLE SIDEBAR */}

      <aside
        className={`sidebar ${
          sidebarCollapsed
            ? "sidebar-collapsed"
            : "sidebar-expanded"
        } ${
          mobileSidebarOpen ? "mobile-sidebar-open" : ""
        }`}
      >

        <div className="sidebar-top">
          <div className="brand">
            <span className="brand-icon">Σ</span>
            <span className="brand-name">SIGMAgpt</span>
          </div>

          <button
            className="new-chat-btn"
            onClick={newChat}
            type="button"
            title="New Chat"
          >
            <span>
              <Plus size={18} />
            </span>
            <span className="new-chat-label">New Chat</span>
          </button>
        </div>

        {/* CHAT HISTORY + SEARCH */}

        <div className="sidebar-section">
          <p className="sidebar-heading">YOUR CHATS</p>

          <div className="chat-search-box">
            <span className="chat-search-icon">
              <Search size={17} />
            </span>

            <input
              type="text"
              className="chat-search-input"
              placeholder="Search your chats..."
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              aria-label="Search your conversations"
            />

            {chatSearch && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => setChatSearch("")}
                title="Clear search"
                aria-label="Clear search"
              >
                <X size={17} />
              </button>
            )}
          </div>

          {/* CHAT LIST */}

          <div className="chat-history">
            {filteredThreads.length === 0 ? (
              <p className="empty-history">
                {threads.length === 0
                  ? "Your conversations will appear here."
                  : "No matching conversations found."}
              </p>
            ) : (
              filteredThreads.map((thread) => (
                <div
                  className={`history-item ${
                    activeThreadId === thread._id ? "active" : ""
                  }`}
                  key={thread._id}
                >
                  {renamingThreadId === thread._id ? (
                    <div className="rename-chat-form">
                      <input
                        type="text"
                        className="rename-chat-input"
                        value={renameTitle}
                        maxLength={60}
                        autoFocus
                        onChange={(e) =>
                          setRenameTitle(e.target.value)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            saveRenameChat(thread._id);
                          }

                          if (e.key === "Escape") {
                            cancelRenameChat();
                          }
                        }}
                        aria-label="Rename conversation"
                      />

                      <button
                        type="button"
                        className="rename-save-btn"
                        onClick={() => saveRenameChat(thread._id)}
                        title="Save name"
                      >
                        Save
                      </button>

                      <button
                        type="button"
                        className="rename-cancel-btn"
                        onClick={cancelRenameChat}
                        title="Cancel"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        className="history-title"
                        type="button"
                        onClick={() => openChat(thread._id)}
                        title={getThreadTitle(thread)}
                      >
                        <span>
                          <MessageCircle size={17} />
                        </span>

                        <div className="history-text">

                          {thread.isPinned && (
                            <span
                              className="pinned-indicator"
                              title="Pinned"
                            >
                              <Pin size={14} />
                            </span>
                          )}

                          <span className="history-title-text">
                            {getThreadTitle(thread)}
                          </span>

                          <span className="history-date">
                            {formatChatDate(thread.updatedAt)}
                          </span>
                        </div>
                      </button>

                      <div className="history-menu-wrapper">
                        <button
                          type="button"
                          className="history-menu-btn"
                          onClick={() =>
                            setOpenThreadMenuId((previous) =>
                              previous === thread._id
                                ? null
                                : thread._id
                            )
                          }
                          title="Chat options"
                          aria-label="Chat options"
                          aria-expanded={
                            openThreadMenuId === thread._id
                          }
                        >
                          ...
                        </button>

                        {openThreadMenuId === thread._id && (
                          <div className="history-context-menu">

                            <button
                              type="button"
                              onClick={() => startRenameChat(thread)}
                            >
                              <Pencil size={15} />
                              Rename
                            </button>

                            <button
                              type="button"
                              onClick={() => togglePinChat(thread)}
                            >
                              <Pin size={14} />
                              {thread.isPinned ? "Unpin" : "Pin"}
                            </button>

                            <button
                              type="button"
                              className="history-menu-delete"
                              onClick={() => {
                                setOpenThreadMenuId(null);
                                deleteChat(thread._id);
                              }}
                            >
                              <X size={17} />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* SIDEBAR BOTTOM */}

        <div className="sidebar-bottom">

          <button
            className="theme-toggle"
            onClick={toggleTheme}
            type="button"
            title="Toggle theme"
          >
            {theme === "dark" ? (
              <>
                <Sun size={17} />
                Light Mode
              </>
            ) : (
              <>
                <Moon size={17} />
                Dark Mode
              </>
            )}
          </button>

          <div className="profile-section">

            <div className="profile-avatar">
              {(user?.name || user?.email || "S")
                .charAt(0)
                .toUpperCase()}
            </div>

            <div className="profile-info">
              <p>{user?.name || "SIGMA User"}</p>
              <span>Free Plan</span>
            </div>

            <button
              className="logout-btn"
              onClick={logout}
              title="Logout"
              type="button"
            >
              <LogOut size={17} />
            </button>

          </div>
        </div>
      </aside>

      {/* MOBILE BACKDROP */}

      {mobileSidebarOpen && (
        <div
          className="mobile-sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* MAIN CONTENT */}

      <main className="main-content">

        <header className="topbar">

          <div className="topbar-left">

            <button
              type="button"
              className="mobile-menu-btn"
              onClick={toggleSidebar}
              aria-label={
                mobileSidebarOpen
                  ? "Close sidebar"
                  : sidebarCollapsed
                    ? "Expand sidebar"
                    : "Collapse sidebar"
              }
              aria-expanded={
                window.innerWidth <= 650
                  ? mobileSidebarOpen
                  : !sidebarCollapsed
              }
              title="Toggle sidebar"
            >
              <Menu size={21} />
            </button>

            <div className="mobile-brand">Σ SIGMAgpt</div>

          </div>

          <div className="topbar-right">
            <span className="online-indicator"></span>
            <span>AI Assistant</span>

            <button
              type="button"
              className="topbar-logout-btn"
              onClick={logout}
              title="Logout from SIGMAgpt"
            >
              <LogOut size={17} />
              Logout
            </button>
          </div>
        </header>

        {error && (
          <div className="app-error">
            <span>{error}</span>
            <button
              onClick={() => setError("")}
              type="button"
              aria-label="Close error"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* WELCOME SCREEN */}

        {messages.length === 0 && !loading ? (
          <div className="welcome-screen">

            <div className="welcome-content">
              <div className="welcome-logo">Σ</div>

              <h1>
                What can I help you <span>with?</span>
              </h1>

              <p className="welcome-description">
                Your intelligent AI assistant for learning,
                coding, creating and exploring ideas.
              </p>

              <div className="suggestion-grid">
                {suggestions.map((item) => (
                  <button
                    className="suggestion-card"
                    key={item.title}
                    type="button"
                    onClick={() => sendMessage(item.prompt)}
                    disabled={busy}
                  >
                    <span className="suggestion-icon">
                      {item.icon}
                    </span>

                    <span className="suggestion-title">
                      {item.title}
                    </span>

                    <span className="suggestion-description">
                      {item.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (

          /* MESSAGES CONTAINER */

          <div className="messages-container">

            {loading ? (
              <div className="loading-history">
                Loading conversation...
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  className={`message-row ${
                    msg.role === "user"
                      ? "user-message"
                      : "assistant-message"
                  }`}
                  key={msg._id}
                >
                  <div className="message-avatar">
                    {msg.role === "user" ? "S" : "Σ"}
                  </div>

                  <div className="message-body">

                    <div className="message-sender">
                      {msg.role === "user" ? "You" : "SIGMAgpt"}
                    </div>

                    <MessageContent
                      content={msg.content || ""}
                      role={msg.role}
                      feedback={msg.feedback}
                      onFeedback={(value) =>
                        handleFeedback(msg, value)
                      }
                      onRegenerate={() =>
                        regenerateSpecificResponse(msg)
                      }
                      showRegenerate={
                        msg.role === "assistant" &&
                        Boolean(msg._id) &&
                        !busy
                      }
                      onEdit={() => startEditing(msg)}
                      showEdit={
                        msg.role === "user" &&
                        Boolean(msg._id) &&
                        !busy
                      }
                      disabled={busy}
                    />

                  </div>
                </div>
              ))
            )}

            {(sending && !hasReceivedToken || regenerating) && (
              <div className="typing-indicator">
                <span></span>
                <span></span>
                <span></span>

                <p>
                  {regenerating
                    ? "Regenerating response..."
                    : "SIGMAgpt is thinking..."}
                </p>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}

        {/* CHAT INPUT */}

        <div className="input-area">

          {editingMessageId && (
            <div className="editing-banner">
              <span>
                <Pencil size={15} />
                Editing your message
              </span>

              <button
                type="button"
                onClick={cancelEditing}
              >
                Cancel
              </button>
            </div>
          )}

          <div className="chat-input-wrapper">

            <textarea
              ref={textareaRef}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                editingMessageId
                  ? "Edit your message..."
                  : "Message SIGMAgpt..."
              }
              rows={1}
              disabled={busy}
            />

            <button
              type="button"
              className={`voice-input-btn ${
                isListening ? "voice-listening" : ""
              }`}
              onClick={toggleVoiceInput}
              disabled={busy}
              title={
                isListening
                  ? "Stop voice input"
                  : "Speak your message"
              }
              aria-label={
                isListening
                  ? "Stop voice input"
                  : "Start voice input"
              }
            >
              {isListening ? (
                <Square size={17} />
              ) : (
                <Mic size={18} />
              )}
            </button>

            {busy ? (
              <button
                className="send-button stop-button"
                type="button"
                onClick={stopGenerating}
                title="Stop generating"
              >
                <Square size={15} />
              </button>
            ) : (
              <button
                className="send-button"
                type="button"
                onClick={() => sendMessage()}
                disabled={!message.trim()}
                title={editingMessageId ? "Save edit" : "Send message"}
              >
                {editingMessageId ? (
                  <Check size={17} />
                ) : (
                  <ArrowUp size={18} />
                )}
              </button>
            )}

          </div>

          {isListening && (
            <p className="voice-status">
              <Mic size={15} />
              Listening... Speak now. Click the microphone to stop.
            </p>
          )}

          <p className="input-disclaimer">
            SIGMAgpt can make mistakes. Verify important information.
          </p>

        </div>
      </main>
    </div>
  );
}

export default App;

