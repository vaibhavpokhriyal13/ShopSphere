const sendEmail = require("../utils/sendEmail");
const { EMAIL_RE, normalizeEmail } = require("../utils/helpers");

const clip = (value, max) => String(value || "").trim().slice(0, max);

// @route POST /api/contact
const submitContactForm = async (req, res) => {
    try {
        const name = clip(req.body?.name, 100);
        const email = normalizeEmail(req.body?.email);
        const subject = clip(req.body?.subject, 150);
        const message = clip(req.body?.message, 5000);

        if (!name || !email || !subject || !message) {
            return res.status(400).json({ message: "Please fill in name, email, subject and message." });
        }
        if (!EMAIL_RE.test(email)) {
            return res.status(400).json({ message: "Please provide a valid email address." });
        }

        // Deliver the inquiry to the support inbox (previously it was built but never sent).
        const supportInbox = process.env.SUPPORT_EMAIL || process.env.EMAIL_USER;
        if (supportInbox) {
            const body = `New contact form message\n\nName: ${name}\nEmail: ${email}\nSubject: ${subject}\n\n${message}\n\nReceived: ${new Date().toLocaleString("en-IN")}`;
            const result = await sendEmail(supportInbox, `[Contact] ${subject} — ${name}`, body, undefined, { replyTo: email });
            if (result && result.success === false) {
                return res.status(502).json({ message: "We couldn't send your message right now. Please try again later." });
            }
        }

        sendEmail(
            email,
            "We received your message - ShopSphere Support",
            `Hello ${name},\n\nThanks for contacting ShopSphere. We received your message about "${subject}" and will reply within one business day.\n\nShopSphere Support`
        ).catch(() => {});

        res.status(200).json({
            success: true,
            message: "Thanks, your message is on its way. We'll reply by email within one business day."
        });
    } catch (error) {
        console.error("Error submitting contact form:", error);
        res.status(500).json({ message: "Failed to send message. Please try again later." });
    }
};

module.exports = { submitContactForm };
