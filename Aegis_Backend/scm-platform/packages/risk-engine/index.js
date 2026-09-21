function severityBase(severity) {
  const scores = {
    critical: 9.5,
    high: 7.5,
    medium: 5.0,
    low: 2.5,
    info: 0.5
  };
  return scores[severity] || 0;
}

function criticalityMultiplier(criticality) {
  const multipliers = {
    critical: 1.5,
    high: 1.25,
    medium: 1.0,
    low: 0.75
  };
  return multipliers[criticality] || 1.0;
}

function calculateRiskScore(severity, assetCriticality = 'medium') {
  const base = severityBase(severity);
  const multiplier = criticalityMultiplier(assetCriticality);
  const score = Math.min(10, Number((base * multiplier).toFixed(2)));
  return score;
}

function evaluateFinding(control, asset) {
  const severity = control.severity || 'medium';
  const criticality = asset.criticality || 'medium';
  const risk_score = calculateRiskScore(severity, criticality);
  return {
    risk_score,
    severity,
    risk_explanation: {
      formula: 'severity_base * criticality_multiplier',
      severity_base: severityBase(severity),
      criticality_multiplier: criticalityMultiplier(criticality),
      severity,
      asset_criticality: criticality
    }
  };
}

function slaDueAt(severity, fromDate = new Date()) {
  const days = {
    critical: 7,
    high: 14,
    medium: 30,
    low: 60,
    info: 90
  };
  const d = new Date(fromDate);
  d.setUTCDate(d.getUTCDate() + (days[severity] || 30));
  return d.toISOString();
}

module.exports = {
  calculateRiskScore,
  evaluateFinding,
  severityBase,
  criticalityMultiplier,
  slaDueAt
};
