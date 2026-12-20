import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  Snowflake,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function SignUpPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register, verifyEmail, resendOtp, authMode } = useAuth();

  const [step, setStep] = useState(location.state?.pendingEmail ? 'verify' : 'register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(location.state?.pendingEmail || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState(location.state?.devOtp || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const checks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'Number', ok: /\d/.test(password) },
  ];

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (checks.some((c) => !c.ok)) {
      setError('Please satisfy all password policy requirements.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register({ name: name.trim(), email: email.trim(), password });
      setDevOtp(res.devOtp || '');
      setInfo(res.message || 'Verification OTP sent to your email.');
      setStep('verify');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!otp.trim()) {
      setError('Please enter the 6-digit OTP code.');
      return;
    }
    setSubmitting(true);
    try {
      await verifyEmail({ email: email.trim(), code: otp.trim() });
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setError('');
    try {
      const res = await resendOtp({ email: email.trim() });
      if (res.devOtp) setDevOtp(res.devOtp);
      setInfo(res.message || 'New OTP sent.');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow">
            <Snowflake className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">RailGuard Winter</h1>
            <p className="text-xs text-slate-500">Create your traveler account</p>
          </div>
        </div>

        <div className="card p-7 sm:p-8 space-y-5">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              {step === 'register' ? 'Sign Up' : 'Verify Your Email'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {step === 'register'
                ? 'Register with your name, email, and password to monitor personal connections.'
                : `Enter the 6-digit OTP sent to ${email}.`}
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {step === 'verify' && authMode === 'mock' && devOtp && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <strong>Local Dev Mode OTP:</strong>{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-bold tracking-widest">
                {devOtp}
              </code>
              <p className="mt-1 text-[11px] text-amber-700">
                When deployed with Amazon Cognito, this OTP is emailed automatically.
              </p>
            </div>
          )}

          {step === 'register' ? (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="label-text">Full Name</label>
                <input
                  className="input-field"
                  placeholder="Priya Verma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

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
                <label className="label-text">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="input-field !pr-10"
                    placeholder="Create a strong password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {checks.map((c) => (
                    <span
                      key={c.label}
                      className={`flex items-center gap-1 text-[11px] ${
                        c.ok ? 'text-emerald-600 font-medium' : 'text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {c.label}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="label-text">Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="input-field"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                {submitting ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="label-text">6-Digit Email OTP</label>
                <input
                  className="input-field text-center text-lg font-bold tracking-[0.35em]"
                  placeholder="123456"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-primary w-full !py-3">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailCheck className="h-4 w-4" />}
                {submitting ? 'Verifying...' : 'Verify Email'}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={handleResend}
                  className="font-semibold text-sky-600 hover:text-sky-700"
                >
                  Resend OTP
                </button>
                <button
                  type="button"
                  onClick={() => setStep('register')}
                  className="text-slate-500 hover:text-slate-700"
                >
                  Change email
                </button>
              </div>
            </form>
          )}

          <p className="text-center text-xs text-slate-500">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-sky-600 hover:text-sky-700">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
