import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Loader2, LogIn, ShieldCheck, Snowflake } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function LoginPage() {
  const navigate = useNavigate();
  const { login, authMode } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate('/', { replace: true });
    } catch (err) {
      if (err.code === 'EMAIL_NOT_VERIFIED') {
        navigate('/signup', {
          state: { pendingEmail: email.trim(), devOtp: err.devOtp || null },
        });
        return;
      }
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoAccount = () => {
    setEmail('demo@railguard.dev');
    setPassword('Winter@2026');
    setError('');
  };

  return (
    <div className="flex min-h-screen bg-slate-950">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 p-12 text-white relative overflow-hidden">
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 shadow-lg">
            <Snowflake className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight">RailGuard Winter</h1>
            <p className="text-xs text-sky-300/80">AI Connection Risk Assistant</p>
          </div>
        </div>

        <div className="relative max-w-md space-y-4">
          <h2 className="text-3xl font-extrabold leading-tight">
            Never miss a connecting winter train to fog delays again.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Secured with Amazon Cognito & JWT authorization. Every journey, delay snapshot, and alert is strictly isolated to your authenticated account.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-4">
            <FeatureBadge title="Deterministic Engine" desc="Zero-hallucination buffer math" />
            <FeatureBadge title="Amazon Bedrock" desc="Concise fog & transfer guidance" />
            <FeatureBadge title="EventBridge Monitor" desc="Automated delay checks" />
            <FeatureBadge title="Amazon SNS Alerts" desc="Deduplicated risk transitions" />
          </div>
        </div>

        <p className="relative text-xs text-slate-500">
          Auth mode: {authMode === 'cognito' ? 'Amazon Cognito User Pool' : 'Local Mock Auth (No AWS creds required)'}
        </p>
      </div>

      {/* Right Login Card */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white">
              <Snowflake className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900">RailGuard Winter</h1>
              <p className="text-xs text-slate-500">AI Connection Risk Assistant</p>
            </div>
          </div>

          <div className="card p-7 sm:p-8 space-y-6">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Welcome back</h2>
              <p className="mt-1 text-sm text-slate-500">Sign in to access your monitored journeys and alerts.</p>
            </div>

            {authMode === 'mock' && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
                <div>
                  <p className="font-bold">Local Demo Account</p>
                  <p className="text-[11px] text-sky-700">demo@railguard.dev / Winter@2026</p>
                </div>
                <button
                  type="button"
                  onClick={fillDemoAccount}
                  className="rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700"
                >
                  Auto-fill
                </button>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label-text">Email Address</label>
                <input
                  type="email"
                  autoComplete="email"
                  className="input-field"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-sky-600 hover:text-sky-700"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="input-field !pr-10"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <p className="text-center text-xs text-slate-500">
              Don&apos;t have an account?{' '}
              <Link to="/signup" className="font-semibold text-sky-600 hover:text-sky-700">
                Create an account
              </Link>
            </p>
          </div>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Protected by {authMode === 'cognito' ? 'Amazon Cognito JWT Authorizer' : 'signed JWT verification (dev mode)'}
          </p>
        </div>
      </div>
    </div>
  );
}

function FeatureBadge({ title, desc }) {
  return (
    <div className="rounded-xl bg-white/5 p-3 ring-1 ring-inset ring-white/10">
      <p className="text-xs font-bold text-white">{title}</p>
      <p className="mt-0.5 text-[11px] text-slate-400">{desc}</p>
    </div>
  );
}
