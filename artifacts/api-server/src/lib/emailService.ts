import { Resend } from "resend";
import { generateInvoicePdf, type InvoiceData } from "./invoiceService.js";

let resend: Resend | null = null;

function getResendClient(): Resend | null {
  if (!process.env.RESEND_API_KEY) {
    console.warn("[email] RESEND_API_KEY is not set — skipping email send");
    return null;
  }
  if (!resend) {
    resend = new Resend(process.env.RESEND_API_KEY);
  }
  return resend;
}

export async function sendInvoiceEmail(invoiceData: InvoiceData): Promise<void> {
  const client = getResendClient();
  if (!client) return;

  let pdfBytes: Uint8Array;
  try {
    pdfBytes = await generateInvoicePdf(invoiceData);
  } catch (err) {
    console.error("[email] Failed to generate PDF:", err);
    return;
  }

  const dateStr = invoiceData.startTime.toLocaleDateString("da-DK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const startTime = `${String(invoiceData.startTime.getHours()).padStart(2, "0")}:${String(invoiceData.startTime.getMinutes()).padStart(2, "0")}`;
  const endTime = `${String(invoiceData.endTime.getHours()).padStart(2, "0")}:${String(invoiceData.endTime.getMinutes()).padStart(2, "0")}`;

  const html = `
<!DOCTYPE html>
<html lang="da">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background:#F9FAFB;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F9FAFB;padding:32px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
          <!-- Header -->
          <tr>
            <td style="background:#1A2744;padding:28px 36px;">
              <p style="margin:0;font-size:22px;font-weight:bold;color:#FFFFFF;letter-spacing:1px;">WECOWORK</p>
              <p style="margin:4px 0 0;font-size:12px;color:#94A3B8;">Coworking Space</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:36px;">
              <p style="margin:0 0 8px;font-size:18px;font-weight:bold;color:#1A2744;">Tak for din booking!</p>
              <p style="margin:0 0 24px;font-size:14px;color:#6B7280;line-height:1.6;">
                Hej ${invoiceData.customerName},<br/>
                Vi har modtaget din booking af <strong>${invoiceData.roomName}</strong>. Din faktura er vedhæftet denne e-mail.
              </p>

              <!-- Booking details -->
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F6;border-radius:8px;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px 24px;">
                    <p style="margin:0 0 12px;font-size:12px;font-weight:bold;color:#6B7280;letter-spacing:0.5px;text-transform:uppercase;">Bookingdetaljer</p>
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="padding:4px 0;font-size:13px;color:#6B7280;width:130px;">Lokale</td>
                        <td style="padding:4px 0;font-size:13px;font-weight:bold;color:#1A2744;">${invoiceData.roomName}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;font-size:13px;color:#6B7280;">Titel</td>
                        <td style="padding:4px 0;font-size:13px;color:#1A2744;">${invoiceData.bookingTitle}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;font-size:13px;color:#6B7280;">Dato</td>
                        <td style="padding:4px 0;font-size:13px;color:#1A2744;">${dateStr}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;font-size:13px;color:#6B7280;">Tidspunkt</td>
                        <td style="padding:4px 0;font-size:13px;color:#1A2744;">${startTime} – ${endTime}</td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;font-size:13px;color:#6B7280;">Beløb</td>
                        <td style="padding:4px 0;font-size:15px;font-weight:bold;color:#4A90D9;">${Math.round(invoiceData.totalCost)} kr.</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 6px;font-size:13px;color:#6B7280;line-height:1.6;">
                Fakturaen skal betales senest <strong>${invoiceData.dueDate.toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" })}</strong>.
              </p>
              <p style="margin:0 0 24px;font-size:13px;color:#6B7280;line-height:1.6;">
                Oplys venligst fakturanummer <strong>${invoiceData.invoiceNumber}</strong> som reference ved betaling.
              </p>

              <p style="margin:0;font-size:13px;color:#6B7280;">
                Med venlig hilsen,<br/>
                <strong style="color:#1A2744;">Wecowork</strong>
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#F3F4F6;padding:16px 36px;text-align:center;">
              <p style="margin:0;font-size:11px;color:#9CA3AF;">wecowork.dk</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const fromAddress = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";
    const { error } = await client.emails.send({
      from: `Wecowork <${fromAddress}>`,
      to: invoiceData.customerEmail,
      subject: `Faktura ${invoiceData.invoiceNumber} – ${invoiceData.roomName}`,
      html,
      attachments: [
        {
          filename: `${invoiceData.invoiceNumber}.pdf`,
          content: Buffer.from(pdfBytes),
        },
      ],
    });

    if (error) {
      console.error("[email] Resend error:", error);
    } else {
      console.log(`[email] Invoice ${invoiceData.invoiceNumber} sent to ${invoiceData.customerEmail}`);
    }
  } catch (err) {
    console.error("[email] Failed to send invoice email:", err);
  }
}
