const crypto = require("crypto");
const User = require("../model/User");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

const sendEmail = require("../utils/sendEmail");
const { EMAIL_RE, normalizeEmail } = require("../utils/helpers");
const { DEMO_EMAIL, demoEnabled, isDemoUser, ensureDemoUser } = require("../utils/demo");

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "30d" });
};

const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

const hashOtp = (otp) => crypto.createHash("sha256").update(String(otp)).digest("hex");

const publicUser = (user, withToken = false) => ({
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    role: user.role,
    isVerified: user.isVerified,
    ...(isDemoUser(user) ? { isDemo: true } : {}),
    ...(withToken ? { token: generateToken(user._id) } : {})
});

// In-memory attempt counter so a 6-digit OTP cannot be brute forced.
const otpAttempts = new Map();

// @route POST /api/auth/register
const registerUser = async (req, res) => {
    const { name, password } = req.body || {};
    const email = normalizeEmail(req.body?.email);

    if (!name || !String(name).trim() || !email || !password) {
        return res.status(400).json({ message: "Name, email and password are required" });
    }
    if (!EMAIL_RE.test(email)) {
        return res.status(400).json({ message: "Please provide a valid email address" });
    }
    if (String(password).length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters long" });
    }

    try {
        const existingUser = await User.findOne({ email });
        if (existingUser && existingUser.isVerified) {
            return res.status(400).json({ message: "An account with this email already exists. Please sign in." });
        }

        const hashedPassword = await bcrypt.hash(String(password), 10);
        const otp = generateOtp();
        const otpExpires = new Date(Date.now() + OTP_TTL_MS);

        let user;
        if (existingUser) {
            // Unverified account: let the person restart registration instead of being stuck.
            existingUser.name = String(name).trim();
            existingUser.password = hashedPassword;
            existingUser.otp = hashOtp(otp);
            existingUser.otpExpires = otpExpires;
            user = await existingUser.save();
        } else {
            user = await User.create({
                name: String(name).trim(),
                email,
                password: hashedPassword,
                otp: hashOtp(otp),
                otpExpires,
                isVerified: false
            });
        }
        otpAttempts.delete(email);

        const mail = `Welcome to ShopSphere, ${user.name}!\n\nYour email verification code is: ${otp}\nThis code is valid for 10 minutes.\n\nIf you did not create this account, you can ignore this email.`;
        await sendEmail(email, "Verify your email - ShopSphere", mail);

        res.status(201).json({
            message: "Account created. Enter the 6-digit code we emailed you to verify your address.",
            user: publicUser(user)
        });
    } catch (error) {
        console.error("Register error:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route POST /api/auth/verify-email
const verifyEmail = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const otp = req.body?.otp;

    if (!email || !otp) {
        return res.status(400).json({ message: "Email and OTP are required" });
    }

    try {
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ message: "Invalid email or code" });
        }
        if (user.isVerified) {
            return res.status(400).json({ message: "Email is already verified. Please sign in." });
        }

        const attempts = otpAttempts.get(email) || 0;
        if (attempts >= MAX_OTP_ATTEMPTS) {
            return res.status(429).json({ message: "Too many incorrect attempts. Request a new code." });
        }

        if (!user.otpExpires || user.otpExpires < new Date()) {
            return res.status(400).json({ message: "This code has expired. Please request a new one." });
        }

        const trimmedOtp = String(otp).trim();
        // Older accounts may still hold a plain-text code; accept either form.
        const matches = user.otp && (user.otp === hashOtp(trimmedOtp) || user.otp === trimmedOtp);
        if (!matches) {
            otpAttempts.set(email, attempts + 1);
            return res.status(400).json({ message: "Invalid code" });
        }

        user.isVerified = true;
        user.otp = undefined;
        user.otpExpires = undefined;
        await user.save();
        otpAttempts.delete(email);

        const welcomeText = `Welcome to ShopSphere, ${user.name}!\n\nYour email has been verified and your account is ready.\n\nHappy shopping,\nThe ShopSphere Team`;
        sendEmail(user.email, "Welcome to ShopSphere", welcomeText).catch(() => {});

        res.status(200).json({
            message: "Email verified successfully",
            user: publicUser(user, true)
        });
    } catch (error) {
        console.error("Error verifying email:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route POST /api/auth/resend-otp
const resendOTP = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
        return res.status(400).json({ message: "Email is required" });
    }

    try {
        const user = await User.findOne({ email });
        // Same response whether or not the account exists, to avoid leaking registered emails.
        const genericReply = { message: "If that account needs verification, a new code has been sent." };
        if (!user || user.isVerified) {
            return res.status(200).json(genericReply);
        }

        const otp = generateOtp();
        user.otp = hashOtp(otp);
        user.otpExpires = new Date(Date.now() + OTP_TTL_MS);
        await user.save();
        otpAttempts.delete(email);

        const mail = `Hello ${user.name},\n\nYour new ShopSphere verification code is: ${otp}\nThis code is valid for 10 minutes.`;
        await sendEmail(email, "Your new ShopSphere verification code", mail);

        res.status(200).json(genericReply);
    } catch (error) {
        console.error("Error resending OTP:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route POST /api/auth/login
const loginUser = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;

    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
    }

    try {
        if (email === DEMO_EMAIL) {
            if (!demoEnabled()) return res.status(401).json({ message: "The demo account is turned off" });
            await ensureDemoUser();
        }
        const user = await User.findOne({ email });
        const valid = user && await bcrypt.compare(String(password), user.password);
        if (!valid) {
            return res.status(401).json({ message: "Invalid email or password" });
        }
        if (!user.isVerified) {
            return res.status(403).json({ message: "Please verify your email before logging in", needsVerification: true });
        }
        return res.status(200).json({
            message: "Login successful",
            user: publicUser(user, true)
        });
    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// @route POST /api/auth/google
// Accepts a Google ID token (credential) and verifies it with Google before trusting the email.
const googleAuth = async (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
        return res.status(501).json({ message: "Google sign-in is not configured on this server" });
    }

    const credential = req.body?.credential || req.body?.idToken;
    if (!credential) {
        return res.status(400).json({ message: "Google credential is required" });
    }

    try {
        const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
        if (!verifyRes.ok) {
            return res.status(401).json({ message: "Google token could not be verified" });
        }
        const payload = await verifyRes.json();
        const emailVerified = payload.email_verified === "true" || payload.email_verified === true;
        if (payload.aud !== clientId || !emailVerified) {
            return res.status(401).json({ message: "Google token is not valid for this app" });
        }

        const email = normalizeEmail(payload.email);
        let user = await User.findOne({ email });
        if (!user) {
            user = await User.create({
                name: payload.name || email.split("@")[0],
                email,
                password: await bcrypt.hash(crypto.randomBytes(24).toString("hex"), 10),
                isVerified: true,
                role: "user"
            });
        } else if (!user.isVerified) {
            user.isVerified = true;
            user.otp = undefined;
            user.otpExpires = undefined;
            await user.save();
        }

        res.status(200).json({ message: "Google sign-in successful", user: publicUser(user, true) });
    } catch (error) {
        console.error("Google auth error:", error);
        res.status(500).json({ message: "Failed to authenticate with Google" });
    }
};

// JWTs are stateless; the client discards its token.
const logoutUser = async (req, res) => {
    res.status(200).json({ message: "Logged out" });
};

// @route GET /api/auth/users (admin)
const getUsers = async (req, res) => {
    try {
        const users = await User.find().select("-password -otp -otpExpires").sort({ createdAt: -1 });
        res.status(200).json(users);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Internal server error" });
    }
};

module.exports = {
    registerUser,
    verifyEmail,
    resendOTP,
    loginUser,
    logoutUser,
    getUsers,
    googleAuth
};
