import { isValidDateString, isValidTimeString } from './time.js';

const PHONE_E164_RE = /^\+[1-9]\d{7,14}$/;
const TRAIN_NO_RE = /^[A-Za-z0-9-]{2,12}$/;
const STATION_RE = /^[A-Za-z0-9 .,'()-]{2,80}$/;

export function normalizePhone(phone) {
  if (!phone || typeof phone !== 'string') return '';
  return phone.replace(/[\s\-()]/g, '').trim();
}

export function isValidPhone(phone) {
  const normalized = normalizePhone(phone);
  if (!normalized) return false;
  return PHONE_E164_RE.test(normalized);
}

export function validateJourneyInput(input = {}, { partial = false } = {}) {
  const errors = [];

  const requiredString = (field, label, regex, hint) => {
    const val = input[field];
    if (val === undefined || val === null || String(val).trim() === '') {
      if (!partial) errors.push(`${label} is required.`);
      return;
    }
    const trimmed = String(val).trim();
    if (regex && !regex.test(trimmed)) {
      errors.push(`${label} is invalid. ${hint}`);
    }
  };

  // userId comes strictly from verified JWT sub claim; passengerId is optional alias only
  if (input.passengerId !== undefined && input.passengerId !== null && String(input.passengerId).trim() !== '') {
    requiredString('passengerId', 'Passenger / Session ID', /^[A-Za-z0-9._@-]{2,64}$/, 'Use 2-64 alphanumeric characters.');
  }
  requiredString('sourceStation', 'Source station', STATION_RE, 'Use 2-80 valid characters.');
  requiredString('destinationStation', 'Destination station', STATION_RE, 'Use 2-80 valid characters.');
  requiredString('connectingStation', 'Connecting station', STATION_RE, 'Use 2-80 valid characters.');
  requiredString('firstTrainNumber', 'First train number', TRAIN_NO_RE, 'Use 2-12 alphanumeric characters.');
  requiredString('firstTrainName', 'First train name', null, '');
  requiredString('connectingTrainNumber', 'Connecting train number', TRAIN_NO_RE, 'Use 2-12 alphanumeric characters.');
  requiredString('connectingTrainName', 'Connecting train name', null, '');

  if (input.journeyDate !== undefined || !partial) {
    if (!input.journeyDate || !isValidDateString(input.journeyDate)) {
      errors.push('Journey date must be a valid date in YYYY-MM-DD format.');
    }
  }

  if (input.firstTrainScheduledArrival !== undefined || !partial) {
    if (!input.firstTrainScheduledArrival || !isValidTimeString(input.firstTrainScheduledArrival)) {
      errors.push('First train scheduled arrival must be in HH:mm (24-hour) format.');
    }
  }

  if (input.connectingTrainScheduledDeparture !== undefined || !partial) {
    if (!input.connectingTrainScheduledDeparture || !isValidTimeString(input.connectingTrainScheduledDeparture)) {
      errors.push('Connecting train scheduled departure must be in HH:mm (24-hour) format.');
    }
  }

  if (input.minimumTransferTimeMinutes !== undefined || !partial) {
    const minTransfer = Number(input.minimumTransferTimeMinutes);
    if (!Number.isInteger(minTransfer) || minTransfer < 0 || minTransfer > 720) {
      errors.push('Minimum station transfer time must be a whole number between 0 and 720 minutes.');
    }
  }

  if (input.firstTrainNumber && input.connectingTrainNumber) {
    if (String(input.firstTrainNumber).trim().toUpperCase() === String(input.connectingTrainNumber).trim().toUpperCase()) {
      errors.push('First train number and connecting train number must be different.');
    }
  }

  if (input.sourceStation && input.destinationStation) {
    if (String(input.sourceStation).trim().toLowerCase() === String(input.destinationStation).trim().toLowerCase()) {
      errors.push('Source station and destination station cannot be the same.');
    }
  }

  if (input.phoneNumber !== undefined && input.phoneNumber !== null && String(input.phoneNumber).trim() !== '') {
    if (!isValidPhone(input.phoneNumber)) {
      errors.push('Phone number must be in E.164 format (e.g., +919876543210).');
    }
  }

  if (input.status !== undefined) {
    const allowed = ['ACTIVE', 'COMPLETED', 'CANCELLED', 'ARCHIVED'];
    if (!allowed.includes(String(input.status).toUpperCase())) {
      errors.push(`Status must be one of: ${allowed.join(', ')}.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function sanitizeJourneyInput(input = {}) {
  const clean = {};
  const strFields = [
    'passengerId',
    'sourceStation',
    'sourceCode',
    'destinationStation',
    'destinationCode',
    'connectingStation',
    'connectingCode',
    'firstTrainNumber',
    'firstTrainName',
    'connectingTrainNumber',
    'connectingTrainName',
    'journeyDate',
    'firstTrainScheduledArrival',
    'connectingTrainScheduledDeparture',
    'timezone',
    'notes',
  ];

  for (const field of strFields) {
    if (input[field] !== undefined && input[field] !== null) {
      clean[field] = String(input[field]).trim();
    }
  }

  if (clean.firstTrainNumber) clean.firstTrainNumber = clean.firstTrainNumber.toUpperCase();
  if (clean.connectingTrainNumber) clean.connectingTrainNumber = clean.connectingTrainNumber.toUpperCase();
  if (clean.sourceCode) clean.sourceCode = clean.sourceCode.toUpperCase();
  if (clean.destinationCode) clean.destinationCode = clean.destinationCode.toUpperCase();
  if (clean.connectingCode) clean.connectingCode = clean.connectingCode.toUpperCase();

  if (input.minimumTransferTimeMinutes !== undefined) {
    clean.minimumTransferTimeMinutes = Number(input.minimumTransferTimeMinutes);
  }

  if (input.phoneNumber !== undefined) {
    clean.phoneNumber = normalizePhone(String(input.phoneNumber || ''));
  }

  if (input.status !== undefined) {
    clean.status = String(input.status).toUpperCase();
  }

  if (input.connectingTrainDateOffset !== undefined) {
    clean.connectingTrainDateOffset = Number(input.connectingTrainDateOffset) === 1 ? 1 : 0;
  }

  return clean;
}
