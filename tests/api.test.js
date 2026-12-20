import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handler as createJourney } from '../backend/src/handlers/createJourney.js';
import { handler as getJourney } from '../backend/src/handlers/getJourney.js';
import { handler as listJourneys } from '../backend/src/handlers/listJourneys.js';
import { handler as updateJourney } from '../backend/src/handlers/updateJourney.js';
import { handler as deleteJourney } from '../backend/src/handlers/deleteJourney.js';
import { handler as calculateRisk } from '../backend/src/handlers/calculateRisk.js';
import { handler as getAlternatives } from '../backend/src/handlers/getAlternatives.js';
import { handler as getNotifications } from '../backend/src/handlers/getNotifications.js';
import { runMonitoringCycle } from '../backend/src/handlers/monitorConnections.js';
import {
  clearMockOverrides,
  setTrainDelayOverride,
} from '../backend/src/services/trainDataService.js';
import { generateRiskExplanation } from '../backend/src/services/bedrockService.js';
import { fetchLiveTrainStatus } from '../backend/src/providers/railwayApiProvider.js';
import { dispatchRiskTransitionAlert } from '../backend/src/services/snsService.js';
import { signLocalJwt } from '../backend/src/utils/auth.js';

function makeAuthEvent({
  method = 'GET',
  path = '/',
  body,
  pathParameters,
  queryStringParameters,
  sub = 'test-suite-user',
  email = 'tester@railguard.dev',
  name = 'Test Traveler',
  unauthenticated = false,
} = {}) {
  const headers = {};
  if (!unauthenticated) {
    const token = signLocalJwt({ sub, email, name });
    headers.authorization = `Bearer ${token}`;
  }
  return {
    version: '2.0',
    requestContext: { http: { method, path } },
    headers,
    pathParameters: pathParameters || {},
    queryStringParameters: queryStringParameters || {},
    body: body ? JSON.stringify(body) : undefined,
  };
}

describe('Backend Lambda Handlers & Integrations', () => {
  let createdJourneyId = null;

  it('rejects unauthenticated requests to private endpoints with 401', async () => {
    const res = await listJourneys(makeAuthEvent({ unauthenticated: true }));
    assert.equal(res.statusCode, 401);
  });

  it('validates input and returns 400 on invalid createJourney payload', async () => {
    const res = await createJourney(
      makeAuthEvent({
        method: 'POST',
        body: {
          sourceStation: 'New Delhi',
          destinationStation: 'New Delhi',
          connectingStation: 'Kanpur Central',
          firstTrainNumber: '12302',
          firstTrainName: 'Test Train',
          connectingTrainNumber: '12302',
          connectingTrainName: 'Test Train 2',
          journeyDate: 'invalid-date',
          firstTrainScheduledArrival: '09:00',
          connectingTrainScheduledDeparture: '10:00',
          minimumTransferTimeMinutes: -5,
          phoneNumber: 'not-a-phone',
        },
      })
    );
    assert.equal(res.statusCode, 400);
    const json = JSON.parse(res.body);
    assert.equal(json.success, false);
    assert.ok(json.error.details.length >= 4);
  });

  it('completes full authenticated CRUD + risk + alternatives lifecycle in mock mode', async () => {
    clearMockOverrides();
    const createRes = await createJourney(
      makeAuthEvent({
        method: 'POST',
        body: {
          // Intentionally try to spoof another userId — backend MUST ignore it
          userId: 'spoofed-victim-user',
          sourceStation: 'New Delhi',
          sourceCode: 'NDLS',
          connectingStation: 'Kanpur Central',
          connectingCode: 'CNB',
          destinationStation: 'Varanasi Jn',
          destinationCode: 'BSB',
          firstTrainNumber: '12302',
          firstTrainName: 'Howrah Rajdhani Express',
          connectingTrainNumber: '22436',
          connectingTrainName: 'Vande Bharat Express',
          journeyDate: '2026-12-20',
          firstTrainScheduledArrival: '09:05',
          connectingTrainScheduledDeparture: '12:00',
          minimumTransferTimeMinutes: 20,
          phoneNumber: '+919876543210',
        },
      })
    );
    assert.equal(createRes.statusCode, 201);
    const createdJson = JSON.parse(createRes.body);
    createdJourneyId = createdJson.data.journeyId;
    assert.equal(createdJson.data.userId, 'test-suite-user');
    assert.equal(createdJson.data.dataSource, 'SAMPLE');

    const getRes = await getJourney(
      makeAuthEvent({ pathParameters: { journeyId: createdJourneyId } })
    );
    assert.equal(getRes.statusCode, 200);
    assert.equal(JSON.parse(getRes.body).data.journeyId, createdJourneyId);

    const listRes = await listJourneys(makeAuthEvent());
    assert.equal(listRes.statusCode, 200);
    assert.ok(JSON.parse(listRes.body).data.some((j) => j.journeyId === createdJourneyId));

    const updRes = await updateJourney(
      makeAuthEvent({
        method: 'PUT',
        pathParameters: { journeyId: createdJourneyId },
        body: { minimumTransferTimeMinutes: 30 },
      })
    );
    assert.equal(updRes.statusCode, 200);
    assert.equal(JSON.parse(updRes.body).data.minimumTransferTimeMinutes, 30);

    const riskRes = await calculateRisk(
      makeAuthEvent({
        method: 'POST',
        pathParameters: { journeyId: createdJourneyId },
        body: { skipCache: true },
      })
    );
    assert.equal(riskRes.statusCode, 200);
    const riskJson = JSON.parse(riskRes.body);
    assert.equal(riskJson.data.aiExplanation.aiSource, 'RULE_BASED_FALLBACK');
    assert.ok(Array.isArray(riskJson.data.aiExplanation.suggestions));

    const altRes = await getAlternatives(
      makeAuthEvent({ pathParameters: { journeyId: createdJourneyId } })
    );
    assert.equal(altRes.statusCode, 200);
    const altJson = JSON.parse(altRes.body);
    assert.equal(altJson.data.alternatives.bookable, false);
    assert.equal(altJson.data.alternatives.dataSource, 'SAMPLE');

    const delRes = await deleteJourney(
      makeAuthEvent({ method: 'DELETE', pathParameters: { journeyId: createdJourneyId } })
    );
    assert.equal(delRes.statusCode, 200);
    assert.equal(JSON.parse(delRes.body).data.deleted, true);

    const missingRes = await getJourney(
      makeAuthEvent({ pathParameters: { journeyId: createdJourneyId } })
    );
    assert.equal(missingRes.statusCode, 404);
  });

  it('prevents duplicate notifications for the same risk transition', async () => {
    const journey = {
      journeyId: 'jrn-dedupe-test-99',
      userId: 'dedupe-tester',
      firstTrainNumber: '12302',
      firstTrainName: 'Howrah Rajdhani Express',
      connectingTrainNumber: '22436',
      connectingStation: 'Kanpur Central',
      phoneNumber: '+919876543210',
    };
    const riskResult = {
      riskLevel: 'HIGH',
      firstTrainDelayMinutes: 90,
      availableTransferMinutes: -10,
    };

    const first = await dispatchRiskTransitionAlert({
      journey,
      previousRiskLevel: 'MEDIUM',
      riskResult,
      dataSource: 'SAMPLE',
    });
    assert.equal(first.sent, true);
    assert.equal(first.skippedDuplicate, false);

    const second = await dispatchRiskTransitionAlert({
      journey,
      previousRiskLevel: 'MEDIUM',
      riskResult,
      dataSource: 'SAMPLE',
    });
    assert.equal(second.sent, false);
    assert.equal(second.skippedDuplicate, true);

    const listRes = await getNotifications(
      makeAuthEvent({ sub: 'dedupe-tester' })
    );
    const listJson = JSON.parse(listRes.body);
    assert.equal(listJson.data.length, 1);
  });

  it('returns transparent rule-based explanation when Bedrock is unavailable', async () => {
    const prev = process.env.BEDROCK_ENABLED;
    process.env.BEDROCK_ENABLED = 'false';
    try {
      const exp = await generateRiskExplanation(
        {
          firstTrainNumber: '12302',
          firstTrainName: 'Howrah Rajdhani',
          connectingTrainNumber: '22436',
          connectingStation: 'Kanpur Central',
          destinationStation: 'Varanasi Jn',
          minimumTransferTimeMinutes: 25,
        },
        {
          riskLevel: 'HIGH',
          statusAvailable: true,
          firstTrainDelayMinutes: 85,
          connectingTrainDelayMinutes: 0,
          availableTransferMinutes: -39,
          expectedArrivalTime: '10:30',
          thresholdsUsed: { lowMinBuffer: 45, mediumMinBuffer: 15 },
          explanation: 'Missed connection.',
          dataSource: 'SAMPLE',
          isOvernight: false,
        },
        {
          firstTrain: { weatherCondition: 'Dense Fog', delayReason: 'Fog caution orders', visibilityMeters: 100 },
        }
      );
      assert.equal(exp.aiSource, 'RULE_BASED_FALLBACK');
      assert.equal(exp.actionUrgency, 'IMMEDIATE');
      assert.ok(exp.suggestions.length >= 2);
    } finally {
      if (prev === undefined) delete process.env.BEDROCK_ENABLED;
      else process.env.BEDROCK_ENABLED = prev;
    }
  });

  it('returns UNAVAILABLE when live railway API credentials are missing', async () => {
    const status = await fetchLiveTrainStatus('12302', { journeyDate: '2026-12-20' });
    assert.equal(status.dataSource, 'UNAVAILABLE');
    assert.equal(status.isLive, false);
    assert.equal(status.delayMinutes, null);
  });

  it('executes EventBridge monitoring cycle cleanly across users', async () => {
    setTrainDelayOverride('12420', 95, 'Unit test dense fog escalation');
    try {
      const report = await runMonitoringCycle('UNIT_TEST');
      assert.ok(report.checkedCount >= 1);
      assert.ok(report.updatedCount >= 1);
    } finally {
      clearMockOverrides();
    }
  });
});
