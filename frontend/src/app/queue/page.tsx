'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { UserPlus } from 'lucide-react';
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
import type { Complaint, User } from '@/types';

export default function AssignmentQueuePage() {
  const { user } = useAuth();
  const [queueItems, setQueueItems] = useState<Complaint[]>([]);
  const [agents, setAgents] = useState<User[]>([]);
  const [selectedAssignee, setSelectedAssignee] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ complaints: Complaint[] }>('/complaints?queue=unassigned&limit=50');
      setQueueItems(res.complaints);
      if (user?.role === 'supervisor') {
        const agentRes = await apiFetch<{ agents: User[] }>('/auth/agents');
        setAgents(agentRes.agents);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load assignment queue.');
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    if (user && ['agent', 'supervisor'].includes(user.role)) {
      loadQueue();
    }
  }, [user, loadQueue]);

  const handleAssign = async (complaintId: string, assigneeId?: string) => {
    setBusyId(complaintId);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/complaints/${complaintId}/assign`, {
        method: 'POST',
        body: JSON.stringify({
          assignedTo: assigneeId || undefined,
          note: assigneeId ? 'Assigned from supervisor queue' : 'Self-claimed from assignment queue'
        })
      });
      setNotice('Complaint assigned and removed from unassigned queue.');
      await loadQueue();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Assignment failed.');
    } finally {
      setBusyId(null);
    }
  };

  if (user && user.role === 'customer') {
    return (
      <AppShell>
        <ErrorBanner message="Access denied. The assignment queue is restricted to support agents and supervisors." />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Assignment Queue</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Unassigned complaints prioritized by escalation status and SLA deadline.
        </p>
      </div>

      {notice && (
        <div role="status" className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 font-medium">
          {notice}
        </div>
      )}

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={loadQueue} />
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : queueItems.length === 0 ? (
        <EmptyState
          title="Assignment queue is clear"
          description="All active complaints currently have an assigned support agent."
          action={
            <Link
              href="/complaints"
              className="px-4 py-2 rounded-lg bg-brand-teal text-white text-sm font-medium"
            >
              Browse All Complaints
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {queueItems.map((c) => (
            <li
              key={c._id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/complaints/${c._id}`}
                    className="text-xs font-mono font-bold text-brand-teal hover:underline"
                  >
                    {c.ticketNumber}
                  </Link>
                  <StatusBadge status={c.status} />
                  <PriorityBadge priority={c.priority} />
                  <SlaBadge slaState={c.slaState} />
                  {c.isEscalated && <EscalatedBadge level={c.escalationLevel} />}
                  {c.isPrivate && <PrivateBadge />}
                </div>
                <Link
                  href={`/complaints/${c._id}`}
                  className="mt-1.5 block text-base font-semibold text-slate-900 hover:text-brand-teal"
                >
                  {c.title}
                </Link>
                <p className="mt-1 text-xs text-slate-600">
                  Category: {typeof c.categoryId === 'object' ? c.categoryId.name : ''} • Customer:{' '}
                  {typeof c.customerId === 'object' ? c.customerId.name : ''} • Due:{' '}
                  {new Date(c.sla.resolutionDueAt).toLocaleString()}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {user?.role === 'supervisor' ? (
                  <>
                    <select
                      aria-label={`Select agent for ${c.ticketNumber}`}
                      value={selectedAssignee[c._id] || (agents[0]?._id ?? '')}
                      onChange={(e) =>
                        setSelectedAssignee((prev) => ({ ...prev, [c._id]: e.target.value }))
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                    >
                      {agents.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.name} ({a.role})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyId === c._id || agents.length === 0}
                      onClick={() => handleAssign(c._id, selectedAssignee[c._id] || agents[0]?._id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-teal hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      {busyId === c._id ? 'Assigning...' : 'Assign'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === c._id}
                    onClick={() => handleAssign(c._id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-teal hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    {busyId === c._id ? 'Claiming...' : 'Claim Case'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
