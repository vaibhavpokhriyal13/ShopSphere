const jwt = require("jsonwebtoken");
const User = require("../model/User");

const extractToken = (req) => {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) return null;
    const token = header.slice(7).trim();
    return token || null;
};

const resolveUser = async (token) => {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id) return null;
    return User.findById(decoded.id).select("-password -otp -otpExpires");
};

// Requires a valid JWT that belongs to an existing user.
const protect = async (req, res, next) => {
    const token = extractToken(req);
    if (!token) {
        return res.status(401).json({ message: "Not authorized, no token" });
    }
    try {
        const user = await resolveUser(token);
        if (!user) {
            return res.status(401).json({ message: "Not authorized, user not found" });
        }
        req.user = user;
        return next();
    } catch (error) {
        return res.status(401).json({ message: "Not authorized, token invalid or expired" });
    }
};

// Attaches req.user when a valid token is present, but never blocks the request.
const optionalAuth = async (req, res, next) => {
    const token = extractToken(req);
    req.user = null;
    if (token) {
        try {
            req.user = await resolveUser(token);
        } catch (error) {
            req.user = null;
        }
    }
    next();
};

module.exports = { protect, optionalAuth };
