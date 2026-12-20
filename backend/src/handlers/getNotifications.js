import {
  listNotificationsByUser,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/dynamodbService.js';
import { requireAuth } from '../utils/auth.js';
import { logger } from '../utils/logger.js';
import {
  badRequest,
  getPathParam,
  getQueryParam,
  notFound,
  ok,
  parseBody,
  serverError,
} from '../utils/response.js';

export async function handler(event) {
  try {
    const { user, errorResponse } = requireAuth(event);
    if (errorResponse) return errorResponse;

    const method = event?.requestContext?.http?.method || event?.httpMethod || 'GET';

    if (method === 'POST') {
      const count = await markAllNotificationsRead(user.sub);
      return ok({ markedRead: count });
    }

    if (method === 'PATCH') {
      const notificationId = getPathParam(event, 'notificationId');
      if (!notificationId) return badRequest('notificationId is required.');
      const { data: body, error } = parseBody(event);
      if (error) return badRequest(error);
      const updated = await markNotificationRead(
        user.sub,
        notificationId,
        body.read !== undefined ? Boolean(body.read) : true
      );
      if (!updated) return notFound(`Notification "${notificationId}" not found.`);
      return ok(updated);
    }

    const severity = getQueryParam(event, 'severity', 'ALL')?.toUpperCase();
    const unreadOnly = getQueryParam(event, 'unreadOnly', 'false') === 'true';
    const limit = Math.min(200, Math.max(1, Number(getQueryParam(event, 'limit', '50')) || 50));

    let items = await listNotificationsByUser(user.sub, { limit });
    const unreadCount = items.filter((n) => !n.read).length;

    if (severity && severity !== 'ALL') {
      items = items.filter((n) => String(n.severity || n.riskLevel).toUpperCase() === severity);
    }
    if (unreadOnly) {
      items = items.filter((n) => !n.read);
    }

    return ok(items, {
      summary: {
        total: items.length,
        unread: unreadCount,
      },
    });
  } catch (err) {
    logger.error('getNotifications failed', { error: err.message });
    return serverError('Unable to retrieve notifications.');
  }
}
