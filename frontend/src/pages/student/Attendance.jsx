import React, { useState, useEffect, useMemo } from 'react';
import {
    Calendar,
    Clock,
    CheckCircle,
    XCircle,
    AlertCircle,
    RefreshCw,
    Umbrella,
    Sun,
    BookOpen,
    TrendingUp,
    Info,
    BarChart2,
    Award,
    ChevronLeft,
    ChevronRight,
    BarChart3,
    BarChart2 as ChartColumn,
    CalendarDays,
    X,
    AlertTriangle,
    CheckCircle2,
    User,
} from 'lucide-react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend
} from 'recharts';
import api from '../../config/api';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { SkeletonBox } from '../../components/SkeletonLoader';

// ─── Helpers ────────────────────────────────────────────────────────────────

const formatDisplayDate = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(`${dateStr}T00:00:00+05:30`);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
    });
};

const formatShortDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(`${dateStr}T00:00:00+05:30`);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Kolkata'
    });
};

const getHolidayLabel = (holidayObj) => {
    if (!holidayObj) return 'Holiday';
    if (holidayObj.title) return holidayObj.title;
    if (holidayObj.localName) return holidayObj.localName;
    if (holidayObj.name) return holidayObj.name;
    return 'Holiday';
};

const getHolidayType = (holidayObj) => {
    if (!holidayObj) return 'other';
    if (holidayObj.title) return 'custom';
    if (holidayObj.localName || holidayObj.name) return 'public';
    return 'other';
};

// Date helpers (IST)
const getNowInIST = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));

const dateKeyFromDate = (d) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const dateFromKeyIST = (key) => new Date(`${key}T00:00:00+05:30`);

const getCurrentWeekRangeIST = (now = getNowInIST()) => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const dow = start.getDay(); // 0=Sun,1=Mon,...,6=Sat
    const diffToMonday = dow === 0 ? -6 : 1 - dow;
    start.setDate(start.getDate() + diffToMonday);
    const end = new Date(start);
    end.setDate(start.getDate() + 5); // Mon -> Sat
    end.setHours(23, 59, 59, 999);
    return { start, end };
};

const getCurrentMonthRangeIST = (now = getNowInIST()) => {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return { start, end };
};

const isBeforeAttendanceStart = (dateKey, startDate) =>
    Boolean(startDate && dateKey && dateKey < startDate);

const applyDayToTotals = (totalsAcc, { isHoliday, status, isBeforeStart }) => {
    if (isBeforeStart) return;
    if (isHoliday) totalsAcc.holidays += 1;
    else if (status === 'present') totalsAcc.present += 1;
    else if (status === 'absent') totalsAcc.absent += 1;
    else totalsAcc.unmarked += 1;
};

// Correct percentage: present / (present + absent) — excludes holidays and pending
const calcPct = (present, absent) => {
    const marked = present + absent;
    if (marked === 0) return 0;
    return (present / marked) * 100;
};

const pctColors = (pct) => {
    if (pct >= 75) return { ring: 'var(--success)', text: 'text-success', bg: 'bg-[var(--success-light)]', border: 'border-[var(--success-light)]', badge: 'bg-[var(--success-light)] text-success' };
    if (pct >= 50) return { ring: 'var(--warning)', text: 'text-warning', bg: 'bg-[var(--warning-light)]', border: 'border-[var(--warning-light)]', badge: 'bg-[var(--warning-light)] text-warning' };
    return { ring: 'var(--danger)', text: 'text-danger', bg: 'bg-[var(--danger-light)]', border: 'border-[var(--danger-light)]', badge: 'bg-[var(--danger-light)] text-danger' };
};

// ─── Circular Progress Ring ───────────────────────────────────────────────────

const CircularRing = ({ pct, size, inverted = false }) => {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    const clampedPct = Math.min(100, Math.max(0, pct));
    const dashOffset = circumference - (clampedPct / 100) * circumference;
    const colors = pctColors(clampedPct);

    return (
        <div
            className={`relative flex items-center justify-center shrink-0 ${size ? '' : 'w-[96px] h-[96px] sm:w-[120px] sm:h-[120px] lg:w-[130px] lg:h-[130px]'}`}
            style={size ? { width: size, height: size } : undefined}
        >
            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle cx="60" cy="60" r={radius} fill="none" stroke={inverted ? 'rgba(255,255,255,0.2)' : 'var(--background)'} strokeWidth="10" />
                <circle
                    cx="60" cy="60" r={radius}
                    fill="none"
                    stroke={inverted ? 'var(--surface)' : colors.ring}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`text-lg sm:text-2xl font-extrabold ${inverted ? 'text-white' : colors.text}`}>{clampedPct.toFixed(1)}%</span>
                <span className={`text-[8px] sm:text-[10px] font-medium uppercase tracking-wide mt-0.5 ${inverted ? 'text-success' : 'text-muted-text'}`}>Attendance</span>
            </div>
        </div>
    );
};

// ─── Status Icon ─────────────────────────────────────────────────────────────

const StatusIcon = ({ status, size = 16 }) => {
    switch (status) {
        case 'present': return <CheckCircle size={size} className="text-success" />;
        case 'absent': return <XCircle size={size} className="text-danger" />;
        case 'holiday': return <Umbrella size={size} className="text-warning" />;
        default: return <Clock size={size} className="text-muted-text" />;
    }
};

const statusBg = (status) => {
    switch (status) {
        case 'present': return 'border-[var(--success-light)] bg-[var(--success-light)] text-success font-extrabold';
        case 'absent': return 'border-[var(--danger-light)] bg-[var(--danger-light)] text-danger font-extrabold';
        case 'holiday': return 'border-[var(--warning-light)] bg-[var(--warning-light)] text-warning font-extrabold';
        default: return 'border-border bg-background text-muted-text font-medium';
    }
};

const statusDot = (status) => {
    switch (status) {
        case 'present': return 'bg-success';
        case 'absent': return 'bg-danger';
        case 'holiday': return 'bg-warning';
        default: return 'bg-background';
    }
};

// ─── Loading Skeleton ────────────────────────────────────────────────────────

const LoadingSkeleton = () => (
    <div className="space-y-6 w-full max-w-[1920px] mx-auto px-4 md:px-6 pb-8 animate-pulse">
        <header className="flex items-center justify-between">
            <div className="space-y-2">
                <SkeletonBox height="h-8" width="w-64" />
                <SkeletonBox height="h-4" width="w-48" />
            </div>
        </header>
        <div className="flex gap-2">
            <SkeletonBox height="h-10" width="w-28" className="rounded-xl" />
            <SkeletonBox height="h-10" width="w-28" className="rounded-xl" />
            <SkeletonBox height="h-10" width="w-28" className="rounded-xl" />
        </div>
        <SkeletonBox height="h-64" className="rounded-2xl" />
        <SkeletonBox height="h-72" className="rounded-2xl" />
    </div>
);

// ─── Stat Mini Card ───────────────────────────────────────────────────────────

const StatCard = ({ label, value, colorClass }) => (
    <div className="bg-surface border-border border rounded-xl py-2 px-2.5 text-center shadow-xs">
        <p className="text-[8px] sm:text-[9px] text-muted-text uppercase font-black tracking-wider mb-0.5 truncate">{label}</p>
        <p className={`text-base sm:text-lg font-black ${colorClass || 'text-main'} tracking-tight`}>{value}</p>
    </div>
);

// ─── Tab definitions ─────────────────────────────────────────────────────────

const TABS = [
    { id: 'daily', label: 'Daily', icon: Clock },
    { id: 'weekly', label: 'Weekly', icon: Calendar },
    { id: 'monthly', label: 'Monthly', icon: BarChart2 },
    { id: 'semester', label: 'Semester', icon: Award },
];

// ─── Daily Tab ───────────────────────────────────────────────────────────────

const DailyTab = ({ daily }) => {
    const records = useMemo(() => daily?.records || [], [daily]);
    const totals = daily?.totals || { totalSessions: 0, present: 0, absent: 0, percentage: 0 };
    const pct = totals.totalSessions > 0 ? totals.percentage : (records.length > 0 ? records[0].percentage : 0);

    const [selectedDate, setSelectedDate] = useState('all');

    const filteredRecords = useMemo(() => {
        if (selectedDate === 'all') return records;
        return records.filter(r => r.date === selectedDate);
    }, [records, selectedDate]);

    return (
        <div className="space-y-4 sm:space-y-6">
            {/* Hero Summary Card */}
            <div className="bg-surface rounded-2xl sm:rounded-[2.5rem] p-5 sm:p-6 lg:p-7 shadow-md border border-border relative overflow-hidden transition-all group">
                <div className="absolute top-0 right-0 w-64 h-64 bg-[var(--primary-light)] rounded-full -mr-32 -mt-32 blur-2xl group-hover:bg-[var(--primary-light)] transition-all pointer-events-none"></div>

                <div className="relative z-10 space-y-4 sm:space-y-5">
                    {/* Top Row: Percentage ring on the left, Stats beside it on the right */}
                    <div className="flex items-center gap-4 sm:gap-7">
                        <CircularRing pct={pct} />

                        {/* 4 Stats Grid */}
                        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
                            <div className="bg-[var(--success-light)] border border-[var(--success-light)] rounded-xl py-2 px-2.5 text-center">
                                <p className="text-[8px] sm:text-[9px] text-success uppercase font-black tracking-wider truncate">Present</p>
                                <p className="text-base sm:text-lg font-black text-success tracking-tight mt-0.5">{totals.present || 0}</p>
                            </div>
                            <div className="bg-[var(--danger-light)] border border-[var(--danger-light)] rounded-xl py-2 px-2.5 text-center">
                                <p className="text-[8px] sm:text-[9px] text-danger uppercase font-black tracking-wider truncate">Absent</p>
                                <p className="text-base sm:text-lg font-black text-danger tracking-tight mt-0.5">{totals.absent || 0}</p>
                            </div>
                            <div className="bg-[var(--warning-light)] border border-[var(--warning-light)] rounded-xl py-2 px-2.5 text-center">
                                <p className="text-[8px] sm:text-[9px] text-warning uppercase font-black tracking-wider truncate">Not Posted</p>
                                <p className="text-base sm:text-lg font-black text-warning tracking-tight mt-0.5">{totals.notPosted || 0}</p>
                            </div>
                            <div className="bg-[var(--primary-light)] border border-[var(--primary-light)] rounded-xl py-2 px-2.5 text-center">
                                <p className="text-[8px] sm:text-[9px] text-primary uppercase font-black tracking-wider truncate">Total Sessions</p>
                                <p className="text-base sm:text-lg font-black text-primary tracking-tight mt-0.5">{totals.totalSessions || 0}</p>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Row */}
                    <div className="pt-3.5 sm:pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-black text-muted-text uppercase tracking-widest">Daily Attendance</p>
                            <h2 className="text-sm sm:text-lg font-black text-primary tracking-tight truncate mt-0.5">
                                Daily Attendance Records
                            </h2>

                        </div>
                        <p className="text-xs sm:text-sm text-muted-text font-semibold truncate shrink-0">
                            {totals.present || 0} Present • {totals.absent || 0} Absent • {totals.notPosted || 0} Not Posted
                        </p>
                    </div>
                </div>
            </div>

            {/* Date selector buttons if multiple records */}
            {records.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                    <button
                        onClick={() => setSelectedDate('all')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                            selectedDate === 'all'
                                ? 'bg-primary text-white shadow-sm'
                                : 'bg-surface border border-border text-sub hover:bg-background'
                        }`}
                    >
                        All Dates ({records.length})
                    </button>
                    {records.map(rec => (
                        <button
                            key={rec.date}
                            onClick={() => setSelectedDate(rec.date)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                                selectedDate === rec.date
                                    ? 'bg-primary text-white shadow-sm'
                                    : 'bg-surface border border-border text-sub hover:bg-background'
                            }`}
                        >
                            {formatShortDate(rec.date)} ({rec.sessions?.length || 0})
                        </button>
                    ))}
                </div>
            )}

            {/* Day by Day Session Cards */}
            {filteredRecords.length > 0 ? (
                <div className="space-y-4">
                    {filteredRecords.map(day => (
                        <div key={day.date} className="bg-surface border border-border rounded-2xl sm:rounded-[2rem] p-4 sm:p-5 shadow-sm">
                            {/* Day Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-border">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 bg-[var(--primary-light)] text-primary rounded-xl">
                                        <Calendar size={16} />
                                    </div>
                                    <div>
                                        <h4 className="text-sm sm:text-base font-black text-primary tracking-tight">
                                            {formatDisplayDate(day.date)}
                                        </h4>
                                        <p className="text-[10px] sm:text-xs text-muted-text font-semibold">
                                            {formatShortDate(day.date).split(',')[0]} • {day.sessions?.length || 0} class sessions
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                                        day.dayStatus === 'present'
                                            ? 'bg-[var(--success-light)] text-success'
                                            : day.dayStatus === 'absent'
                                                ? 'bg-[var(--danger-light)] text-danger'
                                                : day.dayStatus === 'not_posted'
                                                    ? 'bg-[var(--warning-light)] text-warning border border-[var(--warning-light)]'
                                                    : 'bg-[var(--primary-light)] text-primary'
                                    }`}>
                                        {day.dayStatus === 'present'
                                            ? 'Present'
                                            : day.dayStatus === 'absent'
                                                ? 'Absent'
                                                : day.dayStatus === 'not_posted'
                                                    ? 'Not Posted'
                                                    : `${day.present} Present • ${day.absent} Absent${day.notPosted ? ` • ${day.notPosted} Not Posted` : ''}`}
                                    </span>
                                </div>
                            </div>

                            {/* Sessions Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {day.sessions?.map((session, sIdx) => {
                                    const isPres = session.status === 'present';
                                    const isAbs = session.status === 'absent';
                                    const isNotPosted = session.status === 'not_posted' || (!isPres && !isAbs);
                                    return (
                                        <div
                                            key={session.id || sIdx}
                                            className={`p-3.5 rounded-xl border transition-all ${
                                                isPres
                                                    ? 'bg-[var(--success-light)] border-[var(--success-light)]'
                                                    : isAbs
                                                        ? 'bg-[var(--danger-light)] border-[var(--danger-light)]'
                                                        : 'bg-[var(--warning-light)] border-[var(--warning-light)]'
                                            } flex flex-col justify-between min-h-[96px]`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <span className="text-[10px] font-black tracking-wider uppercase px-1.5 py-0.5 rounded bg-[var(--surface)]/80 text-sub border border-border inline-block mb-1">
                                                        {session.subjectCode || 'CLASS'}
                                                    </span>
                                                    <h5 className="text-xs sm:text-sm font-black text-main truncate" title={session.subjectName}>
                                                        {session.subjectName || 'Class Session'}
                                                    </h5>
                                                </div>
                                                <div className="shrink-0">
                                                    {isPres ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-black text-success bg-[var(--success-light)] px-2.5 py-0.5 rounded-full">
                                                            <CheckCircle size={12} className="text-success" />
                                                            Present
                                                        </span>
                                                    ) : isAbs ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-black text-danger bg-[var(--danger-light)] px-2.5 py-0.5 rounded-full">
                                                            <XCircle size={12} className="text-danger" />
                                                            Absent
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-[11px] font-black text-warning bg-[var(--warning-light)] border border-[var(--warning-light)] px-2.5 py-0.5 rounded-full">
                                                            <AlertCircle size={12} className="text-warning" />
                                                            Not Posted
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="pt-2 mt-2 border-t border-border flex items-center justify-between text-[11px] text-muted-text font-semibold">
                                                <span className="flex items-center gap-1">
                                                    <Clock size={12} className="text-muted-text" />
                                                    {session.startTime && session.endTime
                                                        ? `${session.startTime.slice(0, 5)} - ${session.endTime.slice(0, 5)}`
                                                        : 'Scheduled Period'}
                                                </span>
                                                {session.roomLabel && (
                                                    <span className="text-muted-text font-medium truncate">
                                                        {session.roomLabel}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="bg-surface border border-border rounded-2xl p-8 text-center text-muted-text">
                    <Clock className="mx-auto h-10 w-10 text-muted-text mb-2" />
                    <p className="text-sm font-bold text-sub">No Daily Attendance Records</p>
                    <p className="text-xs text-muted-text mt-1">There are no daily attendance records posted yet.</p>
                </div>
            )}
        </div>
    );
};

// ─── Weekly Tab ──────────────────────────────────────────────────────────────

const WeeklyTab = ({ weekly, semesterSeries }) => {
    const present = weekly?.totals?.present ?? 0;
    const absent = weekly?.totals?.absent ?? 0;
    const holidays = weekly?.totals?.holidays ?? 0;
    const unmarked = weekly?.totals?.unmarked ?? 0;
    const pct = calcPct(present, absent);
    const colors = pctColors(pct);

    // Day-by-day entries for this week
    const days = useMemo(() => {
        if (!weekly?.series) return [];
        return [...weekly.series];
    }, [weekly]);

    return (
        <div className="space-y-4 sm:space-y-6">
            {/* Hero Card - Stats beside Percentage Ring, Content below */}
            <div className="bg-surface rounded-2xl sm:rounded-[2.5rem] p-5 sm:p-6 lg:p-7 shadow-md border border-border relative overflow-hidden transition-all group">
                <div className="absolute top-0 right-0 w-64 h-64 bg-[var(--success-light)] rounded-full -mr-32 -mt-32 blur-2xl group-hover:bg-[var(--success-light)] transition-all pointer-events-none"></div>

                <div className="relative z-10 space-y-4 sm:space-y-5">
                    {/* Top Row: Percentage ring on the left, 4 Stats beside it on the right */}
                    <div className="flex items-center gap-4 sm:gap-7">
                        <CircularRing pct={pct} />

                        {/* 4 Stats Grid: 2x2 on mobile, 4 columns on tablet/desktop */}
                        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
                            <div className="bg-[var(--success-light)] border border-[var(--success-light)] rounded-xl py-2 px-2.5 text-center">
                                <p className="text-[8px] sm:text-[9px] text-success uppercase font-black tracking-wider truncate">Present</p>
                                <p className="text-base sm:text-lg font-black text-success tracking-tight mt-0.5">{present}</p>
                            </div>
                            <div className="bg-[var(--danger-light)] border border-[var(--danger-light)] rounded-xl py-2 px-2.5 text-center">
                                <p className="text-[8px] sm:text-[9px] text-danger uppercase font-black tracking-wider truncate">Absent</p>
                                <p className="text-base sm:text-lg font-black text-danger tracking-tight mt-0.5">{absent}</p>
                            </div>
                            <div className="bg-[var(--warning-light)] border border-[var(--warning-light)] rounded-xl py-2 px-2.5 text-center">
                                <p className="text-[8px] sm:text-[9px] text-warning uppercase font-black tracking-wider truncate">Holiday</p>
                                <p className="text-base sm:text-lg font-black text-warning tracking-tight mt-0.5">{holidays}</p>
                            </div>
                            <div className="bg-background border border-border rounded-xl py-2 px-2.5 text-center">
                                <p className="text-[8px] sm:text-[9px] text-sub uppercase font-black tracking-wider truncate">Pending</p>
                                <p className="text-base sm:text-lg font-black text-main tracking-tight mt-0.5">{unmarked}</p>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Row: Weekly Performance Index Content */}
                    <div className="pt-3.5 sm:pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
                        <div className="min-w-0">
                            <p className="text-[10px] sm:text-xs font-black text-muted-text uppercase tracking-widest">Weekly Performance Index</p>
                            {weekly?.startDate && weekly?.endDate && (
                                <h2 className="text-sm sm:text-lg font-black text-primary tracking-tight truncate mt-0.5">
                                    {formatShortDate(weekly.startDate)} <span className="text-muted-text mx-1.5">—</span> {formatShortDate(weekly.endDate)}
                                </h2>
                            )}
                        </div>
                        <p className="text-xs sm:text-sm text-muted-text font-semibold truncate">
                            {present} Present • {absent} Absent • {holidays} Holiday
                        </p>
                    </div>
                </div>
            </div>

            {/* Day-by-Day List */}
            {days.length > 0 && (
                <div className="bg-surface border border-border rounded-2xl sm:rounded-[2.5rem] p-4 sm:p-6 shadow-md">
                    <div className="flex items-center justify-between mb-3.5 sm:mb-4">
                        <h3 className="text-xs sm:text-sm font-black text-primary uppercase tracking-wider flex items-center gap-2">
                            <div className="p-1.5 bg-[var(--success-light)] text-success rounded-lg">
                                <Calendar size={14} className="sm:w-4 sm:h-4" />
                            </div>
                            Daily Attendance Record
                        </h3>
                        <span className="text-[10px] sm:text-xs font-bold text-muted-text uppercase tracking-wider">{days.length} Days</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                        {days.map(entry => {
                            const effectiveStatus = entry.isHoliday ? 'holiday' : (entry.status || 'pending');
                            return (
                                <div
                                    key={entry.date}
                                    className={`p-3 sm:p-3.5 rounded-xl sm:rounded-2xl border transition-all ${statusBg(effectiveStatus)} border-opacity-70 flex flex-col justify-between min-h-[92px] sm:min-h-[105px] shadow-sm`}
                                >
                                    <div className="flex items-center justify-between gap-1">
                                        <span className="text-xs sm:text-sm font-black text-main tracking-tight">
                                            {formatShortDate(entry.date).split(',')[0]}
                                        </span>
                                        <StatusIcon status={effectiveStatus} size={15} />
                                    </div>
                                    <div className="my-1.5">
                                        <p className="text-xs sm:text-sm font-bold text-sub">
                                            {formatShortDate(entry.date).split(',')[1] || entry.date}
                                        </p>
                                    </div>
                                    <div className="pt-1.5 border-t border-border flex items-center justify-between">
                                        <span className={`text-[9px] sm:text-[10px] font-black uppercase tracking-wider truncate ${
                                            effectiveStatus === 'present' ? 'text-success' :
                                            effectiveStatus === 'absent' ? 'text-danger' :
                                            effectiveStatus === 'holiday' ? 'text-warning' : 'text-muted-text'
                                        }`}>
                                            {entry.isHoliday
                                                ? (getHolidayLabel(entry.holiday) || 'Holiday')
                                                : effectiveStatus === 'present'
                                                    ? 'Present'
                                                    : effectiveStatus === 'absent'
                                                        ? 'Absent'
                                                        : 'Pending'}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

// ─── Monthly Tab ─────────────────────────────────────────────────────────────

const MonthlyTab = ({ monthly, semesterSeries, attendanceStartDate }) => {
    // Selected month (defaults to API month or current month in IST)
    const initialMonth = useMemo(() => {
        if (monthly?.startDate) return dateFromKeyIST(monthly.startDate);
        return getNowInIST();
    }, [monthly]);

    const [monthCursor, setMonthCursor] = useState(initialMonth);
    const monthInitialized = React.useRef(false);

    useEffect(() => {
        if (!monthInitialized.current) {
            setMonthCursor(initialMonth);
            monthInitialized.current = true;
        }
    }, [initialMonth]);

    const { monthLabel, startOfMonth, days, totals, pct, colors } = useMemo(() => {
        const start = new Date(monthCursor);
        start.setDate(1);
        start.setHours(0, 0, 0, 0);
        const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
        end.setHours(23, 59, 59, 999);

        const label = start.toLocaleDateString('en-IN', {
            month: 'long',
            year: 'numeric',
            timeZone: 'Asia/Kolkata'
        });

        const map = new Map((semesterSeries || []).map(e => [e.date, e]));
        const dayCells = [];
        const totalsAcc = { present: 0, absent: 0, holidays: 0, unmarked: 0 };

        const daysInMonth = end.getDate();
        for (let d = 1; d <= daysInMonth; d++) {
            const cur = new Date(start.getFullYear(), start.getMonth(), d);
            const key = dateKeyFromDate(cur);
            const entry = map.get(key);
            const isHoliday = Boolean(entry?.isHoliday) || entry?.status === 'holiday';
            const status = entry?.status || 'unmarked';
            const holiday = entry?.holiday || null;
            const isBeforeStart = isBeforeAttendanceStart(key, attendanceStartDate);

            applyDayToTotals(totalsAcc, { isHoliday, status, isBeforeStart });

            dayCells.push({
                dateKey: key,
                dayNumber: d,
                weekday: cur.getDay(),
                status: isBeforeStart ? 'not_applicable' : (isHoliday ? 'holiday' : status),
                isHoliday: isBeforeStart ? false : isHoliday,
                isBeforeStart,
                holiday
            });
        }

        const percentage = calcPct(totalsAcc.present, totalsAcc.absent);
        const colorSet = pctColors(percentage);

        return {
            monthLabel: label,
            startOfMonth: start,
            days: dayCells,
            totals: totalsAcc,
            pct: percentage,
            colors: colorSet
        };
    }, [monthCursor, semesterSeries, attendanceStartDate]);

    const goToPrevMonth = () => {
        const prev = new Date(monthCursor);
        prev.setMonth(prev.getMonth() - 1);
        setMonthCursor(prev);
    };

    const goToNextMonth = () => {
        const next = new Date(monthCursor);
        next.setMonth(next.getMonth() + 1);
        setMonthCursor(next);
    };

    const weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const calendarCells = useMemo(() => {
        if (!days || days.length === 0) return [];
        const firstDay = new Date(startOfMonth);
        const firstWeekday = (firstDay.getDay() + 6) % 7; // 0=Mon..6=Sun
        const cells = [];
        for (let i = 0; i < firstWeekday; i++) cells.push(null);
        days.forEach(day => cells.push(day));
        return cells;
    }, [days, startOfMonth]);

    const present = totals.present;
    const absent = totals.absent;
    const holidays = totals.holidays;
    const unmarked = totals.unmarked;

    return (
        <div className="space-y-4 sm:space-y-6">
            {/* Hero Card - Spacious, balanced layout */}
            <div className="bg-success rounded-2xl sm:rounded-[2.5rem] py-5 px-4 sm:py-6 sm:px-6 shadow-md border border-success relative overflow-hidden transition-all group shrink-0 text-white">
                <div className="absolute top-0 right-0 w-64 h-64 bg-[var(--surface)]/10 rounded-full -mr-32 -mt-32 blur-2xl group-hover:bg-[var(--surface)]/20 transition-all pointer-events-none"></div>

                <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 relative z-10">
                    <div className="flex items-center gap-4 sm:gap-5 w-full sm:w-auto">
                        <CircularRing pct={pct} inverted={true} />
                        <div className="flex-1 sm:hidden min-w-0 pl-1.5 flex flex-col justify-center py-1">
                            <p className="text-[10px] font-black text-success uppercase tracking-widest">Monthly Index</p>
                            <div className="flex items-center justify-between gap-2 mt-1">
                                <h2 className="text-sm font-black text-white tracking-tight truncate">{monthLabel}</h2>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        onClick={goToPrevMonth}
                                        className="w-7 h-7 rounded-lg bg-[var(--surface)]/15 hover:bg-[var(--surface)]/25 border border-surface text-white flex items-center justify-center transition-all active:scale-90"
                                        aria-label="Previous Month"
                                    >
                                        <ChevronLeft size={14} />
                                    </button>
                                    <button
                                        onClick={goToNextMonth}
                                        className="w-7 h-7 rounded-lg bg-[var(--surface)]/15 hover:bg-[var(--surface)]/25 border border-surface text-white flex items-center justify-center transition-all active:scale-90"
                                        aria-label="Next Month"
                                    >
                                        <ChevronRight size={14} />
                                    </button>
                                </div>
                            </div>
                            <p className="text-[11px] text-success font-semibold mt-1 truncate">
                                {present} Present • {absent} Absent • {holidays} Holiday
                            </p>
                        </div>
                    </div>

                    <div className="flex-1 w-full space-y-3 sm:space-y-3.5 text-center sm:text-left">
                        <div className="hidden sm:flex items-center justify-between gap-4">
                            <div>
                                <p className="text-[10px] font-black text-success uppercase tracking-[0.2em] mb-0.5 opacity-90">Monthly Attendance</p>
                                <h2 className="text-base sm:text-xl font-black text-white heading-font">{monthLabel}</h2>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={goToPrevMonth}
                                    className="w-8 h-8 rounded-xl bg-[var(--surface)]/15 hover:bg-[var(--surface)]/25 border border-surface text-white flex items-center justify-center transition-all active:scale-90"
                                    aria-label="Previous Month"
                                >
                                    <ChevronLeft size={16} />
                                </button>
                                <button
                                    onClick={goToNextMonth}
                                    className="w-8 h-8 rounded-xl bg-[var(--surface)]/15 hover:bg-[var(--surface)]/25 border border-surface text-white flex items-center justify-center transition-all active:scale-90"
                                    aria-label="Next Month"
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>

                        {/* 4 Stats Grid */}
                        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                            <div className="bg-surface border border-border rounded-xl py-1.5 sm:py-2 px-1 text-center shadow-xs">
                                <p className="text-[8px] sm:text-[9px] text-success uppercase font-black tracking-wider truncate">Present</p>
                                <p className="text-sm sm:text-lg font-black text-success tracking-tight mt-0.5">{present}</p>
                            </div>
                            <div className="bg-surface border border-border rounded-xl py-1.5 sm:py-2 px-1 text-center shadow-xs">
                                <p className="text-[8px] sm:text-[9px] text-danger uppercase font-black tracking-wider truncate">Absent</p>
                                <p className="text-sm sm:text-lg font-black text-danger tracking-tight mt-0.5">{absent}</p>
                            </div>
                            <div className="bg-surface border border-border rounded-xl py-1.5 sm:py-2 px-1 text-center shadow-xs">
                                <p className="text-[8px] sm:text-[9px] text-warning uppercase font-black tracking-wider truncate">Holiday</p>
                                <p className="text-sm sm:text-lg font-black text-warning tracking-tight mt-0.5">{holidays}</p>
                            </div>
                            <div className="bg-surface border border-border rounded-xl py-1.5 sm:py-2 px-1 text-center shadow-xs">
                                <p className="text-[8px] sm:text-[9px] text-sub uppercase font-black tracking-wider truncate">Pending</p>
                                <p className="text-sm sm:text-lg font-black text-main tracking-tight mt-0.5">{unmarked}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Calendar Grid Card */}
            <div className="bg-surface border border-border rounded-2xl sm:rounded-[2.5rem] p-4 sm:p-6 shadow-md">
                <div className="flex items-center justify-between mb-2.5 sm:mb-3">
                    <h3 className="text-xs sm:text-sm font-black text-primary uppercase tracking-wider flex items-center gap-2">
                        <div className="p-1.5 bg-[var(--primary-light)] text-primary rounded-lg">
                            <Calendar size={14} className="sm:w-4 sm:h-4" />
                        </div>
                        Monthly Calendar
                    </h3>
                    <div className="flex items-center gap-2.5 text-[8px] sm:text-[10px] font-bold text-muted-text uppercase tracking-wider">
                        <span>Present</span>
                        <span>Absent</span>
                        <span>Holiday</span>
                    </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] sm:text-xs font-black text-muted-text py-1">
                    {weekdayLabels.map(label => (
                        <div key={label} className="uppercase tracking-wider">
                            {label}
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {calendarCells.map((cell, idx) => {
                        if (!cell) return <div key={idx} className="rounded-lg sm:rounded-xl" />;
                        if (cell.isBeforeStart) {
                            return (
                                <div
                                    key={cell.dateKey}
                                    className="rounded-lg sm:rounded-xl border border-border bg-background flex flex-col items-center justify-center p-1 sm:p-1.5 min-h-[34px] sm:min-h-[42px] text-center"
                                >
                                    <span className="text-[10px] sm:text-xs font-bold text-muted-text">{cell.dayNumber}</span>
                                </div>
                            );
                        }
                        const effectiveStatus = cell.isHoliday ? 'holiday' : (cell.status || 'unmarked');
                        const baseClasses = statusBg(effectiveStatus);
                        return (
                            <div
                                key={cell.dateKey}
                                className={`rounded-lg sm:rounded-xl border ${baseClasses} flex flex-col items-center justify-center p-1 sm:p-1.5 min-h-[34px] sm:min-h-[42px] transition-all shadow-xs text-center`}
                            >
                                <span className="text-xs sm:text-sm font-black leading-none text-center">
                                    {cell.dayNumber}
                                </span>
                                {cell.isHoliday && (
                                    <div className="w-full text-[7px] sm:text-[8px] opacity-80 capitalize line-clamp-1 mt-0.5 font-bold text-center">
                                        {getHolidayLabel(cell.holiday) || 'Holiday'}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

// ─── Semester Tab ─────────────────────────────────────────────────────────────

const SemesterTab = ({ semester, semesterSeries }) => {
    const isFallback = semester?.semesterSource === 'fallback' || semester?.isFallback;

    const stats = useMemo(() => {
        if (!semesterSeries) return null;
        let present = 0, absent = 0, holidays = 0, unmarked = 0, workingDays = 0;
        semesterSeries.forEach(entry => {
            if (entry.isHoliday) holidays++;
            else {
                workingDays++;
                if (entry.status === 'present') present++;
                else if (entry.status === 'absent') absent++;
                else unmarked++;
            }
        });
        const pct = calcPct(present, absent);
        return { present, absent, holidays, unmarked, workingDays, pct };
    }, [semesterSeries]);

    // Holidays
    const semesterHolidays = useMemo(() => {
        if (!semesterSeries) return [];
        const seen = new Set();
        const result = [];
        semesterSeries.forEach(entry => {
            if (entry.isHoliday && !seen.has(entry.date) && entry.holiday) {
                const label = getHolidayLabel(entry.holiday);
                if (label && label !== 'Holiday') {
                    seen.add(entry.date);
                    result.push({ date: entry.date, holiday: entry.holiday, label, type: getHolidayType(entry.holiday) });
                }
            }
        });
        return result.sort((a, b) => a.date.localeCompare(b.date));
    }, [semesterSeries]);

    const publicHolidays = semesterHolidays.filter(h => h.type === 'public');
    const customHolidays = semesterHolidays.filter(h => h.type === 'custom');
    const otherHolidays = semesterHolidays.filter(h => h.type === 'other');

    const pct = stats?.pct ?? 0;
    const colors = pctColors(pct);

    if (!semester || !stats) {
        return (
            <div className="text-center py-12 text-muted-text">
                <AlertCircle className="mx-auto h-10 w-10 mb-3" />
                <p className="text-sm">No semester data available.</p>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Hero Card */}
            <div className={`bg-success rounded-[2.5rem] p-6 md:p-8 shadow-2xl border border-success relative overflow-hidden transition-all duration-500 hover:scale-[1.01] hover:-translate-y-1.5 group mb-6`}>
                <div className="absolute top-0 right-0 w-80 h-80 bg-[var(--surface)]/10 rounded-full -mr-40 -mt-40 blur-3xl group-hover:bg-[var(--surface)]/20 transition-all duration-500 pointer-events-none"></div>
                {isFallback && (
                    <div className="relative z-20 flex items-start gap-2 px-4 py-3 mb-6 bg-[var(--surface)]/10 backdrop-blur-md border border-surface rounded-2xl text-[10px] sm:text-xs text-white">
                        <Info size={16} className="mt-0.5 shrink-0" />
                        <span>Semester dates are not set. Configure them in <strong>Settings → Academic Calendar</strong> for accurate attendance.</span>
                    </div>
                )}
                <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8 relative z-10">
                    <CircularRing pct={pct} size={150} inverted={true} />
                    <div className="flex-1 space-y-4 text-center sm:text-left w-full">
                        <div>
                            <p className="text-[10px] font-black text-success uppercase tracking-[0.2em] mb-1 opacity-80 flex items-center justify-center sm:justify-start gap-1.5">
                                <BookOpen size={14} /> Semester Attendance
                            </p>
                            <div className="grid grid-cols-2 gap-1.5 sm:gap-2 mt-3 max-w-full sm:max-w-md mx-auto sm:mx-0">
                                {semester.startDate && (
                                    <span className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-[var(--surface)]/10 border border-surface text-white text-[10px] sm:text-xs font-bold leading-none min-w-0">
                                        <Calendar size={12} className="shrink-0 text-success" />
                                        <span className="truncate">{formatDisplayDate(semester.startDate)}</span>
                                    </span>
                                )}
                                {semester.endDate && (
                                    <span className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-[var(--surface)]/10 border border-surface text-white text-[10px] sm:text-xs font-bold leading-none min-w-0">
                                        <Calendar size={12} className="shrink-0 text-success" />
                                        <span className="truncate">{formatDisplayDate(semester.endDate)}</span>
                                    </span>
                                )}
                                <span className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-[var(--surface)]/10 text-success border border-surface text-[10px] sm:text-xs font-bold leading-none min-w-0">
                                    <Calendar size={12} className="shrink-0 text-success" />
                                    <span className="truncate">{stats.workingDays} Working Days</span>
                                </span>
                                <span className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-[var(--surface)]/10 text-warning border border-surface text-[10px] sm:text-xs font-bold leading-none min-w-0">
                                    <Sun size={12} className="shrink-0 text-warning" />
                                    <span className="truncate">{stats.holidays} Holidays</span>
                                </span>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                            <StatCard label="Present" value={stats.present} colorClass="text-success" />
                            <StatCard label="Absent" value={stats.absent} colorClass="text-danger" />
                            <StatCard label="Holidays" value={stats.holidays} colorClass="text-warning" />
                            <StatCard label="Pending" value={stats.unmarked} colorClass="text-main" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Holidays */}
            {semesterHolidays.length > 0 && (
                <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm hover:shadow-md transition-all duration-300">
                    <h3 className="text-sm font-bold text-primary mb-4 flex items-center gap-2">
                        <Umbrella size={16} className="text-warning" />
                        Holidays This Semester
                        <span className="ml-auto text-xs font-medium px-2.5 py-0.5 rounded-full bg-[var(--warning-light)] text-warning border border-[var(--warning-light)]">
                            {semesterHolidays.length} total
                        </span>
                    </h3>
                    <div className="space-y-4">
                        {customHolidays.length > 0 && (
                            <div>
                                <p className="text-xs font-semibold text-secondary uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-secondary inline-block" />
                                    Institute Holidays ({customHolidays.length})
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    {customHolidays.map(h => (
                                        <div key={h.date} className="flex items-start gap-3 px-3 py-2.5 rounded-xl bg-[var(--primary-light)] border border-[var(--primary-light)]">
                                            <div className="mt-0.5 w-8 h-8 rounded-lg bg-[var(--primary-light)] flex items-center justify-center shrink-0">
                                                <BookOpen size={13} className="text-secondary" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-secondary truncate">{h.label}</p>
                                                <p className="text-xs text-secondary mt-0.5">{formatShortDate(h.date)}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {publicHolidays.length > 0 && (
                            <div>
                                <p className="text-xs font-semibold text-warning uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-warning inline-block" />
                                    Public Holidays ({publicHolidays.length})
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    {publicHolidays.map(h => (
                                        <div key={h.date} className="flex items-start gap-3 px-3 py-2.5 rounded-xl bg-[var(--warning-light)] border border-[var(--warning-light)]">
                                            <div className="mt-0.5 w-8 h-8 rounded-lg bg-[var(--warning-light)] flex items-center justify-center shrink-0">
                                                <Sun size={13} className="text-warning" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-warning truncate">{h.label}</p>
                                                <p className="text-xs text-warning mt-0.5">{formatShortDate(h.date)}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {otherHolidays.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {otherHolidays.map(h => (
                                    <div key={h.date} className="flex items-start gap-3 px-3 py-2.5 rounded-xl bg-[var(--warning-light)] border border-[var(--warning-light)]">
                                        <div className="mt-0.5 w-8 h-8 rounded-lg bg-[var(--warning-light)] flex items-center justify-center shrink-0">
                                            <Umbrella size={13} className="text-warning" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-warning truncate">{h.label}</p>
                                            <p className="text-xs text-warning mt-0.5">{formatShortDate(h.date)}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

// ─── Main Component ──────────────────────────────────────────────────────────

const Attendance = ({ apiPath = '/attendance/student', logParentView = false }) => {
    const [loading, setLoading] = useState(true);
    const [historyData, setHistoryData] = useState(null);
    const [activeTab, setActiveTab] = useState('daily');

    // Mobile-app (SDMS-Mobile-App) states
    const [mobileModeTab, setMobileModeTab] = useState('daywise');
    const [mobileRangeTab, setMobileRangeTab] = useState('semester');
    const [mobileMonthDate, setMobileMonthDate] = useState(() => new Date());
    const [mobileInsightsOpen, setMobileInsightsOpen] = useState(false);
    const [mobileLogFilter, setMobileLogFilter] = useState('all');
    const [mobileSelectedDayModal, setMobileSelectedDayModal] = useState(null);
    const [mobilePeriodModal, setMobilePeriodModal] = useState(null);

    useEffect(() => {
        if (logParentView) {
            api.post('/parent/view-log', { page: 'attendance' }).catch(() => {});
        }
        fetchAttendanceHistory();
    }, []);

    const fetchAttendanceHistory = async (showToast = false) => {
        try {
            setLoading(true);
            const response = await api.get(apiPath, {
                params: { _t: Date.now() }
            });
            if (response.data.success) {
                setHistoryData(response.data.data);
                if (showToast) toast.success('Attendance updated');
            } else {
                toast.error(response.data.message || 'Failed to load attendance records');
            }
        } catch (error) {
            console.error('Error fetching attendance:', error);
            toast.error('Failed to load attendance records');
        } finally {
            setLoading(false);
        }
    };

    const semesterSeries = historyData?.semester?.series ?? [];
    const attendanceStartDate = historyData?.student?.attendanceStartDate || null;

    // Force "Weekly" and "Monthly" to reflect current week/month (IST),
    // derived from semester series so we never regress to rolling windows.
    const derivedWeekly = useMemo(() => {
        const { start, end } = getCurrentWeekRangeIST();
        const startKey = dateKeyFromDate(start);
        const endKey = dateKeyFromDate(end);

        const map = new Map((semesterSeries || []).map(e => [e.date, e]));
        const series = [];
        const totals = { present: 0, absent: 0, holidays: 0, unmarked: 0 };

        for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
            const key = dateKeyFromDate(cursor);
            if (isBeforeAttendanceStart(key, attendanceStartDate)) continue;
            const entry = map.get(key);
            const isHoliday = Boolean(entry?.isHoliday) || entry?.status === 'holiday';
            const status = entry?.status || 'unmarked';
            const holiday = entry?.holiday || null;

            applyDayToTotals(totals, { isHoliday, status, isBeforeStart: false });

            series.push({ date: key, status: isHoliday ? 'holiday' : status, isHoliday, holiday });
        }

        return { startDate: startKey, endDate: endKey, totals, series, holidays: series.filter(s => s.isHoliday) };
    }, [semesterSeries, attendanceStartDate]);

    const derivedMonthly = useMemo(() => {
        const { start, end } = getCurrentMonthRangeIST();
        const startKey = dateKeyFromDate(start);
        const endKey = dateKeyFromDate(end);

        const map = new Map((semesterSeries || []).map(e => [e.date, e]));
        const series = [];
        const totals = { present: 0, absent: 0, holidays: 0, unmarked: 0 };

        for (let cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
            const key = dateKeyFromDate(cursor);
            if (isBeforeAttendanceStart(key, attendanceStartDate)) continue;
            const entry = map.get(key);
            const isHoliday = Boolean(entry?.isHoliday) || entry?.status === 'holiday';
            const status = entry?.status || 'unmarked';
            const holiday = entry?.holiday || null;

            applyDayToTotals(totals, { isHoliday, status, isBeforeStart: false });

            series.push({ date: key, status: isHoliday ? 'holiday' : status, isHoliday, holiday });
        }

        return { startDate: startKey, endDate: endKey, totals, series, holidays: series.filter(s => s.isHoliday) };
    }, [semesterSeries, attendanceStartDate]);

    // Sync initial mobile calendar view with latest record
    useEffect(() => {
        if (!historyData) return;
        const dates = [
            ...(historyData.semester?.series || []),
            ...(historyData.monthly?.series || []),
            ...(historyData.weekly?.series || []),
            ...(historyData.periodWise?.records || []),
            ...(historyData.daily?.records || []),
        ]
            .map((r) => r?.date?.split('T')[0])
            .filter(Boolean)
            .sort();
        if (dates.length > 0) {
            const [y, m] = dates[dates.length - 1].split('-').map(Number);
            if (y && m) setMobileMonthDate(new Date(y, m - 1, 1));
        }
    }, [historyData]);

    const mobileTotals = useMemo(() => {
        if (!historyData) return { percentage: 0, present: 0, absent: 0, pending: 0, workingDays: 0 };
        if (mobileModeTab === 'periodwise') {
            const pw = historyData.periodWise;
            const raw =
                mobileRangeTab === 'weekly'
                    ? pw?.weekly?.totals
                    : mobileRangeTab === 'monthly'
                    ? pw?.monthly?.totals
                    : pw?.semester?.totals;
            const present = Number(raw?.present ?? 0);
            const absent = Number(raw?.absent ?? 0);
            const pending = Number(raw?.pending ?? 0);
            const workingDays = Number(raw?.workingDays ?? present + absent);
            const rawPct = raw?.percentage;
            const pct =
                rawPct !== undefined && rawPct !== null && !isNaN(Number(rawPct))
                    ? Number(rawPct)
                    : workingDays > 0
                    ? (present / workingDays) * 100
                    : 0;
            return { percentage: Number.isFinite(pct) ? pct : 0, present, absent, pending, workingDays };
        }
        let raw = null;
        if (mobileRangeTab === 'weekly') raw = historyData.weekly?.totals || derivedWeekly.totals;
        else if (mobileRangeTab === 'monthly') raw = historyData.monthly?.totals || derivedMonthly.totals;
        else {
            const semT = historyData.semester?.totals;
            if (semT) raw = semT;
            else {
                let p = 0, a = 0, u = 0;
                (semesterSeries || []).forEach((e) => {
                    if (!e.isHoliday) {
                        if (e.status === 'present') p++;
                        else if (e.status === 'absent') a++;
                        else u++;
                    }
                });
                raw = { present: p, absent: a, unmarked: u, workingDays: p + a };
            }
        }
        const present = Number(raw?.present ?? 0);
        const absent = Number(raw?.absent ?? 0);
        const pending = Number(raw?.pending ?? raw?.unmarked ?? 0);
        const workingDays = Number(raw?.workingDays ?? present + absent);
        const rawPct = raw?.percentage ?? raw?.rate;
        const pct =
            rawPct !== undefined && rawPct !== null && !isNaN(Number(rawPct))
                ? Number(rawPct)
                : workingDays > 0
                ? (present / workingDays) * 100
                : 0;
        return { percentage: Number.isFinite(pct) ? pct : 0, present, absent, pending, workingDays };
    }, [historyData, mobileModeTab, mobileRangeTab, derivedWeekly, derivedMonthly, semesterSeries]);

    const mobileDaywiseMap = useMemo(() => {
        const map = new Map();
        const allSeries = [
            ...(historyData?.semester?.series || []),
            ...(historyData?.monthly?.series || []),
            ...(historyData?.weekly?.series || []),
        ];
        for (const item of allSeries) {
            if (!item?.date) continue;
            const dateKey = String(item.date).split('T')[0];
            const stLower = String(item.status || '').toLowerCase();
            const holidayReason = item.holidayReason || item.holiday?.title || item.holiday?.localName || item.holiday?.name;
            if (item.isHoliday || stLower === 'holiday') map.set(dateKey, { status: 'Holiday', reason: holidayReason });
            else if (stLower === 'present') map.set(dateKey, { status: 'Present' });
            else if (stLower === 'absent') map.set(dateKey, { status: 'Absent' });
            else if (stLower === 'pending') map.set(dateKey, { status: 'Pending' });
        }
        return map;
    }, [historyData]);

    const mobilePeriodwiseMap = useMemo(() => {
        const map = new Map();
        const allSeries = [
            ...(historyData?.semester?.series || []),
            ...(historyData?.monthly?.series || []),
            ...(historyData?.weekly?.series || []),
        ];
        for (const item of allSeries) {
            if (!item?.date) continue;
            const dateKey = String(item.date).split('T')[0];
            const stLower = String(item.status || '').toLowerCase();
            if (item.isHoliday || stLower === 'holiday') {
                const reason = item.holidayReason || item.holiday?.title || item.holiday?.localName || item.holiday?.name;
                map.set(dateKey, { status: 'Holiday', reason });
            }
        }
        const periodRecords = historyData?.periodWise?.records || [];
        if (periodRecords.length > 0) {
            for (const rec of periodRecords) {
                if (!rec?.date) continue;
                const dateKey = String(rec.date).split('T')[0];
                const status = rec.absentCount > 0 ? 'Absent' : rec.presentCount >= 7 ? 'Present' : rec.dayStatus === 'holiday' ? 'Holiday' : 'Pending';
                map.set(dateKey, { status, reason: rec.holidayReason || undefined, record: rec });
            }
        } else if (historyData?.daily?.records?.length) {
            for (const rec of historyData.daily.records) {
                if (!rec?.date) continue;
                const sessions = Array.isArray(rec.sessions) ? rec.sessions : [];
                if (sessions.length === 1 && sessions[0]?.subjectCode === 'DAILY') continue;
                const dateKey = String(rec.date).split('T')[0];
                const absentCount = Number(rec.absent || 0);
                const presentCount = Number(rec.present || 0);
                const hours = sessions.map((s, idx) => ({
                    id: s.id || `${dateKey}_${idx}`,
                    periodNumber: idx + 1,
                    slotLabel: s.slotLabel || `H${idx + 1}`,
                    subjectCode: s.subjectCode || '-',
                    subjectName: s.subjectName || 'Class Session',
                    facultyName: s.facultyName || null,
                    startTime: s.startTime || null,
                    endTime: s.endTime || null,
                    status: s.status === 'present' ? 'present' : s.status === 'absent' ? 'absent' : 'pending',
                }));
                while (hours.length < 7) {
                    const nextNum = hours.length + 1;
                    hours.push({
                        id: `placeholder_${dateKey}_${nextNum}`,
                        periodNumber: nextNum,
                        slotLabel: `H${nextNum}`,
                        subjectCode: '—',
                        subjectName: 'Period Not Posted',
                        facultyName: null,
                        startTime: null,
                        endTime: null,
                        status: 'pending',
                    });
                }
                const pendingCount = hours.filter((h) => h.status === 'pending').length;
                const status = absentCount > 0 ? 'Absent' : presentCount >= 7 ? 'Present' : 'Pending';
                map.set(dateKey, {
                    status,
                    record: { date: dateKey, dayStatus: status.toLowerCase(), totalHours: hours.length, presentCount, absentCount, pendingCount, hours },
                });
            }
        }
        return map;
    }, [historyData]);

    const mobileActiveMap = mobileModeTab === 'periodwise' ? mobilePeriodwiseMap : mobileDaywiseMap;

    const mobileFullActivityLog = useMemo(() => {
        const list = [];
        mobileActiveMap.forEach((val, dateKey) => {
            list.push({ date: dateKey, status: val.status, reason: val.reason, record: val.record });
        });
        return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [mobileActiveMap]);

    const mobileFilteredLog = useMemo(() => {
        if (mobileLogFilter === 'all') return mobileFullActivityLog;
        return mobileFullActivityLog.filter((item) => item.status.toLowerCase() === mobileLogFilter);
    }, [mobileFullActivityLog, mobileLogFilter]);

    const mobileCalendarGrid = useMemo(() => {
        const year = mobileMonthDate.getFullYear();
        const month = mobileMonthDate.getMonth();
        const firstDayIndex = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const grid = [];
        for (let i = 0; i < firstDayIndex; i++) grid.push({ day: null });
        for (let d = 1; d <= daysInMonth; d++) {
            const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const isSunday = new Date(year, month, d).getDay() === 0;
            const rec = mobileActiveMap.get(dateKey);
            const status = rec ? rec.status : isSunday ? 'Holiday' : 'Normal';
            grid.push({ day: d, dateKey, status, isSunday });
        }
        return grid;
    }, [mobileMonthDate, mobileActiveMap]);

    const mobileMonthYearTitle = mobileMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const mobileIsEligible = (mobileTotals.percentage || 0) >= 75;

    const handleMobileDayClick = (item) => {
        if (!item.day || !item.dateKey) return;
        if (mobileModeTab === 'periodwise') {
            const entry = mobilePeriodwiseMap.get(item.dateKey);
            setMobilePeriodModal({
                dateKey: item.dateKey,
                record: entry?.record || null,
                isHoliday: Boolean(entry?.status === 'Holiday' || (!entry?.record && item.isSunday)),
                holidayReason: entry?.reason || (item.isSunday ? 'Sunday Holiday' : null),
            });
            return;
        }
        const rec = mobileDaywiseMap.get(item.dateKey);
        if (rec || item.isSunday) {
            setMobileSelectedDayModal({
                dateKey: item.dateKey,
                status: rec?.status || 'Holiday',
                reason: rec?.reason || (item.isSunday ? 'Sunday Holiday' : null),
            });
        }
    };

    if (loading) return <LoadingSkeleton />;

    if (!historyData) {
        return (
            <div className="text-center py-12">
                <AlertCircle className="mx-auto h-12 w-12 text-muted-text mb-4" />
                <h3 className="text-lg font-medium text-primary">No Attendance Records Found</h3>
                <p className="text-muted-text">Could not retrieve attendance data at this time.</p>
            </div>
        );
    }

    return (
        <>
        {/* Mobile View: Exact SDMS-Mobile-App Attendance Replica */}
        <div className="md:hidden -mx-2 sm:-mx-4 bg-[#F8FAFC] min-h-full">
            <div className="flex justify-end bg-white px-4 pt-3 max-w-[720px] mx-auto">
                <Link
                    to="/student/feedback"
                    className="rounded-xl bg-[#1D274F] px-3.5 py-2 text-[11px] font-bold text-white"
                >
                    Faculty Feedback
                </Link>
            </div>
            {/* Primary Mode Tabs: Day-wise | Period-wise */}
            <div className="bg-white px-4 pt-2.5 pb-0.5 max-w-[720px] mx-auto">
                <div className="flex bg-[#F1F5F9] rounded-[14px] p-1 gap-1 border border-[#E2E8F0]">
                    {[
                        { key: 'daywise', label: 'Day-wise' },
                        { key: 'periodwise', label: 'Period-wise' },
                    ].map((m) => (
                        <button
                            key={m.key}
                            type="button"
                            onClick={() => {
                                setMobileModeTab(m.key);
                                setMobileLogFilter('all');
                            }}
                            className={`flex-1 py-2.5 rounded-[10px] text-[13.5px] transition-all ${
                                mobileModeTab === m.key
                                    ? 'bg-white text-[#0047BA] font-bold shadow-2xs'
                                    : 'text-[#64748B] font-semibold'
                            }`}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Range Filter Pills: Semester | This Month | This Week */}
            <div className="flex bg-white px-4 py-2.5 gap-2 border-b border-[#F1F5F9] max-w-[720px] mx-auto">
                {[
                    { key: 'semester', label: 'Semester' },
                    { key: 'monthly', label: 'This Month' },
                    { key: 'weekly', label: 'This Week' },
                ].map((r) => (
                    <button
                        key={r.key}
                        type="button"
                        onClick={() => {
                            setMobileRangeTab(r.key);
                            if (r.key === 'monthly' || r.key === 'weekly') {
                                const now = new Date();
                                setMobileMonthDate(new Date(now.getFullYear(), now.getMonth(), 1));
                            }
                        }}
                        className={`flex-1 py-2.5 rounded-[12px] text-[13px] font-bold transition-all ${
                            mobileRangeTab === r.key
                                ? 'bg-[#0047BA] text-white shadow-[0_2px_4px_rgba(0,71,186,0.2)]'
                                : 'bg-[#EFF6FF] text-[#475569]'
                        }`}
                    >
                        {r.label}
                    </button>
                ))}
            </div>

            <div className="p-[14px] max-w-[720px] mx-auto pb-8">
                {/* 4 Metric Stats Row */}
                <div className="grid grid-cols-4 gap-2 mb-[14px]">
                    <div className="rounded-[16px] py-3 px-1.5 flex flex-col items-center justify-center border border-[#DBEAFE] bg-[#EFF6FF] min-h-[82px] shadow-2xs">
                        <span className="text-[18px] font-bold text-[#0A2540] tracking-[-0.3px]">
                            {(mobileTotals.percentage ?? 0).toFixed(1)}%
                        </span>
                        <div className="flex items-center gap-1 mt-1">
                            <span className="text-[11px] font-bold text-[#0052CC]">
                                {mobileRangeTab === 'semester' ? 'Semester' : mobileRangeTab === 'monthly' ? 'Month' : 'Week'}
                            </span>
                            <BarChart3 size={13} color="#0052CC" />
                        </div>
                    </div>

                    {mobileModeTab === 'periodwise' ? (
                        <>
                            <div className="rounded-[16px] py-3 px-1.5 flex flex-col items-center justify-center border border-[#DCFCE7] bg-[#F0FDF4] min-h-[82px] shadow-2xs">
                                <span className="text-[20px] font-bold text-[#16A34A]">{mobileTotals.present}</span>
                                <span className="text-[11.5px] font-bold text-[#15803D] mt-[3px]">Present</span>
                            </div>
                            <div className="rounded-[16px] py-3 px-1.5 flex flex-col items-center justify-center border border-[#FEE2E2] bg-[#FEF2F2] min-h-[82px] shadow-2xs">
                                <span className="text-[20px] font-bold text-[#DC2626]">{mobileTotals.absent}</span>
                                <span className="text-[11.5px] font-bold text-[#B91C1C] mt-[3px]">Absent</span>
                            </div>
                            <div className="rounded-[16px] py-3 px-1.5 flex flex-col items-center justify-center border border-[#FFEDD5] bg-[#FFF7ED] min-h-[82px] shadow-2xs">
                                <span className="text-[20px] font-bold text-[#EA580C]">{mobileTotals.pending ?? 0}</span>
                                <span className="text-[11.5px] font-bold text-[#C2410C] mt-[3px]">Pending</span>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="rounded-[16px] py-3 px-1.5 flex flex-col items-center justify-center border border-[#E2E8F0] bg-[#F8FAFC] min-h-[82px] shadow-2xs">
                                <span className="text-[20px] font-bold text-[#0F172A]">{mobileTotals.workingDays}</span>
                                <span className="text-[11.5px] font-bold text-[#475569] mt-[3px]">Working</span>
                            </div>
                            <div className="rounded-[16px] py-3 px-1.5 flex flex-col items-center justify-center border border-[#DCFCE7] bg-[#F0FDF4] min-h-[82px] shadow-2xs">
                                <span className="text-[20px] font-bold text-[#16A34A]">{mobileTotals.present}</span>
                                <span className="text-[11.5px] font-bold text-[#15803D] mt-[3px]">Present</span>
                            </div>
                            <div className="rounded-[16px] py-3 px-1.5 flex flex-col items-center justify-center border border-[#FEE2E2] bg-[#FEF2F2] min-h-[82px] shadow-2xs">
                                <span className="text-[20px] font-bold text-[#DC2626]">{mobileTotals.absent}</span>
                                <span className="text-[11.5px] font-bold text-[#B91C1C] mt-[3px]">Absent</span>
                            </div>
                        </>
                    )}
                </div>

                {/* Interactive Monthly Calendar Card */}
                <div className="bg-white rounded-[22px] px-4 py-[18px] mb-[14px] border border-[#E2E8F0] shadow-[0_3px_8px_rgba(15,23,42,0.05)]">
                    <div className="flex items-center justify-between mb-[18px] px-2">
                        <button
                            type="button"
                            onClick={() => setMobileMonthDate((p) => new Date(p.getFullYear(), p.getMonth() - 1, 1))}
                            className="p-1.5 rounded-[12px] bg-[#F8FAFC] active:opacity-70"
                        >
                            <ChevronLeft size={22} color="#0F172A" />
                        </button>
                        <div className="text-center">
                            <h3 className="text-[18px] font-bold text-[#0F172A] tracking-[-0.2px]">{mobileMonthYearTitle}</h3>
                            {mobileModeTab === 'periodwise' && (
                                <p className="text-[11px] font-semibold text-[#64748B] mt-0.5">Tap any date for 7-hr details</p>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => setMobileMonthDate((p) => new Date(p.getFullYear(), p.getMonth() + 1, 1))}
                            className="p-1.5 rounded-[12px] bg-[#F8FAFC] active:opacity-70"
                        >
                            <ChevronRight size={22} color="#0F172A" />
                        </button>
                    </div>

                    <div className="grid grid-cols-7 mb-3 pb-2 border-b border-[#F1F5F9]">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                            <div key={d} className="text-center text-[12.5px] font-bold text-[#64748B]">{d}</div>
                        ))}
                    </div>

                    <div className="grid grid-cols-7">
                        {mobileCalendarGrid.map((item, idx) => {
                            if (!item.day) return <div key={`blank_${idx}`} className="py-[4.5px]" />;
                            const circleClass =
                                item.status === 'Present'
                                    ? 'bg-[#DCFCE7] text-[#15803D]'
                                    : item.status === 'Absent'
                                    ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                    : item.status === 'Pending'
                                    ? 'bg-[#FFEDD5] text-[#C2410C]'
                                    : item.status === 'Holiday'
                                    ? 'bg-[#FEF3C7] text-[#B45309]'
                                    : 'text-[#0F172A]';
                            return (
                                <button
                                    key={`${mobileModeTab}_${item.dateKey}`}
                                    type="button"
                                    onClick={() => handleMobileDayClick(item)}
                                    className="flex items-center justify-center py-[4.5px] cursor-pointer active:opacity-75"
                                >
                                    <span className={`w-9 h-9 rounded-full flex items-center justify-center text-[14px] font-bold ${circleClass}`}>
                                        {item.day}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Attendance Insights Card */}
                <button
                    type="button"
                    onClick={() => setMobileInsightsOpen(true)}
                    className="w-full flex items-center justify-between bg-white rounded-[18px] p-4 border border-[#E2E8F0] shadow-xs mb-[14px] text-left cursor-pointer active:opacity-85"
                >
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-[12px] bg-[#EFF6FF] flex items-center justify-center shrink-0">
                            <ChartColumn size={20} color="#0047BA" />
                        </div>
                        <div>
                            <p className="text-[14px] font-bold text-[#0F172A]">
                                {mobileModeTab === 'periodwise' ? 'Period-wise Insights' : 'Attendance Insights'}
                            </p>
                            <p className="text-[12px] font-semibold text-[#0047BA] mt-0.5">
                                View detailed report &gt;
                            </p>
                        </div>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-[#EFF6FF] flex items-center justify-center shrink-0">
                        <ChevronRight size={17} color="#0047BA" />
                    </div>
                </button>

                {/* Status Legend Row */}
                <div className="flex items-center justify-around bg-white rounded-[16px] py-3 px-2 border border-[#E2E8F0]">
                    {[
                        { label: 'Present', color: '#22C55E' },
                        { label: 'Absent', color: '#EF4444' },
                        { label: 'Pending', color: '#F97316' },
                        { label: 'Holiday', color: '#F59E0B' },
                    ].map((leg) => (
                        <div key={leg.label} className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: leg.color }} />
                            <span className="text-[11.5px] font-semibold text-[#475569]">{leg.label}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Day-wise Tap Detail Modal */}
            {mobileSelectedDayModal && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-5" onClick={() => setMobileSelectedDayModal(null)}>
                    <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-[15px] font-bold text-[#0F172A]">
                                {new Date(mobileSelectedDayModal.dateKey).toLocaleDateString('en-IN', {
                                    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
                                })}
                            </h3>
                            <button type="button" onClick={() => setMobileSelectedDayModal(null)} className="p-1.5 rounded-full bg-[#F1F5F9]">
                                <X size={16} color="#64748B" />
                            </button>
                        </div>
                        <p className="text-[13px] font-semibold text-[#334155]">
                            Status: <span className="font-bold text-[#0047BA]">{mobileSelectedDayModal.status}</span>
                        </p>
                        {mobileSelectedDayModal.reason && (
                            <p className="text-[12.5px] text-[#64748B] mt-1.5">Reason: {mobileSelectedDayModal.reason}</p>
                        )}
                    </div>
                </div>
            )}

            {/* 7-Hour Period Detail Modal */}
            {mobilePeriodModal && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setMobilePeriodModal(null)}>
                    <div className="bg-white rounded-t-3xl sm:rounded-2xl w-full max-w-md max-h-[85vh] flex flex-col p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] mb-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] flex items-center justify-center shrink-0">
                                    <CalendarDays size={19} color="#0047BA" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-[14px] font-bold text-[#0F172A] truncate">
                                        {new Date(mobilePeriodModal.dateKey).toLocaleDateString('en-IN', {
                                            weekday: 'long', day: 'numeric', month: 'short', year: 'numeric',
                                        })}
                                    </h3>
                                    <p className="text-[11px] text-[#64748B]">7-Hour Period-wise Breakdown</p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setMobilePeriodModal(null)} className="p-1.5 rounded-full bg-[#F1F5F9]">
                                <X size={18} color="#64748B" />
                            </button>
                        </div>

                        <div className="overflow-y-auto flex-1 space-y-2.5 pr-1">
                            {mobilePeriodModal.record ? (
                                <>
                                    <div className="grid grid-cols-3 gap-2">
                                        <div className="rounded-xl p-2 text-center bg-[#F0FDF4] border border-[#DCFCE7]">
                                            <div className="text-[16px] font-bold text-[#16A34A]">{mobilePeriodModal.record.presentCount}</div>
                                            <div className="text-[10px] font-bold text-[#15803D]">Present Hrs</div>
                                        </div>
                                        <div className="rounded-xl p-2 text-center bg-[#FEF2F2] border border-[#FEE2E2]">
                                            <div className="text-[16px] font-bold text-[#DC2626]">{mobilePeriodModal.record.absentCount}</div>
                                            <div className="text-[10px] font-bold text-[#B91C1C]">Absent Hrs</div>
                                        </div>
                                        <div className="rounded-xl p-2 text-center bg-[#FFF7ED] border border-[#FFEDD5]">
                                            <div className="text-[16px] font-bold text-[#EA580C]">{mobilePeriodModal.record.pendingCount}</div>
                                            <div className="text-[10px] font-bold text-[#C2410C]">Pending Hrs</div>
                                        </div>
                                    </div>
                                    {mobilePeriodModal.record.hours.map((hr, hIdx) => {
                                        const isP = hr.status === 'present';
                                        const isA = hr.status === 'absent';
                                        return (
                                            <div key={hr.id || hIdx} className="flex items-start gap-3 p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                                                <div className={`px-2 py-1 rounded-lg text-[11px] font-bold ${isP ? 'bg-[#DCFCE7] text-[#15803D]' : isA ? 'bg-[#FEE2E2] text-[#B91C1C]' : 'bg-[#FFEDD5] text-[#C2410C]'}`}>
                                                    H{hr.periodNumber || hIdx + 1}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <p className="text-[12.5px] font-bold text-[#0F172A] truncate">{hr.subjectName || 'Class Session'}</p>
                                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isP ? 'bg-[#DCFCE7] text-[#15803D]' : isA ? 'bg-[#FEE2E2] text-[#B91C1C]' : 'bg-[#FFEDD5] text-[#C2410C]'}`}>
                                                            {isP ? 'Present' : isA ? 'Absent' : 'Pending'}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap gap-2 mt-1 text-[10.5px] text-[#64748B]">
                                                        {hr.subjectCode && hr.subjectCode !== '—' && <span>{hr.subjectCode}</span>}
                                                        {hr.facultyName && <span>• {hr.facultyName}</span>}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </>
                            ) : (
                                <div className="py-8 text-center">
                                    <CalendarDays size={34} color="#94A3B8" className="mx-auto mb-2" />
                                    <p className="text-[14px] font-bold text-[#0F172A]">
                                        {mobilePeriodModal.isHoliday ? mobilePeriodModal.holidayReason || 'Holiday' : 'No Period-wise Classes Found'}
                                    </p>
                                    <p className="text-[12px] text-[#64748B] mt-1">
                                        {mobilePeriodModal.isHoliday
                                            ? 'No regular academic classes were scheduled on this holiday.'
                                            : 'No period-wise schedule or attendance was posted from Academics for this date.'}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Attendance Insights Modal */}
            {mobileInsightsOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setMobileInsightsOpen(false)}>
                    <div className="bg-white rounded-2xl w-full max-w-md max-h-[85vh] flex flex-col p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] mb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] flex items-center justify-center">
                                    <ChartColumn size={19} color="#0047BA" />
                                </div>
                                <div>
                                    <h3 className="text-[15px] font-bold text-[#0F172A]">
                                        {mobileModeTab === 'periodwise' ? 'Period-wise Analysis' : 'Attendance Analysis'}
                                    </h3>
                                    <p className="text-[11px] text-[#64748B]">Academic Eligibility &amp; Logs</p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setMobileInsightsOpen(false)} className="p-1.5 rounded-full bg-[#F1F5F9]">
                                <X size={18} color="#64748B" />
                            </button>
                        </div>

                        <div className="overflow-y-auto flex-1 space-y-3 pr-1">
                            <div className={`rounded-xl p-3 border flex items-start gap-2.5 ${mobileIsEligible ? 'bg-[#F0FDF4] border-[#BBF7D0]' : 'bg-[#FEF2F2] border-[#FECACA]'}`}>
                                {mobileIsEligible ? <CheckCircle2 size={18} color="#15803D" className="shrink-0 mt-0.5" /> : <AlertTriangle size={18} color="#B91C1C" className="shrink-0 mt-0.5" />}
                                <div>
                                    <p className={`text-[13px] font-bold ${mobileIsEligible ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                                        {mobileIsEligible ? 'Examination Eligible (≥ 75%)' : 'Shortage of Attendance (< 75%)'}
                                    </p>
                                    <p className="text-[11.5px] text-[#475569] mt-0.5">
                                        {mobileIsEligible
                                            ? `Your overall attendance of ${(mobileTotals.percentage || 0).toFixed(1)}% satisfies college examination guidelines.`
                                            : `Your attendance is ${(mobileTotals.percentage || 0).toFixed(1)}%. Regular attendance in upcoming sessions is advised.`}
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-4 gap-2">
                                <div className="rounded-xl p-2 text-center bg-[#F8FAFC] border border-[#E2E8F0]">
                                    <p className="text-[10px] font-bold text-[#64748B]">Finalized</p>
                                    <p className="text-[15px] font-bold text-[#0F172A]">{mobileTotals.workingDays}</p>
                                </div>
                                <div className="rounded-xl p-2 text-center bg-[#F8FAFC] border border-[#E2E8F0]">
                                    <p className="text-[10px] font-bold text-[#64748B]">Present</p>
                                    <p className="text-[15px] font-bold text-[#16A34A]">{mobileTotals.present}</p>
                                </div>
                                <div className="rounded-xl p-2 text-center bg-[#F8FAFC] border border-[#E2E8F0]">
                                    <p className="text-[10px] font-bold text-[#64748B]">Absent</p>
                                    <p className="text-[15px] font-bold text-[#DC2626]">{mobileTotals.absent}</p>
                                </div>
                                <div className="rounded-xl p-2 text-center bg-[#F8FAFC] border border-[#E2E8F0]">
                                    <p className="text-[10px] font-bold text-[#64748B]">Pending</p>
                                    <p className="text-[15px] font-bold text-[#EA580C]">{mobileTotals.pending ?? 0}</p>
                                </div>
                            </div>

                            <p className="text-[13px] font-bold text-[#0F172A]">Daily Activity Log ({mobileFilteredLog.length} Days)</p>

                            <div className="flex flex-wrap gap-1.5">
                                {[
                                    { key: 'all', label: `All (${mobileFullActivityLog.length})`, active: 'bg-[#0047BA] text-white' },
                                    { key: 'present', label: 'Present', active: 'bg-[#DCFCE7] text-[#15803D]' },
                                    { key: 'absent', label: 'Absent', active: 'bg-[#FEE2E2] text-[#B91C1C]' },
                                    { key: 'pending', label: 'Pending', active: 'bg-[#FFEDD5] text-[#C2410C]' },
                                    { key: 'holiday', label: 'Holiday', active: 'bg-[#FEF3C7] text-[#B45309]' },
                                ].map((f) => (
                                    <button
                                        key={f.key}
                                        type="button"
                                        onClick={() => setMobileLogFilter(f.key)}
                                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                            mobileLogFilter === f.key ? f.active : 'bg-[#F1F5F9] text-[#475569]'
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>

                            <div className="space-y-1.5">
                                {mobileFilteredLog.length > 0 ? (
                                    mobileFilteredLog.slice(0, 60).map((item, idx) => {
                                        const s = item.status.toLowerCase();
                                        const pillCls =
                                            s === 'present' ? 'bg-[#DCFCE7] text-[#15803D]'
                                            : s === 'absent' ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                            : s === 'pending' ? 'bg-[#FFEDD5] text-[#C2410C]'
                                            : 'bg-[#FEF3C7] text-[#B45309]';
                                        return (
                                            <div key={item.date || idx} className="flex items-center justify-between p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <CalendarDays size={15} color="#64748B" className="shrink-0" />
                                                    <div className="min-w-0">
                                                        <p className="text-[12px] font-bold text-[#0F172A] truncate">
                                                            {new Date(item.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                                                        </p>
                                                        {item.reason && <p className="text-[10.5px] text-[#64748B] truncate">{item.reason}</p>}
                                                    </div>
                                                </div>
                                                <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${pillCls}`}>{item.status}</span>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <p className="text-center text-[12px] text-[#64748B] py-4">No records found for this filter.</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>

        {/* Desktop View (Unchanged) */}
        <div className="hidden md:block space-y-4 sm:space-y-6 animate-fade-in w-full max-w-[1920px] mx-auto px-3 sm:px-4 md:px-6 pb-20 sm:pb-12">

            {/* ── Header ── */}
            <header className="flex items-center justify-between shrink-0">
                <div>
                    <h1 className="text-lg sm:text-xl md:text-2xl font-extrabold !text-primary heading-font">My Attendance</h1>
                    <p className="text-[11px] sm:text-xs md:text-sm text-muted-text mt-0.5"></p>
                </div>
                <div className="flex items-center gap-2">
                    <Link
                        to="/student/feedback"
                        className="rounded-xl bg-[#1D274F] px-3.5 py-2 text-[11px] font-bold text-white"
                    >
                        Faculty Feedback
                    </Link>
                    {/* refresh only shown outside monthly tab; monthly data auto-fetches on navigation */}
                    {activeTab !== 'monthly' && (
                        <button
                            onClick={() => fetchAttendanceHistory(true)}
                            disabled={loading}
                            className="p-2 sm:p-2.5 bg-primary text-white rounded-lg sm:rounded-xl font-semibold hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center justify-center"
                            title="Refresh"
                            aria-label="Refresh"
                        >
                            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                        </button>
                    )}
                </div>
            </header>

            {/* ── Tabs ── */}
            <div className="flex items-center gap-1 sm:gap-1.5 bg-[var(--background)]/80 p-1 sm:p-1.5 rounded-xl sm:rounded-2xl w-full sm:w-fit shrink-0">
                {TABS.map(tab => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex flex-1 sm:flex-none justify-center items-center gap-1 sm:gap-2 px-2 sm:px-5 py-1.5 sm:py-2.5 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-semibold transition-all duration-200 whitespace-nowrap ${isActive
                                ? 'bg-primary text-white shadow-sm'
                                : 'text-sub hover:text-main hover:bg-[var(--surface)]/50'
                                }`}
                        >
                            <Icon size={13} className="sm:w-[15px] sm:h-[15px]" />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* ── Tab Content ── */}
            <div key={activeTab} className="animate-fade-in">
                {activeTab === 'daily' && (
                    <DailyTab daily={historyData.daily} />
                )}
                {activeTab === 'weekly' && (
                    <WeeklyTab
                        weekly={derivedWeekly}
                        semesterSeries={semesterSeries}
                    />
                )}
                {activeTab === 'monthly' && (
                    <MonthlyTab
                        monthly={derivedMonthly}
                        semesterSeries={semesterSeries}
                        attendanceStartDate={attendanceStartDate}
                    />
                )}
                {activeTab === 'semester' && (
                    <SemesterTab
                        semester={historyData.semester}
                        semesterSeries={semesterSeries}
                    />
                )}
            </div>
        </div>
        </>
    );
};

export default Attendance;
