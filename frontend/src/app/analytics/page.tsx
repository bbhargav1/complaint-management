'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ErrorBanner } from '@/components/ErrorBanner';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';

interface ResolutionAnalyticsResponse {
  summary: {
    totalComplaints: number;
    resolvedCount: number;
    avgResolutionHours: number;
    medianResolutionHours: number;
    slaComplianceRate: number;
    escalatedCount: number;
  };
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  byCategory: Array<{
    category: string;
    total: number;
    resolved: number;
    avgResolutionHours: number;
  }>;
  byAgent: Array<{
    agentId: string;
    agentName: string;
    activeCount: number;
    resolvedCount: number;
    avgResolutionHours: number;
  }>;
}

export default function AnalyticsDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<ResolutionAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<ResolutionAnalyticsResponse>('/analytics/resolution-time');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load resolution metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && ['agent', 'supervisor'].includes(user.role)) {
      loadAnalytics();
    }
  }, [user, loadAnalytics]);

  if (user && user.role === 'customer') {
    return (
      <AppShell>
        <ErrorBanner message="Access denied. Resolution metrics are restricted to support agents and supervisors." />
      </AppShell>
    );
  }

  const maxStatusCount = data
    ? Math.max(1, ...Object.values(data.byStatus))
    : 1;

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Resolution Time &amp; SLA Dashboard</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Monitor resolution velocity, SLA adherence, category volume, and agent workload.
        </p>
      </div>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadAnalytics} />
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : (
        data && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
                  <span>Avg Resolution Time</span>
                  <Clock className="w-4 h-4 text-brand-teal" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {data.summary.avgResolutionHours}h
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Median: {data.summary.medianResolutionHours}h ({data.summary.resolvedCount} resolved)
                </p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
                  <span>SLA Compliance</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-emerald-800">
                  {data.summary.slaComplianceRate}%
                </p>
                <p className="mt-1 text-xs text-slate-500">Target resolution SLA adherence</p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
                  <span>Total Tracked</span>
                  <BarChart3 className="w-4 h-4 text-brand-navy" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {data.summary.totalComplaints}
                </p>
                <p className="mt-1 text-xs text-slate-500">Visible across role scope</p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-600 text-xs font-semibold uppercase">
                  <span>Escalated Cases</span>
                  <ShieldAlert className="w-4 h-4 text-red-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-bold text-red-700">
                  {data.summary.escalatedCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">Triggered by SLA or manual review</p>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Status Breakdown Bar Chart */}
              <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                <h2 className="text-base font-semibold text-slate-900 mb-4">Volume by Status</h2>
                <div className="space-y-3">
                  {Object.entries(data.byStatus).map(([key, count]) => (
                    <div key={key}>
                      <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                        <span className="capitalize">{key.replace('_', ' ')}</span>
                        <span>{count}</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-brand-teal rounded-full"
                          style={{ width: `${Math.round((count / maxStatusCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Category Resolution Time */}
              <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                <h2 className="text-base font-semibold text-slate-900 mb-4">
                  Resolution Time by Category
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="py-2 font-semibold">Category</th>
                        <th className="py-2 font-semibold">Total</th>
                        <th className="py-2 font-semibold">Resolved</th>
                        <th className="py-2 font-semibold">Avg Hours</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.byCategory.map((row) => (
                        <tr key={row.category}>
                          <td className="py-2.5 font-medium text-slate-900">{row.category}</td>
                          <td className="py-2.5 text-slate-700">{row.total}</td>
                          <td className="py-2.5 text-slate-700">{row.resolved}</td>
                          <td className="py-2.5 font-semibold text-brand-teal">
                            {row.avgResolutionHours}h
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>

            {/* Agent Performance */}
            <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900 mb-4">Agent Workload &amp; Resolution</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2 font-semibold">Agent</th>
                      <th className="py-2 font-semibold">Active Assigned</th>
                      <th className="py-2 font-semibold">Resolved</th>
                      <th className="py-2 font-semibold">Avg Resolution Hours</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.byAgent.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-slate-500">
                          No agent assignments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.byAgent.map((ag) => (
                        <tr key={ag.agentId}>
                          <td className="py-2.5 font-medium text-slate-900">{ag.agentName}</td>
                          <td className="py-2.5 text-slate-700">{ag.activeCount}</td>
                          <td className="py-2.5 text-slate-700">{ag.resolvedCount}</td>
                          <td className="py-2.5 font-semibold text-brand-teal">
                            {ag.avgResolutionHours}h
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      )}
    </AppShell>
  );
}
