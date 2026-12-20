import http from 'node:http';
import { getConfig } from './config/index.js';
import {
  forgotPasswordHandler,
  loginHandler,
  profileHandler,
  registerHandler,
  resendOtpHandler,
  resetPasswordHandler,
  verifyEmailHandler,
} from './handlers/authHandlers.js';
import { handler as calculateRisk } from './handlers/calculateRisk.js';
import { handler as createJourney } from './handlers/createJourney.js';
import { handler as deleteJourney } from './handlers/deleteJourney.js';
import { handler as getAlternatives } from './handlers/getAlternatives.js';
import { handler as getJourney } from './handlers/getJourney.js';
import { handler as getNotifications } from './handlers/getNotifications.js';
import { handler as listJourneys } from './handlers/listJourneys.js';
import { handler as monitorConnections } from './handlers/monitorConnections.js';
import { simulateFogHandler, statusHandler } from './handlers/systemStatus.js';
import { handler as updateJourney } from './handlers/updateJourney.js';
import { getTrainInfoHandler, searchTrainsHandler } from './handlers/trainInfoHandlers.js';
import { logger } from './utils/logger.js';
import { corsHeaders, notFound } from './utils/response.js';

/**
 * Local API Gateway HTTP API v2 emulator using Node's built-in `http` module.
 * Routes HTTP requests directly into the exact AWS Lambda handlers. Zero Express.js.
 */

const ROUTES = [
  // Public routes
  { method: 'GET', pattern: /^\/health$/, handler: statusHandler },
  { method: 'GET', pattern: /^\/system\/status$/, handler: statusHandler },

  // Public read-only train lookup backed by the uploaded Kaggle train_info.csv
  { method: 'GET', pattern: /^\/trains\/search$/, handler: searchTrainsHandler },
  { method: 'GET', pattern: /^\/trains\/([^/]+)$/, paramNames: ['trainNumber'], handler: getTrainInfoHandler },

  // Local mock auth routes (disabled when AUTH_MODE=cognito)
  { method: 'POST', pattern: /^\/auth\/register$/, handler: registerHandler },
  { method: 'POST', pattern: /^\/auth\/verify-email$/, handler: verifyEmailHandler },
  { method: 'POST', pattern: /^\/auth\/resend-otp$/, handler: resendOtpHandler },
  { method: 'POST', pattern: /^\/auth\/login$/, handler: loginHandler },
  { method: 'POST', pattern: /^\/auth\/forgot-password$/, handler: forgotPasswordHandler },
  { method: 'POST', pattern: /^\/auth\/reset-password$/, handler: resetPasswordHandler },

  // Protected routes (require verified JWT / Cognito sub)
  { method: 'GET', pattern: /^\/auth\/profile$/, handler: profileHandler },
  { method: 'PUT', pattern: /^\/auth\/profile$/, handler: profileHandler },
  { method: 'PATCH', pattern: /^\/auth\/profile$/, handler: profileHandler },

  { method: 'POST', pattern: /^\/simulate\/fog$/, handler: simulateFogHandler },
  { method: 'POST', pattern: /^\/monitor\/run$/, handler: monitorConnections },
  { method: 'POST', pattern: /^\/risk\/calculate$/, handler: calculateRisk },

  { method: 'GET', pattern: /^\/journeys$/, handler: listJourneys },
  { method: 'POST', pattern: /^\/journeys$/, handler: createJourney },
  { method: 'GET', pattern: /^\/journeys\/([^/]+)$/, paramNames: ['journeyId'], handler: getJourney },
  { method: 'PUT', pattern: /^\/journeys\/([^/]+)$/, paramNames: ['journeyId'], handler: updateJourney },
  { method: 'DELETE', pattern: /^\/journeys\/([^/]+)$/, paramNames: ['journeyId'], handler: deleteJourney },
  {
    method: 'POST',
    pattern: /^\/journeys\/([^/]+)\/risk$/,
    paramNames: ['journeyId'],
    handler: calculateRisk,
  },
  {
    method: 'GET',
    pattern: /^\/journeys\/([^/]+)\/alternatives$/,
    paramNames: ['journeyId'],
    handler: getAlternatives,
  },

  { method: 'GET', pattern: /^\/notifications$/, handler: getNotifications },
  { method: 'POST', pattern: /^\/notifications\/read-all$/, handler: getNotifications },
  {
    method: 'PATCH',
    pattern: /^\/notifications\/([^/]+)$/,
    paramNames: ['notificationId'],
    handler: getNotifications,
  },
];

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString('utf8');
      if (body.length > 2_000_000) {
        reject(new Error('Request payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

export function createLocalApiServer() {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const rawPath = reqUrl.pathname.replace(/^\/api(?=\/|$)/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    if (method === 'OPTIONS') {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }

    let matched = null;
    let pathParameters = {};
    for (const route of ROUTES) {
      if (route.method !== method) continue;
      const match = rawPath.match(route.pattern);
      if (match) {
        matched = route;
        if (route.paramNames) {
          route.paramNames.forEach((name, idx) => {
            pathParameters[name] = decodeURIComponent(match[idx + 1]);
          });
        }
        break;
      }
    }

    if (!matched) {
      const resp = notFound(`No route matches ${method} ${rawPath}`);
      res.writeHead(resp.statusCode, resp.headers);
      res.end(resp.body);
      return;
    }

    try {
      const body = method === 'GET' || method === 'DELETE' ? '' : await readRequestBody(req);
      const queryStringParameters = {};
      reqUrl.searchParams.forEach((val, key) => {
        queryStringParameters[key] = val;
      });

      const lambdaEvent = {
        version: '2.0',
        routeKey: `${method} ${rawPath}`,
        rawPath,
        rawQueryString: reqUrl.search.slice(1),
        headers: req.headers,
        queryStringParameters,
        pathParameters,
        body: body || undefined,
        isBase64Encoded: false,
        requestContext: {
          http: {
            method,
            path: rawPath,
          },
        },
      };

      const lambdaResp = await matched.handler(lambdaEvent);
      res.writeHead(lambdaResp.statusCode || 200, lambdaResp.headers || corsHeaders());
      res.end(lambdaResp.body || '');
    } catch (err) {
      logger.error('Local API runner error', { method, rawPath, error: err.message });
      res.writeHead(500, corsHeaders());
      res.end(JSON.stringify({ success: false, error: { message: err.message } }));
    }
  });
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/localRunner.js');

if (isDirectRun) {
  const config = getConfig();
  const server = createLocalApiServer();
  server.listen(config.localPort, () => {
    logger.info('Winter Travel Assistant local Lambda API runner started', {
      url: `http://localhost:${config.localPort}`,
      authMode: config.auth.mode,
      trainDataProvider: config.trainDataProvider,
      storageMode: config.storageMode,
      bedrockEnabled: config.bedrock.enabled,
      snsEnabled: config.sns.enabled,
    });
  });
}
