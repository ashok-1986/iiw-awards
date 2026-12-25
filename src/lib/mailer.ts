import nodemailer from 'nodemailer';

// Emails stay off until SMTP_HOST, SMTP_USER and SMTP_PASS are set. A failed email never fails a nomination.
const DEFAULT_ALERT_TO = 'support@inspiringindianwomen.org,rashmimishra@inspiringindianwomen.org';
const HELP_EMAIL = 'support@inspiringindianwomen.org';
const AWARD = 'IIW SHE INSPIRES Awards 2027';

export interface NominationNotice {
  referenceCode: string;
  categoryName: string;
  sensitiveCategory: boolean;
  nominationType: 'self' | 'other';
  nomineeName: string;
  nomineeEmail: string;
  nominatorName: string;
  nominatorEmail: string;
  isMinor: boolean;
  guardianEmail: string;
}

// One plain address only, so a typed value can never turn into a list of recipients.
const SINGLE_ADDRESS = /^[^\s,;:<>()"\\]+@[^\s,;:<>()"\\]+\.[^\s,;:<>()"\\]+$/;

// Names are typed by the public, so links and markup are stripped before they go into an email.
function safeName(value: string): string {
  return value
    .replace(/[^\p{L}\p{M}\s'’.\-]/gu, ' ')
    .replace(/\.(?=\S)/g, '. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

interface Message { kind: 'alert' | 'nominator' | 'nominee'; to: string; subject: string; text: string }

export function buildNominationEmails(n: NominationNotice, env: NodeJS.ProcessEnv = process.env): Message[] {
  const site = env['SITE_URL'] || 'https://iiw-awards.web.app';
  const messages: Message[] = [];
  const signOff = `\n\nQuestions? Email ${HELP_EMAIL}.\nPrivacy notice: ${site}/#privacy\n\nInspiring Indian Women (IIW)`;

  // No names or contact details here, and no category that reveals health or sexual orientation.
  messages.push({
    kind: 'alert',
    to: env['ALERT_TO'] || DEFAULT_ALERT_TO,
    subject: `New nomination ${n.referenceCode}`,
    text: `A new nomination has been received for the ${AWARD}.\n\nReference: ${n.referenceCode}`
      + (n.sensitiveCategory ? '' : `\nCategory: ${n.categoryName}`)
      + `\n\nSign in to Admin to see it: ${site}`,
  });

  if (SINGLE_ADDRESS.test(n.nominatorEmail)) {
    messages.push({
      kind: 'nominator',
      to: n.nominatorEmail,
      subject: `We have your nomination (${n.referenceCode})`,
      text: `Dear ${safeName(n.nominatorName) || 'nominator'},\n\nThank you. We have received `
        + (n.nominationType === 'self' ? 'your self-nomination' : `your nomination of ${safeName(n.nomineeName)}`)
        + ` for the ${AWARD}.\n\nYour reference number: ${n.referenceCode}`
        + `\n\nPlease keep it in case you need to contact us.${signOff}`,
    });
  }

  // Off until IIW approves this wording. For a child, only the parent or guardian is written to.
  const nomineeTo = n.isMinor ? n.guardianEmail : n.nomineeEmail;
  if (env['NOMINEE_EMAIL'] === 'on' && n.nominationType === 'other' && SINGLE_ADDRESS.test(nomineeTo)) {
    messages.push({
      kind: 'nominee',
      to: nomineeTo,
      subject: `A nomination for the ${AWARD}`,
      text: `Dear ${n.isMinor ? 'parent or guardian' : safeName(n.nomineeName) || 'nominee'},\n\n`
        + `Someone has nominated ${n.isMinor ? 'a child in your care' : 'you'} for the ${AWARD}, run by Inspiring Indian Women (IIW).`
        + `\n\nWe hold the details and photo sent with the nomination. Only IIW and the jury can see them. Nothing is published without your agreement.`
        + `\n\nYou can ask us to see, correct or delete these details at any time. You do not need to do anything if you are happy to be considered.${signOff}`,
    });
  }
  return messages;
}

export async function sendNominationEmails(n: NominationNotice): Promise<{ confirmationSent: boolean }> {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_PORT, MAIL_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return { confirmationSent: false };

  const port = Number(SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465 && SMTP_HOST !== 'localhost',
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });
  const from = MAIL_FROM || `"Inspiring Indian Women" <${SMTP_USER}>`;

  // Sent before the reply goes out, because Cloud Run pauses the server after it.
  const results = await Promise.all(
    buildNominationEmails(n).map(async ({ kind, ...message }) => {
      try {
        await transport.sendMail({ from, replyTo: HELP_EMAIL, ...message });
        return { kind, ok: true };
      } catch (error) {
        // Only the code is logged: the full error can contain an email address.
        console.error(`Email not sent (${kind}) for ${n.referenceCode}: ${(error as { code?: string }).code ?? 'unknown error'}`);
        return { kind, ok: false };
      }
    }),
  );
  transport.close();
  return { confirmationSent: results.some((r) => r.kind === 'nominator' && r.ok) };
}
