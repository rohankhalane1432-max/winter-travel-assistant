import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateConnectionRisk,
  isRiskWorsening,
} from '../backend/src/riskEngine/riskCalculator.js';

const baseJourney = {
  journeyId: 'test-jrn-1',
  passengerId: 'tester',
  firstTrainNumber: '12302',
  firstTrainName: 'Howrah Rajdhani Express',
  connectingTrainNumber: '22436',
  connectingTrainName: 'Vande Bharat Express',
  journeyDate: '2026-12-20',
  firstTrainScheduledArrival: '09:00',
  connectingTrainScheduledDeparture: '10:30',
  minimumTransferTimeMinutes: 25,
  timezone: 'Asia/Kolkata',
};

describe('Connection Risk Calculation Engine', () => {
  it('calculates LOW risk when available buffer >= 45 minutes', () => {
    const res = calculateConnectionRisk(baseJourney, {
      firstTrain: { delayMinutes: 10, dataSource: 'SAMPLE' },
      connectingTrain: { delayMinutes: 0, dataSource: 'SAMPLE' },
    });
    // Expected arrival 09:10, gap 80m, minus 25m transfer = 55m buffer
    assert.equal(res.riskLevel, 'LOW');
    assert.equal(res.expectedArrivalTime, '09:10');
    assert.equal(res.rawConnectionGapMinutes, 80);
    assert.equal(res.availableTransferMinutes, 55);
    assert.equal(res.connectionFeasible, true);
    assert.equal(res.dataSource, 'SAMPLE');
  });

  it('calculates MEDIUM risk when available buffer is between 15 and 44 minutes', () => {
    const res = calculateConnectionRisk(baseJourney, {
      firstTrain: { delayMinutes: 40, dataSource: 'SAMPLE' },
      connectingTrain: { delayMinutes: 0, dataSource: 'SAMPLE' },
    });
    // Expected arrival 09:40, gap 50m, minus 25m transfer = 25m buffer
    assert.equal(res.riskLevel, 'MEDIUM');
    assert.equal(res.availableTransferMinutes, 25);
    assert.equal(res.connectionFeasible, true);
  });

  it('calculates HIGH risk when available buffer is below 15 minutes', () => {
    const res = calculateConnectionRisk(baseJourney, {
      firstTrain: { delayMinutes: 55, dataSource: 'SAMPLE' },
      connectingTrain: { delayMinutes: 0, dataSource: 'SAMPLE' },
    });
    // Expected arrival 09:55, gap 35m, minus 25m transfer = 10m buffer
    assert.equal(res.riskLevel, 'HIGH');
    assert.equal(res.availableTransferMinutes, 10);
    assert.equal(res.connectionFeasible, true);
    assert.equal(res.connectionFeasibilityLabel, 'CRITICAL_TIGHT');
  });

  it('handles negative connection buffer (likely missed connection)', () => {
    const res = calculateConnectionRisk(baseJourney, {
      firstTrain: { delayMinutes: 85, dataSource: 'SAMPLE' },
      connectingTrain: { delayMinutes: 0, dataSource: 'SAMPLE' },
    });
    // Expected arrival 10:25, gap 5m, minus 25m transfer = -20m buffer
    assert.equal(res.riskLevel, 'HIGH');
    assert.equal(res.availableTransferMinutes, -20);
    assert.equal(res.connectionFeasible, false);
    assert.equal(res.connectionFeasibilityLabel, 'LIKELY_MISSED');
  });

  it('handles overnight journeys rolling past midnight cleanly', () => {
    const overnightJourney = {
      ...baseJourney,
      firstTrainScheduledArrival: '23:15',
      connectingTrainScheduledDeparture: '01:55',
      minimumTransferTimeMinutes: 30,
    };
    const res = calculateConnectionRisk(overnightJourney, {
      firstTrain: { delayMinutes: 60, dataSource: 'SAMPLE' },
      connectingTrain: { delayMinutes: 0, dataSource: 'SAMPLE' },
    });
    // Arrival 23:15 + 60m = 00:15 (+1d). Dep = 01:55 (+1d). Gap = 100m. Buffer = 70m.
    assert.equal(res.isOvernight, true);
    assert.equal(res.expectedArrivalTime, '00:15 (+1d)');
    assert.equal(res.expectedConnectingDepartureTime, '01:55 (+1d)');
    assert.equal(res.rawConnectionGapMinutes, 100);
    assert.equal(res.availableTransferMinutes, 70);
    assert.equal(res.riskLevel, 'LOW');
  });

  it('anchors overnight rollover to schedule so large delay causes negative buffer (not +24h jump)', () => {
    const sameDayJourney = {
      ...baseJourney,
      firstTrainScheduledArrival: '22:30',
      connectingTrainScheduledDeparture: '23:30',
      minimumTransferTimeMinutes: 20,
    };
    const res = calculateConnectionRisk(sameDayJourney, {
      firstTrain: { delayMinutes: 120, dataSource: 'SAMPLE' },
      connectingTrain: { delayMinutes: 0, dataSource: 'SAMPLE' },
    });
    // Arrival 00:30 (+1d), Dep 23:30 (day 0) => gap = -60m, buffer = -80m
    assert.equal(res.availableTransferMinutes, -80);
    assert.equal(res.riskLevel, 'HIGH');
    assert.equal(res.connectionFeasible, false);
  });

  it('accounts for delayed connecting trains in buffer math', () => {
    const res = calculateConnectionRisk(baseJourney, {
      firstTrain: { delayMinutes: 55, dataSource: 'SAMPLE' },
      connectingTrain: { delayMinutes: 40, dataSource: 'SAMPLE' },
    });
    // Expected arrival 09:55, expected dep 11:10, gap 75m, buffer 50m -> LOW
    assert.equal(res.expectedConnectingDepartureTime, '11:10');
    assert.equal(res.rawConnectionGapMinutes, 75);
    assert.equal(res.availableTransferMinutes, 50);
    assert.equal(res.riskLevel, 'LOW');
    assert.ok(res.warnings.some((w) => w.includes('also delayed')));
  });

  it('handles missing/unavailable first train status honestly', () => {
    const res = calculateConnectionRisk(baseJourney, {
      firstTrain: { dataSource: 'UNAVAILABLE', delayMinutes: null },
      connectingTrain: { dataSource: 'UNAVAILABLE', delayMinutes: null },
    });
    assert.equal(res.riskLevel, 'UNKNOWN');
    assert.equal(res.statusAvailable, false);
    assert.equal(res.dataSource, 'UNAVAILABLE');
    assert.equal(res.availableTransferMinutes, null);
  });

  it('supports configurable custom thresholds', () => {
    const res = calculateConnectionRisk(
      baseJourney,
      {
        firstTrain: { delayMinutes: 20, dataSource: 'SAMPLE' },
        connectingTrain: { delayMinutes: 0, dataSource: 'SAMPLE' },
      },
      { lowMinBuffer: 60, mediumMinBuffer: 30 }
    );
    // Buffer = 90 - 20 - 25 = 45m -> MEDIUM under custom (60/30)
    assert.equal(res.availableTransferMinutes, 45);
    assert.equal(res.riskLevel, 'MEDIUM');
    assert.deepEqual(res.thresholdsUsed, { lowMinBuffer: 60, mediumMinBuffer: 30 });
  });

  it('rejects invalid dates and times', () => {
    assert.throws(() =>
      calculateConnectionRisk({ ...baseJourney, journeyDate: '2026-02-31' }, {})
    );
    assert.throws(() =>
      calculateConnectionRisk({ ...baseJourney, firstTrainScheduledArrival: '25:99' }, {})
    );
    assert.throws(() =>
      calculateConnectionRisk(baseJourney, {}, { lowMinBuffer: 20, mediumMinBuffer: 30 })
    );
  });

  it('detects worsening risk transitions accurately', () => {
    assert.equal(isRiskWorsening('LOW', 'MEDIUM'), true);
    assert.equal(isRiskWorsening('MEDIUM', 'HIGH'), true);
    assert.equal(isRiskWorsening('LOW', 'HIGH'), true);
    assert.equal(isRiskWorsening('UNKNOWN', 'HIGH'), true);
    assert.equal(isRiskWorsening('HIGH', 'HIGH'), false);
    assert.equal(isRiskWorsening('HIGH', 'MEDIUM'), false);
    assert.equal(isRiskWorsening('LOW', 'LOW'), false);
    assert.equal(isRiskWorsening('LOW', 'UNKNOWN'), false);
  });
});
