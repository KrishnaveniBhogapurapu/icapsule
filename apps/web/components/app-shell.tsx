'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useSession } from '../lib/use-session';

type AppShellProps = {
  title: string;
  children: ReactNode;
  headerActions?: ReactNode;
  mainClassName?: string;
};

type NavItem = {
  label: string;
  href: '/explore' | '/dashboard';
  isActive: (pathname: string) => boolean;
};

const navItems: NavItem[] = [
  {
    label: 'Explore',
    href: '/explore',
    isActive: (pathname) => pathname.startsWith('/explore'),
  },
  {
    label: 'My Capsules',
    href: '/dashboard',
    isActive: (pathname) => pathname.startsWith('/dashboard') || pathname.startsWith('/capsules'),
  },
];

export function AppShell({ title, children, headerActions, mainClassName }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { loading, authenticated } = useSession();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navigate = (href: NavItem['href']) => {
    if (href === '/explore') {
      router.push('/explore' as never);
      return;
    }

    router.push('/dashboard' as never);
  };

  const openCreateCapsule = () => {
    if (pathname.startsWith('/dashboard') || pathname.startsWith('/explore')) {
      window.dispatchEvent(new CustomEvent('icapsule:create-capsule'));
      return;
    }
    router.push('/dashboard?create=1' as never);
  };

  useEffect(() => {
    if (!loading && !authenticated) {
      router.push('/login');
    }
  }, [loading, authenticated, router]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  if (loading) return <main className="p-10">Loading...</main>;
  if (!authenticated) return null;

  const resolvedMainClassName = mainClassName ?? 'mx-auto max-w-[1440px] px-4 py-6 md:px-8';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <aside className="fixed inset-y-0 left-0 hidden w-72 border-r border-slate-800/90 bg-slate-900/90 backdrop-blur md:flex md:flex-col">
        <div className="border-b border-slate-800/90 px-5 py-5">
          <p className="text-xs uppercase tracking-[0.25em] text-teal-400">iCapsule</p>
          <h1 className="mt-1 text-xl font-semibold">Video Discovery</h1>
        </div>

        <nav className="flex-1 space-y-2 px-3 py-4">
          {navItems.map((item) => {
            const active = item.isActive(pathname);
            return (
              <button
                key={item.label}
                className={`block w-full rounded-xl px-4 py-3 text-left text-sm transition-all duration-200 ${
                  active
                    ? 'bg-teal-500/20 text-teal-100 shadow-[inset_0_0_0_1px_rgba(20,184,166,0.35)]'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
                onClick={() => navigate(item.href)}
                type="button"
              >
                {item.label}
              </button>
            );
          })}

          <button
            className="block w-full rounded-xl px-4 py-3 text-left text-sm text-slate-300 transition-all duration-200 hover:bg-slate-800/70 hover:text-white"
            onClick={openCreateCapsule}
            type="button"
          >
            Create (+)
          </button>
        </nav>

        <div className="p-3">
          <button
            className="w-full rounded-xl border border-slate-700 px-4 py-3 text-left text-sm text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            onClick={async () => {
              await api.logout();
              router.push('/login');
            }}
            type="button"
          >
            Logout
          </button>
        </div>
      </aside>

      <div className="md:pl-72">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-4 md:px-8">
            <div className="flex items-center gap-3">
              <button
                className="rounded-lg border border-slate-700 p-2 text-slate-200 transition hover:border-slate-600 md:hidden"
                onClick={() => setMobileNavOpen((open) => !open)}
                type="button"
              >
                <span className="sr-only">Toggle navigation</span>
                <svg aria-hidden className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
              <h2 className="text-lg font-semibold md:text-2xl">{title}</h2>
            </div>

            <div className="flex items-center gap-2">{headerActions}</div>
          </div>
        </header>

        <main className={resolvedMainClassName}>
          <div className="animate-page-in">{children}</div>
        </main>
      </div>

      <div
        className={`fixed inset-0 z-40 bg-slate-950/60 transition-opacity duration-200 md:hidden ${
          mobileNavOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={() => setMobileNavOpen(false)}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 border-r border-slate-800 bg-slate-900 transition-transform duration-200 md:hidden ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="border-b border-slate-800 px-5 py-5">
          <p className="text-xs uppercase tracking-[0.25em] text-teal-400">iCapsule</p>
          <h3 className="mt-1 text-xl font-semibold">Video Discovery</h3>
        </div>

        <nav className="space-y-2 px-3 py-4">
          {navItems.map((item) => {
            const active = item.isActive(pathname);
            return (
              <button
                key={`mobile-${item.label}`}
                className={`block w-full rounded-xl px-4 py-3 text-left text-sm transition-all duration-200 ${
                  active
                    ? 'bg-teal-500/20 text-teal-100 shadow-[inset_0_0_0_1px_rgba(20,184,166,0.35)]'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
                onClick={() => navigate(item.href)}
                type="button"
              >
                {item.label}
              </button>
            );
          })}

          <button
            className="block w-full rounded-xl px-4 py-3 text-left text-sm text-slate-300 transition-all duration-200 hover:bg-slate-800/70 hover:text-white"
            onClick={openCreateCapsule}
            type="button"
          >
            Create (+)
          </button>
        </nav>

        <div className="absolute inset-x-3 bottom-3">
          <button
            className="w-full rounded-xl border border-slate-700 px-4 py-3 text-left text-sm text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            onClick={async () => {
              await api.logout();
              router.push('/login');
            }}
            type="button"
          >
            Logout
          </button>
        </div>
      </aside>
    </div>
  );
}
