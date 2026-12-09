const nodemailer = require("nodemailer");

let transporter = null;
const getTransporter = () => {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
    }
    return transporter;
};

const sendEmail = async (to, subject, text, html, options = {}) => {
    try {
        if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
            // Log the subject only; bodies can contain one-time codes.
            console.log(`[Email simulated] to=${to} subject="${subject}"`);
            if (process.env.NODE_ENV !== "production") {
                console.log(text);
            }
            return { success: true, simulated: true };
        }

        const info = await getTransporter().sendMail({
            from: `"ShopSphere" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            text,
            html: html || undefined,
            replyTo: options.replyTo
        });

        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error("Email send failed:", error.message || error);
        return { success: false, error: error.message };
    }
};

module.exports = sendEmail;
