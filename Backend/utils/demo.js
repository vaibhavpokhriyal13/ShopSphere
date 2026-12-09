const bcrypt = require("bcryptjs");
const User = require("../model/User");

// A shared, public demo login so visitors can explore the store without registering.
// The credentials are shown on the login page, so they are intentionally not secret.
// Set DEMO_ENABLED=false to turn the demo account off.
const DEMO_EMAIL = "demo@shopsphere.com";
const DEMO_PASSWORD = "demo1234";
const DEMO_NAME = "Demo Shopper";

const demoEnabled = () => String(process.env.DEMO_ENABLED || "true").toLowerCase() !== "false";

const isDemoUser = (user) => Boolean(user && user.email === DEMO_EMAIL);

// Creates the demo account if it is missing and repairs it if someone managed to change it.
const ensureDemoUser = async () => {
    if (!demoEnabled()) return null;
    try {
        let user = await User.findOne({ email: DEMO_EMAIL });
        if (!user) {
            user = await User.create({
                name: DEMO_NAME,
                email: DEMO_EMAIL,
                password: await bcrypt.hash(DEMO_PASSWORD, 10),
                role: "user",
                isVerified: true
            });
            console.log(`Demo account ready: ${DEMO_EMAIL}`);
            return user;
        }
        const passwordOk = await bcrypt.compare(DEMO_PASSWORD, user.password);
        if (!passwordOk || user.role !== "user" || !user.isVerified) {
            user.password = passwordOk ? user.password : await bcrypt.hash(DEMO_PASSWORD, 10);
            user.role = "user";
            user.isVerified = true;
            await user.save();
        }
        return user;
    } catch (error) {
        console.error("Could not prepare the demo account:", error.message);
        return null;
    }
};

// Blocks actions that would change shared state or publish text from the demo account.
const blockDemo = (message) => (req, res, next) => {
    if (isDemoUser(req.user)) {
        return res.status(403).json({
            message: message || "This isn't available on the demo account. Create a free account to use it.",
            demo: true
        });
    }
    next();
};

module.exports = { DEMO_EMAIL, DEMO_PASSWORD, demoEnabled, isDemoUser, ensureDemoUser, blockDemo };
