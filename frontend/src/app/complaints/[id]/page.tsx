'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  History,
  Link2,
  Lock,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Send,
  UserCheck
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ErrorBanner } from '@/components/ErrorBanner';
import {
  EscalatedBadge,
  PriorityBadge,
  PrivateBadge,
  SlaBadge,
  StatusBadge
} from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError, downloadAttachment } from '@/lib/api';
import type {
  AssignmentRecord,
  Category,
  Complaint,
  ComplaintMessage,
  ComplaintStatus,
  Priority,
  ResolutionRecord,
  User
} from '@/types';

interface ComplaintDetailResponse {
  complaint: Complaint;
  messages: ComplaintMessage[];
  assignments: AssignmentRecord[];
  resolutions: ResolutionRecord[];
}

export default function ComplaintDetailPage() {
  const params = useParams();
  const complaintId = String(params?.id || '');
  const { user } = useAuth();

  const [detail, setDetail] = useState<ComplaintDetailResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [agents, setAgents] = useState<User[]>([]);
  const [allTickets, setAllTickets] = useState<Complaint[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Triage & Assignment state
  const [triageCategoryId, setTriageCategoryId] = useState('');
  const [triagePriority, setTriagePriority] = useState<Priority>('medium');
  const [assignAgentId, setAssignAgentId] = useState('');
  const [nextStatus, setNextStatus] = useState<ComplaintStatus>('in_progress');
  const [statusNote, setStatusNote] = useState('');

  // Message state
  const [msgBody, setMsgBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [msgFiles, setMsgFiles] = useState<File[]>([]);

  // Resolution & Reopen state
  const [resolutionNote, setResolutionNote] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [reopenReason, setReopenReason] = useState('');

  // Linking & Escalation state
  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkType, setLinkType] = useState<'duplicate_of' | 'related_to' | 'blocks'>('duplicate_of');
  const [escalateReason, setEscalateReason] = useState('');

  const isStaff = user?.role === 'agent' || user?.role === 'supervisor';

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ComplaintDetailResponse>(`/complaints/${complaintId}`);
      setDetail(data);
      const c = data.complaint;
      setTriageCategoryId(typeof c.categoryId === 'object' ? c.categoryId._id : c.categoryId);
      setTriagePriority(c.priority);
      setAssignAgentId(c.assignedTo?._id || (user?._id ?? ''));
      setNextStatus(c.status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load complaint.');
    } finally {
      setLoading(false);
    }
  }, [complaintId, user?._id]);

  useEffect(() => {
    if (!user || !complaintId) return;
    loadDetail();

    if (user.role === 'agent' || user.role === 'supervisor') {
      apiFetch<{ categories: Category[] }>('/categories')
        .then((r) => setCategories(r.categories))
        .catch(() => {});
      apiFetch<{ agents: User[] }>('/auth/agents')
        .then((r) => setAgents(r.agents))
        .catch(() => {});
      apiFetch<{ complaints: Complaint[] }>('/complaints?limit=50')
        .then((r) => setAllTickets(r.complaints.filter((t) => t._id !== complaintId)))
        .catch(() => {});
    }
  }, [user, complaintId, loadDetail]);

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    setError(null);
    setActionNotice(null);
    try {
      await fn();
      setActionNotice(successMessage);
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (filename: string, originalName: string) => {
    try {
      await downloadAttachment(complaintId, filename, originalName);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Attachment download failed.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim()) return;
    await runAction(async () => {
      const fd = new FormData();
      fd.append('body', msgBody);
      fd.append('isInternalNote', String(isInternalNote));
      msgFiles.forEach((f) => fd.append('attachments', f));
      await apiFetch(`/complaints/${complaintId}/messages`, { method: 'POST', body: fd });
      setMsgBody('');
      setIsInternalNote(false);
      setMsgFiles([]);
    }, isInternalNote ? 'Internal note saved.' : 'Update posted.');
  };

  if (loading) {
    return (
      <AppShell>
        <div className="space-y-4">
          <div className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      </AppShell>
    );
  }

  if (!detail) {
    return (
      <AppShell>
        <Link href="/complaints" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 mb-4">
          <ArrowLeft className="w-4 h-4" />
          Back to complaints
        </Link>
        <ErrorBanner message={error || 'Complaint not found.'} onRetry={loadDetail} />
      </AppShell>
    );
  }

  const { complaint, messages, assignments, resolutions } = detail;
  const customerObj = typeof complaint.customerId === 'object' ? complaint.customerId : null;
  const categoryObj = typeof complaint.categoryId === 'object' ? complaint.categoryId : null;
  const isOwner = customerObj?._id === user?._id;
  const latestResolution = resolutions[0];

  return (
    <AppShell>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link
          href="/complaints"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to complaints
        </Link>
        <span className="text-xs font-mono font-bold text-slate-600">{complaint.ticketNumber}</span>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={loadDetail} />
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 font-medium"
        >
          {actionNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Header & Description Card */}
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <StatusBadge status={complaint.status} />
              <PriorityBadge priority={complaint.priority} />
              <SlaBadge slaState={complaint.slaState} />
              {complaint.isEscalated && <EscalatedBadge level={complaint.escalationLevel} />}
              {complaint.isPrivate && <PrivateBadge />}
              {complaint.reopenCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-800 border border-rose-200">
                  Reopened {complaint.reopenCount}x
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{complaint.title}</h1>
            <p className="mt-1 text-xs text-slate-600">
              Submitted by <strong className="text-slate-800">{customerObj?.name || 'Customer'}</strong> on{' '}
              {new Date(complaint.createdAt).toLocaleString()} • Category:{' '}
              <strong className="text-slate-800">{categoryObj?.name}</strong>
            </p>

            {complaint.isEscalated && complaint.escalationReason && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-950">
                <strong>Escalation Notice:</strong> {complaint.escalationReason}
              </div>
            )}

            <div className="mt-5 prose prose-sm max-w-none text-slate-800 whitespace-pre-wrap leading-relaxed">
              {complaint.description}
            </div>

            {complaint.attachments && complaint.attachments.length > 0 && (
              <div className="mt-6 pt-4 border-t border-slate-100">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                  Attachments ({complaint.attachments.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  {complaint.attachments.map((att, idx) => (
                    <button
                      key={att._id || idx}
                      type="button"
                      onClick={() => handleDownload(att.filename, att.originalName)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800"
                    >
                      <Download className="w-3.5 h-3.5 text-brand-teal" aria-hidden="true" />
                      {att.originalName} ({Math.max(1, Math.round(att.size / 1024))} KB)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Resolution & Customer Confirmation / Reopening */}
          {latestResolution && (
            <section aria-label="Latest resolution" className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-emerald-950 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                  Resolution Record
                </h2>
                <span className="text-xs text-emerald-800">
                  Resolved {new Date(latestResolution.resolvedAt).toLocaleString()}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-900 whitespace-pre-wrap">
                {latestResolution.resolutionNote}
              </p>
              {(latestResolution.rootCause || latestResolution.correctiveAction) && (
                <div className="mt-3 grid sm:grid-cols-2 gap-3 text-xs text-slate-700 bg-white/80 rounded-lg p-3 border border-emerald-100">
                  {latestResolution.rootCause && (
                    <div>
                      <strong className="block text-slate-900">Root Cause</strong>
                      {latestResolution.rootCause}
                    </div>
                  )}
                  {latestResolution.correctiveAction && (
                    <div>
                      <strong className="block text-slate-900">Corrective Action</strong>
                      {latestResolution.correctiveAction}
                    </div>
                  )}
                </div>
              )}

              {latestResolution.reopened && (
                <div className="mt-3 rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-950">
                  <strong>Reopened:</strong> {latestResolution.reopenReason}
                </div>
              )}
            </section>
          )}

          {/* Customer Confirm or Reopen Actions */}
          {(complaint.status === 'resolved' || complaint.status === 'closed') && (
            <section aria-label="Confirm or reopen" className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                {complaint.status === 'resolved' ? 'Confirm Resolution or Reopen' : 'Reopen Closed Complaint'}
              </h2>
              {complaint.status === 'resolved' && (isOwner || user?.role === 'supervisor') && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-emerald-50 border border-emerald-200">
                  <p className="text-sm text-emerald-950">
                    Satisfied with the resolution? Confirm to close this complaint.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () => apiFetch(`/complaints/${complaintId}/confirm`, { method: 'POST' }),
                        'Resolution confirmed and complaint closed.'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Confirm &amp; Close
                  </button>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(
                    async () => {
                      await apiFetch(`/complaints/${complaintId}/reopen`, {
                        method: 'POST',
                        body: JSON.stringify({ reopenReason })
                      });
                      setReopenReason('');
                    },
                    'Complaint reopened for further investigation.'
                  );
                }}
                className="space-y-3 pt-2"
              >
                <label htmlFor="reopen-reason" className="block text-sm font-medium text-slate-800">
                  Need to reopen? Provide a reason (minimum 5 characters)
                </label>
                <textarea
                  id="reopen-reason"
                  rows={2}
                  required
                  minLength={5}
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="Explain why the issue persists or requires follow-up..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 text-sm font-medium disabled:opacity-60"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  Reopen Complaint
                </button>
              </form>
            </section>
          )}

          {/* Customer Updates & Internal Notes Thread */}
          <section aria-label="Updates and messages" className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-4">
              <MessageSquare className="w-4 h-4 text-brand-teal" aria-hidden="true" />
              Updates &amp; Communication ({messages.length})
            </h2>

            {messages.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                No updates posted yet. Add a message below to communicate on this case.
              </p>
            ) : (
              <ul className="space-y-3 mb-6">
                {messages.map((m) => (
                  <li
                    key={m._id}
                    className={`rounded-lg p-4 border ${
                      m.isInternalNote
                        ? 'bg-amber-50 border-amber-200'
                        : m.authorRole === 'customer'
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-brand-tealLight/40 border-teal-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {m.authorId?.name || 'User'}
                        </span>
                        <span className="text-[11px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                          {m.authorRole}
                        </span>
                        {m.isInternalNote && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-200 text-amber-950">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            Internal Staff Note
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-500">
                        {new Date(m.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 whitespace-pre-wrap">{m.body}</p>
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {m.attachments.map((att, idx) => (
                          <button
                            key={att._id || idx}
                            type="button"
                            onClick={() => handleDownload(att.filename, att.originalName)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-200 text-xs text-slate-800 hover:bg-slate-50"
                          >
                            <Download className="w-3 h-3" aria-hidden="true" />
                            {att.originalName}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {complaint.status !== 'closed' && (
              <form onSubmit={handleSendMessage} className="space-y-3 pt-3 border-t border-slate-200">
                <label htmlFor="message-body" className="block text-sm font-medium text-slate-800">
                  Post an update
                </label>
                <textarea
                  id="message-body"
                  rows={3}
                  required
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder="Write a reply or status update..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4">
                    <label
                      htmlFor="msg-files"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer hover:text-brand-teal"
                    >
                      <Paperclip className="w-4 h-4" aria-hidden="true" />
                      Attach files ({msgFiles.length})
                      <input
                        id="msg-files"
                        type="file"
                        multiple
                        accept=".png,.jpg,.jpeg,.pdf,.txt"
                        onChange={(e) => setMsgFiles(Array.from(e.target.files || []).slice(0, 5))}
                        className="sr-only"
                      />
                    </label>

                    {isStaff && (
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isInternalNote}
                          onChange={(e) => setIsInternalNote(e.target.checked)}
                          className="rounded border-amber-400 text-amber-600 focus:ring-amber-600"
                        />
                        Internal note (hidden from customer)
                      </label>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busy || !msgBody.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-teal hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    {isInternalNote ? 'Save Internal Note' : 'Send Update'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Right Sidebar: SLA, Staff Controls, Linking, History */}
        <aside className="space-y-6">
          {/* SLA Panel */}
          <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700 mb-3">
              SLA &amp; Ownership
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Policy</dt>
                <dd className="font-medium text-slate-900 text-right">{complaint.sla.policyName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Assigned Agent</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {complaint.assignedTo ? complaint.assignedTo.name : 'Unassigned'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">First Response Due</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {new Date(complaint.sla.firstResponseDueAt).toLocaleString()}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">First Responded</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {complaint.sla.firstRespondedAt
                    ? new Date(complaint.sla.firstRespondedAt).toLocaleString()
                    : 'Pending'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Resolution Due</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {new Date(complaint.sla.resolutionDueAt).toLocaleString()}
                </dd>
              </div>
            </dl>
          </section>

          {/* Staff Triage, Assignment & Resolution Controls */}
          {isStaff && (
            <>
              <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-brand-teal" aria-hidden="true" />
                  Triage &amp; Assignment
                </h2>

                {/* Triage */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      () =>
                        apiFetch(`/complaints/${complaintId}/triage`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            categoryId: triageCategoryId,
                            priority: triagePriority
                          })
                        }),
                      'Complaint triaged.'
                    );
                  }}
                  className="space-y-2.5 pb-4 border-b border-slate-100"
                >
                  <div>
                    <label htmlFor="triage-cat" className="block text-xs font-medium text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      id="triage-cat"
                      value={triageCategoryId}
                      onChange={(e) => setTriageCategoryId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    >
                      {categories.map((cat) => (
                        <option key={cat._id} value={cat._id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="triage-pri" className="block text-xs font-medium text-slate-700 mb-1">
                      Priority
                    </label>
                    <select
                      id="triage-pri"
                      value={triagePriority}
                      onChange={(e) => setTriagePriority(e.target.value as Priority)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                  >
                    Save Triage
                  </button>
                </form>

                {/* Assign */}
                <div className="space-y-2 pb-4 border-b border-slate-100">
                  {user?.role === 'supervisor' ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        runAction(
                          () =>
                            apiFetch(`/complaints/${complaintId}/assign`, {
                              method: 'POST',
                              body: JSON.stringify({ assignedTo: assignAgentId })
                            }),
                          'Complaint assigned.'
                        );
                      }}
                      className="space-y-2"
                    >
                      <label htmlFor="assign-agent" className="block text-xs font-medium text-slate-700">
                        Assign Agent
                      </label>
                      <select
                        id="assign-agent"
                        value={assignAgentId}
                        onChange={(e) => setAssignAgentId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      >
                        {agents.map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.name} ({a.role})
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        disabled={busy || !assignAgentId}
                        className="w-full py-1.5 px-3 rounded-lg bg-brand-teal hover:bg-teal-800 text-white text-xs font-medium"
                      >
                        Assign Selected Agent
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || complaint.assignedTo?._id === user?._id}
                      onClick={() =>
                        runAction(
                          () =>
                            apiFetch(`/complaints/${complaintId}/assign`, {
                              method: 'POST',
                              body: JSON.stringify({ note: 'Self-claimed by agent' })
                            }),
                          'Complaint claimed.'
                        )
                      }
                      className="w-full py-2 px-3 rounded-lg bg-brand-teal hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-medium"
                    >
                      {complaint.assignedTo?._id === user?._id
                        ? 'Assigned to You'
                        : 'Claim This Complaint'}
                    </button>
                  )}
                </div>

                {/* Status Transition */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      async () => {
                        await apiFetch(`/complaints/${complaintId}/status`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: nextStatus, note: statusNote })
                        });
                        setStatusNote('');
                      },
                      'Status updated.'
                    );
                  }}
                  className="space-y-2"
                >
                  <label htmlFor="status-select" className="block text-xs font-medium text-slate-700">
                    Update Status
                  </label>
                  <select
                    id="status-select"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as ComplaintStatus)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="open">Open</option>
                    <option value="triaged">Triaged</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="waiting_customer">Waiting Customer</option>
                    <option value="resolved">Resolved (requires note below)</option>
                    <option value="closed">Closed (requires resolution note)</option>
                  </select>
                  <input
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Optional transition note"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-1.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800"
                  >
                    Apply Status
                  </button>
                </form>
              </section>

              {/* Resolve Form (requires resolution note) */}
              {complaint.status !== 'closed' && (
                <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
                    Resolve Complaint
                  </h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAction(
                        async () => {
                          await apiFetch(`/complaints/${complaintId}/resolve`, {
                            method: 'POST',
                            body: JSON.stringify({
                              resolutionNote,
                              rootCause,
                              correctiveAction
                            })
                          });
                          setResolutionNote('');
                          setRootCause('');
                          setCorrectiveAction('');
                        },
                        'Complaint marked as resolved.'
                      );
                    }}
                    className="space-y-2.5"
                  >
                    <div>
                      <label htmlFor="res-note" className="block text-xs font-medium text-slate-700 mb-1">
                        Resolution Note <span className="text-red-600">*</span>
                      </label>
                      <textarea
                        id="res-note"
                        rows={3}
                        required
                        minLength={5}
                        value={resolutionNote}
                        onChange={(e) => setResolutionNote(e.target.value)}
                        placeholder="Summarize the solution provided (min 5 chars)..."
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="root-cause" className="block text-xs font-medium text-slate-700 mb-1">
                        Root Cause (Optional)
                      </label>
                      <input
                        id="root-cause"
                        type="text"
                        value={rootCause}
                        onChange={(e) => setRootCause(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="corrective-action" className="block text-xs font-medium text-slate-700 mb-1">
                        Corrective Action (Optional)
                      </label>
                      <input
                        id="corrective-action"
                        type="text"
                        value={correctiveAction}
                        onChange={(e) => setCorrectiveAction(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium"
                    >
                      Mark Resolved
                    </button>
                  </form>
                </section>
              )}

              {/* Duplicate / Related Issue Linking */}
              <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-brand-teal" aria-hidden="true" />
                  Linked &amp; Duplicate Issues
                </h2>

                {complaint.linkedComplaints && complaint.linkedComplaints.length > 0 && (
                  <ul className="space-y-1.5 text-xs">
                    {complaint.linkedComplaints.map((link, idx) => (
                      <li key={idx} className="p-2 rounded bg-slate-50 border border-slate-200">
                        <span className="uppercase font-semibold text-slate-600">
                          {link.linkType.replace('_', ' ')}:
                        </span>{' '}
                        <Link
                          href={`/complaints/${link.complaintId._id}`}
                          className="font-medium text-brand-teal hover:underline"
                        >
                          {link.complaintId.ticketNumber} — {link.complaintId.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!linkTargetId) return;
                    runAction(
                      async () => {
                        await apiFetch(`/complaints/${complaintId}/links`, {
                          method: 'POST',
                          body: JSON.stringify({ targetComplaintId: linkTargetId, linkType })
                        });
                        setLinkTargetId('');
                      },
                      'Linked complaint added.'
                    );
                  }}
                  className="space-y-2"
                >
                  <select
                    aria-label="Link type"
                    value={linkType}
                    onChange={(e) => setLinkType(e.target.value as 'duplicate_of' | 'related_to' | 'blocks')}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="duplicate_of">Duplicate of</option>
                    <option value="related_to">Related to</option>
                    <option value="blocks">Blocks</option>
                  </select>
                  <select
                    aria-label="Target complaint"
                    value={linkTargetId}
                    onChange={(e) => setLinkTargetId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="">Select complaint to link...</option>
                    {allTickets.map((t) => (
                      <option key={t._id} value={t._id}>
                        {t.ticketNumber} — {t.title.slice(0, 42)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={busy || !linkTargetId}
                    className="w-full py-1.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium disabled:opacity-50"
                  >
                    Link Issue
                  </button>
                </form>
              </section>

              {/* Manual Escalation */}
              {complaint.status !== 'closed' && (
                <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-red-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    Manual Escalation
                  </h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAction(
                        async () => {
                          await apiFetch(`/escalations/complaints/${complaintId}`, {
                            method: 'POST',
                            body: JSON.stringify({ reason: escalateReason, bumpPriority: true })
                          });
                          setEscalateReason('');
                        },
                        'Complaint escalated.'
                      );
                    }}
                    className="space-y-2"
                  >
                    <input
                      type="text"
                      required
                      minLength={5}
                      value={escalateReason}
                      onChange={(e) => setEscalateReason(e.target.value)}
                      placeholder="Escalation reason (min 5 chars)"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-1.5 px-3 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium"
                    >
                      Escalate Case
                    </button>
                  </form>
                </section>
              )}
            </>
          )}

          {/* Status & Assignment History */}
          <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 mb-3">
              <History className="w-4 h-4 text-brand-teal" aria-hidden="true" />
              Status Audit Trail
            </h2>
            <ol className="space-y-3 border-l-2 border-slate-200 pl-3 text-xs">
              {[...complaint.statusHistory].reverse().map((item, idx) => (
                <li key={item._id || idx} className="relative">
                  <p className="font-semibold text-slate-900">
                    {item.fromStatus ? `${item.fromStatus} → ${item.toStatus}` : `Created (${item.toStatus})`}
                  </p>
                  {item.note && <p className="text-slate-600 mt-0.5">{item.note}</p>}
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {typeof item.changedBy === 'object' ? item.changedBy.name : item.changedByRole} •{' '}
                    {new Date(item.timestamp).toLocaleString()}
                  </p>
                </li>
              ))}
            </ol>

            {isStaff && assignments.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                  Assignment Log
                </h3>
                <ul className="space-y-2 text-xs">
                  {assignments.map((a) => (
                    <li key={a._id} className="text-slate-700">
                      Assigned to <strong>{a.assignedTo?.name}</strong> by {a.assignedBy?.name}{' '}
                      <span className="text-slate-400">
                        ({new Date(a.assignedAt).toLocaleDateString()})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
