'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PlusCircle, Search } from 'lucide-react';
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
import type { Category, Complaint } from '@/types';

export default function ComplaintsListPage() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [priority, setPriority] = useState('all');
  const [categoryId, setCategoryId] = useState('all');
  const [slaState, setSlaState] = useState('all');
  const [escalatedOnly, setEscalatedOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ categories: Category[] }>('/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, [user]);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15'
      });
      if (search.trim()) params.set('search', search.trim());
      if (status !== 'all') params.set('status', status);
      if (priority !== 'all') params.set('priority', priority);
      if (categoryId !== 'all') params.set('categoryId', categoryId);
      if (slaState !== 'all') params.set('slaState', slaState);
      if (escalatedOnly) params.set('isEscalated', 'true');

      const res = await apiFetch<{
        complaints: Complaint[];
        total: number;
        page: number;
        totalPages: number;
      }>(`/complaints?${params.toString()}`);

      setComplaints(res.complaints);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load complaints.');
    } finally {
      setLoading(false);
    }
  }, [page, search, status, priority, categoryId, slaState, escalatedOnly]);

  useEffect(() => {
    if (user) loadComplaints();
  }, [user, loadComplaints]);

  const resetFilters = () => {
    setSearch('');
    setStatus('all');
    setPriority('all');
    setCategoryId('all');
    setSlaState('all');
    setEscalatedOnly(false);
    setPage(1);
  };

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Complaints</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Search, filter, and inspect complaint records ({total} matching).
          </p>
        </div>
        <Link
          href="/complaints/new"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-teal hover:bg-teal-800 text-white text-sm font-medium shadow-sm"
        >
          <PlusCircle className="w-4 h-4" aria-hidden="true" />
          New Complaint
        </Link>
      </div>

      <section aria-label="Search and filter complaints" className="bg-white rounded-xl border border-slate-200 p-4 mb-6 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="complaint-search" className="block text-xs font-medium text-slate-700 mb-1">
              Search ticket or keywords
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
              <input
                id="complaint-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="CMP-2026-... or title"
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-status" className="block text-xs font-medium text-slate-700 mb-1">
              Status
            </label>
            <select
              id="filter-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="triaged">Triaged</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting_customer">Waiting Customer</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
              <option value="reopened">Reopened</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-priority" className="block text-xs font-medium text-slate-700 mb-1">
              Priority
            </label>
            <select
              id="filter-priority"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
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
            <label htmlFor="filter-category" className="block text-xs font-medium text-slate-700 mb-1">
              Category
            </label>
            <select
              id="filter-category"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-sla" className="block text-xs font-medium text-slate-700 mb-1">
              SLA State
            </label>
            <select
              id="filter-sla"
              value={slaState}
              onChange={(e) => {
                setSlaState(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="all">All SLA states</option>
              <option value="overdue">Overdue</option>
              <option value="at_risk">At Risk</option>
              <option value="on_track">On Track</option>
              <option value="met">SLA Met</option>
              <option value="breached">SLA Breached</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={escalatedOnly}
              onChange={(e) => {
                setEscalatedOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300 text-brand-teal focus:ring-brand-teal"
            />
            Show escalated cases only
          </label>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
          >
            Reset filters
          </button>
        </div>
      </section>

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadComplaints} />
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : complaints.length === 0 ? (
        <EmptyState
          title="No matching complaints"
          description="Try clearing or adjusting your filters, or submit a new complaint."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium"
            >
              Clear Filters
            </button>
          }
        />
      ) : (
        <>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <ul className="divide-y divide-slate-200">
              {complaints.map((c) => (
                <li key={c._id}>
                  <Link
                    href={`/complaints/${c._id}`}
                    className="block px-5 py-4 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-bold text-brand-navy">
                            {c.ticketNumber}
                          </span>
                          <StatusBadge status={c.status} />
                          <PriorityBadge priority={c.priority} />
                          <SlaBadge slaState={c.slaState} />
                          {c.isEscalated && <EscalatedBadge level={c.escalationLevel} />}
                          {c.isPrivate && <PrivateBadge />}
                        </div>
                        <h2 className="mt-1.5 text-sm font-semibold text-slate-900">{c.title}</h2>
                        <p className="mt-0.5 text-xs text-slate-600 line-clamp-1">{c.description}</p>
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span>
                            Category: <strong className="font-medium text-slate-700">{typeof c.categoryId === 'object' ? c.categoryId.name : ''}</strong>
                          </span>
                          <span>
                            Customer: <strong className="font-medium text-slate-700">{typeof c.customerId === 'object' ? c.customerId.name : ''}</strong>
                          </span>
                          <span>
                            Assigned: <strong className="font-medium text-slate-700">{c.assignedTo ? c.assignedTo.name : 'Unassigned'}</strong>
                          </span>
                        </div>
                      </div>
                      <div className="text-left md:text-right text-xs text-slate-500 shrink-0">
                        <p>Created {new Date(c.createdAt).toLocaleDateString()}</p>
                        <p>Resolution due {new Date(c.sla.resolutionDueAt).toLocaleString()}</p>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {totalPages > 1 && (
            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-medium disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-sm text-slate-600">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-medium disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
