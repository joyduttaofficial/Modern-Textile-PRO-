import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CreditCard,
  Globe,
  Lock,
  LogOut,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { SUPER_ADMIN_EMAIL } from '../lib/firebase.ts';

interface SuperAdminLoginProps {
  onBackToSite: () => void;
  onEnterConsole: () => void;
}

export const SuperAdminLogin: React.FC<SuperAdminLoginProps> = ({
  onBackToSite,
  onEnterConsole,
}) => {
  const { firebaseUser, isSuperAdmin, handleGoogleSignIn, handleSignOut } = useApp();
  const [signingIn, setSigningIn] = useState(false);

  const onSignIn = async () => {
    setSigningIn(true);
    try {
      await handleGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  const isWrongAccount = Boolean(firebaseUser && !isSuperAdmin);

  return (
    <div className="min-h-screen bg-[#070E1A] text-slate-100 grid lg:grid-cols-12">
      {/* Left Executive Panel */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-between p-12 border-e border-slate-800/80 bg-[#0A1426]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="FabricOS" className="w-8 h-8 rounded-lg" />
            <span className="text-lg font-bold tracking-tight text-white">FabricOS</span>
          </div>
          <span className="text-xs text-slate-400">Platform Administration</span>
        </div>

        <div className="max-w-xl space-y-8">
          <div className="space-y-4">
            <div className="text-xs font-medium tracking-wide text-blue-400">
              Restricted Executive Portal
            </div>
            <h1 className="text-4xl font-bold tracking-tight leading-tight text-white text-balance">
              Centralized control for global traffic, signups, and SaaS billing.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed max-w-lg">
              Monitor live website visitors, review registered textile business owners, approve subscription payments, manage Stripe/Razorpay/SSLCommerz gateway readiness, and govern country availability from one audited console.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-8 border-t border-slate-800">
            <div className="space-y-2">
              <Activity className="w-4 h-4 text-blue-400" />
              <div className="text-sm font-semibold text-white">Visitor & Funnel</div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Track sessions, referrers, UTM campaigns, devices, and signup conversion rates.
              </p>
            </div>
            <div className="space-y-2">
              <Users className="w-4 h-4 text-teal-400" />
              <div className="text-sm font-semibold text-white">Signup Directory</div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Inspect every registered user, login activity, country, and linked workspaces.
              </p>
            </div>
            <div className="space-y-2">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              <div className="text-sm font-semibold text-white">Payment Gateways</div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Verify Stripe, Razorpay, and SSLCommerz webhooks plus manual payment proofs.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <div className="inline-flex items-center gap-2">
            <Globe className="w-3.5 h-3.5" />
            11 Country Markets · Multi-Currency Revenue Isolation
          </div>
          <div className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            Verified Administrator Access Only
          </div>
        </div>
      </div>

      {/* Right Authentication Column */}
      <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-12 bg-[#070E1A]">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Website
          </button>
          <div className="flex items-center gap-2 lg:hidden">
            <img src="/icon.svg" alt="FabricOS" className="w-6 h-6 rounded" />
            <span className="text-sm font-bold text-white">FabricOS</span>
          </div>
        </div>

        <div className="max-w-sm w-full mx-auto my-12 space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-lg bg-[#1D4ED8]/15 border border-[#1D4ED8]/30 flex items-center justify-center text-blue-400 mb-4">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Super Admin Sign In
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Authenticate with your verified platform administrator Google account to access FabricOS operations.
            </p>
          </div>

          {isSuperAdmin ? (
            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-emerald-400">Administrator Verified</div>
                <div className="text-xs text-slate-300 font-mono truncate">{firebaseUser?.email}</div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onEnterConsole}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors"
                >
                  Open Admin Console
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="py-2.5 px-3 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-medium transition-colors"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : isWrongAccount ? (
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-950/20 space-y-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-amber-300">Access Restricted</div>
                  <p className="text-slate-300 leading-relaxed">
                    Signed in as <span className="font-mono text-white">{firebaseUser?.email}</span>, which is not authorized for Platform Super Admin access.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await handleSignOut();
                    await onSignIn();
                  }}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors"
                >
                  Switch Google Account
                </button>
                <button
                  type="button"
                  onClick={onBackToSite}
                  className="py-2.5 px-3 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-medium transition-colors"
                >
                  Go Back
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                  <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z" />
                  <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
                  <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.4 0 10.6 0 12s.6 3.6 1.6 5.6l3.7-2.8z" />
                  <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z" />
                </svg>
                {signingIn ? 'Verifying administrator...' : 'Continue with Google Admin Account'}
              </button>

              <div className="pt-4 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
                <div className="flex items-center justify-between">
                  <span>Security Policy</span>
                  <span className="font-mono text-slate-300">Verified Email + Rules RBAC</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Primary Admin</span>
                  <span className="font-mono text-slate-300 truncate max-w-[190px]">{SUPER_ADMIN_EMAIL}</span>
                </div>
                <p className="text-[11px] text-slate-500 pt-1 leading-relaxed">
                  All administrative actions—payment approvals, workspace suspensions, and gateway configuration updates—are recorded in immutable platform audit logs.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="text-xs text-slate-500 text-center lg:text-start">
          FabricOS Global SaaS · Platform Operations Console
        </div>
      </div>
    </div>
  );
};
