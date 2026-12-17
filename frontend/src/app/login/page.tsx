'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { ErrorBanner } from '@/components/ErrorBanner';

const FICTIONAL_TEST_ACCOUNTS = [
  { label: 'Customer (Alice)', email: 'alice.customer@example.test', role: 'Customer' },
  { label: 'Customer (Bob)', email: 'bob.customer@example.test', role: 'Customer' },
  { label: 'Agent (Clara)', email: 'clara.agent@example.test', role: 'Support Agent' },
  { label: 'Agent (David)', email: 'david.agent@example.test', role: 'Support Agent' },
  { label: 'Supervisor (Elena)', email: 'elena.supervisor@example.test', role: 'Supervisor' }
];

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillTestAccount = (testEmail: string) => {
    setEmail(testEmail);
    setPassword('Password123!');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        <div className="text-center mb-6">
          <Link href="/" className="inline-flex items-center gap-2 font-bold text-brand-navy text-xl">
            <span className="w-9 h-9 rounded-lg bg-brand-teal text-white flex items-center justify-center text-sm">
              CM
            </span>
            Complaint Management
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Sign in to your account</h1>
          <p className="mt-1 text-sm text-slate-600">
            Access your customer portal, agent queue, or supervisor console.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8">
          {error && (
            <div className="mb-4">
              <ErrorBanner message={error} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-800 mb-1">
                Email address
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-teal focus:ring-1 focus:ring-brand-teal"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-800 mb-1">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-teal focus:ring-1 focus:ring-brand-teal"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-brand-teal hover:bg-teal-800 disabled:opacity-60 text-white font-medium py-2.5 px-4 text-sm"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            New customer?{' '}
            <Link href="/register" className="font-semibold text-brand-teal hover:underline">
              Create an account
            </Link>
          </p>
        </div>

        <div className="mt-6 bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Fictional Seeded Test Accounts (Password: <code className="bg-slate-100 px-1 rounded">Password123!</code>)
          </p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {FICTIONAL_TEST_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => fillTestAccount(acc.email)}
                className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-brand-teal hover:bg-brand-tealLight/50 transition-colors"
              >
                <p className="text-xs font-semibold text-slate-900">{acc.label}</p>
                <p className="text-[11px] text-slate-600 truncate">{acc.email}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
