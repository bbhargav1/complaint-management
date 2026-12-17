'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Clock, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace('/dashboard');
    }
  }, [loading, user, router]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-brand-navy text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-semibold">
            <span className="w-8 h-8 rounded-lg bg-brand-teal flex items-center justify-center text-white font-bold text-sm">
              CM
            </span>
            <span>Complaint Management</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 rounded-md text-sm font-medium text-slate-100 hover:bg-slate-800"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 rounded-md text-sm font-medium bg-brand-teal hover:bg-teal-700 text-white"
            >
              Create Account
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-12 sm:py-16 w-full">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-teal">
            CM-PROJ-027 • TEAM-19107
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold text-brand-navy tracking-tight">
            Resolve complaints with clear ownership, SLA tracking, and accountability.
          </h1>
          <p className="mt-4 text-base text-slate-600 leading-relaxed">
            Built for customers, support agents, and supervisors. Submit complaints with validated
            attachments, manage priority triage and assignment queues, enforce resolution notes, and
            monitor automated SLA escalations.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-brand-teal hover:bg-teal-800 text-white font-medium text-sm shadow-sm"
            >
              Sign in to Workspace
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 font-medium text-sm"
            >
              Register as Customer
            </Link>
          </div>
        </div>

        <section aria-label="Platform capabilities" className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: CheckCircle2,
              title: 'Full Case Lifecycle',
              desc: 'Submit, triage, assign, update, resolve with required notes, and confirm or reopen.'
            },
            {
              icon: ShieldCheck,
              title: 'Private Case Isolation',
              desc: 'Server-enforced access control keeps private complaints and internal notes strictly isolated.'
            },
            {
              icon: Clock,
              title: 'SLA & Escalation Engine',
              desc: 'Track response & resolution deadlines in real time with automated overdue escalation rules.'
            },
            {
              icon: Users,
              title: 'Role-Aware Queues',
              desc: 'Dedicated dashboards for customers, support agents, and supervisors with resolution metrics.'
            }
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <div className="w-10 h-10 rounded-lg bg-brand-tealLight text-brand-teal flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-sm font-semibold text-slate-900">{feat.title}</h2>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
