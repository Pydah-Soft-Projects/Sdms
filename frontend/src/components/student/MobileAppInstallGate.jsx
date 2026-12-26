import React from 'react';
import {
  CalendarCheck,
  CreditCard,
  Bus,
  GraduationCap,
  ExternalLink,
  LogOut,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.pydahsoft.campobuddy';

const FEATURES = [
  {
    icon: CalendarCheck,
    title: 'Classes & Attendance',
    desc: 'Live timetable, subject-wise percentages & period logs',
  },
  {
    icon: CreditCard,
    title: 'Fees & Receipts',
    desc: 'Instant fee breakdown, online pay & digital receipts',
  },
  {
    icon: Bus,
    title: 'Live Bus GPS',
    desc: 'Real-time bus tracking, stop alerts & arrival ETA',
  },
  {
    icon: GraduationCap,
    title: 'Exams & Results',
    desc: 'Hall tickets, exam applications & semester marks',
  },
];

const MobileAppInstallGate = ({ user, onLogout }) => {
  const firstName = String(user?.student_name || user?.name || 'Student')
    .trim()
    .split(/\s+/)[0];

  const isIos =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  return (
    <div
      data-student-portal="true"
      className="min-h-screen w-full flex flex-col justify-between bg-gradient-to-br from-[#0B1E36] via-[#0D3B46] to-[#0F766E] text-white overflow-y-auto"
    >
      {/* Top Hero */}
      <div className="relative px-5 pt-6 pb-8">
        {/* Subtle decorative circles */}
        <div className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full border-[24px] border-white/5" />
        <div className="pointer-events-none absolute right-6 top-20 w-24 h-24 rounded-full bg-[#2DD4BF]/10" />

        {/* Top bar: Campo wordmark + Logout */}
        <div className="relative z-10 flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/campo-logos/icon-192.png"
              alt="Campo Buddy"
              className="w-9 h-9 rounded-xl bg-white p-1 shadow-md object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <span className="text-base font-bold tracking-tight text-white">Campo Buddy</span>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white/90 transition-colors"
            >
              <LogOut size={13} />
              <span>Logout</span>
            </button>
          )}
        </div>

        {/* Hero Copy */}
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#2DD4BF]/15 border border-[#2DD4BF]/30 text-[#5EEAD4] text-[11px] font-bold uppercase tracking-wider">
            <Smartphone size={12} />
            <span>Official Student App</span>
          </div>
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight">
            Hi {firstName}, switch to the Campo Buddy app
          </h1>
          <p className="text-xs text-slate-200/90 leading-relaxed max-w-sm">
            {isIos
              ? 'Campo Buddy for iPhone & iPad is coming soon on the App Store. In the meantime, please use a desktop browser to access the full student portal.'
              : 'For the best mobile experience with live notifications, GPS bus alerts, and faster access, install Campo Buddy from Google Play Store.'}
          </p>
        </div>
      </div>

      {/* Bottom White Sheet */}
      <div className="flex-1 bg-white text-[#0B1E36] rounded-t-[28px] px-5 pt-6 pb-8 shadow-2xl flex flex-col justify-between gap-6">
        <div className="space-y-5">
          {/* App Card Preview */}
          <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200">
            <img
              src="/campo-logos/icon-192.png"
              alt="Campo Buddy Icon"
              className="w-14 h-14 rounded-2xl bg-white border border-slate-200 p-1.5 object-contain shrink-0 shadow-sm"
              onError={(e) => {
                e.currentTarget.src = '/campo-logos/campo_logo_transparent_hq.png';
              }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-extrabold text-[#0B1E36] truncate">
                  Campo Buddy
                </h2>
                <ShieldCheck size={15} className="text-[#0D9488] shrink-0" />
              </div>
              <p className="text-xs text-slate-500 truncate">Pydah Soft • Student Portal</p>
              <p className="text-[11px] font-semibold text-[#0D9488] mt-0.5">
                {isIos ? 'Coming Soon on the App Store' : 'Free on Google Play Store'}
              </p>
            </div>
          </div>

          {/* Features Grid */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Everything you need in one app
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center shrink-0">
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0B1E36]">{feat.title}</p>
                      <p className="text-xs text-slate-500">{feat.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Store CTA */}
        <div className="space-y-3 pt-2">
          {!isIos && (
            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-3 py-3.5 px-5 rounded-2xl bg-[#0B1E36] hover:bg-[#0D2B4E] active:scale-[0.99] text-white font-bold text-sm shadow-lg transition-all"
            >
              {/* Google Play triangle icon */}
              <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                <path fill="#34A853" d="M3.6 2.3c-.4.4-.6 1-.6 1.8v15.8c0 .8.2 1.4.6 1.8l.1.1 8.8-8.8v-.2L3.7 2.2l-.1.1z" />
                <path fill="#FBBC04" d="M15.4 15.1l-2.9-2.9v-.4l2.9-2.9.1.1 3.5 2c1 .6 1 1.5 0 2.1l-3.5 2-.1 0z" />
                <path fill="#EA4335" d="M15.5 15l-3-3-8.9 8.9c.3.4.9.4 1.6 0l10.3-5.9z" />
                <path fill="#4285F4" d="M15.5 9L5.2 3.1c-.7-.4-1.3-.4-1.6 0L12.5 12l3-3z" />
              </svg>
              <span>Install from Google Play</span>
              <ExternalLink size={16} className="text-[#2DD4BF]" />
            </a>
          )}

          {/* Prominent iOS App Store Coming Soon Card */}
          <div
            className={`w-full flex items-center justify-between gap-3 rounded-2xl border-2 px-4 ${
              isIos
                ? 'py-4 bg-gradient-to-r from-[#0B1E36] to-[#0D3B46] border-[#2DD4BF] text-white shadow-lg'
                : 'py-3 bg-[#F0FDFA] border-[#99F6E4] text-[#0B1E36]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isIos ? 'bg-white/15 text-white' : 'bg-[#0B1E36] text-white'
                }`}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
                  <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.67-.81 1.12-1.94 1-3.08-.96.04-2.13.64-2.82 1.45-.61.71-1.15 1.86-1.01 2.96 1.07.08 2.16-.54 2.83-1.33" />
                </svg>
              </div>
              <div className="min-w-0">
                <p
                  className={`text-[11px] uppercase tracking-wider font-bold ${
                    isIos ? 'text-[#5EEAD4]' : 'text-[#0F766E]'
                  }`}
                >
                  Apple App Store
                </p>
                <p
                  className={`text-sm font-extrabold truncate ${
                    isIos ? 'text-white' : 'text-[#0B1E36]'
                  }`}
                >
                  Coming Soon on iOS
                </p>
              </div>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide shrink-0 ${
                isIos
                  ? 'bg-[#2DD4BF] text-[#0B1E36]'
                  : 'bg-[#0D9488] text-white'
              }`}
            >
              Coming Soon
            </span>
          </div>

          <p className="text-center text-[11px] text-slate-400">
            Desktop browsers open the full web portal automatically.
          </p>
        </div>
      </div>
    </div>
  );
};

export default MobileAppInstallGate;
