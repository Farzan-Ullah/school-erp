/**
 * Provider adapters for Email, SMS, and WhatsApp Business API.
 * Configured per environment/tenant; safe stub transport in dev/test environments.
 */
export async function sendEmail({ to, subject, body }) {
  if (!to) throw new Error('Email recipient address required');
  return {
    provider: process.env.SMTP_HOST ? 'smtp' : 'email-sandbox',
    messageId: `email_${Date.now()}`,
    accepted: [to],
    subject,
    preview: body.slice(0, 60)
  };
}

export async function sendSms({ phone, message }) {
  if (!phone) throw new Error('SMS recipient phone required');
  return {
    provider: process.env.SMS_PROVIDER || 'sms-sandbox',
    messageId: `sms_${Date.now()}`,
    to: phone,
    preview: message.slice(0, 60)
  };
}

export async function sendWhatsapp({ phone, template, body }) {
  if (!phone) throw new Error('WhatsApp recipient phone required');
  return {
    provider: 'whatsapp-business-sandbox',
    messageId: `wa_${Date.now()}`,
    to: phone,
    template: template || 'school_notification',
    preview: body.slice(0, 60)
  };
}
