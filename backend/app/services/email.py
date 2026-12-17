import logging
import smtplib
from email.message import EmailMessage

from ..core.config import get_settings

log = logging.getLogger("biti.email")


def send_reset_email(to: str, link: str) -> None:
    s = get_settings()
    if not s.smtp_host:
        if s.environment == "production":
            log.error("SMTP_HOST not configured; password reset email not sent")
        else:
            log.warning("DEV ONLY password reset link for %s: %s", to, link)
        return
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = "Reset your BITI BITES password", s.smtp_from, to
    msg.set_content(f"Reset your password (valid for 30 minutes):\n{link}\n\nIgnore this if you did not ask.")
    try:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=10) as smtp:
            smtp.starttls()
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)
    except (OSError, smtplib.SMTPException) as exc:
        log.error("Could not send reset email: %s", type(exc).__name__)
