
const mongoose = require("mongoose");

const threadSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            default: "New Chat",
            trim: true
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        isPinned: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

const Thread = mongoose.model("Thread", threadSchema);

module.exports = Thread;
