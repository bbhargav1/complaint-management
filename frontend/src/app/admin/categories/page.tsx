'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Power } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ErrorBanner } from '@/components/ErrorBanner';
import { PriorityBadge } from '@/components/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import type { Category, Priority } from '@/types';

export default function CategoriesAdminPage() {
  const { user } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultPriority, setDefaultPriority] = useState<Priority>('medium');
  const [slaResponseHours, setSlaResponseHours] = useState(12);
  const [slaResolutionHours, setSlaResolutionHours] = useState(48);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ categories: Category[] }>('/categories?includeInactive=true');
      setCategories(res.categories);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load categories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'supervisor') loadCategories();
  }, [user?.role, loadCategories]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/categories', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          defaultPriority,
          slaResponseHours,
          slaResolutionHours
        })
      });
      setName('');
      setDescription('');
      setNotice('Category created.');
      await loadCategories();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create category.');
    }
  };

  const toggleActive = async (cat: Category) => {
    try {
      await apiFetch(`/categories/${cat._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !cat.isActive })
      });
      await loadCategories();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update category.');
    }
  };

  if (user && user.role !== 'supervisor') {
    return (
      <AppShell>
        <ErrorBanner message="Access denied. Category & SLA policy management is restricted to supervisors." />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Categories &amp; SLA Policies</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Configure complaint categories, default priority levels, and base SLA response/resolution windows.
        </p>
      </div>

      {notice && (
        <div role="status" className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950 font-medium">
          {notice}
        </div>
      )}

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={loadCategories} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm h-fit">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Add New Category</h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label htmlFor="cat-name" className="block text-xs font-medium text-slate-700 mb-1">
                Category Name
              </label>
              <input
                id="cat-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Privacy & Compliance"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="cat-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Description
              </label>
              <textarea
                id="cat-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="cat-pri" className="block text-xs font-medium text-slate-700 mb-1">
                Default Priority
              </label>
              <select
                id="cat-pri"
                value={defaultPriority}
                onChange={(e) => setDefaultPriority(e.target.value as Priority)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cat-resp" className="block text-xs font-medium text-slate-700 mb-1">
                  Response SLA (hrs)
                </label>
                <input
                  id="cat-resp"
                  type="number"
                  min={1}
                  max={720}
                  value={slaResponseHours}
                  onChange={(e) => setSlaResponseHours(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cat-res" className="block text-xs font-medium text-slate-700 mb-1">
                  Resolution SLA (hrs)
                </label>
                <input
                  id="cat-res"
                  type="number"
                  min={1}
                  max={2160}
                  value={slaResolutionHours}
                  onChange={(e) => setSlaResolutionHours(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-brand-teal hover:bg-teal-800 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Create Category
            </button>
          </form>
        </section>

        <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Configured Categories</h2>
          </div>
          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading categories...</div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {categories.map((cat) => (
                <li key={cat._id} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{cat.name}</span>
                      <PriorityBadge priority={cat.defaultPriority} />
                      {!cat.isActive && (
                        <span className="px-2 py-0.5 rounded text-xs bg-slate-200 text-slate-700">
                          Inactive
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{cat.description}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      SLA: {cat.slaResponseHours}h first response / {cat.slaResolutionHours}h resolution
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleActive(cat)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50 shrink-0"
                  >
                    <Power className="w-3.5 h-3.5" aria-hidden="true" />
                    {cat.isActive ? 'Deactivate' : 'Activate'}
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
