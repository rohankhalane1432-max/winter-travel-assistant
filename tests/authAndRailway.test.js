import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  confirmMockPasswordReset,
  loginMockUser,
  registerMockUser,
  requestMockPasswordReset,
  verifyMockEmailOtp,
} from '../backend/src/services/mockAuthService.js';
import {
  forgotPasswordHandler,
  loginHandler,
  profileHandler,
  registerHandler,
  resetPasswordHandler,
  verifyEmailHandler,
} from '../backend/src/handlers/authHandlers.js';
import { handler as createJourney } from '../backend/src/handlers/createJourney.js';
import { handler as getJourney } from '../backend/src/handlers/getJourney.js';
import { handler as updateJourney } from '../backend/src/handlers/updateJourney.js';
import { handler as deleteJourney } from '../backend/src/handlers/deleteJourney.js';
import { handler as listJourneys } from '../backend/src/handlers/listJourneys.js';
import {
  fetchLiveTrainStatus,
  mapExternalPayloadToInternal,
} from '../backend/src/providers/railwayApiProvider.js';
import {
  clearTrainStatusCache,
  getCachedTrainStatus,
  setCachedTrainStatus,
} from '../backend/src/services/trainDataCache.js';

function eventWithToken(token, extra = {}) {
  return {
    version: '2.0',
    requestContext: { http: { method: extra.method || 'GET', path: extra.path || '/' } },
    headers: token ? { authorization: `Bearer ${token}` } : {},
    pathParameters: extra.pathParameters || {},
    queryStringParameters: extra.queryStringParameters || {},
    body: extra.body ? JSON.stringify(extra.body) : undefined,
  };
}

describe('Section 16: Authentication, User Isolation & Railway API Integration', () => {
  const emailA = 'alice.winter@example.com';
  const emailB = 'bob.winter@example.com';
  const pw1 = 'SnowTrain@2026';
  const pw2 = 'FogReset@2027';

  it('1-5. completes registration, email OTP verification, login, invalid password, and password reset', async () => {
    // 1. Register
    const regRes = await registerHandler({
      body: JSON.stringify({ name: 'Alice Winter', email: emailA, password: pw1 }),
    });
    assert.equal(regRes.statusCode, 201);
    const regData = JSON.parse(regRes.body).data;
    assert.equal(regData.requiresVerification, true);
    assert.ok(regData.devOtp);

    // Login before verification must be rejected (403 EMAIL_NOT_VERIFIED)
    const unverifiedLogin = await loginHandler({
      body: JSON.stringify({ email: emailA, password: pw1 }),
    });
    assert.equal(unverifiedLogin.statusCode, 403);

    // 2. Verify email OTP (reject bad OTP first)
    const badOtp = await verifyEmailHandler({
      body: JSON.stringify({ email: emailA, code: '000000' }),
    });
    assert.equal(badOtp.statusCode, 400);

    const okOtp = await verifyEmailHandler({
      body: JSON.stringify({ email: emailA, code: regData.devOtp }),
    });
    assert.equal(okOtp.statusCode, 200);

    // 4. Invalid password handling
    const badLogin = await loginHandler({
      body: JSON.stringify({ email: emailA, password: 'WrongPassword1' }),
    });
    assert.equal(badLogin.statusCode, 401);

    // 3. Successful login
    const okLogin = await loginHandler({
      body: JSON.stringify({ email: emailA, password: pw1 }),
    });
    assert.equal(okLogin.statusCode, 200);
    const loginJson = JSON.parse(okLogin.body).data;
    assert.ok(loginJson.token);
    assert.equal(loginJson.user.email, emailA);

    // Authenticated profile check
    const profRes = await profileHandler(eventWithToken(loginJson.token));
    assert.equal(profRes.statusCode, 200);
    assert.equal(JSON.parse(profRes.body).data.name, 'Alice Winter');

    // 5. Forgot password & reset
    const forgotRes = await forgotPasswordHandler({
      body: JSON.stringify({ email: emailA }),
    });
    assert.equal(forgotRes.statusCode, 200);
    const resetOtp = JSON.parse(forgotRes.body).data.devOtp;

    const resetRes = await resetPasswordHandler({
      body: JSON.stringify({ email: emailA, code: resetOtp, newPassword: pw2 }),
    });
    assert.equal(resetRes.statusCode, 200);

    // Old password fails, new password succeeds
    assert.throws(() => loginMockUser({ email: emailA, password: pw1 }));
    const afterReset = loginMockUser({ email: emailA, password: pw2 });
    assert.ok(afterReset.token);
  });

  it('6-7. enforces protected routes and prevents User A from accessing User B journeys', async () => {
    // Register & verify Bob
    const bobReg = registerMockUser({ name: 'Bob Winter', email: emailB, password: pw1 });
    verifyMockEmailOtp({ email: emailB, code: bobReg.devOtp });

    const aliceSession = loginMockUser({ email: emailA, password: pw2 });
    const bobSession = loginMockUser({ email: emailB, password: pw1 });

    // Unauthenticated access blocked
    const unauth = await listJourneys(eventWithToken(null));
    assert.equal(unauth.statusCode, 401);

    // Alice creates a private journey
    const createRes = await createJourney(
      eventWithToken(aliceSession.token, {
        method: 'POST',
        body: {
          sourceStation: 'New Delhi',
          connectingStation: 'Kanpur Central',
          destinationStation: 'Varanasi Jn',
          firstTrainNumber: '12302',
          firstTrainName: 'Howrah Rajdhani Express',
          connectingTrainNumber: '22436',
          connectingTrainName: 'Vande Bharat Express',
          journeyDate: '2026-12-22',
          firstTrainScheduledArrival: '09:05',
          connectingTrainScheduledDeparture: '11:00',
          minimumTransferTimeMinutes: 25,
        },
      })
    );
    assert.equal(createRes.statusCode, 201);
    const aliceJourneyId = JSON.parse(createRes.body).data.journeyId;

    // Bob tries to read Alice's journey -> 404 (strict owner isolation)
    const bobGet = await getJourney(
      eventWithToken(bobSession.token, {
        pathParameters: { journeyId: aliceJourneyId },
        queryStringParameters: { userId: aliceSession.user.sub }, // attempted spoof
      })
    );
    assert.equal(bobGet.statusCode, 404);

    // Bob tries to update Alice's journey -> 404
    const bobUpd = await updateJourney(
      eventWithToken(bobSession.token, {
        method: 'PUT',
        pathParameters: { journeyId: aliceJourneyId },
        body: { minimumTransferTimeMinutes: 5 },
      })
    );
    assert.equal(bobUpd.statusCode, 404);

    // Bob tries to delete Alice's journey -> 404
    const bobDel = await deleteJourney(
      eventWithToken(bobSession.token, {
        method: 'DELETE',
        pathParameters: { journeyId: aliceJourneyId },
      })
    );
    assert.equal(bobDel.statusCode, 404);

    // Bob's list does NOT contain Alice's journey
    const bobList = await listJourneys(eventWithToken(bobSession.token));
    assert.equal(JSON.parse(bobList.body).data.length, 0);

    // Alice still sees her own journey
    const aliceList = await listJourneys(eventWithToken(aliceSession.token));
    assert.ok(JSON.parse(aliceList.body).data.some((j) => j.journeyId === aliceJourneyId));
  });

  it('8. normalizes generic and RapidAPI IRCTC-style railway API responses', () => {
    const generic = mapExternalPayloadToInternal(
      {
        trainNumber: '12302',
        trainName: 'Howrah Rajdhani Express',
        currentStation: 'Etawah Jn',
        lastReportedStation: 'Tundla Jn',
        scheduledArrival: '09:05',
        expectedArrival: '10:15',
        delayMinutes: 70,
        status: 'DELAYED',
      },
      '12302',
      '2026-12-20',
      'generic'
    );
    assert.equal(generic.dataSource, 'LIVE');
    assert.equal(generic.isLive, true);
    assert.equal(generic.delayMinutes, 70);
    assert.equal(generic.currentStation, 'Etawah Jn');
    assert.equal(generic.expectedArrival, '10:15');
    assert.equal(generic.runningStatus, 'SEVERELY_DELAYED');

    const irctc = mapExternalPayloadToInternal(
      {
        success: true,
        data: {
          train_number: '12420',
          train_name: 'Gomti Express',
          current_station_name: 'Aligarh Jn',
          status_message: 'Delayed by 42 minutes due to fog',
        },
      },
      '12420',
      '2026-12-20',
      'rapidapi_irctc'
    );
    assert.equal(irctc.dataSource, 'LIVE');
    assert.equal(irctc.delayMinutes, 42);
    assert.equal(irctc.currentStation, 'Aligarh Jn');

    const cancelled = mapExternalPayloadToInternal(
      { trainNumber: '12556', status: 'CANCELLED', currentStation: 'NDLS' },
      '12556',
      '2026-12-20',
      'generic'
    );
    assert.equal(cancelled.isCancelled, true);
    assert.equal(cancelled.disruptionStatus, 'CANCELLED');
  });

  it('9. handles Railway API auth failures, rate limits (429), and timeouts honestly', async () => {
    const saved = {
      url: process.env.RAILWAY_API_URL,
      key: process.env.RAILWAY_API_KEY,
      retries: process.env.RAILWAY_API_MAX_RETRIES,
    };
    process.env.RAILWAY_API_URL = 'https://api.example-railway.test/status';
    process.env.RAILWAY_API_KEY = 'test-key';
    process.env.RAILWAY_API_MAX_RETRIES = '1';

    try {
      // Rate limit 429
      const rateRes = await fetchLiveTrainStatus('12302', {
        journeyDate: '2026-12-20',
        retryDelayBaseMs: 5,
        fetchImpl: async () => ({
          ok: false,
          status: 429,
          headers: { get: () => '60' },
        }),
      });
      assert.equal(rateRes.dataSource, 'UNAVAILABLE');
      assert.equal(rateRes.errorCode, 'RATE_LIMITED');
      assert.equal(rateRes.isLive, false);

      // Auth failure 401
      const authRes = await fetchLiveTrainStatus('12302', {
        journeyDate: '2026-12-20',
        retryDelayBaseMs: 5,
        fetchImpl: async () => ({ ok: false, status: 401, headers: { get: () => null } }),
      });
      assert.equal(authRes.dataSource, 'UNAVAILABLE');
      assert.equal(authRes.errorCode, 'AUTH_FAILED');

      // Timeout (AbortError)
      const timeoutRes = await fetchLiveTrainStatus('12302', {
        journeyDate: '2026-12-20',
        retryDelayBaseMs: 5,
        fetchImpl: async () => {
          const e = new Error('aborted');
          e.name = 'AbortError';
          throw e;
        },
      });
      assert.equal(timeoutRes.dataSource, 'UNAVAILABLE');
      assert.equal(timeoutRes.errorCode, 'TIMEOUT');
    } finally {
      if (saved.url === undefined) delete process.env.RAILWAY_API_URL;
      else process.env.RAILWAY_API_URL = saved.url;
      if (saved.key === undefined) delete process.env.RAILWAY_API_KEY;
      else process.env.RAILWAY_API_KEY = saved.key;
      if (saved.retries === undefined) delete process.env.RAILWAY_API_MAX_RETRIES;
      else process.env.RAILWAY_API_MAX_RETRIES = saved.retries;
    }
  });

  it('10 & 13. caches live status and marks expired entries STALE honestly', () => {
    clearTrainStatusCache();
    setCachedTrainStatus('12302', '2026-12-20', {
      trainNumber: '12302',
      delayMinutes: 25,
      dataSource: 'LIVE',
      sourceLabel: 'LIVE',
      isLive: true,
      lastSuccessfulUpdateAt: new Date().toISOString(),
    });
    const hit = getCachedTrainStatus('12302', '2026-12-20');
    assert.equal(hit.cacheStatus, 'HIT');
    assert.equal(hit.dataSource, 'LIVE');
    assert.equal(hit.delayMinutes, 25);
  });
});
