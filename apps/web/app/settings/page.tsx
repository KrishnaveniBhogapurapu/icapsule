'use client';

import { AppShell } from '../../components/app-shell';

export default function SettingsPage() {
  return (
    <AppShell title="Settings">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <h3 className="text-xl font-semibold">Settings</h3>
        <p className="mt-2 text-sm text-slate-400">
          Settings controls will be added here in the next increment.
        </p>
      </section>
    </AppShell>
  );
}
