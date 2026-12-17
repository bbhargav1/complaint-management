const PRIORITY_MULTIPLIERS = {
  critical: 0.25,
  high: 0.5,
  medium: 1.0,
  low: 1.5
};

export function computeSlaWindow(category, priority, fromDate = new Date()) {
  const baseResponseHours = category?.slaResponseHours || 24;
  const baseResolutionHours = category?.slaResolutionHours || 72;
  const multiplier = PRIORITY_MULTIPLIERS[priority] ?? 1.0;

  const responseHours = Math.max(1, Math.round(baseResponseHours * multiplier));
  const resolutionHours = Math.max(2, Math.round(baseResolutionHours * multiplier));

  const firstResponseDueAt = new Date(fromDate.getTime() + responseHours * 60 * 60 * 1000);
  const resolutionDueAt = new Date(fromDate.getTime() + resolutionHours * 60 * 60 * 1000);

  return {
    policyName: `${category?.name || 'Standard'} (${priority.toUpperCase()})`,
    firstResponseDueAt,
    resolutionDueAt,
    firstRespondedAt: null,
    resolvedAt: null,
    responseBreached: false,
    resolutionBreached: false
  };
}

export function evaluateSlaState(complaint, now = new Date()) {
  const sla = complaint.sla;
  if (!sla) return { state: 'unknown', responseOverdue: false, resolutionOverdue: false };

  const isTerminal = complaint.status === 'resolved' || complaint.status === 'closed';
  const responseDue = new Date(sla.firstResponseDueAt);
  const resolutionDue = new Date(sla.resolutionDueAt);

  const responseOverdue = !sla.firstRespondedAt && !isTerminal && now > responseDue;
  const resolutionOverdue = !isTerminal && now > resolutionDue;

  if (isTerminal) {
    const met = !sla.resolutionBreached && (!sla.resolvedAt || new Date(sla.resolvedAt) <= resolutionDue);
    return {
      state: met ? 'met' : 'breached',
      responseOverdue: false,
      resolutionOverdue: false
    };
  }

  if (responseOverdue || resolutionOverdue || sla.resolutionBreached) {
    return {
      state: 'overdue',
      responseOverdue,
      resolutionOverdue
    };
  }

  const msRemaining = resolutionDue.getTime() - now.getTime();
  const totalWindow = Math.max(1, resolutionDue.getTime() - new Date(complaint.createdAt || now).getTime());
  const ratioRemaining = msRemaining / totalWindow;

  if (ratioRemaining <= 0.25 || msRemaining <= 4 * 60 * 60 * 1000) {
    return {
      state: 'at_risk',
      responseOverdue: false,
      resolutionOverdue: false
    };
  }

  return {
    state: 'on_track',
    responseOverdue: false,
    resolutionOverdue: false
  };
}
