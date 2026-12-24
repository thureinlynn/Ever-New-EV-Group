import React, { useState } from 'react';
import {
  AlertCircle,
  Cloud,
  HardDrive,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import type { AdminSession } from '../types';
import type { TranslationStrings } from '../i18n/translations';
import { DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASS } from '../services/repository';
import { cloudRepository } from '../services/cloudRepository';
import { isFirebaseConfigured } from '../services/firebase';
import { BrandLogo } from './BrandLogo';

interface AdminLoginViewProps {
  t: TranslationStrings;
  onLoginSuccess: (session: AdminSession) => void;
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  t,
  onLoginSuccess,
}) => {
  const cloudEnabled = cloudRepository.isEnabled();
  const [email, setEmail] = useState(cloudEnabled ? '' : DEMO_ADMIN_EMAIL);
  const [password, setPassword] = useState(cloudEnabled ? '' : DEMO_ADMIN_PASS);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (cloudEnabled) {
        const session = await cloudRepository.signInStaff(email.trim(), password);
        onLoginSuccess(session);
        return;
      }

      if (
        email.trim().toLowerCase() === DEMO_ADMIN_EMAIL.toLowerCase() &&
        password === DEMO_ADMIN_PASS
      ) {
        onLoginSuccess({
          email: email.trim(),
          displayName: 'Ever New Dispatch Staff',
          loggedInAt: new Date().toISOString(),
        });
      } else {
        setError(t.admin.invalidCreds);
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : t.admin.invalidCreds
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-4 sm:py-8">
      <div className="rounded-3xl bg-white border border-slate-200 shadow-lg shadow-slate-900/5 overflow-hidden">
        <div className="h-1.5 w-full ev-livery-stripe" />

        <div className="bg-[#0B0F17] text-white px-6 py-6 flex flex-col items-center text-center">
          <BrandLogo size="lg" />
          <h1 className="mt-4 font-display text-xl font-extrabold tracking-tight">
            {t.admin.loginTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-300">{t.admin.loginSubtitle}</p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#FFD302]">
            {isFirebaseConfigured ? (
              <>
                <Cloud className="h-3.5 w-3.5" />
                Firebase Cloud Auth
              </>
            ) : (
              <>
                <HardDrive className="h-3.5 w-3.5" />
                Local Demo Auth
              </>
            )}
          </span>
        </div>

        <div className="p-6 sm:p-7">
          {!isFirebaseConfigured && (
            <div className="rounded-2xl bg-[#FFFBEB] border border-[#FFD302]/70 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-slate-800 leading-relaxed">
              <ShieldAlert className="h-4 w-4 text-[#CD0006] shrink-0 mt-0.5" />
              <span>{t.admin.securityNotice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className={`${!isFirebaseConfigured ? 'mt-5' : ''} space-y-4`}>
            {!isFirebaseConfigured && (
              <p className="text-xs font-semibold text-[#0B0F17] bg-[#F6F7F9] border border-slate-200 rounded-xl px-3 py-2 text-center">
                {t.admin.demoHint}
              </p>
            )}

            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                {t.admin.emailLabel}
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F6F7F9] pl-9 pr-3 text-[#0B0F17] focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                {t.admin.passwordLabel}
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F6F7F9] pl-9 pr-3 text-[#0B0F17] focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-[#CD0006]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD302] hover:bg-[#F2C600] disabled:opacity-70 text-[#0B0F17] text-sm font-extrabold transition-all active:scale-[0.99] cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {t.admin.signInBtn}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
