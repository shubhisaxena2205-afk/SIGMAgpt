
const express = require("express");
const rateLimit = require("express-rate-limit");

const router = express.Router();

const {
    registerUser,
    loginUser
} = require("../controllers/authController");

const protect = require("../middleware/authMiddleware");

// Limit repeated login/register attempts
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many authentication attempts. Please try again after 15 minutes."
    }
});

// Public routes
router.post("/register", authLimiter, registerUser);
router.post("/login", authLimiter, loginUser);

// Protected profile test route
router.get("/profile", protect, (req, res) => {
    res.status(200).json({
        success: true,
        message: "Protected route accessed successfully!",
        userId: req.user.id
    });
});

module.exports = router;

