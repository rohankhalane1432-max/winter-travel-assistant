import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { getConfig } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { isValidPhone, normalizePhone } from '../utils/validation.js';
import {
  generateId,
  hasNotificationWithDedupeKey,
  saveNotificationRecord,
} from './dynamodbService.js';

/**
 * Amazon SNS Notification Service (AWS SDK v3).
 *
 * Features:
 * - Prevents duplicate alerts for the same risk transition via dedupeKey.
 * - Always creates an in-app notification record so alerts remain demonstrable without SMS.
 * - Validates E.164 phone numbers and handles SNS publishing errors gracefully.
 */

let snsClient = null;
function getSnsClient() {
  if (!snsClient) {
    const config = getConfig();
    snsClient = new SNSClient({ region: config.awsRegion });
  }
  return snsClient;
}

export function getSnsInfo() {
  const config = getConfig();
  return {
    enabled: config.sns.enabled,
    topicConfigured: Boolean(config.sns.topicArn),
    topicArn: config.sns.topicArn || null,
    region: config.awsRegion,
    statusLabel:
      config.sns.enabled && config.hasAwsCreds
        ? config.sns.topicArn
          ? 'Amazon SNS Topic Configured'
          : 'Amazon SNS Direct SMS Enabled'
        : 'In-App Notifications + Simulated SMS (SNS Not Configured)',
  };
}

export function buildDedupeKey(journeyId, previousRiskLevel, nextRiskLevel) {
  const prev = String(previousRiskLevel || 'UNKNOWN').toUpperCase();
  const next = String(nextRiskLevel || 'UNKNOWN').toUpperCase();
  return `${journeyId}#${prev}->${next}`;
}

export async function dispatchRiskTransitionAlert({
  journey,
  previousRiskLevel,
  riskResult,
  dataSource = 'SAMPLE',
}) {
  const prev = String(previousRiskLevel || 'UNKNOWN').toUpperCase();
  const next = String(riskResult.riskLevel || 'UNKNOWN').toUpperCase();
  const dedupeKey = buildDedupeKey(journey.journeyId, prev, next);

  // Duplicate notification check
  const alreadySent = await hasNotificationWithDedupeKey(dedupeKey);
  if (alreadySent) {
    logger.info('Skipped duplicate risk transition notification', {
      journeyId: journey.journeyId,
      dedupeKey,
    });
    return {
      sent: false,
      skippedDuplicate: true,
      dedupeKey,
    };
  }

  const bufferLabel =
    riskResult.availableTransferMinutes !== null && riskResult.availableTransferMinutes !== undefined
      ? `${riskResult.availableTransferMinutes} min`
      : 'Unverified';
  const delayLabel =
    riskResult.firstTrainDelayMinutes !== null && riskResult.firstTrainDelayMinutes !== undefined
      ? `${riskResult.firstTrainDelayMinutes} min`
      : 'Unknown';

  const sourceTag = dataSource === 'LIVE' ? '[LIVE]' : '[SAMPLE DATA]';
  const title =
    next === 'HIGH'
      ? `HIGH RISK Alert: Tight/Missed Connection at ${journey.connectingStation}`
      : `MEDIUM RISK Alert: Rising Delay Risk at ${journey.connectingStation}`;

  const message = `${sourceTag} Train ${journey.firstTrainNumber} (${journey.firstTrainName}) is delayed by ${delayLabel}. Available buffer before connecting train ${journey.connectingTrainNumber} at ${journey.connectingStation} is ${bufferLabel}. Risk transitioned from ${prev} to ${next}.`;

  const config = getConfig();
  const cleanPhone = normalizePhone(journey.phoneNumber || '');
  const phoneValid = cleanPhone ? isValidPhone(cleanPhone) : false;

  let snsStatus = 'IN_APP_ONLY';
  let channel = 'IN_APP_ONLY';
  let snsMessageId = null;
  let snsError = null;

  if (cleanPhone && !phoneValid) {
    snsStatus = 'INVALID_PHONE';
    snsError = `Phone number "${cleanPhone}" is not valid E.164 format.`;
  } else if (config.sns.enabled && config.hasAwsCreds) {
    try {
      const client = getSnsClient();
      const params = {
        Message: `${title}\n${message}`,
        Subject: `Winter Travel Alert: ${next} Risk`,
        MessageAttributes: {
          'AWS.SNS.SMS.SMSType': {
            DataType: 'String',
            StringValue: next === 'HIGH' ? 'Transactional' : 'Promotional',
          },
        },
      };

      if (config.sns.topicArn) {
        params.TopicArn = config.sns.topicArn;
        channel = 'IN_APP_AND_SNS_TOPIC';
      } else if (phoneValid) {
        params.PhoneNumber = cleanPhone;
        channel = 'IN_APP_AND_SNS_SMS';
      } else {
        // SNS enabled but neither topic nor valid phone supplied
        snsStatus = 'IN_APP_ONLY';
      }

      if (params.TopicArn || params.PhoneNumber) {
        const res = await client.send(new PublishCommand(params));
        snsMessageId = res.MessageId || null;
        snsStatus = 'SENT_VIA_SNS';
      }
    } catch (err) {
      snsStatus = 'SNS_FAILED';
      snsError = err.message;
      logger.error('Failed to publish SNS notification', {
        journeyId: journey.journeyId,
        error: err.message,
      });
    }
  } else if (phoneValid) {
    // Local mock mode cleanly simulates SMS while staying strictly transparent
    channel = 'IN_APP_AND_MOCK_SMS';
    snsStatus = 'MOCK_SMS_SIMULATED';
  }

  const record = await saveNotificationRecord({
    notificationId: generateId('ntf'),
    userId: journey.userId,
    journeyId: journey.journeyId,
    trainNumber: journey.firstTrainNumber,
    connectingTrainNumber: journey.connectingTrainNumber,
    connectingStation: journey.connectingStation,
    previousRiskLevel: prev,
    riskLevel: next,
    delayMinutes: riskResult.firstTrainDelayMinutes,
    availableTransferMinutes: riskResult.availableTransferMinutes,
    title,
    message,
    severity: next,
    channel,
    snsStatus,
    snsMessageId,
    snsError,
    recipientPhone: cleanPhone || null,
    dedupeKey,
    dataSource,
    read: false,
  });

  return {
    sent: true,
    skippedDuplicate: false,
    notification: record,
  };
}
