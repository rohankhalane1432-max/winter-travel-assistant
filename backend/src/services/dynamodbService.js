import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import crypto from 'node:crypto';
import { getConfig } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { addDaysToDate, todayInTimezone } from '../utils/time.js';
import { calculateConnectionRisk } from '../riskEngine/riskCalculator.js';
import { getMockTrainStatus } from '../providers/mockTrainProvider.js';

/**
 * Multi-user DynamoDB Repository Service using AWS SDK v3 DocumentClient.
 *
 * Table Key Designs (strictly scoped by authenticated Cognito `sub` / `userId`):
 * - JourneysTable:      PK = userId,      SK = journeyId
 *   GSI StatusIndex:    PK = status,      SK = journeyDate   (cross-user EventBridge monitor!)
 * - NotificationsTable: PK = userId,      SK = notificationId
 *   GSI DedupeIndex:    PK = dedupeKey
 * - RiskHistoryTable:   PK = journeyId,   SK = recordedAt
 *
 * Security invariants:
 * - Every user-scoped read/write/delete requires `userId` (extracted from verified JWT `sub`).
 * - Never falls back to cross-user lookups! User A can never access User B's records.
 */

let docClient = null;
function getDocClient() {
  if (!docClient) {
    const config = getConfig();
    const raw = new DynamoDBClient({ region: config.awsRegion });
    docClient = DynamoDBDocumentClient.from(raw, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }
  return docClient;
}

const memoryStore = {
  seeded: false,
  journeys: new Map(), // key: `${userId}#${journeyId}`
  notifications: new Map(), // key: `${userId}#${notificationId}`
  dedupeKeys: new Set(),
  riskHistory: new Map(), // key: journeyId -> Array<entry>
};

function journeyKey(userId, journeyId) {
  return `${userId}#${journeyId}`;
}

function seedMemoryStoreIfNeeded() {
  if (memoryStore.seeded) return;
  memoryStore.seeded = true;

  const config = getConfig();
  const today = todayInTimezone(config.defaultTimezone);
  const tomorrow = addDaysToDate(today, 1);
  const yesterday = addDaysToDate(today, -1);
  const nowIso = new Date().toISOString();
  const demoUserId = 'demo-user-sub-01';

  const seedDefs = [
    {
      journeyId: 'jrn-fog-high-01',
      userId: demoUserId,
      sourceStation: 'New Delhi',
      sourceCode: 'NDLS',
      destinationStation: 'Varanasi Jn',
      destinationCode: 'BSB',
      connectingStation: 'Kanpur Central',
      connectingCode: 'CNB',
      firstTrainNumber: '12302',
      firstTrainName: 'Howrah Rajdhani Express',
      connectingTrainNumber: '22436',
      connectingTrainName: 'Vande Bharat Express',
      journeyDate: today,
      firstTrainScheduledArrival: '09:05',
      connectingTrainScheduledDeparture: '10:08',
      minimumTransferTimeMinutes: 25,
      phoneNumber: '+919876543210',
      timezone: config.defaultTimezone,
      status: 'ACTIVE',
      notes: 'Winter conference trip to Varanasi. High fog risk corridor.',
      createdAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
    },
    {
      journeyId: 'jrn-fog-med-02',
      userId: demoUserId,
      sourceStation: 'New Delhi',
      sourceCode: 'NDLS',
      destinationStation: 'Lucknow NR',
      destinationCode: 'LKO',
      connectingStation: 'Kanpur Central',
      connectingCode: 'CNB',
      firstTrainNumber: '12420',
      firstTrainName: 'Gomti Express',
      connectingTrainNumber: '12004',
      connectingTrainName: 'Lucknow Shatabdi Express',
      journeyDate: today,
      firstTrainScheduledArrival: '09:40',
      connectingTrainScheduledDeparture: '11:20',
      minimumTransferTimeMinutes: 25,
      phoneNumber: '+919876543210',
      timezone: config.defaultTimezone,
      status: 'ACTIVE',
      notes: 'Family visit. Moderate morning fog expected.',
      createdAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
    },
    {
      journeyId: 'jrn-fog-low-03',
      userId: demoUserId,
      sourceStation: 'New Delhi',
      sourceCode: 'NDLS',
      destinationStation: 'Bhopal Jn',
      destinationCode: 'BPL',
      connectingStation: 'Agra Cantt',
      connectingCode: 'AGC',
      firstTrainNumber: '12002',
      firstTrainName: 'Bhopal Shatabdi Express',
      connectingTrainNumber: '12138',
      connectingTrainName: 'Punjab Mail',
      journeyDate: tomorrow,
      firstTrainScheduledArrival: '08:10',
      connectingTrainScheduledDeparture: '10:30',
      minimumTransferTimeMinutes: 20,
      phoneNumber: '',
      timezone: config.defaultTimezone,
      status: 'ACTIVE',
      notes: 'Comfortable buffer on Agra–Bhopal corridor.',
      createdAt: new Date(Date.now() - 12 * 3600_000).toISOString(),
    },
    {
      journeyId: 'jrn-overnight-04',
      userId: demoUserId,
      sourceStation: 'New Delhi',
      sourceCode: 'NDLS',
      destinationStation: 'Patna Jn',
      destinationCode: 'PNBE',
      connectingStation: 'Kanpur Central',
      connectingCode: 'CNB',
      firstTrainNumber: '12556',
      firstTrainName: 'Gorakhdham Express',
      connectingTrainNumber: '12310',
      connectingTrainName: 'Tejas Rajdhani Express',
      journeyDate: today,
      firstTrainScheduledArrival: '23:15',
      connectingTrainScheduledDeparture: '01:55',
      connectingTrainDateOffset: 1,
      minimumTransferTimeMinutes: 30,
      phoneNumber: '+919876543210',
      timezone: config.defaultTimezone,
      status: 'ACTIVE',
      notes: 'Overnight transfer at Kanpur Central; heavy fog advisory active.',
      createdAt: new Date(Date.now() - 8 * 3600_000).toISOString(),
    },
    {
      journeyId: 'jrn-history-05',
      userId: demoUserId,
      sourceStation: 'New Delhi',
      sourceCode: 'NDLS',
      destinationStation: 'Amritsar Jn',
      destinationCode: 'ASR',
      connectingStation: 'Ambala Cantt',
      connectingCode: 'UMB',
      firstTrainNumber: '12014',
      firstTrainName: 'Amritsar Shatabdi Express',
      connectingTrainNumber: '12926',
      connectingTrainName: 'Paschim Express',
      journeyDate: yesterday,
      firstTrainScheduledArrival: '19:20',
      connectingTrainScheduledDeparture: '22:45',
      minimumTransferTimeMinutes: 25,
      phoneNumber: '+919876543210',
      timezone: config.defaultTimezone,
      status: 'COMPLETED',
      notes: 'Completed winter journey from previous day.',
      createdAt: new Date(Date.now() - 36 * 3600_000).toISOString(),
    },
  ];

  for (const def of seedDefs) {
    const firstStatus = getMockTrainStatus(def.firstTrainNumber, { journeyDate: def.journeyDate });
    const connectingStatus = getMockTrainStatus(def.connectingTrainNumber, { journeyDate: def.journeyDate });
    const riskResult = calculateConnectionRisk(
      def,
      { firstTrain: firstStatus, connectingTrain: connectingStatus },
      config.riskThresholds
    );

    const record = {
      ...def,
      currentRiskLevel: riskResult.riskLevel,
      lastEvaluatedAt: nowIso,
      lastSuccessfulUpdateAt: nowIso,
      updatedAt: nowIso,
      dataSource: riskResult.dataSource,
      sourceLabel: 'SAMPLE DATA',
      lastRiskResult: riskResult,
      lastTrainStatus: {
        firstTrain: firstStatus,
        connectingTrain: connectingStatus,
        dataSource: 'SAMPLE',
        sourceLabel: 'SAMPLE DATA',
        lastSuccessfulUpdateAt: nowIso,
      },
      lastAiExplanation: {
        summary:
          riskResult.riskLevel === 'HIGH'
            ? `${def.firstTrainNumber} (${def.firstTrainName}) is running ${firstStatus.delayMinutes} min late due to dense winter fog, leaving a critical ${riskResult.availableTransferMinutes} min buffer at ${def.connectingStation}.`
            : riskResult.riskLevel === 'MEDIUM'
            ? `${def.firstTrainNumber} has a ${firstStatus.delayMinutes} min fog-related delay. Your transfer buffer at ${def.connectingStation} is ${riskResult.availableTransferMinutes} min—manageable, but watch for updates.`
            : `${def.firstTrainNumber} currently has minimal delay (${firstStatus.delayMinutes} min) with a comfortable ${riskResult.availableTransferMinutes} min transfer buffer at ${def.connectingStation}.`,
        fogImpact: firstStatus.delayReason,
        transferAssessment: riskResult.explanation,
        suggestions:
          riskResult.riskLevel === 'HIGH'
            ? [
                `Inspect alternative trains from ${def.connectingStation} to ${def.destinationStation} immediately.`,
                'Keep digital tickets and PNR handy in case you need to rebook at the junction.',
                'Monitor platform announcements closely during the approach.',
              ]
            : riskResult.riskLevel === 'MEDIUM'
            ? [
                `Prepare luggage 15 minutes before reaching ${def.connectingStation}.`,
                'Confirm connecting platform number before stepping off the first train.',
                'Enable alerts to catch any worsening fog delay.',
              ]
            : [
                'Proceed with your scheduled itinerary and check platform boards on arrival.',
                'Re-check fog advisories 2 hours prior to departure.',
              ],
        actionUrgency: riskResult.riskLevel === 'HIGH' ? 'IMMEDIATE' : riskResult.riskLevel === 'MEDIUM' ? 'MONITOR' : 'ROUTINE',
        aiSource: 'RULE_BASED_FALLBACK',
        aiSourceLabel: 'Rule-Based Analysis (Sample Mode)',
        generatedAt: nowIso,
      },
    };

    memoryStore.journeys.set(journeyKey(record.userId, record.journeyId), record);

    const earlierTs = new Date(Date.now() - 3 * 3600_000).toISOString();
    const midTs = new Date(Date.now() - 90 * 60_000).toISOString();
    const historyEntries = [];
    if (record.journeyId === 'jrn-fog-high-01') {
      historyEntries.push(
        {
          journeyId: record.journeyId,
          userId: record.userId,
          recordedAt: earlierTs,
          previousRiskLevel: 'LOW',
          riskLevel: 'LOW',
          firstTrainDelayMinutes: 10,
          connectingTrainDelayMinutes: 0,
          availableTransferMinutes: 28,
          dataSource: 'SAMPLE',
          triggerSource: 'INITIAL_CHECK',
          note: 'Initial morning check under light mist (SAMPLE DATA).',
        },
        {
          journeyId: record.journeyId,
          userId: record.userId,
          recordedAt: midTs,
          previousRiskLevel: 'LOW',
          riskLevel: 'MEDIUM',
          firstTrainDelayMinutes: 30,
          connectingTrainDelayMinutes: 5,
          availableTransferMinutes: 18,
          dataSource: 'SAMPLE',
          triggerSource: 'EVENTBRIDGE_MONITOR',
          note: 'Moderate fog reported near Tundla; risk escalated from LOW to MEDIUM (SAMPLE DATA).',
        }
      );
    } else if (record.journeyId === 'jrn-fog-med-02') {
      historyEntries.push({
        journeyId: record.journeyId,
        userId: record.userId,
        recordedAt: earlierTs,
        previousRiskLevel: 'LOW',
        riskLevel: 'LOW',
        firstTrainDelayMinutes: 15,
        connectingTrainDelayMinutes: 5,
        availableTransferMinutes: 65,
        dataSource: 'SAMPLE',
        triggerSource: 'INITIAL_CHECK',
        note: 'Early morning check showed comfortable buffer (SAMPLE DATA).',
      });
    }
    historyEntries.push({
      journeyId: record.journeyId,
      userId: record.userId,
      recordedAt: nowIso,
      previousRiskLevel: historyEntries.length > 0 ? historyEntries[historyEntries.length - 1].riskLevel : 'UNKNOWN',
      riskLevel: riskResult.riskLevel,
      firstTrainDelayMinutes: firstStatus.delayMinutes,
      connectingTrainDelayMinutes: connectingStatus.delayMinutes,
      availableTransferMinutes: riskResult.availableTransferMinutes,
      dataSource: 'SAMPLE',
      triggerSource: 'EVENTBRIDGE_MONITOR',
      note: riskResult.explanation,
    });
    memoryStore.riskHistory.set(record.journeyId, historyEntries);
  }

  const seededNotifs = [
    {
      notificationId: 'ntf-seed-01',
      userId: demoUserId,
      journeyId: 'jrn-fog-high-01',
      trainNumber: '12302',
      connectingTrainNumber: '22436',
      connectingStation: 'Kanpur Central',
      previousRiskLevel: 'MEDIUM',
      riskLevel: 'HIGH',
      delayMinutes: 85,
      availableTransferMinutes: -39,
      title: 'HIGH RISK Alert: Connection Likely Missed at Kanpur Central',
      message:
        'Train 12302 (Howrah Rajdhani Express) is delayed by 85 min due to dense winter fog. Available buffer before 22436 at Kanpur Central is -39 min. Review alternative connections immediately.',
      severity: 'HIGH',
      channel: 'IN_APP_AND_MOCK_SMS',
      snsStatus: 'MOCK_SMS_SIMULATED',
      recipientPhone: '+919876543210',
      dedupeKey: 'jrn-fog-high-01#MEDIUM->HIGH',
      dataSource: 'SAMPLE',
      read: false,
      createdAt: new Date(Date.now() - 25 * 60_000).toISOString(),
    },
    {
      notificationId: 'ntf-seed-02',
      userId: demoUserId,
      journeyId: 'jrn-fog-med-02',
      trainNumber: '12420',
      connectingTrainNumber: '12004',
      connectingStation: 'Kanpur Central',
      previousRiskLevel: 'LOW',
      riskLevel: 'MEDIUM',
      delayMinutes: 50,
      availableTransferMinutes: 35,
      title: 'MEDIUM RISK Alert: Tighter Transfer at Kanpur Central',
      message:
        'Train 12420 (Gomti Express) is delayed by 50 min due to morning fog. Transfer buffer before 12004 is now 35 min. Risk increased from LOW to MEDIUM.',
      severity: 'MEDIUM',
      channel: 'IN_APP_AND_MOCK_SMS',
      snsStatus: 'MOCK_SMS_SIMULATED',
      recipientPhone: '+919876543210',
      dedupeKey: 'jrn-fog-med-02#LOW->MEDIUM',
      dataSource: 'SAMPLE',
      read: false,
      createdAt: new Date(Date.now() - 55 * 60_000).toISOString(),
    },
    {
      notificationId: 'ntf-seed-03',
      userId: demoUserId,
      journeyId: 'jrn-fog-high-01',
      trainNumber: '12302',
      connectingTrainNumber: '22436',
      connectingStation: 'Kanpur Central',
      previousRiskLevel: 'LOW',
      riskLevel: 'MEDIUM',
      delayMinutes: 30,
      availableTransferMinutes: 18,
      title: 'MEDIUM RISK Alert: Fog Delay Escalating on 12302',
      message:
        'Train 12302 reported a 30 min delay near Tundla. Transfer window narrowed at Kanpur Central. Risk escalated from LOW to MEDIUM.',
      severity: 'MEDIUM',
      channel: 'IN_APP_ONLY',
      snsStatus: 'IN_APP_ONLY',
      recipientPhone: '+919876543210',
      dedupeKey: 'jrn-fog-high-01#LOW->MEDIUM',
      dataSource: 'SAMPLE',
      read: true,
      createdAt: new Date(Date.now() - 90 * 60_000).toISOString(),
    },
  ];

  for (const n of seededNotifs) {
    memoryStore.notifications.set(`${n.userId}#${n.notificationId}`, n);
    memoryStore.dedupeKeys.add(n.dedupeKey);
  }
}

export function getStorageInfo() {
  const config = getConfig();
  return {
    mode: config.storageMode,
    partitionKey: 'userId (Cognito sub)',
    tables: config.tables,
    isPersistentAws: config.storageMode === 'dynamodb',
    label:
      config.storageMode === 'dynamodb'
        ? 'Amazon DynamoDB (User-Isolated)'
        : 'In-Memory Store (Local Mock Mode)',
  };
}

export function generateId(prefix = 'id') {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

// ---------------------------------------------------------------------------
// JOURNEYS CRUD (STRICTLY SCOPED TO userId)
// ---------------------------------------------------------------------------

export async function createJourneyRecord(journey) {
  if (!journey.userId) {
    throw new Error('userId (authenticated owner) is required to create a journey.');
  }
  const config = getConfig();
  const nowIso = new Date().toISOString();
  const item = {
    ...journey,
    journeyId: journey.journeyId || generateId('jrn'),
    status: journey.status || 'ACTIVE',
    createdAt: journey.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (config.storageMode === 'dynamodb') {
    await getDocClient().send(
      new PutCommand({
        TableName: config.tables.journeys,
        Item: item,
        ConditionExpression: 'attribute_not_exists(journeyId)',
      })
    );
    return item;
  }

  seedMemoryStoreIfNeeded();
  memoryStore.journeys.set(journeyKey(item.userId, item.journeyId), item);
  return item;
}

export async function getJourneyRecord(userId, journeyId) {
  if (!userId || !journeyId) return null;
  const config = getConfig();
  if (config.storageMode === 'dynamodb') {
    const res = await getDocClient().send(
      new GetCommand({
        TableName: config.tables.journeys,
        Key: { userId, journeyId },
      })
    );
    return res.Item || null;
  }

  seedMemoryStoreIfNeeded();
  // STRICT isolation: NEVER fall back to another user's record!
  return memoryStore.journeys.get(journeyKey(userId, journeyId)) || null;
}

export async function listJourneysByUser(userId, { status } = {}) {
  if (!userId) return [];
  const config = getConfig();
  if (config.storageMode === 'dynamodb') {
    const params = {
      TableName: config.tables.journeys,
      KeyConditionExpression: 'userId = :uid',
      ExpressionAttributeValues: { ':uid': userId },
    };
    if (status && status !== 'ALL') {
      params.FilterExpression = '#st = :status';
      params.ExpressionAttributeNames = { '#st': 'status' };
      params.ExpressionAttributeValues[':status'] = status.toUpperCase();
    }
    const res = await getDocClient().send(new QueryCommand(params));
    return (res.Items || []).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  seedMemoryStoreIfNeeded();
  const items = [];
  for (const item of memoryStore.journeys.values()) {
    if (item.userId !== userId) continue;
    if (status && status !== 'ALL' && item.status !== status.toUpperCase()) continue;
    items.push(item);
  }
  return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function listActiveJourneysForMonitoring() {
  const config = getConfig();
  if (config.storageMode === 'dynamodb') {
    // Cross-user GSI Query (StatusIndex: PK=status, SK=journeyDate)
    const res = await getDocClient().send(
      new QueryCommand({
        TableName: config.tables.journeys,
        IndexName: 'StatusIndex',
        KeyConditionExpression: '#st = :active',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: { ':active': 'ACTIVE' },
      })
    );
    return res.Items || [];
  }

  seedMemoryStoreIfNeeded();
  const items = [];
  for (const item of memoryStore.journeys.values()) {
    if (item.status === 'ACTIVE') items.push(item);
  }
  return items;
}

export async function updateJourneyRecord(userId, journeyId, updates = {}) {
  if (!userId || !journeyId) return null;
  const config = getConfig();
  const nowIso = new Date().toISOString();
  const safeUpdates = { ...updates, updatedAt: nowIso };
  delete safeUpdates.userId;
  delete safeUpdates.journeyId;

  if (config.storageMode === 'dynamodb') {
    const keys = Object.keys(safeUpdates);
    if (keys.length === 0) return getJourneyRecord(userId, journeyId);

    const exprNames = {};
    const exprValues = {};
    const setClauses = keys.map((k, idx) => {
      const nameAlias = `#k${idx}`;
      const valAlias = `:v${idx}`;
      exprNames[nameAlias] = k;
      exprValues[valAlias] = safeUpdates[k];
      return `${nameAlias} = ${valAlias}`;
    });

    const res = await getDocClient().send(
      new UpdateCommand({
        TableName: config.tables.journeys,
        Key: { userId, journeyId },
        UpdateExpression: `SET ${setClauses.join(', ')}`,
        ExpressionAttributeNames: exprNames,
        ExpressionAttributeValues: exprValues,
        ConditionExpression: 'attribute_exists(journeyId)',
        ReturnValues: 'ALL_NEW',
      })
    );
    return res.Attributes;
  }

  seedMemoryStoreIfNeeded();
  const existing = memoryStore.journeys.get(journeyKey(userId, journeyId));
  if (!existing) return null;
  const merged = { ...existing, ...safeUpdates };
  memoryStore.journeys.set(journeyKey(userId, journeyId), merged);
  return merged;
}

export async function deleteJourneyRecord(userId, journeyId) {
  if (!userId || !journeyId) return false;
  const config = getConfig();
  if (config.storageMode === 'dynamodb') {
    await getDocClient().send(
      new DeleteCommand({
        TableName: config.tables.journeys,
        Key: { userId, journeyId },
        ConditionExpression: 'attribute_exists(journeyId)',
      })
    );
    return true;
  }

  seedMemoryStoreIfNeeded();
  const key = journeyKey(userId, journeyId);
  if (!memoryStore.journeys.has(key)) return false;
  memoryStore.journeys.delete(key);
  return true;
}

// ---------------------------------------------------------------------------
// RISK HISTORY
// ---------------------------------------------------------------------------

export async function recordRiskHistoryEntry(entry) {
  const config = getConfig();
  const item = {
    ...entry,
    recordedAt: entry.recordedAt || new Date().toISOString(),
  };

  if (config.storageMode === 'dynamodb') {
    await getDocClient().send(
      new PutCommand({
        TableName: config.tables.riskHistory,
        Item: item,
      })
    );
    return item;
  }

  seedMemoryStoreIfNeeded();
  const list = memoryStore.riskHistory.get(item.journeyId) || [];
  list.push(item);
  memoryStore.riskHistory.set(item.journeyId, list);
  return item;
}

export async function getRiskHistoryByJourney(journeyId, limit = 25) {
  const config = getConfig();
  if (config.storageMode === 'dynamodb') {
    const res = await getDocClient().send(
      new QueryCommand({
        TableName: config.tables.riskHistory,
        KeyConditionExpression: 'journeyId = :jid',
        ExpressionAttributeValues: { ':jid': journeyId },
        ScanIndexForward: false,
        Limit: limit,
      })
    );
    return res.Items || [];
  }

  seedMemoryStoreIfNeeded();
  const list = [...(memoryStore.riskHistory.get(journeyId) || [])];
  return list.sort((a, b) => (b.recordedAt || '').localeCompare(a.recordedAt || '')).slice(0, limit);
}

// ---------------------------------------------------------------------------
// NOTIFICATIONS & DEDUPLICATION (STRICTLY SCOPED TO userId)
// ---------------------------------------------------------------------------

export async function hasNotificationWithDedupeKey(dedupeKey) {
  if (!dedupeKey) return false;
  const config = getConfig();
  if (config.storageMode === 'dynamodb') {
    try {
      const res = await getDocClient().send(
        new QueryCommand({
          TableName: config.tables.notifications,
          IndexName: 'DedupeIndex',
          KeyConditionExpression: 'dedupeKey = :dk',
          ExpressionAttributeValues: { ':dk': dedupeKey },
          Limit: 1,
        })
      );
      return (res.Items || []).length > 0;
    } catch (err) {
      logger.warn('Failed to query DedupeIndex', { dedupeKey, error: err.message });
      return false;
    }
  }

  seedMemoryStoreIfNeeded();
  return memoryStore.dedupeKeys.has(dedupeKey);
}

export async function saveNotificationRecord(notification) {
  if (!notification.userId) {
    throw new Error('userId (authenticated owner) is required to save a notification.');
  }
  const config = getConfig();
  const item = {
    ...notification,
    notificationId: notification.notificationId || generateId('ntf'),
    read: Boolean(notification.read),
    createdAt: notification.createdAt || new Date().toISOString(),
  };

  if (config.storageMode === 'dynamodb') {
    await getDocClient().send(
      new PutCommand({
        TableName: config.tables.notifications,
        Item: item,
      })
    );
    return item;
  }

  seedMemoryStoreIfNeeded();
  memoryStore.notifications.set(`${item.userId}#${item.notificationId}`, item);
  if (item.dedupeKey) {
    memoryStore.dedupeKeys.add(item.dedupeKey);
  }
  return item;
}

export async function listNotificationsByUser(userId, { limit = 50 } = {}) {
  if (!userId) return [];
  const config = getConfig();
  if (config.storageMode === 'dynamodb') {
    const res = await getDocClient().send(
      new QueryCommand({
        TableName: config.tables.notifications,
        KeyConditionExpression: 'userId = :uid',
        ExpressionAttributeValues: { ':uid': userId },
        ScanIndexForward: false,
        Limit: limit,
      })
    );
    return (res.Items || []).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  seedMemoryStoreIfNeeded();
  const items = [];
  for (const item of memoryStore.notifications.values()) {
    if (item.userId !== userId) continue;
    items.push(item);
  }
  return items
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, limit);
}

export async function markNotificationRead(userId, notificationId, read = true) {
  if (!userId || !notificationId) return null;
  const config = getConfig();
  if (config.storageMode === 'dynamodb') {
    const res = await getDocClient().send(
      new UpdateCommand({
        TableName: config.tables.notifications,
        Key: { userId, notificationId },
        UpdateExpression: 'SET #r = :r',
        ExpressionAttributeNames: { '#r': 'read' },
        ExpressionAttributeValues: { ':r': Boolean(read) },
        ReturnValues: 'ALL_NEW',
      })
    );
    return res.Attributes || null;
  }

  seedMemoryStoreIfNeeded();
  const key = `${userId}#${notificationId}`;
  const existing = memoryStore.notifications.get(key);
  if (!existing) return null;
  const updated = { ...existing, read: Boolean(read) };
  memoryStore.notifications.set(key, updated);
  return updated;
}

export async function markAllNotificationsRead(userId) {
  const list = await listNotificationsByUser(userId, { limit: 200 });
  const unread = list.filter((n) => !n.read);
  await Promise.all(
    unread.map((n) => markNotificationRead(userId, n.notificationId, true))
  );
  return unread.length;
}
