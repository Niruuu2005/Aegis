/**
 * Risk Scoring & SLA Calculator Engine
 * Implements SRS Section 4: R(f) = C_asset * S_control * E_exposure
 */

const CRITICALITY_WEIGHTS = {
  tier_0: 1.0,
  critical: 1.0,
  tier_1: 0.8,
  high: 0.8,
  tier_2: 0.5,
  medium: 0.5,
  tier_3: 0.2,
  low: 0.2
};

const CONTROL_SEVERITY_WEIGHTS = {
  critical: 100.0,
  high: 75.0,
  medium: 40.0,
  low: 15.0
};

const EXPOSURE_WEIGHTS = {
  internet_facing: 1.0,
  internal_prod: 0.7,
  internal_staging: 0.4,
  isolated: 0.2
};

const SLA_HOURS = {
  critical: 48,
  high: 168,     // 7 days
  medium: 720,   // 30 days
  low: 2160      // 90 days
};

/**
 * Calculates Finding Risk Score
 * @param {Object} params
 * @param {string} params.assetCriticality - tier_0, tier_1, tier_2, tier_3
 * @param {string} params.controlSeverity - critical, high, medium, low
 * @param {string} params.exposureLevel - internet_facing, internal_prod, internal_staging, isolated
 * @returns {number} Score from 1.0 to 100.0
 */
export function calculateRiskScore({ assetCriticality = 'tier_2', controlSeverity = 'medium', exposureLevel = 'internal_prod' } = {}) {
  const c = CRITICALITY_WEIGHTS[String(assetCriticality).toLowerCase()] ?? 0.5;
  const s = CONTROL_SEVERITY_WEIGHTS[String(controlSeverity).toLowerCase()] ?? 40.0;
  const e = EXPOSURE_WEIGHTS[String(exposureLevel).toLowerCase()] ?? 0.7;

  const rawScore = c * s * e;
  const clamped = Math.min(100.0, Math.max(1.0, rawScore));
  return Math.round(clamped * 100) / 100;
}

/**
 * Calculates SLA breach deadline
 * @param {string} controlSeverity - critical, high, medium, low
 * @param {Date} [fromTime=new Date()]
 * @returns {Date} SLA breach timestamp
 */
export function calculateSlaBreach(controlSeverity = 'medium', fromTime = new Date()) {
  const hours = SLA_HOURS[String(controlSeverity).toLowerCase()] ?? 720;
  return new Date(fromTime.getTime() + hours * 3600 * 1000);
}

/**
 * Checks if a finding SLA has breached
 * @param {Date|string} slaBreachAt
 * @param {Date} [currentTime=new Date()]
 * @returns {boolean}
 */
export function isSlaBreached(slaBreachAt, currentTime = new Date()) {
  if (!slaBreachAt) return false;
  const breach = new Date(slaBreachAt);
  return currentTime.getTime() > breach.getTime();
}
