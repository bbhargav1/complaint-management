'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderOpen,
  PlusCircle,
  Zap
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ErrorBanner } from '@/components/ErrorBanner';
import { EmptyState } from '@/components/EmptyState';
import {
  EscalatedBadge,
  PriorityBadge,
  PrivateBadge,
  SlaBadge,
  StatusBadge
} from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import type { Complaint } from '@/types';

interface DashboardResponse {
  counts: {
    total: number;
    open: number;
    inProgress: number;
    waitingCustomer: number;
    resolved: number;
    closed: number;
    reopened: number;
    unassigned: number;
    escalated: number;
    overdueSla: number;
    atRiskSla: number;
  };
  recentComplaints: Complaint[];
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [escalationNotice, setEscalationNotice] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DashboardResponse>('/analytics/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) loadDashboard();
  }, [user, loadDashboard]);

  const handleEvaluateEscalations = async () => {
    setEvaluating(true);
    setEscalationNotice(null);
    try {
      const res = await apiFetch<{ evaluatedCount: number; escalatedComplaints: Array<{ ticketNumber: string }> }>(
        '/escalations/evaluate',
        { method: 'POST' }
      );
      if (res.escalatedComplaints.length === 0) {
        setEscalationNotice(`Checked ${res.evaluatedCount} active case(s). No new SLA escalations triggered.`);
      } else {
        const tickets = res.escalatedComplaints.map((c) => c.ticketNumber).join(', ');
        setEscalationNotice(`Escalated ${res.escalatedComplaints.length} overdue case(s): ${tickets}`);
      }
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to evaluate escalations.');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {user?.role === 'customer'
              ? 'Customer Support Portal'
              : user?.role === 'agent'
                ? 'Agent Workspace'
                : 'Supervisor Operations Console'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Welcome back, {user?.name}. Track complaint ownership, SLA targets, and resolution status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user && ['agent', 'supervisor'].includes(user.role) && (
            <button
              type="button"
              onClick={handleEvaluateEscalations}
              disabled={evaluating}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-sm font-medium disabled:opacity-60"
            >
              <Zap className="w-4 h-4" aria-hidden="true" />
              {evaluating ? 'Checking SLAs...' : 'Check Overdue Escalations'}
            </button>
          )}
          <Link
            href="/complaints/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-teal hover:bg-teal-800 text-white text-sm font-medium shadow-sm"
          >
            <PlusCircle className="w-4 h-4" aria-hidden="true" />
            Submit Complaint
          </Link>
        </div>
      </div>

      {escalationNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 font-medium"
        >
          {escalationNotice}
        </div>
      )}

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadDashboard} />
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : (
        data && (
          <>
            <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-xs font-semibold uppercase tracking-wider">Total Visible</span>
                  <FolderOpen className="w-4 h-4 text-brand-teal" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">{data.counts.total}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {data.counts.open} open • {data.counts.inProgress} in progress
                </p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    {user?.role === 'customer' ? 'Awaiting Your Reply' : 'Unassigned Queue'}
                  </span>
                  <Clock className="w-4 h-4 text-amber-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {user?.role === 'customer' ? data.counts.waitingCustomer : data.counts.unassigned}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {user?.role === 'customer'
                    ? `${data.counts.reopened} reopened`
                    : `${data.counts.atRiskSla} SLA at risk`}
                </p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-xs font-semibold uppercase tracking-wider">Overdue / Escalated</span>
                  <AlertTriangle className="w-4 h-4 text-red-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-red-700">
                  {data.counts.overdueSla} / {data.counts.escalated}
                </p>
                <p className="mt-1 text-xs text-slate-600">Active overdue SLA &amp; escalated cases</p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-xs font-semibold uppercase tracking-wider">Resolved &amp; Closed</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-emerald-800">
                  {data.counts.resolved + data.counts.closed}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {data.counts.resolved} awaiting confirmation • {data.counts.closed} closed
                </p>
              </div>
            </section>

            <section aria-label="Recent complaints" className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Recent Complaint Activity</h2>
                <Link
                  href="/complaints"
                  className="inline-flex items-center gap-1 text-sm font-medium text-brand-teal hover:underline"
                >
                  View all complaints
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>

              {data.recentComplaints.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="No complaints yet"
                    description="Submit your first complaint to start tracking status, updates, and resolution."
                    action={
                      <Link
                        href="/complaints/new"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-teal text-white text-sm font-medium"
                      >
                        <PlusCircle className="w-4 h-4" aria-hidden="true" />
                        Submit Complaint
                      </Link>
                    }
                  />
                </div>
              ) : (
                <ul className="divide-y divide-slate-200">
                  {data.recentComplaints.map((c) => (
                    <li key={c._id}>
                      <Link
                        href={`/complaints/${c._id}`}
                        className="block px-5 py-4 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-mono font-semibold text-slate-600">
                                {c.ticketNumber}
                              </span>
                              <StatusBadge status={c.status} />
                              <PriorityBadge priority={c.priority} />
                              <SlaBadge slaState={c.slaState} />
                              {c.isEscalated && <EscalatedBadge level={c.escalationLevel} />}
                              {c.isPrivate && <PrivateBadge />}
                            </div>
                            <p className="mt-1.5 text-sm font-semibold text-slate-900 truncate">
                              {c.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600">
                              Category: {typeof c.categoryId === 'object' ? c.categoryId.name : ''} •{' '}
                              Assignee: {c.assignedTo ? c.assignedTo.name : 'Unassigned'}
                            </p>
                          </div>
                          <span className="text-xs text-slate-500 shrink-0">
                            Updated {new Date(c.updatedAt).toLocaleString()}
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )
      )}
    </AppShell>
  );
}
