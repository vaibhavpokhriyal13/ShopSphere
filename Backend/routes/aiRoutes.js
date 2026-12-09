const express = require("express");
const router = express.Router();
const { optionalAuth } = require("../middleware/authMiddleware");
const { rateLimit } = require("../middleware/rateLimit");
const { chatWithAI } = require("../controllers/aiController");

const chatLimiter = rateLimit({ windowMs: 60 * 1000, max: 15, message: "You're sending messages too quickly. Please wait a moment." });

router.post("/chat", chatLimiter, optionalAuth, chatWithAI);

module.exports = router;
