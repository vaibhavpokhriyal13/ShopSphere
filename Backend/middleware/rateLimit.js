// Minimal in-memory fixed-window rate limiter (per IP + route key).
// Good enough for a single instance; swap for a shared store if you scale out.
const buckets = new Map();

const rateLimit = ({ windowMs = 15 * 60 * 1000, max = 20, message = "Too many requests, please try again later." } = {}) => {
    return (req, res, next) => {
        const key = `${req.baseUrl}${req.path}|${req.ip}`;
        const now = Date.now();
        let entry = buckets.get(key);
        if (!entry || entry.reset <= now) {
            entry = { count: 0, reset: now + windowMs };
            buckets.set(key, entry);
        }
        entry.count += 1;
        if (entry.count > max) {
            res.set("Retry-After", Math.ceil((entry.reset - now) / 1000));
            return res.status(429).json({ message });
        }
        next();
    };
};

// Periodically drop expired buckets so memory does not grow unbounded.
setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets) {
        if (entry.reset <= now) buckets.delete(key);
    }
}, 60 * 1000).unref();

module.exports = { rateLimit };
