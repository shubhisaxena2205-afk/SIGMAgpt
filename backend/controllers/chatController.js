
const Groq = require("groq-sdk");
const mongoose = require("mongoose");

const Thread = require("../models/thread");
const Message = require("../models/message");

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

const GROQ_MODEL =
  process.env.GROQ_MODEL || "openai/gpt-oss-120b";

const systemPrompt = {
  role: "system",
  content:
    "You are SIGMAgpt, a helpful and intelligent AI assistant. " +
    "Give accurate, clear and concise answers. " +
    "Use markdown formatting when useful. " +
    "For code, use properly formatted markdown code blocks."
};

// =========================
// COMMON HELPERS
// =========================

function prepareHistory(history) {
  return [
    systemPrompt,
    ...history.map((msg) => ({
      role: msg.role,
      content: msg.content
    }))
  ];
}

function sendEvent(res, data) {
  if (!res.writableEnded && !res.destroyed) {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  }
}

function setSSEHeaders(res) {
  res.status(200);
  res.setHeader(
    "Content-Type",
    "text/event-stream; charset=utf-8"
  );
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
}

function isAbortError(error) {
  return (
    error.name === "AbortError" ||
    error.name === "APIUserAbortError"
  );
}

function getGroqErrorMessage(error) {
  console.error("Groq API Error:", error.message);

  if (error.status === 401) {
    return "Invalid Groq API key. Check your .env file.";
  }

  if (error.status === 429) {
    return "Groq rate limit reached. Please try again shortly.";
  }

  if (error.status === 400 || error.status === 404) {
    return "Groq model configuration error. Check GROQ_MODEL.";
  }

  return "AI service is temporarily unavailable. Please try again.";
}

function handleGroqError(error, res) {
  const message = getGroqErrorMessage(error);

  const status = [400, 401, 404, 429].includes(error.status)
    ? error.status
    : 503;

  return res.status(status).json({
    success: false,
    message
  });
}

function isValidId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

async function getOwnedThread(threadId, userId) {
  if (!isValidId(threadId)) return null;

  return Thread.findOne({
    _id: threadId,
    userId
  });
}

function watchDisconnect(res, controller) {
  let disconnected = false;

  res.on("close", () => {
    if (!res.writableEnded) {
      disconnected = true;
      controller.abort();
    }
  });

  return () => disconnected;
}

// =========================
// COMMON STREAM GENERATOR
// =========================

async function streamAssistantResponse({
  req,
  res,
  thread,
  history,
  assistantMessage = null,
  createNewMessage = true
}) {
  const controller = new AbortController();

  let fullReply = "";
  let disconnected = false;
  let saved = false;

  const isDisconnected = watchDisconnect(res, controller);

  setSSEHeaders(res);

  sendEvent(res, {
    type: "meta",
    threadId: thread._id.toString(),
    messageId: assistantMessage?._id?.toString() || null
  });

  try {
    const stream = await groq.chat.completions.create(
      {
        messages: prepareHistory(history),
        model: GROQ_MODEL,
        temperature: 0.7,
        max_tokens: 1024,
        stream: true
      },
      {
        signal: controller.signal
      }
    );

    for await (const chunk of stream) {
      if (isDisconnected()) {
        disconnected = true;
        break;
      }

      const token =
        chunk.choices?.[0]?.delta?.content || "";

      if (token) {
        fullReply += token;

        sendEvent(res, {
          type: "token",
          content: token
        });
      }
    }

    if (fullReply.trim()) {
      if (assistantMessage) {
        assistantMessage.content = fullReply;
        assistantMessage.feedback = null;
        await assistantMessage.save();
      } else if (createNewMessage) {
        assistantMessage = await Message.create({
          threadId: thread._id,
          role: "assistant",
          content: fullReply
        });
      }

      saved = true;
    }

    thread.updatedAt = new Date();
    await thread.save();

    if (!disconnected) {
      sendEvent(res, {
        type: "done",
        threadId: thread._id.toString(),
        messageId: assistantMessage?._id?.toString() || null,
        reply: fullReply
      });

      res.end();
    }

  } catch (error) {
    if (isAbortError(error)) {
      if (fullReply.trim() && !saved) {
        try {
          if (assistantMessage) {
            assistantMessage.content = fullReply;
            assistantMessage.feedback = null;
            await assistantMessage.save();
          } else if (createNewMessage) {
            await Message.create({
              threadId: thread._id,
              role: "assistant",
              content: fullReply
            });
          }

          thread.updatedAt = new Date();
          await thread.save();
        } catch (saveError) {
          console.error("Partial response save error:", saveError);
        }
      }

      return;
    }

    console.error("Streaming error:", error);

    if (!res.headersSent) {
      return handleGroqError(error, res);
    }

    sendEvent(res, {
      type: "error",
      message: getGroqErrorMessage(error)
    });

    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
  }
}

// =========================
// SEND NEW MESSAGE
// =========================

const generateResponse = async (req, res) => {
  try {
    const { message, threadId } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message cannot be empty."
      });
    }

    if (!process.env.GROQ_API_KEY) {
      return res.status(500).json({
        success: false,
        message: "GROQ_API_KEY is missing from backend .env."
      });
    }

    let thread;

    if (threadId) {
      thread = await getOwnedThread(threadId, req.user.id);

      if (!thread) {
        return res.status(404).json({
          success: false,
          message: "Chat not found."
        });
      }
    } else {
      thread = await Thread.create({
        userId: req.user.id,
        title: message.trim().slice(0, 40)
      });
    }

    await Message.create({
      threadId: thread._id,
      role: "user",
      content: message.trim()
    });

    const history = await Message.find({
      threadId: thread._id
    })
      .sort({ createdAt: 1, _id: 1 })
      .limit(20);

    await streamAssistantResponse({
      req,
      res,
      thread,
      history
    });

  } catch (error) {
    console.error("Generate response error:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Unable to generate response."
      });
    }
  }
};

// =========================
// REGENERATE LATEST RESPONSE
// =========================

const regenerateResponse = async (req, res) => {
  try {
    const { threadId } = req.body;

    if (!threadId) {
      return res.status(400).json({
        success: false,
        message: "Thread ID is required."
      });
    }

    const thread = await getOwnedThread(
      threadId,
      req.user.id
    );

    if (!thread) {
      return res.status(404).json({
        success: false,
        message: "Chat not found."
      });
    }

    const lastMessages = await Message.find({
      threadId: thread._id
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(2);

    if (
      lastMessages.length < 2 ||
      lastMessages[0].role !== "assistant" ||
      lastMessages[1].role !== "user"
    ) {
      return res.status(400).json({
        success: false,
        message: "No assistant response available to regenerate."
      });
    }

    const assistantMessage = lastMessages[0];
    const userMessage = lastMessages[1];

    const history = await Message.find({
      threadId: thread._id,
      $or: [
        { createdAt: { $lt: userMessage.createdAt } },
        {
          createdAt: userMessage.createdAt,
          _id: { $lte: userMessage._id }
        }
      ]
    })
      .sort({ createdAt: 1, _id: 1 })
      .limit(20);

    await streamAssistantResponse({
      req,
      res,
      thread,
      history,
      assistantMessage,
      createNewMessage: false
    });

  } catch (error) {
    console.error("Regenerate error:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Unable to regenerate response."
      });
    }
  }
};

// =========================
// REGENERATE A SPECIFIC RESPONSE
// =========================

const regenerateSpecificResponse = async (req, res) => {
  try {
    const { messageId } = req.params;

    if (!isValidId(messageId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID."
      });
    }

    const assistantMessage = await Message.findOne({
      _id: messageId,
      role: "assistant"
    });

    if (!assistantMessage) {
      return res.status(404).json({
        success: false,
        message: "Assistant message not found."
      });
    }

    const thread = await getOwnedThread(
      assistantMessage.threadId,
      req.user.id
    );

    if (!thread) {
      return res.status(404).json({
        success: false,
        message: "Chat not found."
      });
    }

    const userMessage = await Message.findOne({
      threadId: thread._id,
      role: "user",
      createdAt: { $lte: assistantMessage.createdAt }
    }).sort({ createdAt: -1, _id: -1 });

    if (!userMessage) {
      return res.status(400).json({
        success: false,
        message: "Original user message not found."
      });
    }

    const history = await Message.find({
      threadId: thread._id,
      $or: [
        { createdAt: { $lt: userMessage.createdAt } },
        {
          createdAt: userMessage.createdAt,
          _id: { $lte: userMessage._id }
        }
      ]
    })
      .sort({ createdAt: 1, _id: 1 })
      .limit(20);

    await streamAssistantResponse({
      req,
      res,
      thread,
      history,
      assistantMessage,
      createNewMessage: false
    });

  } catch (error) {
    console.error("Specific regenerate error:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Unable to regenerate this response."
      });
    }
  }
};

// =========================
// EDIT MESSAGE AND REGENERATE
// =========================

const editAndRegenerate = async (req, res) => {
  try {
    const { threadId, messageId, content } = req.body;

    if (!threadId || !messageId || !content?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Thread ID, message ID and content are required."
      });
    }

    if (!isValidId(messageId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID."
      });
    }

    const thread = await getOwnedThread(
      threadId,
      req.user.id
    );

    if (!thread) {
      return res.status(404).json({
        success: false,
        message: "Chat not found."
      });
    }

    const userMessage = await Message.findOne({
      _id: messageId,
      threadId: thread._id,
      role: "user"
    });

    if (!userMessage) {
      return res.status(404).json({
        success: false,
        message: "User message not found."
      });
    }

    userMessage.content = content.trim();
    await userMessage.save();

    await Message.deleteMany({
      threadId: thread._id,
      $or: [
        { createdAt: { $gt: userMessage.createdAt } },
        {
          createdAt: userMessage.createdAt,
          _id: { $gt: userMessage._id }
        }
      ]
    });

    const history = await Message.find({
      threadId: thread._id,
      $or: [
        { createdAt: { $lt: userMessage.createdAt } },
        {
          createdAt: userMessage.createdAt,
          _id: { $lte: userMessage._id }
        }
      ]
    })
      .sort({ createdAt: 1, _id: 1 })
      .limit(20);

    thread.updatedAt = new Date();
    await thread.save();

    await streamAssistantResponse({
      req,
      res,
      thread,
      history
    });

  } catch (error) {
    console.error("Edit and regenerate error:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Unable to edit and regenerate message."
      });
    }
  }
};

// =========================
// LIKE / DISLIKE FEEDBACK
// =========================

const updateFeedback = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { feedback } = req.body;

    if (!isValidId(messageId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message ID."
      });
    }

    if (!["like", "dislike", null].includes(feedback)) {
      return res.status(400).json({
        success: false,
        message: "Feedback must be like, dislike or null."
      });
    }

    const message = await Message.findOne({
      _id: messageId,
      role: "assistant"
    });

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Assistant message not found."
      });
    }

    const thread = await getOwnedThread(
      message.threadId,
      req.user.id
    );

    if (!thread) {
      return res.status(404).json({
        success: false,
        message: "Chat not found."
      });
    }

    message.feedback = feedback;
    await message.save();

    return res.status(200).json({
      success: true,
      feedback: message.feedback,
      message: "Feedback saved successfully."
    });

  } catch (error) {
    console.error("Feedback error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save feedback."
    });
  }
};

// =========================
// GET USER THREADS
// =========================

const getUserThreads = async (req, res) => {
  try {
    const threads = await Thread.find({
      userId: req.user.id
    }).sort({
      isPinned: -1,
      updatedAt: -1
    });

    return res.status(200).json({
      success: true,
      threads
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch chat history."
    });
  }
};

// =========================
// GET THREAD MESSAGES
// =========================

const getThreadMessages = async (req, res) => {
  try {
    const thread = await getOwnedThread(
      req.params.threadId,
      req.user.id
    );

    if (!thread) {
      return res.status(404).json({
        success: false,
        message: "Chat not found."
      });
    }

    const messages = await Message.find({
      threadId: thread._id
    }).sort({ createdAt: 1, _id: 1 });

    return res.status(200).json({
      success: true,
      messages
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch messages."
    });
  }
};

// =========================
// RENAME THREAD
// =========================

const renameThread = async (req, res) => {
  try {
    const { threadId } = req.params;
    const { title } = req.body;

    if (!isValidId(threadId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid chat ID."
      });
    }

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Chat title cannot be empty."
      });
    }

    const cleanTitle = title.trim();

    if (cleanTitle.length > 60) {
      return res.status(400).json({
        success: false,
        message: "Chat title cannot exceed 60 characters."
      });
    }

    const thread = await Thread.findOneAndUpdate(
      {
        _id: threadId,
        userId: req.user.id
      },
      {
        $set: { title: cleanTitle }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!thread) {
      return res.status(404).json({
        success: false,
        message: "Chat not found."
      });
    }

    return res.status(200).json({
      success: true,
      thread,
      message: "Chat renamed successfully."
    });

  } catch (error) {
    console.error("Rename thread error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to rename chat."
    });
  }
};

// =========================
// PIN / UNPIN THREAD
// =========================

const togglePinThread = async (req, res) => {
  try {
    const { threadId } = req.params;
    const { isPinned } = req.body;

    if (!isValidId(threadId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid chat ID."
      });
    }

    if (typeof isPinned !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isPinned must be true or false."
      });
    }

    const thread = await Thread.findOneAndUpdate(
      {
        _id: threadId,
        userId: req.user.id
      },
      {
        $set: { isPinned }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!thread) {
      return res.status(404).json({
        success: false,
        message: "Chat not found."
      });
    }

    return res.status(200).json({
      success: true,
      thread,
      message: isPinned
        ? "Chat pinned successfully."
        : "Chat unpinned successfully."
    });

  } catch (error) {
    console.error("Pin thread error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update pin status."
    });
  }
};

// =========================
// DELETE THREAD
// =========================

const deleteThread = async (req, res) => {
  try {
    const thread = await Thread.findOneAndDelete({
      _id: req.params.threadId,
      userId: req.user.id
    });

    if (!thread) {
      return res.status(404).json({
        success: false,
        message: "Chat not found."
      });
    }

    await Message.deleteMany({
      threadId: thread._id
    });

    return res.status(200).json({
      success: true,
      message: "Chat deleted successfully."
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete chat."
    });
  }
};

module.exports = {
  generateResponse,
  regenerateResponse,
  regenerateSpecificResponse,
  editAndRegenerate,
  updateFeedback,
  getUserThreads,
  getThreadMessages,
  deleteThread,
  renameThread,
  togglePinThread
};
