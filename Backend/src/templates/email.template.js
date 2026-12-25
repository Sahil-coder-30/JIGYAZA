import { FRONTEND_URL } from "../config/urls.js";

// Colors from the app's design system (Frontend/jigyazaai_design_system.html)
const c = {
  bg: "#0A0806",
  card: "#141210",
  surface: "#1C1916",
  border: "#2A2520",
  accent: "#C8621A",
  text: "#F0EBE3",
  muted: "#8C8279",
};
const serif = "Georgia, 'Times New Roman', serif";
const sans = "'Plus Jakarta Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const mono = "'IBM Plex Mono', 'Courier New', Courier, monospace";

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
  );

const buttonHtml = ({ label, url }) => `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
              <tr>
                <td align="center" bgcolor="${c.accent}" style="background-color:${c.accent};border-radius:6px;">
                  <a href="${escapeHtml(url)}" style="display:block;padding:15px 24px;font-family:${sans};font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;">${label}</a>
                </td>
              </tr>
            </table>`;

// One layout shared by every email
function buildEmail({ email, username, subject, heading, intro, otp, codeLabel, button, note }) {
  const name = username || "there";
  const safeEmail = escapeHtml(email);

  const text = `
jigyazaAi

Hey ${name},

${intro[0].toUpperCase() + intro.slice(1)}

${codeLabel}: ${otp}
${button ? `\n${button.label}: ${button.url}\n` : ""}
This code expires in 5 minutes.

${note}

The jigyazaAi Team
  `.trim();

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:${c.bg};">
  <div style="display:none;max-height:0;overflow:hidden;">${heading} Your code expires in 5 minutes.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${c.bg}" style="background-color:${c.bg};">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">

          <!-- Brand -->
          <tr>
            <td style="padding:0 4px 20px;font-family:${serif};font-style:italic;font-size:22px;color:${c.text};">jigyaza<span style="color:${c.accent};">Ai</span></td>
          </tr>

          <!-- Card -->
          <tr>
            <td bgcolor="${c.card}" style="background-color:${c.card};border:1px solid ${c.border};border-top:3px solid ${c.accent};border-radius:10px;padding:36px 32px;">
            <h1 style="margin:0 0 16px;font-family:${serif};font-style:italic;font-weight:400;font-size:28px;line-height:1.25;color:${c.text};">${heading}</h1>
            <p style="margin:0 0 28px;font-family:${sans};font-size:15px;line-height:1.65;color:${c.muted};">Hey <span style="color:${c.text};">${escapeHtml(name)}</span>, ${intro}</p>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
              <tr>
                <td align="center" bgcolor="${c.surface}" style="background-color:${c.surface};border:1px solid ${c.border};border-radius:6px;padding:22px 12px;">
                  <p style="margin:0 0 10px;font-family:${sans};font-size:13px;color:${c.muted};">${codeLabel}</p>
                  <p style="margin:0 0 10px;padding-left:8px;font-family:${mono};font-size:34px;font-weight:700;line-height:1.2;letter-spacing:8px;color:${c.accent};">${otp}</p>
                  <p style="margin:0;font-family:${sans};font-size:13px;color:${c.muted};">Expires in 5 minutes</p>
                </td>
              </tr>
            </table>
${button ? buttonHtml(button) : ""}
            <p style="margin:0;padding-top:20px;border-top:1px solid ${c.border};font-family:${sans};font-size:13px;line-height:1.6;color:${c.muted};">${note}</p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 4px 0;font-family:${sans};font-size:12px;line-height:1.7;color:${c.muted};">
              Sent to <a href="mailto:${safeEmail}" style="color:${c.muted};text-decoration:none;">${safeEmail}</a><br />
              &copy; ${new Date().getFullYear()} jigyazaAi &nbsp;&middot;&nbsp;
              <a href="${FRONTEND_URL}/privacy" style="color:${c.muted};">Privacy</a> &nbsp;&middot;&nbsp;
              <a href="${FRONTEND_URL}/terms" style="color:${c.muted};">Terms</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  return { to: email, subject, text, html };
}

export const verificationEmail = ({ email, username, otp, verificationUrl }) =>
  buildEmail({
    email,
    username,
    otp,
    subject: "Verify your email — jigyazaAi",
    heading: "Verify your email.",
    intro:
      "enter this code on the sign-up page to activate your account, or use the button below. The button works for 1 hour.",
    codeLabel: "Your verification code",
    button: { label: "Verify my email", url: verificationUrl },
    note: "If you didn't create a jigyazaAi account, you can ignore this email.",
  });

export const resendOtpEmail = ({ email, username, otp }) =>
  buildEmail({
    email,
    username,
    otp,
    subject: "New verification code — jigyazaAi",
    heading: "Here's your new code.",
    intro:
      "enter this code on the sign-up page to verify your email. It replaces any code we sent you before.",
    codeLabel: "Your new verification code",
    note: "If you didn't request this code, you can ignore this email. Your account is not affected.",
  });

export const resetPasswordEmail = ({ email, username, otp, resetUrl }) =>
  buildEmail({
    email,
    username,
    otp,
    subject: "Password Reset Code — jigyazaAi",
    heading: "Reset your password.",
    intro: "use this code to set a new password for your account, or continue with the button below.",
    codeLabel: "Your password reset code",
    button: { label: "Reset my password", url: resetUrl },
    note: "If you didn't request a password reset, you can ignore this email. Your password stays the same.",
  });

export const createPasswordEmail = ({ email, username, otp }) =>
  buildEmail({
    email,
    username,
    otp,
    subject: "Create Password Verification Code — jigyazaAi",
    heading: "Create your password.",
    intro: "use this code to confirm your email and set a password for your account.",
    codeLabel: "Your verification code",
    note: "If you didn't request this code, you can ignore this email. Your account is not affected.",
  });
