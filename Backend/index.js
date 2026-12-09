const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();

const connectDB = require("./config/db");
const { ensureDemoUser } = require("./utils/demo");

const REQUIRED_ENV = ["MONGODB_URI", "JWT_SECRET"];
const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(", ")}`);
    process.exit(1);
}

connectDB().then(ensureDemoUser);

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

// Auth uses bearer tokens (no cookies), so cross-origin reads cannot ride on a victim's session.
// Origins are still listed so the browser only talks to known front ends.
const allowedOrigins = [
    "http://localhost:5173",
    "http://localhost:4173",
    "http://localhost:3000",
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL
].filter(Boolean);

const isVercelPreview = (origin) => {
    try {
        return new URL(origin).hostname.endsWith(".vercel.app");
    } catch {
        return false;
    }
};

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || isVercelPreview(origin)) {
            return callback(null, true);
        }
        return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use((req, res, next) => {
    res.set({
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin"
    });
    next();
});

// Razorpay webhook must see the raw body for its HMAC check, so it is mounted before express.json().
app.post("/api/payment/webhook", express.raw({ type: "application/json", limit: "1mb" }), require("./controllers/paymentController").verifyWebhook);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.get("/", (req, res) => {
    res.json({ status: "ok", message: "ShopSphere API" });
});

app.get("/api/health", (req, res) => {
    const mongoose = require("mongoose");
    res.json({ status: "ok", db: mongoose.connection.readyState === 1 ? "connected" : "disconnected" });
});

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/product", require("./routes/productRoutes"));
app.use("/api/orders", require("./routes/orderRoutes"));
app.use("/api/payment", require("./routes/paymentRoutes"));
app.use("/api/analytics", require("./routes/analyticsRoutes"));
app.use("/api/contact", require("./routes/contactRoutes"));
app.use("/api/ai", require("./routes/aiRoutes"));

app.use((req, res) => {
    res.status(404).json({ message: `API route ${req.originalUrl} not found` });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    console.error("Unhandled API error:", err.stack || err.message);
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Malformed JSON body" });
    }
    if (err.name === "CastError") {
        return res.status(404).json({ message: "Resource not found" });
    }
    if (err.name === "ValidationError") {
        return res.status(400).json({ message: err.message });
    }
    const statusCode = err.status || err.statusCode || 500;
    res.status(statusCode).json({
        message: statusCode === 500 ? "Internal Server Error" : err.message,
        ...(process.env.NODE_ENV === "production" ? {} : { stack: err.stack })
    });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
