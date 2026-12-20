/**
 * Centralized backend configuration loaded from environment variables.
 * Never hardcode AWS credentials, API keys, or production secrets in this file.
 */

function parseNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

export function getConfig() {
  const journeysTable = process.env.JOURNEYS_TABLE || '';
  const notificationsTable = process.env.NOTIFICATIONS_TABLE || '';
  const riskHistoryTable = process.env.RISK_HISTORY_TABLE || '';
  const hasAwsCreds = Boolean(
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.AWS_EXECUTION_ENV ||
      (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) ||
      process.env.AWS_PROFILE ||
      process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI
  );

  const requestedStorage = (process.env.STORAGE_MODE || 'auto').toLowerCase();
  const useDynamoDb =
    requestedStorage === 'dynamodb' ||
    (requestedStorage === 'auto' && Boolean(journeysTable) && hasAwsCreds);

  // Support TRAIN_DATA_PROVIDER (preferred) with backward-compatible DATA_PROVIDER_MODE alias
  const rawProvider = (
    process.env.TRAIN_DATA_PROVIDER ||
    process.env.DATA_PROVIDER_MODE ||
    'mock'
  ).toLowerCase();
  const trainDataProvider =
    rawProvider === 'railway_api' || rawProvider === 'live' ? 'railway_api' : 'mock';

  // Auth mode: cognito on AWS or when explicitly configured, otherwise mock for local dev
  const rawAuthMode = (process.env.AUTH_MODE || '').toLowerCase();
  const authMode =
    rawAuthMode === 'cognito' || (!rawAuthMode && Boolean(process.env.COGNITO_USER_POOL_ID && process.env.AWS_LAMBDA_FUNCTION_NAME))
      ? 'cognito'
      : 'mock';

  return {
    env: process.env.NODE_ENV || 'development',
    localPort: parseNumber(process.env.LOCAL_API_PORT, 3001),
    awsRegion: process.env.AWS_REGION || 'ap-south-1',
    hasAwsCreds,

    // Auth / Cognito
    auth: {
      mode: authMode,
      userPoolId: process.env.COGNITO_USER_POOL_ID || '',
      clientId: process.env.COGNITO_CLIENT_ID || '',
      localJwtSecret:
        process.env.LOCAL_JWT_SECRET || 'railguard-local-dev-ephemeral-signing-key',
      tokenTtlSeconds: parseNumber(process.env.LOCAL_JWT_TTL_SECONDS, 8 * 3600),
    },

    // Train Data Provider
    trainDataProvider,
    // Kept as convenience alias for legacy callers
    dataProviderMode: trainDataProvider === 'railway_api' ? 'live' : 'mock',
    allowMockFallback: parseBoolean(process.env.ALLOW_MOCK_FALLBACK, false),
    railwayApi: {
      providerType: (process.env.RAILWAY_API_PROVIDER_TYPE || 'generic').toLowerCase(),
      url: process.env.RAILWAY_API_URL || '',
      apiKey: process.env.RAILWAY_API_KEY || '',
      host: process.env.RAILWAY_API_HOST || '',
      timeoutMs: parseNumber(process.env.RAILWAY_API_TIMEOUT_MS, 8000),
      maxRetries: Math.max(0, Math.min(4, parseNumber(process.env.RAILWAY_API_MAX_RETRIES, 2))),
      maxRequestsPerRun: Math.max(1, parseNumber(process.env.RAILWAY_API_MAX_REQUESTS_PER_RUN, 25)),
      dailyLimit: Math.max(1, parseNumber(process.env.RAILWAY_API_DAILY_LIMIT, 100)),
    },

    // Cache & stale detection
    cache: {
      ttlSeconds: Math.max(15, parseNumber(process.env.TRAIN_CACHE_TTL_SECONDS, 300)),
      staleThresholdMinutes: Math.max(5, parseNumber(process.env.STALE_THRESHOLD_MINUTES, 30)),
    },

    // Storage
    storageMode: useDynamoDb ? 'dynamodb' : 'memory',
    tables: {
      journeys: journeysTable || 'WinterTravelJourneys',
      notifications: notificationsTable || 'WinterTravelNotifications',
      riskHistory: riskHistoryTable || 'WinterTravelRiskHistory',
    },

    // Amazon Bedrock
    bedrock: {
      enabled: parseBoolean(process.env.BEDROCK_ENABLED, true),
      modelId: process.env.BEDROCK_MODEL_ID || 'in.anthropic.claude-haiku-5-5',
      maxTokens: parseNumber(process.env.BEDROCK_MAX_TOKENS, 500),
    },

    // Amazon SNS
    sns: {
      enabled: parseBoolean(process.env.SNS_ENABLED, false) || Boolean(process.env.SNS_TOPIC_ARN),
      topicArn: process.env.SNS_TOPIC_ARN || '',
    },

    // Deterministic Risk Thresholds (minutes)
    riskThresholds: {
      lowMinBuffer: parseNumber(process.env.RISK_LOW_THRESHOLD_MIN, 45),
      mediumMinBuffer: parseNumber(process.env.RISK_MEDIUM_THRESHOLD_MIN, 15),
    },

    // Timezone & EventBridge Monitoring
    defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
    monitorIntervalMinutes: parseNumber(process.env.MONITOR_INTERVAL_MINUTES, 10),

    // CORS
    corsAllowedOrigin: process.env.CORS_ALLOWED_ORIGIN || '*',
  };
}
