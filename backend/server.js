
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const connectDB = require("./config/db");
const chatRoutes = require("./routes/chatroutes");
const authRoutes = require("./routes/authRoutes");

const app = express();

// Validate required environment variables
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    console.error("JWT_SECRET must exist and contain at least 32 characters.");
    process.exit(1);
}

const PORT = process.env.PORT || 5000;

// Security headers
app.use(helmet());

// CORS configuration
const allowedOrigins = (
    process.env.FRONTEND_URL || "http://localhost:5173"
)
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests without Origin, such as Postman/server-to-server.
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Origin not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));

// Limit incoming JSON payload size
app.use(express.json({ limit: "10kb" }));

// General API rate limiter
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many requests. Please try again later."
    }
});

app.use("/api", apiLimiter);

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/chat", chatRoutes);

// Home route
app.get("/", (req, res) => {
    res.send("Welcome to SIGMAgpt Backend!");
});

// Health check
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "SIGMAgpt server is running!",
        status: "OK"
    });
});

// Centralized error handler
app.use((error, req, res, next) => {

    // Request body exceeds 10 KB
    if (error.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "Request body too large. Maximum allowed size is 10 KB."
        });
    }

    // Malformed JSON
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON request body"
        });
    }

    // Unauthorized CORS origin
    if (error.message === "Origin not allowed by CORS") {
        return res.status(403).json({
            success: false,
            message: "Origin not allowed"
        });
    }

    console.error("Server Error:", error.message);

    return res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

// Start server after database connection
const startServer = async () => {
    try {
        await connectDB();

        app.listen(PORT, () => {
            console.log(`SIGMAgpt server running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();

