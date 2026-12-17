'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Lock } from 'lucide-react';
import type { ComplaintStatus, Priority, SlaEval } from '@/types';

const STATUS_STYLES: Record<ComplaintStatus, { label: string; cls: string }> = {
  open: { label: 'Open', cls: 'bg-sky-100 text-sky-900 border-sky-300' },
  triaged: { label: 'Triaged', cls: 'bg-indigo-100 text-indigo-900 border-indigo-300' },
  assigned: { label: 'Assigned', cls: 'bg-cyan-100 text-cyan-900 border-cyan-300' },
  in_progress: { label: 'In Progress', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  waiting_customer: { label: 'Waiting Customer', cls: 'bg-purple-100 text-purple-900 border-purple-300' },
  resolved: { label: 'Resolved', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  closed: { label: 'Closed', cls: 'bg-slate-200 text-slate-900 border-slate-300' },
  reopened: { label: 'Reopened', cls: 'bg-rose-100 text-rose-900 border-rose-300' }
};

const PRIORITY_STYLES: Record<Priority, { label: string; cls: string }> = {
  low: { label: 'Low', cls: 'bg-slate-100 text-slate-800 border-slate-300' },
  medium: { label: 'Medium', cls: 'bg-blue-100 text-blue-900 border-blue-300' },
  high: { label: 'High', cls: 'bg-orange-100 text-orange-900 border-orange-300' },
  critical: { label: 'Critical', cls: 'bg-red-100 text-red-900 border-red-300 font-semibold' }
};

const SLA_STYLES: Record<SlaEval['state'], { label: string; cls: string }> = {
  on_track: { label: 'SLA On Track', cls: 'bg-emerald-50 text-emerald-900 border-emerald-300' },
  at_risk: { label: 'SLA At Risk', cls: 'bg-amber-50 text-amber-900 border-amber-300' },
  overdue: { label: 'SLA Overdue', cls: 'bg-red-100 text-red-900 border-red-400 font-semibold' },
  met: { label: 'SLA Met', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  breached: { label: 'SLA Breached', cls: 'bg-rose-100 text-rose-900 border-rose-300' },
  unknown: { label: 'SLA Unknown', cls: 'bg-slate-100 text-slate-700 border-slate-300' }
};

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.open;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const cfg = PRIORITY_STYLES[priority] || PRIORITY_STYLES.medium;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function SlaBadge({ slaState }: { slaState?: SlaEval }) {
  if (!slaState) return null;
  const cfg = SLA_STYLES[slaState.state] || SLA_STYLES.unknown;
  const Icon =
    slaState.state === 'overdue' || slaState.state === 'breached'
      ? AlertTriangle
      : slaState.state === 'met' || slaState.state === 'on_track'
        ? CheckCircle2
        : Clock;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs border ${cfg.cls}`}>
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

export function EscalatedBadge({ level }: { level: number }) {
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-700 text-white">
      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
      Escalated{level > 1 ? ` L${level}` : ''}
    </span>
  );
}

export function PrivateBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-white">
      <Lock className="w-3 h-3" aria-hidden="true" />
      Private
    </span>
  );
}
