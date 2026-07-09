// Provider implementations behind the NotificationService interface.
// Both use plain fetch — no SDK dependencies. When a provider's env keys are
// missing, the dispatcher falls back to logging (status LOGGED) instead of failing.

export interface EmailProvider {
  send(to: string, subject: string, body: string): Promise<void>;
}

export interface SmsProvider {
  send(to: string, body: string): Promise<void>;
}

export function getEmailProvider(): EmailProvider | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;
  const from = process.env.EMAIL_FROM ?? "Delivery Tracker <onboarding@resend.dev>";
  return {
    async send(to, subject, body) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [to], subject, text: body }),
      });
      if (!res.ok) {
        throw new Error(`Resend responded ${res.status}: ${await res.text()}`);
      }
    },
  };
}

export function getSmsProvider(): SmsProvider | null {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !fromNumber) return null;
  return {
    async send(to, body) {
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ From: fromNumber, To: to, Body: body }),
        },
      );
      if (!res.ok) {
        throw new Error(`Twilio responded ${res.status}: ${await res.text()}`);
      }
    },
  };
}
