import { getTrainInfoByNumber, getTrainInfoDatasetMetadata, searchTrainInfo } from '../services/trainInfoService.js';
import { getPathParam, getQueryParam, notFound, ok, serverError } from '../utils/response.js';

export async function searchTrainsHandler(event) {
  try {
    const query = String(getQueryParam(event, 'q', '') || '').trim();
    const limit = Number(getQueryParam(event, 'limit', 12));
    const metadata = getTrainInfoDatasetMetadata();
    if (!metadata.loaded) return serverError(`Train information dataset could not be loaded: ${metadata.error || 'unknown error'}`);
    if (!query) return ok({ trains: [], metadata, message: 'Enter a train number, train name, or station to search.' });
    return ok({ trains: searchTrainInfo(query, limit), metadata });
  } catch (err) {
    return serverError(`Unable to search train information: ${err.message}`);
  }
}

export async function getTrainInfoHandler(event) {
  try {
    const trainNumber = getPathParam(event, 'trainNumber');
    const metadata = getTrainInfoDatasetMetadata();
    if (!metadata.loaded) return serverError(`Train information dataset could not be loaded: ${metadata.error || 'unknown error'}`);
    const train = getTrainInfoByNumber(trainNumber);
    if (!train) return notFound(`Train ${trainNumber} was not found in the uploaded train-info dataset.`);
    return ok({ train, metadata });
  } catch (err) {
    return serverError(`Unable to load train information: ${err.message}`);
  }
}
