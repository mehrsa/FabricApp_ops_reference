//-----------------------------------------------------------------------
// <copyright company="Microsoft Corporation">
//        Copyright (c) Microsoft Corporation.  All rights reserved.
//        Licensed under the MIT license. See LICENSE file in the project root for full license information.
// </copyright>
//-----------------------------------------------------------------------

import { type ReactNode } from 'react';
import { Activity, ShieldCheck } from 'lucide-react';

import { useAuth } from '@/hooks/auth.context';

interface AuthGateProps {
  children: ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const {
    isLoading,
    isAuthenticated,
    canSignIn,
    signIn,
    isSigningIn,
    signInError,
    config,
    error,
  } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background font-base">
        <div role="status" className="flex items-center gap-300 text-300 text-muted-foreground">
          <Activity aria-hidden="true" className="icon-size-400 text-primary" />
          Connecting to Fabric…
        </div>
      </div>
    );
  }

  if (config.kind === 'not-deployed') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-600 font-base">
        <div className="w-full max-w-md rounded-2xl border bg-card p-800 shadow-panel">
          <h2 className="mb-300 font-heading text-500 font-semibold text-foreground">
            Configure this app to sign in
          </h2>
          <p className="text-300 leading-400 text-muted-foreground">
            Signing in needs a Fabric backend. Start{' '}
            <code className="rounded bg-muted px-100 py-100">npm run dev</code>{' '}
            with an approved workspace, or deploy this app, then reload.
          </p>
        </div>
      </div>
    );
  }

  if (config.kind === 'incomplete') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-600 font-base">
        <div className="w-full max-w-md rounded-2xl border bg-card p-800 shadow-panel">
          <h2 className="mb-300 font-heading text-500 font-semibold text-foreground">
            This app is missing its Rayfin configuration
          </h2>
          <p className="text-300 leading-400 text-muted-foreground">
            The dev server started without {config.missing.join(', ')}. Check
            the warnings it printed, then restart it.
          </p>
        </div>
      </div>
    );
  }

  if (config.kind === 'config-error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-600 font-base">
        <div className="w-full max-w-md rounded-2xl border bg-card p-800 shadow-panel">
          <h2 className="mb-300 font-heading text-500 font-semibold text-foreground">
            Couldn't load this app's configuration
          </h2>
          <p className="mb-400 text-300 leading-400 text-muted-foreground">
            The app stopped rather than fall back to the values it was built
            with, which in a promoted environment point at the wrong backend.
            Redeploy this stage, then reload.
          </p>
          <p className="text-200 leading-300 text-muted-foreground">{config.message}</p>
        </div>
      </div>
    );
  }

  if (error && !canSignIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-600 font-base">
        <div className="w-full max-w-md rounded-2xl border bg-card p-800 shadow-panel">
          <p className="mb-300 font-monospace text-200 font-semibold uppercase tracking-wider text-primary">
            Contoso Operations
          </p>
          <h2 className="mb-300 font-heading text-500 font-semibold text-card-foreground">
            Couldn't sign you in
          </h2>
          <p className="text-300 leading-400 text-muted-foreground">{error.message}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated && canSignIn) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-600 font-base">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border bg-card shadow-panel">
          <div className="bg-rail p-800 text-rail-foreground">
            <Activity aria-hidden="true" className="mb-500 icon-size-600 text-rail-active" />
            <p className="font-heading text-hero-700 leading-hero-700 font-semibold">From component<br />to customer.</p>
            <p className="mt-300 text-300 text-rail-muted">Your workspace for customer orders and operational insights.</p>
          </div>
          <div className="p-600 md:p-800">
          <p className="mb-300 font-monospace text-200 font-medium uppercase tracking-wider text-primary">
            Contoso Operations
          </p>
          <h2 className="mb-300 font-heading text-600 font-semibold text-card-foreground">
            {error ? "Couldn't sign you in automatically" : 'Welcome back'}
          </h2>
          {error ? (
            <p role="alert" className="mb-500 text-300 leading-400 text-destructive">
              {error.message}
            </p>
          ) : (
            <p className="mb-600 text-300 leading-400 text-muted-foreground">
              Sign in with your Microsoft account to access Contoso Operations.
            </p>
          )}
          <button
            type="button"
            className="primary-button w-full text-300"
            disabled={isSigningIn}
            onClick={() => void signIn()}
          >
            {isSigningIn
              ? 'Signing in…'
              : error
                ? 'Try Sign in with Microsoft'
                : 'Sign in with Microsoft'}
          </button>
          {signInError ? (
            <p role="alert" className="mt-400 text-300 leading-400 text-destructive">
              {signInError.message}
            </p>
          ) : null}
          <p className="mt-500 flex items-center gap-200 text-200 text-muted-foreground"><ShieldCheck aria-hidden="true" className="icon-size-200" />Protected by your Microsoft identity</p>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-600 font-base">
        <div className="w-full max-w-md rounded-2xl border bg-card p-800 shadow-panel">
          <h2 className="mb-300 font-heading text-500 font-semibold text-foreground">
            Sign-in is unavailable
          </h2>
          <p className="text-300 leading-400 text-muted-foreground">
            This app requires an authenticated session. Check the authentication
            configuration, then reload to try again.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
