import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assessJourneyAgainstTrainInfo,
  getTrainInfoByNumber,
  getTrainInfoDatasetMetadata,
  searchTrainInfo,
} from '../backend/src/services/trainInfoService.js';
import {
  getTrainInfoHandler,
  searchTrainsHandler,
} from '../backend/src/handlers/trainInfoHandlers.js';

describe('Kaggle train information dataset integration', () => {
  it('loads the uploaded CSV and exposes its record count', () => {
    const metadata = getTrainInfoDatasetMetadata();
    assert.equal(metadata.loaded, true);
    assert.equal(metadata.recordCount, 11113);
    assert.ok(metadata.fields.includes('trainNumber'));
  });

  it('looks up an exact train number and searches by station', () => {
    const train = getTrainInfoByNumber('107');
    assert.equal(train.trainName, 'SWV-MAO-VLNK');
    assert.equal(train.sourceStation, 'SAWANTWADI ROAD');
    assert.equal(train.destinationStation, 'MADGOAN JN.');
    assert.ok(searchTrainInfo('PUNE', 5).some((item) => item.sourceStation === 'PUNE JN.'));
  });

  it('assesses route endpoints and operating weekdays from the dataset', () => {
    const assessment = assessJourneyAgainstTrainInfo({
      firstTrainNumber: '107',
      connectingTrainNumber: '108',
      journeyDate: '2026-12-19',
      sourceStation: 'SAWANTWADI ROAD',
      connectingStation: 'MADGOAN JN.',
      destinationStation: 'SAWANTWADI ROAD',
      firstTrainScheduledArrival: '09:00',
      connectingTrainScheduledDeparture: '10:30',
    });
    assert.equal(assessment.routeMatches, true);
    assert.equal(assessment.firstTrain.operatesOnJourneyDate, true);
    assert.equal(assessment.connectingTrain.operatesOnJourneyDate, false);
    assert.equal(assessment.status, 'CHECK_REQUIRED');
  });

  it('serves public train search and exact lookup handlers', async () => {
    const search = await searchTrainsHandler({ queryStringParameters: { q: '107' } });
    assert.equal(search.statusCode, 200);
    assert.equal(JSON.parse(search.body).data.trains[0].trainNumber, '107');

    const lookup = await getTrainInfoHandler({ pathParameters: { trainNumber: '107' } });
    assert.equal(lookup.statusCode, 200);
    assert.equal(JSON.parse(lookup.body).data.train.trainNumber, '107');
  });
});
