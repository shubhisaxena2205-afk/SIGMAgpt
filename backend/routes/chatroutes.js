
const express = require("express");
const router = express.Router();

const {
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
} = require("../controllers/chatController");

const protect = require("../middleware/authMiddleware");

// Send new message
router.post("/", protect, generateResponse);

// Regenerate latest assistant response
router.post("/regenerate", protect, regenerateResponse);

// Regenerate a particular assistant response
router.post("/regenerate/:messageId", protect, regenerateSpecificResponse);

// Edit a user message and regenerate its response
router.post("/edit-regenerate", protect, editAndRegenerate);

// Like / Dislike assistant response
router.patch("/feedback/:messageId", protect, updateFeedback);

// Get all chat threads
router.get("/threads", protect, getUserThreads);

// Rename a chat thread
router.patch("/:threadId/rename", protect, renameThread);

// Pin / Unpin a chat thread
router.patch("/:threadId/pin", protect, togglePinThread);

// Get messages of a specific thread
router.get("/:threadId", protect, getThreadMessages);

// Delete a chat thread
router.delete("/:threadId", protect, deleteThread);

module.exports = router;
