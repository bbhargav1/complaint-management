'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Paperclip, Send, X } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ErrorBanner } from '@/components/ErrorBanner';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import type { Category, Complaint, Priority } from '@/types';

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'application/pdf', 'text/plain']);
const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function NewComplaintPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [isPrivate, setIsPrivate] = useState(false);
  const [files, setFiles] = useState<File[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<Array<{ field: string; message: string }> | undefined>();

  useEffect(() => {
    if (!user) return;
    apiFetch<{ categories: Category[] }>('/categories')
      .then((res) => {
        setCategories(res.categories);
        if (res.categories.length > 0) {
          setCategoryId(res.categories[0]._id);
          setPriority(res.categories[0].defaultPriority);
        }
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : 'Unable to load complaint categories.');
      });
  }, [user]);

  const handleCategoryChange = (nextId: string) => {
    setCategoryId(nextId);
    const cat = categories.find((c) => c._id === nextId);
    if (cat) setPriority(cat.defaultPriority);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const selected = Array.from(e.target.files || []);
    const valid: File[] = [];
    for (const file of selected) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setError(`Unsupported file type "${file.name}". Allowed: PNG, JPG, PDF, TXT.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        setError(`File "${file.name}" exceeds the 5 MB limit.`);
        continue;
      }
      valid.push(file);
    }
    setFiles((prev) => [...prev, ...valid].slice(0, 5));
    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDetails(undefined);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      formData.append('categoryId', categoryId);
      formData.append('priority', priority);
      formData.append('isPrivate', String(isPrivate));
      files.forEach((f) => formData.append('attachments', f));

      const res = await apiFetch<{ complaint: Complaint }>('/complaints', {
        method: 'POST',
        body: formData
      });
      router.push(`/complaints/${res.complaint._id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setDetails(err.details);
      } else {
        setError('Failed to submit complaint.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategory = categories.find((c) => c._id === categoryId);

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto">
        <Link
          href="/complaints"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-4"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to complaints
        </Link>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900">Submit a Complaint</h1>
          <p className="mt-1 text-sm text-slate-600">
            Provide clear details and supporting evidence. An SLA deadline is automatically assigned based on category and priority.
          </p>

          {error && (
            <div className="mt-4">
              <ErrorBanner message={error} details={details} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label htmlFor="title" className="block text-sm font-medium text-slate-800 mb-1">
                Subject / Title <span className="text-red-600">*</span>
              </label>
              <input
                id="title"
                type="text"
                required
                minLength={5}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief summary of the issue (minimum 5 characters)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="category" className="block text-sm font-medium text-slate-800 mb-1">
                  Category <span className="text-red-600">*</span>
                </label>
                <select
                  id="category"
                  required
                  value={categoryId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {selectedCategory && (
                  <p className="mt-1 text-xs text-slate-500">
                    Base SLA: {selectedCategory.slaResponseHours}h response / {selectedCategory.slaResolutionHours}h resolution
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="priority" className="block text-sm font-medium text-slate-800 mb-1">
                  Priority <span className="text-red-600">*</span>
                </label>
                <select
                  id="priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="description" className="block text-sm font-medium text-slate-800 mb-1">
                Detailed Description <span className="text-red-600">*</span>
              </label>
              <textarea
                id="description"
                required
                minLength={10}
                maxLength={5000}
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened, relevant dates, invoice/order IDs, and expected resolution..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-brand-teal focus:ring-brand-teal"
                />
                <div>
                  <span className="block text-sm font-medium text-slate-900">
                    Mark as Private / Confidential Complaint
                  </span>
                  <span className="block text-xs text-slate-600">
                    Restricts visibility strictly to you, your assigned agent, and supervisors (hidden from unassigned agents).
                  </span>
                </div>
              </label>
            </div>

            <div>
              <label htmlFor="attachments" className="block text-sm font-medium text-slate-800 mb-1">
                Attachments (Optional — up to 5 files: PNG, JPG, PDF, TXT, max 5 MB each)
              </label>
              <div className="flex items-center gap-3">
                <label
                  htmlFor="attachments"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 cursor-pointer"
                >
                  <Paperclip className="w-4 h-4" aria-hidden="true" />
                  Choose files
                </label>
                <input
                  id="attachments"
                  type="file"
                  multiple
                  accept=".png,.jpg,.jpeg,.pdf,.txt"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <span className="text-xs text-slate-500">{files.length}/5 selected</span>
              </div>

              {files.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {files.map((file, idx) => (
                    <li
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    >
                      <span className="truncate font-medium text-slate-800">
                        {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        aria-label={`Remove ${file.name}`}
                        className="text-slate-500 hover:text-red-700 p-1"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <Link
                href="/complaints"
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting || !categoryId}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-teal hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-medium shadow-sm"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                {submitting ? 'Submitting...' : 'Submit Complaint'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
