"""CivicPulse e-mail notifications.

Uses Python's built-in smtplib — no extra package needed.
Configure via backend/.env  (see .env.example for keys).

If SMTP_HOST is not set the module does nothing (safe default).
"""

from __future__ import annotations

import logging
import os
import smtplib
import threading
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

log = logging.getLogger("civicpulse.email")

# ---------------------------------------------------------------------------
# SMTP config  (read once at import time; values come from python-dotenv)
# ---------------------------------------------------------------------------

_HOST     = os.getenv("SMTP_HOST", "")
_PORT     = int(os.getenv("SMTP_PORT", "587"))
_USER     = os.getenv("SMTP_USER", "")
_PASSWORD = os.getenv("SMTP_PASSWORD", "")
_FROM     = os.getenv("SMTP_FROM", _USER) or "noreply@civicpulse.gov"
_USE_TLS  = os.getenv("SMTP_TLS", "1") not in ("0", "false", "no")

_ENABLED = bool(_HOST and _USER and _PASSWORD)

if _ENABLED:
    log.info("Email notifications enabled via %s:%s", _HOST, _PORT)
else:
    log.info(
        "Email notifications disabled — set SMTP_HOST / SMTP_USER / SMTP_PASSWORD in .env to enable."
    )


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_PRIORITY_COLOUR = {
    "Critical": "#dc2626",
    "High":     "#ea580c",
    "Medium":   "#ca8a04",
    "Low":      "#16a34a",
}


def _build_html(report: dict, citizen_name: str) -> str:
    priority   = report.get("priority", "—")
    colour     = _PRIORITY_COLOUR.get(priority, "#334155")
    report_id  = (report.get("id") or "")[:8].upper()
    title      = report.get("title", "Civic Issue")
    dept       = report.get("department", "Municipal Services")
    est        = report.get("estResponseTime", "—")
    summary    = report.get("aiSummary") or report.get("description", "")[:200]
    category   = report.get("category", "—")
    location   = report.get("neighborhood") or (
        f"{report['latitude']:.5f}, {report['longitude']:.5f}"
        if report.get("latitude") else "Not specified"
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CivicPulse Report Confirmation</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:system-ui,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0"
             style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;
                    box-shadow:0 4px 24px rgba(0,0,0,0.08);">

        <!-- Header -->
        <tr>
          <td style="background:#1e40af;padding:32px 40px;">
            <p style="margin:0;font-size:12px;letter-spacing:3px;color:#bfdbfe;text-transform:uppercase;">
              CivicPulse
            </p>
            <h1 style="margin:8px 0 0;font-size:24px;font-weight:700;color:#ffffff;">
              Report Received ✓
            </h1>
          </td>
        </tr>

        <!-- Greeting -->
        <tr>
          <td style="padding:32px 40px 0;">
            <p style="margin:0;font-size:16px;color:#0f172a;">
              Hi <strong>{citizen_name}</strong>,
            </p>
            <p style="margin:12px 0 0;font-size:15px;color:#334155;line-height:1.6;">
              Your civic issue report has been received and is being routed to the
              appropriate department. Here's a summary:
            </p>
          </td>
        </tr>

        <!-- Report card -->
        <tr>
          <td style="padding:24px 40px;">
            <table width="100%" cellpadding="0" cellspacing="0"
                   style="background:#f8fafc;border:1px solid #e2e8f0;
                          border-radius:12px;overflow:hidden;">
              <tr>
                <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
                  <p style="margin:0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">
                    Report ID
                  </p>
                  <p style="margin:4px 0 0;font-size:18px;font-weight:700;color:#0f172a;
                            font-family:monospace;">
                    #{report_id}
                  </p>
                </td>
              </tr>
              <tr>
                <td style="padding:20px 24px;border-bottom:1px solid #e2e8f0;">
                  <p style="margin:0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">
                    Issue
                  </p>
                  <p style="margin:4px 0 0;font-size:16px;font-weight:600;color:#0f172a;">
                    {title}
                  </p>
                  <p style="margin:6px 0 0;font-size:14px;color:#475569;line-height:1.5;">
                    {summary}
                  </p>
                </td>
              </tr>
              <tr>
                <td style="padding:20px 24px;">
                  <table width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td width="50%" style="padding-bottom:12px;">
                        <p style="margin:0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Priority</p>
                        <span style="display:inline-block;margin-top:4px;padding:2px 12px;
                                     border-radius:99px;font-size:13px;font-weight:700;
                                     background:{colour}22;color:{colour};">
                          {priority}
                        </span>
                      </td>
                      <td width="50%" style="padding-bottom:12px;">
                        <p style="margin:0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Category</p>
                        <p style="margin:4px 0 0;font-size:14px;font-weight:600;color:#0f172a;">{category}</p>
                      </td>
                    </tr>
                    <tr>
                      <td width="50%">
                        <p style="margin:0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Routed To</p>
                        <p style="margin:4px 0 0;font-size:14px;font-weight:600;color:#0f172a;">{dept}</p>
                      </td>
                      <td width="50%">
                        <p style="margin:0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Est. Response</p>
                        <p style="margin:4px 0 0;font-size:14px;font-weight:600;color:#0f172a;">{est}</p>
                      </td>
                    </tr>
                    <tr>
                      <td colspan="2" style="padding-top:12px;">
                        <p style="margin:0;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Location</p>
                        <p style="margin:4px 0 0;font-size:14px;color:#0f172a;">{location}</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- CTA -->
        <tr>
          <td style="padding:0 40px 32px;text-align:center;">
            <p style="font-size:14px;color:#475569;">
              You can track the progress of your report in the public feed.
            </p>
            <a href="http://localhost:3000/feed"
               style="display:inline-block;padding:12px 32px;background:#1e40af;
                      color:#ffffff;text-decoration:none;border-radius:99px;
                      font-size:15px;font-weight:600;">
              View in the public feed →
            </a>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f8fafc;padding:20px 40px;border-top:1px solid #e2e8f0;
                     text-align:center;">
            <p style="margin:0;font-size:12px;color:#94a3b8;">
              CivicPulse · AI-powered civic issue reporting &amp; municipal ops
            </p>
            <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">
              This is an automated confirmation. Please do not reply to this email.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>"""


def _build_plain(report: dict, citizen_name: str) -> str:
    report_id = (report.get("id") or "")[:8].upper()
    return (
        f"Hi {citizen_name},\n\n"
        f"Your civic issue report has been received.\n\n"
        f"Report ID : #{report_id}\n"
        f"Issue     : {report.get('title', '—')}\n"
        f"Priority  : {report.get('priority', '—')}\n"
        f"Category  : {report.get('category', '—')}\n"
        f"Routed to : {report.get('department', '—')}\n"
        f"Est. resp.: {report.get('estResponseTime', '—')}\n"
        f"Location  : {report.get('neighborhood') or 'Not specified'}\n\n"
        f"Track your report: http://localhost:3000/feed\n\n"
        f"— CivicPulse"
    )


def _send(to_email: str, citizen_name: str, report: dict) -> None:
    """Build and send the email. Runs in a background thread."""
    if not _ENABLED:
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"[CivicPulse] Your report has been received – #{(report.get('id') or '')[:8].upper()}"
    msg["From"]    = f"CivicPulse <{_FROM}>"
    msg["To"]      = to_email

    msg.attach(MIMEText(_build_plain(report, citizen_name), "plain"))
    msg.attach(MIMEText(_build_html(report, citizen_name),  "html"))

    try:
        if _USE_TLS:
            with smtplib.SMTP(_HOST, _PORT, timeout=10) as conn:
                conn.ehlo()
                conn.starttls()
                conn.login(_USER, _PASSWORD)
                conn.sendmail(_FROM, [to_email], msg.as_string())
        else:
            with smtplib.SMTP_SSL(_HOST, _PORT, timeout=10) as conn:
                conn.login(_USER, _PASSWORD)
                conn.sendmail(_FROM, [to_email], msg.as_string())
        log.info("Confirmation email sent to %s for report %s", to_email, report.get("id"))
    except Exception as exc:
        log.warning("Failed to send email to %s: %s", to_email, exc)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def send_report_confirmation(citizen_email: str, citizen_name: str, report: dict) -> None:
    """Fire-and-forget: send a confirmation email in a background thread.

    Never raises — a failed email must not break the HTTP response.
    """
    if not _ENABLED:
        log.debug("Email skipped (not configured) for report %s", report.get("id"))
        return
    t = threading.Thread(
        target=_send,
        args=(citizen_email, citizen_name, report),
        daemon=True,
        name=f"email-{(report.get('id') or 'x')[:8]}",
    )
    t.start()
