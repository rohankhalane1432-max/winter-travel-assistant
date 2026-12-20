import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { getConfig } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { formatDuration } from '../utils/time.js';

/**
 * Amazon Bedrock AI Explanation Service (AWS SDK v3 Converse API).
 *
 * Guardrails:
 * - Passes ONLY verified/provider-returned train data + deterministic risk engine output.
 * - Explicitly forbids inventing train timings, availability, or overriding risk levels.
 * - Gracefully falls back to a deterministic rule-based explainer if Bedrock is disabled,
 *   unconfigured, lacks credentials, or encounters an API error.
 */

let bedrockClient = null;
function getBedrockClient() {
  if (!bedrockClient) {
    const config = getConfig();
    bedrockClient = new BedrockRuntimeClient({ region: config.awsRegion });
  }
  return bedrockClient;
}

export function getBedrockInfo() {
  const config = getConfig();
  return {
    enabled: config.bedrock.enabled,
    modelId: config.bedrock.modelId,
    region: config.awsRegion,
    canAttemptInvoke: config.bedrock.enabled && config.hasAwsCreds,
    statusLabel: !config.bedrock.enabled
      ? 'Disabled (Using Rule-Based Fallback)'
      : config.hasAwsCreds
      ? `Amazon Bedrock Configured (${config.bedrock.modelId})`
      : 'Rule-Based Fallback (No AWS Credentials Detected)',
  };
}

export function buildRuleBasedExplanation(journey, riskResult, trainStatus = {}, reason = null) {
  const firstStatus = trainStatus.firstTrain || {};
  const connStatus = trainStatus.connectingTrain || {};
  const delayMin = riskResult.firstTrainDelayMinutes;
  const buffer = riskResult.availableTransferMinutes;
  const dataTag = riskResult.dataSource === 'LIVE' ? 'live status' : 'sample data';

  if (riskResult.riskLevel === 'UNKNOWN' || !riskResult.statusAvailable) {
    return {
      summary: `Live train delay data for ${journey.firstTrainNumber} (${journey.firstTrainName}) is currently unavailable, so transfer risk at ${journey.connectingStation} cannot be confirmed.`,
      fogImpact: 'Current winter fog visibility and delay impact could not be retrieved from the configured railway data provider.',
      transferAssessment: riskResult.explanation,
      suggestions: [
        'Check the official railway enquiry portal or station announcements for live arrival updates.',
        `Plan to keep at least ${journey.minimumTransferTimeMinutes} minutes of walking buffer inside ${journey.connectingStation}.`,
        'Switch to Sample Data mode in Settings if you want to explore simulated fog scenarios.',
      ],
      actionUrgency: 'VERIFY',
      aiSource: 'RULE_BASED_FALLBACK',
      aiSourceLabel: 'Rule-Based Analysis (Fallback)',
      fallbackReason: reason || 'Train status unavailable.',
      modelId: null,
      generatedAt: new Date().toISOString(),
    };
  }

  let summary;
  let actionUrgency;
  const suggestions = [];

  if (riskResult.riskLevel === 'HIGH') {
    actionUrgency = 'IMMEDIATE';
    summary =
      buffer < 0
        ? `Critical alert based on ${dataTag}: ${journey.firstTrainNumber} is delayed by ${formatDuration(delayMin)}, putting expected arrival (${riskResult.expectedArrivalTime}) past a safe transfer window for ${journey.connectingTrainNumber} (${buffer} min buffer).`
        : `High risk based on ${dataTag}: after a ${formatDuration(delayMin)} delay on ${journey.firstTrainNumber}, only ${buffer} min of extra buffer remains at ${journey.connectingStation} beyond the required ${journey.minimumTransferTimeMinutes} min transfer time.`;
    suggestions.push(
      `Review alternative connections departing ${journey.connectingStation} toward ${journey.destinationStation} immediately.`,
      'Move near the coach doorway 15 minutes before reaching the junction if you still attempt the transfer.',
      'Confirm whether the connecting train platform is close by via station signage or enquiry desk.',
      'Keep offline copies of your PNR, ID proof, and backup train numbers in case of poor winter connectivity.'
    );
  } else if (riskResult.riskLevel === 'MEDIUM') {
    actionUrgency = 'MONITOR';
    summary = `Caution based on ${dataTag}: ${journey.firstTrainNumber} has a ${formatDuration(delayMin)} delay, narrowing your transfer buffer at ${journey.connectingStation} to ${buffer} min (between ${riskResult.thresholdsUsed.mediumMinBuffer} and ${riskResult.thresholdsUsed.lowMinBuffer - 1} min).`;
    suggestions.push(
      `Keep monitoring ${journey.firstTrainNumber} approaching ${journey.connectingStation} — even a 20–30 min fog slowdown can push this into HIGH risk.`,
      'Verify connecting train platform and coach position before disembarking.',
      'Have backup departure options bookmarked from the Alternative Connections tab.'
    );
  } else {
    actionUrgency = 'ROUTINE';
    summary = `Connection looks comfortable based on ${dataTag}: ${journey.firstTrainNumber} is delayed by ${formatDuration(delayMin)}, leaving ${buffer} min of transfer buffer at ${journey.connectingStation} after your ${journey.minimumTransferTimeMinutes} min minimum station transfer.`;
    suggestions.push(
      'Check platform updates again 2 hours prior to arriving at the connecting station.',
      'Use the extra buffer time safely inside the waiting hall during cold winter temperatures.',
      'Keep alerts enabled so automated monitoring warns you if fog thickens.'
    );
  }

  if (riskResult.isOvernight) {
    suggestions.push('Because this involves an overnight schedule rollover, double-check the calendar departure date on the station board.');
  }

  const fogImpact = firstStatus.delayReason
    ? `${firstStatus.weatherCondition ? `[${firstStatus.weatherCondition}] ` : ''}${firstStatus.delayReason}${firstStatus.visibilityMeters ? ` (Estimated visibility: ~${firstStatus.visibilityMeters} m).` : ''}`
    : delayMin >= 30
    ? `A ${formatDuration(delayMin)} delay indicates likely winter fog caution orders or track congestion along the corridor.`
    : `Minimal weather disruption reported at this check (${formatDuration(delayMin)} delay).`;

  const transferAssessment =
    riskResult.connectingTrainDelayMinutes > 0
      ? `${riskResult.explanation} Note: ${journey.connectingTrainNumber} is also reporting a ${riskResult.connectingTrainDelayMinutes} min delay (${connStatus.sourceLabel || dataTag}), which slightly widens the gap—nevertheless, connecting delays can be recovered unexpectedly.`
      : riskResult.explanation;

  return {
    summary,
    fogImpact,
    transferAssessment,
    suggestions,
    actionUrgency,
    aiSource: 'RULE_BASED_FALLBACK',
    aiSourceLabel: 'Rule-Based Analysis (Fallback)',
    fallbackReason: reason || 'Amazon Bedrock credentials not configured; deterministic rule-based explanation generated.',
    modelId: null,
    generatedAt: new Date().toISOString(),
  };
}

function buildPrompt(journey, riskResult, trainStatus) {
  const firstStatus = trainStatus?.firstTrain || {};
  const connStatus = trainStatus?.connectingTrain || {};

  return JSON.stringify(
    {
      task: 'Explain this railway connection risk concisely for a winter traveler.',
      strictRules: [
        'Do NOT invent train numbers, departure times, arrival times, platforms, or seat availability.',
        'Do NOT change or override the backend-calculated riskLevel or availableTransferMinutes.',
        'State clearly if the dataSource is SAMPLE rather than LIVE.',
        'Return STRICT valid JSON only with keys: summary (string), fogImpact (string), transferAssessment (string), suggestions (array of 3-4 concise strings), actionUrgency ("IMMEDIATE" | "MONITOR" | "ROUTINE" | "VERIFY").',
      ],
      journey: {
        source: journey.sourceStation,
        connectingStation: journey.connectingStation,
        destination: journey.destinationStation,
        journeyDate: journey.journeyDate,
        firstTrain: `${journey.firstTrainNumber} ${journey.firstTrainName}`,
        firstTrainScheduledArrival: journey.firstTrainScheduledArrival,
        connectingTrain: `${journey.connectingTrainNumber} ${journey.connectingTrainName}`,
        connectingTrainScheduledDeparture: journey.connectingTrainScheduledDeparture,
        minimumTransferTimeMinutes: journey.minimumTransferTimeMinutes,
      },
      trainStatus: {
        dataSource: riskResult.dataSource,
        firstTrainDelayMinutes: riskResult.firstTrainDelayMinutes,
        firstTrainWeather: firstStatus.weatherCondition,
        firstTrainReason: firstStatus.delayReason,
        connectingTrainDelayMinutes: riskResult.connectingTrainDelayMinutes,
      },
      deterministicRiskCalculation: {
        riskLevel: riskResult.riskLevel,
        riskScore: riskResult.riskScore,
        expectedArrivalTime: riskResult.expectedArrivalTime,
        expectedConnectingDepartureTime: riskResult.expectedConnectingDepartureTime,
        availableTransferMinutes: riskResult.availableTransferMinutes,
        connectionFeasible: riskResult.connectionFeasible,
        isOvernight: riskResult.isOvernight,
        thresholdsUsed: riskResult.thresholdsUsed,
      },
    },
    null,
    2
  );
}

function parseBedrockJson(rawText) {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  const jsonStart = trimmed.indexOf('{');
  const jsonEnd = trimmed.lastIndexOf('}');
  if (jsonStart === -1 || jsonEnd === -1) return null;
  try {
    const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1));
    if (!parsed.summary || !Array.isArray(parsed.suggestions)) return null;
    return {
      summary: String(parsed.summary),
      fogImpact: String(parsed.fogImpact || ''),
      transferAssessment: String(parsed.transferAssessment || ''),
      suggestions: parsed.suggestions.slice(0, 5).map(String),
      actionUrgency: ['IMMEDIATE', 'MONITOR', 'ROUTINE', 'VERIFY'].includes(parsed.actionUrgency)
        ? parsed.actionUrgency
        : 'MONITOR',
    };
  } catch {
    return null;
  }
}

export async function generateRiskExplanation(journey, riskResult, trainStatus = {}) {
  const config = getConfig();

  if (!config.bedrock.enabled) {
    return buildRuleBasedExplanation(
      journey,
      riskResult,
      trainStatus,
      'BEDROCK_ENABLED is set to false.'
    );
  }

  if (!config.hasAwsCreds) {
    return buildRuleBasedExplanation(
      journey,
      riskResult,
      trainStatus,
      'AWS credentials are not available in this environment. Using rule-based fallback.'
    );
  }

  try {
    const client = getBedrockClient();
    const command = new ConverseCommand({
      modelId: config.bedrock.modelId,
      system: [
        {
          text: 'You are a careful winter railway travel assistant. You explain backend-calculated connection risk results concisely without inventing schedules or overriding risk calculations. Always output valid JSON.',
        },
      ],
      messages: [
        {
          role: 'user',
          content: [{ text: buildPrompt(journey, riskResult, trainStatus) }],
        },
      ],
      inferenceConfig: {
        maxTokens: config.bedrock.maxTokens,
        temperature: 0.2,
      },
    });

    const response = await client.send(command);
    const outputText =
      response?.output?.message?.content?.find((block) => typeof block.text === 'string')?.text || '';
    const parsed = parseBedrockJson(outputText);

    if (!parsed) {
      logger.warn('Bedrock response could not be parsed as structured JSON; using fallback');
      return buildRuleBasedExplanation(
        journey,
        riskResult,
        trainStatus,
        'Bedrock response format was invalid JSON; fell back to rule-based explanation.'
      );
    }

    return {
      ...parsed,
      aiSource: 'AMAZON_BEDROCK',
      aiSourceLabel: `Amazon Bedrock (${config.bedrock.modelId})`,
      fallbackReason: null,
      modelId: config.bedrock.modelId,
      generatedAt: new Date().toISOString(),
    };
  } catch (err) {
    logger.warn('Amazon Bedrock invocation failed; using rule-based fallback', {
      modelId: config.bedrock.modelId,
      region: config.awsRegion,
      error: err.message,
    });
    return buildRuleBasedExplanation(
      journey,
      riskResult,
      trainStatus,
      `Amazon Bedrock unavailable (${err.name || 'Error'}: ${err.message}).`
    );
  }
}
