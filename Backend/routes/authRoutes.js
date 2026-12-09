const express = require("express");
const router = express.Router();
const {
    registerUser,
    verifyEmail,
    resendOTP,
    loginUser,
    logoutUser,
    getUsers,
    googleAuth
} = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");
const { admin } = require("../middleware/adminMiddleware");
const { rateLimit } = require("../middleware/rateLimit");

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: "Too many attempts. Please wait a few minutes and try again." });
const otpLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, message: "Too many code requests. Please wait a few minutes." });

router.post("/register", otpLimiter, registerUser);
router.post("/verify-email", authLimiter, verifyEmail);
router.post("/resend-otp", otpLimiter, resendOTP);
router.post("/login", authLimiter, loginUser);
router.post("/logout", logoutUser);
router.post("/google", authLimiter, googleAuth);
router.get("/users", protect, admin, getUsers);

module.exports = router;
