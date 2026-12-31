
const { BrevoClient } = require("@getbrevo/brevo");

const sendPasswordResetEmail = async (email, resetUrl) => {
    try {
        if (
            !process.env.BREVO_API_KEY ||
            !process.env.BREVO_SENDER_EMAIL
        ) {
            throw new Error("Brevo email configuration is missing");
        }

        // Initialize Brevo v6 client
        const brevo = new BrevoClient({
            apiKey: process.env.BREVO_API_KEY
        });

        // Send password reset email
        const result = await brevo.transactionalEmails.sendTransacEmail({
            subject: "Reset your SIGMAgpt password",

            sender: {
                name: process.env.BREVO_SENDER_NAME || "SIGMAgpt",
                email: process.env.BREVO_SENDER_EMAIL
            },

            to: [{ email }],

            htmlContent: `
                <div style="font-family: Arial, sans-serif; max-width: 550px; margin: auto; padding: 25px;">
                    <h2 style="color: #6c63ff;">SIGMAgpt Password Reset</h2>

                    <p>We received a request to reset your SIGMAgpt password.</p>

                    <p>Click the button below to create a new password:</p>

                    <a href="${resetUrl}"
                       style="display: inline-block; padding: 12px 22px;
                       background: #6c63ff; color: white;
                       text-decoration: none; border-radius: 6px;">
                        Reset Password
                    </a>

                    <p style="margin-top: 25px;">
                        This link expires in 15 minutes and can only be used once.
                    </p>

                    <p>If you did not request this, you can safely ignore this email.</p>

                    <p>Regards,<br>Team SIGMAgpt</p>
                </div>
            `
        });

        console.log("Password reset email sent successfully.");

        return result;

    } catch (error) {
        console.error(
            "Brevo Email Error:",
            error.statusCode || "",
            error.body || error.message
        );

        throw new Error("Unable to send password reset email");
    }
};

module.exports = sendPasswordResetEmail;
