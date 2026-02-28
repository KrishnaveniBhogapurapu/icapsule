'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../lib/api';

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    try {
      await api.signup({ name, email, password });
      router.push('/explore');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Signup failed');
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md items-center px-6">
      <form className="w-full space-y-4 rounded-xl border border-slate-700 bg-slate-900/70 p-6" onSubmit={onSubmit}>
        <h1 className="text-2xl font-semibold">Create account</h1>
        <input className="w-full rounded-md bg-slate-800 p-3" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="w-full rounded-md bg-slate-800 p-3" placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="w-full rounded-md bg-slate-800 p-3" placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error ? <p className="text-sm text-red-400">{error}</p> : null}
        <button className="w-full rounded-md bg-accent p-3 font-medium text-slate-950" type="submit">Sign up</button>
        <p className="text-sm text-slate-400">Already have account? <Link href="/login" className="text-accent">Login</Link></p>
      </form>
    </main>
  );
}
