import { readFileSync } from 'node:fs';

const DATASET_URL = new URL('../../data/train_info.csv', import.meta.url);
let cachedRows = null;
let loadError = null;

function parseCsvLine(line) {
  const fields = [];
  let value = '';
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      fields.push(value);
      value = '';
    } else {
      value += char;
    }
  }
  fields.push(value);
  return fields;
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function normalizeOperatingDay(rawDay) {
  const raw = String(rawDay || '').trim();
  // The supplied CSV contains values such as "Mondayd" as well as "Monday".
  // Treat the trailing "d" as a dataset formatting artefact only when the
  // remaining text is an exact weekday name; retain rawDays for traceability.
  const withoutSuffix = raw.replace(/d$/i, '');
  const weekdays = new Map([
    ['monday', 'Monday'],
    ['tuesday', 'Tuesday'],
    ['wednesday', 'Wednesday'],
    ['thursday', 'Thursday'],
    ['friday', 'Friday'],
    ['saturday', 'Saturday'],
    ['sunday', 'Sunday'],
  ]);
  return weekdays.get(withoutSuffix.toLowerCase()) || weekdays.get(raw.toLowerCase()) || null;
}

function loadRows() {
  if (cachedRows) return cachedRows;
  if (loadError) return [];

  try {
    const content = readFileSync(DATASET_URL, 'utf8').replace(/^\uFEFF/, '');
    const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length < 2) throw new Error('The train information CSV is empty.');

    const headers = parseCsvLine(lines[0]).map((header) => header.trim());
    const required = [
      'Train_No',
      'Train_Name',
      'Source_Station_Name',
      'Destination_Station_Name',
      'days',
    ];
    const missing = required.filter((field) => !headers.includes(field));
    if (missing.length) {
      throw new Error(`Train information CSV is missing columns: ${missing.join(', ')}.`);
    }

    const indexes = Object.fromEntries(required.map((field) => [field, headers.indexOf(field)]));
    cachedRows = lines.slice(1).map((line) => {
      const values = parseCsvLine(line);
      const rawDays = String(values[indexes.days] || '').trim();
      return {
        trainNumber: String(values[indexes.Train_No] || '').trim(),
        trainName: String(values[indexes.Train_Name] || '').trim(),
        sourceStation: String(values[indexes.Source_Station_Name] || '').trim(),
        destinationStation: String(values[indexes.Destination_Station_Name] || '').trim(),
        days: normalizeOperatingDay(rawDays),
        rawDays,
      };
    }).filter((row) => row.trainNumber && row.trainName && row.sourceStation && row.destinationStation);

    return cachedRows;
  } catch (err) {
    loadError = err;
    return [];
  }
}

export function getTrainInfoDatasetMetadata() {
  const rows = loadRows();
  return {
    dataset: 'Kaggle Indian Railways Latest · train_info.csv',
    loaded: rows.length > 0,
    recordCount: rows.length,
    fields: ['trainNumber', 'trainName', 'sourceStation', 'destinationStation', 'days'],
    error: loadError?.message || null,
    dataType: 'STATIC_DATASET',
    note: 'Dataset information is not live running status and does not contain delay history or station-by-station timings.',
  };
}

export function getTrainInfoByNumber(trainNumber) {
  const wanted = String(trainNumber || '').trim().toUpperCase();
  if (!wanted) return null;
  return loadRows().find((row) => row.trainNumber.toUpperCase() === wanted) || null;
}

export function searchTrainInfo(query, limit = 12) {
  const q = normalizeText(query);
  if (!q) return [];
  const maxResults = Math.max(1, Math.min(50, Number(limit) || 12));
  const rows = loadRows();

  return rows
    .filter((row) => [row.trainNumber, row.trainName, row.sourceStation, row.destinationStation]
      .some((field) => normalizeText(field).includes(q)))
    .sort((a, b) => {
      const aNumberExact = a.trainNumber.toUpperCase() === String(query).trim().toUpperCase();
      const bNumberExact = b.trainNumber.toUpperCase() === String(query).trim().toUpperCase();
      if (aNumberExact !== bNumberExact) return aNumberExact ? -1 : 1;
      const aNumberPrefix = a.trainNumber.toUpperCase().startsWith(String(query).trim().toUpperCase());
      const bNumberPrefix = b.trainNumber.toUpperCase().startsWith(String(query).trim().toUpperCase());
      if (aNumberPrefix !== bNumberPrefix) return aNumberPrefix ? -1 : 1;
      return a.trainNumber.localeCompare(b.trainNumber, undefined, { numeric: true });
    })
    .slice(0, maxResults);
}

function weekdayForDate(dateString, dayOffset = 0) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateString || ''))) return null;
  const date = new Date(`${dateString}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + dayOffset);
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.getUTCDay()];
}

function sameStation(a, b) {
  return Boolean(normalizeText(a) && normalizeText(a) === normalizeText(b));
}

export function assessJourneyAgainstTrainInfo(journey = {}) {
  const firstTrain = getTrainInfoByNumber(journey.firstTrainNumber);
  const connectingTrain = getTrainInfoByNumber(journey.connectingTrainNumber);
  const firstDay = weekdayForDate(journey.journeyDate, 0);
  const departureOffset =
    String(journey.connectingTrainScheduledDeparture || '') < String(journey.firstTrainScheduledArrival || '')
      ? 1
      : Number(journey.connectingTrainDateOffset) === 1
        ? 1
        : 0;
  const connectingDay = weekdayForDate(journey.journeyDate, departureOffset);

  const firstTrainAssessment = firstTrain
    ? {
        found: true,
        ...firstTrain,
        operatesOnJourneyDate: firstTrain.days && firstDay ? firstTrain.days === firstDay : null,
        checkedDay: firstDay,
        sourceMatches: sameStation(firstTrain.sourceStation, journey.sourceStation),
        destinationMatches: sameStation(firstTrain.destinationStation, journey.connectingStation),
      }
    : { found: false, trainNumber: String(journey.firstTrainNumber || ''), operatesOnJourneyDate: null };

  const connectingTrainAssessment = connectingTrain
    ? {
        found: true,
        ...connectingTrain,
        operatesOnJourneyDate: connectingTrain.days && connectingDay ? connectingTrain.days === connectingDay : null,
        checkedDay: connectingDay,
        sourceMatches: sameStation(connectingTrain.sourceStation, journey.connectingStation),
        destinationMatches: sameStation(connectingTrain.destinationStation, journey.destinationStation),
      }
    : { found: false, trainNumber: String(journey.connectingTrainNumber || ''), operatesOnJourneyDate: null };

  const routeChecksAvailable = Boolean(firstTrain && connectingTrain);
  const routeMatches = routeChecksAvailable
    ? firstTrainAssessment.sourceMatches &&
      firstTrainAssessment.destinationMatches &&
      connectingTrainAssessment.sourceMatches &&
      connectingTrainAssessment.destinationMatches
    : null;

  const warnings = [];
  if (!firstTrain) warnings.push(`Train ${journey.firstTrainNumber || '(first train)'} is not present in the uploaded Kaggle train-info dataset; its details remain user-provided.`);
  if (!connectingTrain) warnings.push(`Train ${journey.connectingTrainNumber || '(connecting train)'} is not present in the uploaded Kaggle train-info dataset; its details remain user-provided.`);
  if (routeChecksAvailable && !routeMatches) {
    warnings.push('The dataset endpoints do not exactly match the entered source → connection → destination. Check the route manually; this dataset contains only each train’s listed origin and destination.');
  }
  if (firstTrainAssessment.operatesOnJourneyDate === false) {
    warnings.push(`The dataset lists first train ${firstTrain.trainNumber} for ${firstTrain.days}, not ${firstDay}. Verify the journey date against a current timetable.`);
  }
  if (connectingTrainAssessment.operatesOnJourneyDate === false) {
    warnings.push(`The dataset lists connecting train ${connectingTrain.trainNumber} for ${connectingTrain.days}, not ${connectingDay}. Verify the journey date against a current timetable.`);
  }

  const bothFound = Boolean(firstTrain && connectingTrain);
  const status = !bothFound
    ? 'PARTIAL_MATCH'
    : routeMatches === false ||
      firstTrainAssessment.operatesOnJourneyDate === false ||
      connectingTrainAssessment.operatesOnJourneyDate === false
      ? 'CHECK_REQUIRED'
      : 'DATASET_MATCH';

  return {
    dataSource: 'KAGGLE_TRAIN_INFO',
    status,
    datasetRecordCount: loadRows().length,
    firstTrain: firstTrainAssessment,
    connectingTrain: connectingTrainAssessment,
    routeMatches,
    routeMatchScope: 'Listed origin/destination only; intermediate stops are not included in this CSV.',
    warnings,
    affectsDelayPrediction: false,
  };
}
