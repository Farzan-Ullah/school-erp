import { TenantRepository } from '../../repositories/TenantRepository.js';
import { SchoolSettings } from '../tenants/schoolSettings.model.js';
import { Notification } from './notification.model.js';
import { NotificationLog } from './notificationLog.model.js';
import { sendEmail, sendSms, sendWhatsapp } from '../../integrations/notifications/providers.js';

export async function dispatchNotification({
  tenantId,
  recipientUserId = null,
  recipientEmail = '',
  recipientPhone = '',
  title,
  message,
  type = 'general',
  channels = ['in_app'],
  referenceModel = '',
  referenceId = null,
  io = null
}) {
  const settings = await new TenantRepository(SchoolSettings, tenantId).findOne({});
  const prefs = settings?.notificationPreferences || {
    inAppEnabled: true,
    emailEnabled: false,
    smsEnabled: false,
    whatsappEnabled: false
  };

  const logRepo = new TenantRepository(NotificationLog, tenantId);
  const notifRepo = new TenantRepository(Notification, tenantId);
  const logs = [];
  let inAppNotification = null;

  for (const channel of channels) {
    if (channel === 'in_app') {
      if (!prefs.inAppEnabled || !recipientUserId) {
        logs.push(
          await logRepo.create({
            eventType: type,
            channel: 'in_app',
            recipient: String(recipientUserId || 'none'),
            status: 'skipped',
            errorMessage: !prefs.inAppEnabled ? 'Disabled by school preference' : 'No recipientUserId'
          })
        );
        continue;
      }

      inAppNotification = await notifRepo.create({
        recipientUserId,
        title,
        message,
        type,
        referenceModel,
        referenceId
      });

      if (io) {
        io.to(`tenant:${String(tenantId)}:user:${String(recipientUserId)}`).emit('notification:new', inAppNotification);
      }

      logs.push(
        await logRepo.create({
          eventType: type,
          channel: 'in_app',
          recipient: String(recipientUserId),
          provider: 'internal',
          status: 'sent',
          sentAt: new Date()
        })
      );
    } else if (channel === 'email') {
      if (!prefs.emailEnabled || !recipientEmail) {
        logs.push(
          await logRepo.create({
            eventType: type,
            channel: 'email',
            recipient: recipientEmail || 'none',
            status: 'skipped',
            errorMessage: !prefs.emailEnabled ? 'Email channel disabled' : 'Missing recipientEmail'
          })
        );
        continue;
      }

      const res = await sendEmail({ to: recipientEmail, subject: title, body: message });
      logs.push(
        await logRepo.create({
          eventType: type,
          channel: 'email',
          recipient: recipientEmail,
          provider: res.provider,
          status: 'sent',
          sentAt: new Date()
        })
      );
    } else if (channel === 'sms') {
      if (!prefs.smsEnabled || !recipientPhone) {
        logs.push(
          await logRepo.create({
            eventType: type,
            channel: 'sms',
            recipient: recipientPhone || 'none',
            status: 'skipped',
            errorMessage: !prefs.smsEnabled ? 'SMS channel disabled' : 'Missing recipientPhone'
          })
        );
        continue;
      }

      const res = await sendSms({ phone: recipientPhone, message: `${title}: ${message}` });
      logs.push(
        await logRepo.create({
          eventType: type,
          channel: 'sms',
          recipient: recipientPhone,
          provider: res.provider,
          status: 'sent',
          sentAt: new Date()
        })
      );
    } else if (channel === 'whatsapp') {
      if (!prefs.whatsappEnabled || !recipientPhone) {
        logs.push(
          await logRepo.create({
            eventType: type,
            channel: 'whatsapp',
            recipient: recipientPhone || 'none',
            status: 'skipped',
            errorMessage: !prefs.whatsappEnabled ? 'WhatsApp channel disabled' : 'Missing recipientPhone'
          })
        );
        continue;
      }

      const res = await sendWhatsapp({ phone: recipientPhone, body: `${title}: ${message}` });
      logs.push(
        await logRepo.create({
          eventType: type,
          channel: 'whatsapp',
          recipient: recipientPhone,
          provider: res.provider,
          status: 'sent',
          sentAt: new Date()
        })
      );
    }
  }

  return { notification: inAppNotification, logs };
}
