'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Power, Zap } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ErrorBanner } from '@/components/ErrorBanner';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import type { EscalationRule, Priority } from '@/types';

export default function EscalationsAdminPage() {
  const { user } = useAuth();
  const [rules, setRules] = useState<EscalationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<{
    evaluatedCount: number;
    escalatedComplaints: Array<{ _id: string; ticketNumber: string; title: string; priority: string }>;
  } | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerCondition, setTriggerCondition] =
    useState<EscalationRule['triggerCondition']>('overdue_resolution');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [thresholdValue, setThresholdValue] = useState(0);
  const [actionBumpPriority, setActionBumpPriority] = useState(true);

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ rules: EscalationRule[] }>('/escalations/rules');
      setRules(res.rules);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load escalation rules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'supervisor') loadRules();
  }, [user?.role, loadRules]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/escalations/rules', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          triggerCondition,
          priorityFilter,
          thresholdValue,
          actionBumpPriority,
          actionNotifySupervisor: true
        })
      });
      setName('');
      setDescription('');
      await loadRules();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create escalation rule.');
    }
  };

  const handleEvaluate = async () => {
    setError(null);
    try {
      const res = await apiFetch<{
        evaluatedCount: number;
        escalatedComplaints: Array<{ _id: string; ticketNumber: string; title: string; priority: string }>;
      }>('/escalations/evaluate', { method: 'POST' });
      setEvalResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to evaluate escalations.');
    }
  };

  const toggleRule = async (rule: EscalationRule) => {
    try {
      await apiFetch(`/escalations/rules/${rule._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !rule.isActive })
      });
      await loadRules();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update rule.');
    }
  };

  if (user && user.role !== 'supervisor') {
    return (
      <AppShell>
        <ErrorBanner message="Access denied. Escalation rule administration is restricted to supervisors." />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Escalation Rules Engine</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Define automated SLA breach escalation triggers and run on-demand overdue checks.
          </p>
        </div>
        <button
          type="button"
          onClick={handleEvaluate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium shadow-sm"
        >
          <Zap className="w-4 h-4" aria-hidden="true" />
          Run Escalation Check Now
        </button>
      </div>

      {evalResult && (
        <div role="status" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">
            Evaluated {evalResult.evaluatedCount} active complaint(s): triggered{' '}
            {evalResult.escalatedComplaints.length} new escalation(s).
          </p>
          {evalResult.escalatedComplaints.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs">
              {evalResult.escalatedComplaints.map((c) => (
                <li key={c._id}>
                  <Link href={`/complaints/${c._id}`} className="font-semibold underline">
                    {c.ticketNumber}
                  </Link>{' '}
                  — {c.title} (Priority: {c.priority})
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={loadRules} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm h-fit">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Create Escalation Rule</h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label htmlFor="rule-name" className="block text-xs font-medium text-slate-700 mb-1">
                Rule Name
              </label>
              <input
                id="rule-name"
                type="text"
                required
                minLength={3}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Critical SLA Breach Alert"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="rule-cond" className="block text-xs font-medium text-slate-700 mb-1">
                Trigger Condition
              </label>
              <select
                id="rule-cond"
                value={triggerCondition}
                onChange={(e) =>
                  setTriggerCondition(e.target.value as EscalationRule['triggerCondition'])
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="overdue_resolution">Overdue Resolution SLA</option>
                <option value="overdue_response">Overdue First Response SLA</option>
                <option value="high_reopen_count">Repeated Reopen Count</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rule-pri" className="block text-xs font-medium text-slate-700 mb-1">
                  Priority Scope
                </label>
                <select
                  id="rule-pri"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="all">All priorities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label htmlFor="rule-thresh" className="block text-xs font-medium text-slate-700 mb-1">
                  Threshold (min / count)
                </label>
                <input
                  id="rule-thresh"
                  type="number"
                  min={0}
                  value={thresholdValue}
                  onChange={(e) => setThresholdValue(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rule-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Description
              </label>
              <textarea
                id="rule-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={actionBumpPriority}
                onChange={(e) => setActionBumpPriority(e.target.checked)}
                className="rounded border-slate-300 text-brand-teal"
              />
              Automatically bump priority on trigger
            </label>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-brand-teal hover:bg-teal-800 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Save Rule
            </button>
          </form>
        </section>

        <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Active &amp; Configured Rules</h2>
          </div>
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading escalation rules...</div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {rules.map((r) => (
                <li key={r._id} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{r.name}</span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                        {r.triggerCondition.replace('_', ' ')}
                      </span>
                      {!r.isActive && (
                        <span className="px-2 py-0.5 rounded text-xs bg-slate-200 text-slate-700">
                          Paused
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{r.description}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Scope: {r.priorityFilter} • Threshold: {r.thresholdValue} • Bump Priority:{' '}
                      {r.actionBumpPriority ? 'Yes' : 'No'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRule(r)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50 shrink-0"
                  >
                    <Power className="w-3.5 h-3.5" aria-hidden="true" />
                    {r.isActive ? 'Pause' : 'Enable'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
