import { getConfig } from '../config/index.js';
import { getBedrockInfo } from '../services/bedrockService.js';
import { getStorageInfo } from '../services/dynamodbService.js';
import { getSnsInfo } from '../services/snsService.js';
import {
  bumpTrainDelay,
  clearMockOverrides,
  getProviderMetadata,
  setFogScenario,
} from '../services/trainDataService.js';
import { requireAuth } from '../utils/auth.js';
import { badRequest, ok, parseBody, serverError } from '../utils/response.js';
import { runMonitoringCycle } from './monitorConnections.js';

export async function statusHandler() {
  try {
    const config = getConfig();
    return ok({
      service: 'AI-Powered Winter Travel Connection Risk Assistant API',
      timestamp: new Date().toISOString(),
      environment: config.env,
      awsRegion: config.awsRegion,
      defaultTimezone: config.defaultTimezone,
      monitorIntervalMinutes: config.monitorIntervalMinutes,
      riskThresholds: config.riskThresholds,
      auth: {
        mode: config.auth.mode,
        cognitoConfigured: Boolean(config.auth.userPoolId && config.auth.clientId),
        label:
          config.auth.mode === 'cognito'
            ? 'Amazon Cognito User Pool (JWT Authorizer)'
            : 'Local Mock Auth (Signed JWT · Dev Mode)',
      },
      provider: getProviderMetadata(),
      storage: getStorageInfo(),
      ai: getBedrockInfo(),
      notifications: getSnsInfo(),
    });
  } catch (err) {
    return serverError(`Failed to inspect system status: ${err.message}`);
  }
}

export async function simulateFogHandler(event) {
  try {
    const { user, errorResponse } = requireAuth(event);
    if (errorResponse) return errorResponse;

    const config = getConfig();
    if (config.trainDataProvider !== 'mock') {
      return badRequest('Fog simulation is only available when TRAIN_DATA_PROVIDER=mock.');
    }

    const { data: body, error } = parseBody(event);
    if (error) return badRequest(error);

    if (body.action === 'reset') {
      clearMockOverrides();
    } else if (body.scenarioId) {
      setFogScenario(body.scenarioId);
    } else if (body.trainNumber) {
      bumpTrainDelay(body.trainNumber, Number(body.addMinutes) || 35);
    } else {
      return badRequest('Provide scenarioId, trainNumber (+ addMinutes), or action: "reset".');
    }

    const runMonitor = body.runMonitor !== false;
    const monitorReport = runMonitor
      ? await runMonitoringCycle('FOG_SIMULATION_TRIGGER', { userIdFilter: user.sub })
      : null;

    return ok({
      provider: getProviderMetadata(),
      monitorReport,
    });
  } catch (err) {
    return badRequest(err.message);
  }
}
