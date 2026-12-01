'use client';

import { FormEvent, Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

function LoginForm() {
  const [email, setEmail] = useState('alice@orbit.demo');
  const [password, setPassword] = useState('demo123');
  const [joinSlug, setJoinSlug] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const body: Record<string, string> = {
        email: email.trim().toLowerCase(),
        password,
      };
      if (joinSlug && joinCode) {
        body.slug = joinSlug.trim().toLowerCase();
        body.accessCode = joinCode;
      }

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok || !data.user) {
        setError(data.error || 'Invalid credentials');
        setIsLoading(false);
        return;
      }

      if (next) {
        router.push(next);
        return;
      }

      const companies = Array.isArray(data.companies) ? data.companies : [];
      if (data.joined?.slug) {
        router.push(`/${data.joined.slug}/edit`);
      } else if (companies[0]?.slug) {
        router.push(`/${companies[0].slug}/edit`);
      } else {
        router.push('/signup');
      }
    } catch (err) {
      console.error('Login error:', err);
      setError('An error occurred. Please try again.');
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="glass-panel rounded-xl p-8 max-w-md w-full shadow-lg">
        <h1 className="text-3xl font-bold text-gray-900 mb-2 text-center">Sign in</h1>
        <p className="text-gray-600 text-center mb-8">
          Use your Orbit account. Demo: alice@orbit.demo / demo123
        </p>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 block"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="bg-white/50 border border-gray-200 focus:border-gray-400 focus:ring-0 rounded-lg p-3 w-full"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 block"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="bg-white/50 border border-gray-200 focus:border-gray-400 focus:ring-0 rounded-lg p-3 w-full"
            />
          </div>

          <details className="rounded-lg border border-gray-200 p-3 bg-white/40">
            <summary className="cursor-pointer text-sm text-gray-700 font-medium">
              Join a workspace (optional)
            </summary>
            <div className="mt-3 space-y-3">
              <input
                type="text"
                value={joinSlug}
                onChange={(e) => setJoinSlug(e.target.value)}
                placeholder="Company slug (e.g. orbit)"
                className="bg-white/50 border border-gray-200 rounded-lg p-3 w-full text-sm"
              />
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Workspace access code"
                className="bg-white/50 border border-gray-200 rounded-lg p-3 w-full text-sm"
              />
            </div>
          </details>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full px-4 py-3 text-sm font-medium text-white rounded-lg transition-colors disabled:opacity-50"
            style={{ backgroundColor: 'var(--brand-color, #3b82f6)' }}
          >
            {isLoading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="text-center text-sm text-gray-600 mt-6">
          No account?{' '}
          <Link href="/signup" className="text-blue-600 font-medium hover:underline">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-gray-500">Loading…</div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
