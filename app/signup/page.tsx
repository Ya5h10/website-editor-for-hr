'use client';

import { FormEvent, Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

function SignupForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [inviteToken, setInviteToken] = useState(searchParams.get('invite') || '');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          displayName,
          companyName: inviteToken ? undefined : companyName,
          inviteToken: inviteToken || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Signup failed');
        setIsLoading(false);
        return;
      }

      if (data.company?.slug) {
        router.push(`/${data.company.slug}/edit`);
      } else {
        router.push('/login');
      }
    } catch (err) {
      console.error(err);
      setError('Signup failed');
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="glass-panel rounded-xl p-8 max-w-md w-full shadow-lg">
        <h1 className="text-3xl font-bold text-gray-900 mb-2 text-center">Create account</h1>
        <p className="text-gray-600 text-center mb-8">
          {inviteToken
            ? 'Accept your invite and start collaborating'
            : 'Create a workspace and invite teammates'}
        </p>

        <form onSubmit={handleSignup} className="space-y-5">
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 block">
              Display name
            </label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="bg-white/50 border border-gray-200 rounded-lg p-3 w-full"
              placeholder="Alex"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 block">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="bg-white/50 border border-gray-200 rounded-lg p-3 w-full"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 block">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="bg-white/50 border border-gray-200 rounded-lg p-3 w-full"
            />
          </div>

          {!inviteToken && (
            <div>
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 block">
                Company / workspace name
              </label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
                className="bg-white/50 border border-gray-200 rounded-lg p-3 w-full"
                placeholder="Acme Hiring"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1 block">
              Invite token (optional)
            </label>
            <input
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
              className="bg-white/50 border border-gray-200 rounded-lg p-3 w-full"
              placeholder="orbit-invite-demo"
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full px-4 py-3 text-sm font-medium text-white rounded-lg disabled:opacity-50"
            style={{ backgroundColor: '#3b82f6' }}
          >
            {isLoading ? 'Creating…' : 'Create account'}
          </button>
        </form>

        <p className="text-center text-sm text-gray-600 mt-6">
          Already have an account?{' '}
          <Link href="/login" className="text-blue-600 font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-gray-500">Loading…</div>
      }
    >
      <SignupForm />
    </Suspense>
  );
}
