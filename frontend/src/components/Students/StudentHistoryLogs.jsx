import React, { useState, useEffect } from 'react';
import {
    History,
    User,
    Clock,
    AlertCircle,
    RefreshCw,
    CheckCircle2,
    XCircle,
    ArrowRight,
    Shield,
    FileText,
    TrendingUp,
    KeyRound,
    Upload,
    Edit3,
    UserPlus,
    Trash2,
    Star,
    CreditCard,
    LogIn,
    ArrowRightLeft,
    ClipboardEdit,
    Check,
    X,
    CalendarClock,
    Briefcase
} from 'lucide-react';
import api from '../../config/api';
import { formatDate } from '../../utils/dateUtils';

// ─── Skeleton Loader ────────────────────────────────────────────────────────
const SkeletonPulse = ({ className = '' }) => (
    <div className={`animate-pulse bg-gradient-to-r from-[var(--background)] via-[var(--background)] to-[var(--background)] rounded ${className}`} />
);

const LogSkeleton = () => (
    <div className="space-y-4">
        {[...Array(4)].map((_, i) => (
            <div key={i} className="flex gap-4">
                <div className="flex flex-col items-center">
                    <div className="w-9 h-9 rounded-full animate-pulse bg-background flex-shrink-0" />
                    <div className="w-0.5 flex-1 bg-background mt-2" />
                </div>
                <div className="flex-1 pb-4">
                    <div className="bg-surface border rounded-2xl p-4 shadow-sm space-y-3">
                        <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                                <SkeletonPulse className="h-6 w-20 rounded-full" />
                                <SkeletonPulse className="h-4 w-32" />
                            </div>
                            <SkeletonPulse className="h-4 w-28" />
                        </div>
                        <SkeletonPulse className="h-3 w-full" />
                        <SkeletonPulse className="h-3 w-3/4" />
                    </div>
                </div>
            </div>
        ))}
    </div>
);

// ─── Action Config ────────────────────────────────────────────────────────────
const ACTION_CONFIG = {
    CREATE: { label: 'Student Created', icon: UserPlus, dot: 'bg-success', badge: 'bg-[var(--success-light)] text-success border-[var(--success-light)]' },
    UPDATE: { label: 'Profile Updated', icon: Edit3, dot: 'bg-primary', badge: 'bg-[var(--primary-light)] text-primary border-[var(--primary-light)]' },
    UPDATE_PIN_NUMBER: { label: 'PIN Updated', icon: KeyRound, dot: 'bg-warning', badge: 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]' },
    PROMOTE: { label: 'Promoted', icon: TrendingUp, dot: 'bg-secondary', badge: 'bg-[var(--primary-light)] text-secondary border-[var(--primary-light)]' },
    COURSE_COMPLETED: { label: 'Course Completed', icon: Star, dot: 'bg-warning', badge: 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]' },
    DELETE: { label: 'Record Deleted', icon: Trash2, dot: 'bg-danger', badge: 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)]' },
    BULK_UPLOAD: { label: 'Bulk Upload', icon: Upload, dot: 'bg-primary', badge: 'bg-[var(--primary-light)] text-primary border-[var(--primary-light)]' },
    BULK_DELETE: { label: 'Bulk Delete', icon: Trash2, dot: 'bg-danger', badge: 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)]' },
    BULK_UPDATE_PIN_NUMBERS: { label: 'Bulk PIN Update', icon: KeyRound, dot: 'bg-warning', badge: 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]' },
    RESET_PASSWORD: { label: 'Password Reset', icon: KeyRound, dot: 'bg-warning', badge: 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]' },
    VIEW_PASSWORD: { label: 'Password Viewed', icon: KeyRound, dot: 'bg-warning', badge: 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]' },
    STATUS_CHANGE: { label: 'Status Changed', icon: RefreshCw, dot: 'bg-warning', badge: 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]' },
    UPDATE_FEE_STATUS: { label: 'Fee Updated', icon: CreditCard, dot: 'bg-danger', badge: 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)]' },
    UPDATE_REGISTRATION_STATUS: { label: 'Reg. Status Updated', icon: Star, dot: 'bg-warning', badge: 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]' },
    REJOIN: { label: 'Student Rejoined', icon: LogIn, dot: 'bg-success', badge: 'bg-[var(--success-light)] text-success border-[var(--success-light)]' },
    TRANSFER: { label: 'College Transfer', icon: ArrowRightLeft, dot: 'bg-primary', badge: 'bg-[var(--primary-light)] text-primary border-[var(--primary-light)]' },
    INTERNSHIP_ASSIGN: { label: 'Internship Assigned', icon: Briefcase, dot: 'bg-info', badge: 'bg-[var(--primary-light)] text-info border-[var(--primary-light)]' },
    INTERNSHIP_UPDATE: { label: 'Internship Updated', icon: Briefcase, dot: 'bg-info', badge: 'bg-[var(--primary-light)] text-info border-[var(--primary-light)]' },
    INTERNSHIP_REMOVE: { label: 'Internship Removed', icon: Briefcase, dot: 'bg-background', badge: 'bg-background text-sub border-border' },
    PROFILE_CHANGE_REQUEST: { label: 'Profile Change Request', icon: ClipboardEdit, dot: 'bg-info', badge: 'bg-[var(--primary-light)] text-info border-[var(--primary-light)]' },
    DEFAULT: { label: 'Action', icon: FileText, dot: 'bg-background', badge: 'bg-background text-sub border-border' },
};

const getActionConfig = (type) => ACTION_CONFIG[type?.toUpperCase()] || ACTION_CONFIG.DEFAULT;

// ─── Human readable field labels ─────────────────────────────────────────────
const FIELD_LABELS = {
    student_name: 'Student Name', father_name: 'Father Name', student_mobile: 'Mobile Number',
    parent_mobile1: 'Parent Mobile 1', parent_mobile2: 'Parent Mobile 2', student_address: 'Address',
    student_status: 'Status', fee_status: 'Fee Status', certificates_status: 'Certificate Status',
    scholar_status: 'Scholar Status', registration_status: 'Registration Status',
    current_year: 'Current Year', current_semester: 'Current Semester', batch: 'Batch',
    course: 'Course', branch: 'Branch', stud_type: 'Student Type', gender: 'Gender',
    dob: 'Date of Birth', adhar_no: 'Aadhar Number', caste: 'Caste',
    pin_no: 'PIN Number', student_photo: 'Photo', remarks: 'Remarks',
    city_village: 'City/Village', mandal_name: 'Mandal', district: 'District',
};

const friendlyField = (key) => FIELD_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

// ─── Detail Renderer ─────────────────────────────────────────────────────────
const LogDetails = ({ log }) => {
    const raw = log.details;
    if (!raw) return null;

    let d = raw;
    if (typeof d === 'string') {
        try { d = JSON.parse(d); } catch { return <p className="text-sm text-sub mt-2 italic">{d}</p>; }
    }

    if (!d || typeof d !== 'object') return null;

    const type = log.action_type?.toUpperCase();

    // PROMOTE: from → to
    if ((type === 'PROMOTE' || type === 'COURSE_COMPLETED') && (d.from || d.to)) {
        return (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                {d.from && (
                    <span className="inline-flex items-center gap-1 bg-background text-sub px-3 py-1.5 rounded-lg font-medium">
                        Year {d.from.year || d.from.current_year} &bull; Sem {d.from.semester || d.from.current_semester}
                    </span>
                )}
                {d.from && d.to && <ArrowRight className="w-4 h-4 text-muted-text" />}
                {d.to && (
                    <span className="inline-flex items-center gap-1 bg-[var(--primary-light)] text-secondary px-3 py-1.5 rounded-lg font-semibold border border-[var(--primary-light)]">
                        Year {d.to.year || d.to.current_year} &bull; Sem {d.to.semester || d.to.current_semester}
                    </span>
                )}
                {d.student_status && (
                    <span className="ml-1 bg-[var(--success-light)] text-success text-xs px-2.5 py-1 rounded-full border border-[var(--success-light)]">
                        {d.student_status}
                    </span>
                )}
            </div>
        );
    }

    if (type === 'UPDATE_PIN_NUMBER') {
        return (
            <div className="mt-3 flex items-center gap-2 text-sm">
                <KeyRound className="w-3.5 h-3.5 text-warning" />
                <span className="text-sub">PIN number updated{d.pinNumber ? ` to ` : ''}</span>
                {d.pinNumber && <span className="font-mono font-semibold text-main bg-[var(--warning-light)] border border-[var(--warning-light)] px-2 py-0.5 rounded">{d.pinNumber}</span>}
            </div>
        );
    }

    // UPDATE_FEE_STATUS
    if (type === 'UPDATE_FEE_STATUS') {
        const portalInfo = resolvePortalInfo(log);
        const performerLabel = resolvePerformerDisplay(log);
        const prevStatus = d.previous_fee_status;
        const statusBadgeClass = (val) =>
            ['no due', 'no_due', 'permitted', 'completed'].includes(String(val || '').toLowerCase())
                ? 'bg-[var(--success-light)] text-success border border-[var(--success-light)]'
                : 'bg-[var(--danger-light)] text-danger border border-[var(--danger-light)]';

        return (
            <div className="mt-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                    {prevStatus && String(prevStatus).toLowerCase() !== String(d.fee_status || '').toLowerCase() && (
                        <>
                            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider opacity-80 ${statusBadgeClass(prevStatus)}`}>
                                {prevStatus}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-muted-text" />
                        </>
                    )}
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${statusBadgeClass(d.fee_status)}`}>
                        {d.fee_status}
                    </span>
                    {d.permit_ending_date && (
                        <span className="text-xs text-muted-text">
                            Permit until: <span className="font-semibold text-sub">{formatDate(d.permit_ending_date)}</span>
                        </span>
                    )}
                </div>
                {(portalInfo || performerLabel !== 'System') && (
                    <p className="text-xs text-sub">
                        Updated{portalInfo ? <> via <span className="font-semibold text-main">{portalInfo.label}</span></> : null}
                        {performerLabel && performerLabel !== 'System' ? <> by <span className="font-semibold text-main">{performerLabel}</span></> : null}
                    </p>
                )}
                {d.permit_remarks && (
                    <p className="text-xs text-sub bg-background p-2 rounded-lg border border-border italic">
                        "{d.permit_remarks}"
                    </p>
                )}
            </div>
        );
    }

    // UPDATE_REGISTRATION_STATUS
    if (type === 'UPDATE_REGISTRATION_STATUS') {
        return (
            <div className="mt-3">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider ${d.registration_status?.toLowerCase() === 'completed'
                    ? 'bg-[var(--success-light)] text-success border border-[var(--success-light)]'
                    : 'bg-[var(--primary-light)] text-primary border border-[var(--primary-light)]'
                    }`}>
                    {d.registration_status}
                </span>
            </div>
        );
    }

    // REJOIN
    if (type === 'REJOIN') {
        return (
            <div className="mt-3 space-y-2">
                <div className="flex items-center gap-2 text-sm">
                    <span className="px-2 py-0.5 bg-background text-sub rounded text-xs font-medium">{d.fromBatch}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-text" />
                    <span className="px-2 py-0.5 bg-[var(--success-light)] text-success rounded text-xs font-bold border border-[var(--success-light)]">{d.toBatch}</span>
                </div>
                {d.remarks && (
                    <p className="text-xs text-sub bg-background p-2 rounded-lg border border-border italic">
                        "{d.remarks}"
                    </p>
                )}
            </div>
        );
    }

    // INTERNSHIP
    if (type === 'INTERNSHIP_ASSIGN' || type === 'INTERNSHIP_UPDATE' || type === 'INTERNSHIP_REMOVE') {
        const company = d.companyName || d.company_name;
        const start = d.startDate || d.start_date;
        const end = d.endDate || d.end_date;
        const allowedDays = Array.isArray(d.allowedDays) ? d.allowedDays : (Array.isArray(d.allowed_days) ? d.allowed_days : []);

        if (type === 'INTERNSHIP_REMOVE') {
            return (
                <div className="mt-3 space-y-2">
                    {company && (
                        <p className="text-xs text-sub">
                            Removed from <span className="font-semibold text-main">{company}</span>
                        </p>
                    )}
                </div>
            );
        }

        return (
            <div className="mt-3 space-y-2">
                {company && (
                    <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-muted-text uppercase tracking-tighter w-16">Site</span>
                        <span className="px-2 py-1 bg-[var(--primary-light)] text-info rounded-lg border border-[var(--primary-light)] font-semibold">{company}</span>
                    </div>
                )}
                {(start || end) && (
                    <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-muted-text uppercase tracking-tighter w-16">Dates</span>
                        <span className="px-2 py-1 bg-background text-sub rounded-lg border border-border">{start || '—'}</span>
                        <ArrowRight className="w-3 h-3 text-muted-text" />
                        <span className="px-2 py-1 bg-background text-sub rounded-lg border border-border">{end || '—'}</span>
                    </div>
                )}
                {allowedDays.length > 0 && (
                    <div className="flex items-start gap-2 text-xs">
                        <span className="font-bold text-muted-text uppercase tracking-tighter w-16 pt-1">Days</span>
                        <span className="text-sub">{allowedDays.join(', ')}</span>
                    </div>
                )}
                {d.fromAssignmentRecord && (
                    <p className="text-[10px] text-muted-text italic">Recorded from internship assignment record</p>
                )}
            </div>
        );
    }

    // TRANSFER
    if (type === 'TRANSFER') {
        const diffs = [];
        if (d.from?.college !== d.to?.college) diffs.push({ label: 'College', from: d.from?.college, to: d.to?.college });
        if (d.from?.course !== d.to?.course) diffs.push({ label: 'Course', from: d.from?.course, to: d.to?.course });
        if (d.from?.branch !== d.to?.branch) diffs.push({ label: 'Branch', from: d.from?.branch, to: d.to?.branch });
        if (d.from?.batch !== d.to?.batch) diffs.push({ label: 'Batch', from: d.from?.batch, to: d.to?.batch });

        return (
            <div className="mt-3 space-y-2">
                <div className="grid grid-cols-1 gap-2">
                    {diffs.map(diff => (
                        <div key={diff.label} className="flex items-center gap-2 text-xs">
                            <span className="w-16 font-bold text-muted-text uppercase tracking-tighter">{diff.label}</span>
                            <span className="px-2 py-1 bg-background text-muted-text rounded-lg border border-border truncate max-w-[120px]" title={diff.from}>{diff.from || '—'}</span>
                            <ArrowRight className="w-3 h-3 text-muted-text" />
                            <span className="px-2 py-1 bg-[var(--primary-light)] text-primary rounded-lg border border-[var(--primary-light)] font-bold truncate max-w-[120px]" title={diff.to}>{diff.to || '—'}</span>
                        </div>
                    ))}
                </div>
                {(d.from?.year !== d.to?.year || d.from?.semester !== d.to?.semester) && (
                    <div className="flex items-center gap-2 text-[10px] font-bold text-muted-text mt-1">
                        <TrendingUp className="w-3 h-3 text-secondary" />
                        STAGE: {d.from?.year}.{d.from?.semester} → {d.to?.year}.{d.to?.semester}
                    </div>
                )}
            </div>
        );
    }

    // NEW FORMAT: changes with {from, to} per field
    if (d.changes && typeof d.changes === 'object') {
        const entries = Object.entries(d.changes).filter(([k]) => k !== 'student_data' && k !== 'student_photo');
        const photoUpdated = d.photo_updated || d.changes?.student_photo;
        if (entries.length === 0 && !photoUpdated) {
            return <p className="text-xs text-muted-text italic mt-2">No trackable fields changed.</p>;
        }
        return (
            <div className="mt-3 space-y-2">
                {photoUpdated && (
                    <div className="flex items-center gap-2 text-xs text-primary bg-[var(--primary-light)] border border-[var(--primary-light)] px-3 py-1.5 rounded-lg w-fit font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" /> Photo updated
                    </div>
                )}
                {entries.length > 0 && (
                    <div className="rounded-2xl border border-border overflow-hidden text-xs shadow-sm bg-surface">
                        {/* Header */}
                        <div className="flex items-center bg-[var(--background)]/80 border-b border-border px-4 py-2.5 gap-2 font-bold uppercase tracking-widest text-[10px] text-muted-text">
                            <span className="w-[100px] flex-shrink-0">Field Name</span>
                            <span className="flex-1 text-danger">From</span>
                            <span className="w-6 flex-shrink-0" />
                            <span className="flex-1 text-success">To</span>
                        </div>
                        {/* Rows */}
                        <div className="divide-y divide-border">
                            {entries.map(([key, change]) => (
                                <div key={key} className="flex items-center gap-2 px-4 py-3 hover:bg-[var(--background)]/50 transition-colors">
                                    <span className="w-[100px] flex-shrink-0 font-bold text-sub truncate" title={friendlyField(key)}>
                                        {friendlyField(key)}
                                    </span>
                                    <span className="flex-1 min-w-0 text-danger bg-[var(--danger-light)] border border-[var(--danger-light)] px-2.5 py-1.5 rounded-xl truncate" title={String(change?.from ?? '')}>
                                        {String(change?.from ?? '—') || '—'}
                                    </span>
                                    <div className="w-6 flex flex-col items-center flex-shrink-0">
                                        <ArrowRight className="w-3.5 h-3.5 text-muted-text" />
                                    </div>
                                    <span className="flex-1 min-w-0 text-success bg-[var(--success-light)] border border-[var(--success-light)] px-2.5 py-1.5 rounded-xl font-bold truncate" title={String(change?.to ?? '')}>
                                        {String(change?.to ?? '—') || '—'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // LEGACY: flat fields list (older logs that don't have {from, to})
    const metaKeys = new Set(['student_data', 'student_photo', 'message', 'updated_by', 'updated_at', 'admission_number', 'id', 'photo_updated', 'fields_changed', 'total_changed']);
    const legacyFields = Object.keys(d).filter(k => !metaKeys.has(k));
    const photoUpdatedLegacy = d.photo_updated || d.student_photo;

    if (legacyFields.length === 0 && !photoUpdatedLegacy) {
        if (d.message) return <p className="mt-2 text-sm text-sub">{d.message}</p>;
        return null;
    }

    return (
        <div className="mt-3 space-y-2">
            {photoUpdatedLegacy && (
                <div className="flex items-center gap-2 text-xs text-primary bg-[var(--primary-light)] border border-[var(--primary-light)] px-3 py-1.5 rounded-lg w-fit font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" /> Photo updated
                </div>
            )}
            {legacyFields.length > 0 && (
                <div className="rounded-2xl border border-border overflow-hidden text-xs shadow-sm bg-surface">
                    {/* Header */}
                    <div className="flex items-center bg-[var(--background)]/80 border-b border-border px-4 py-2.5 gap-2 font-bold uppercase tracking-widest text-[10px] text-muted-text">
                        <span className="w-[100px] flex-shrink-0">Field Name</span>
                        <span className="flex-1 text-primary">Updated Value</span>
                    </div>
                    {/* Rows */}
                    <div className="divide-y divide-border">
                        {legacyFields.map(key => {
                            const val = typeof d[key] === 'object' && d[key] !== null ? JSON.stringify(d[key]) : String(d[key] ?? '—');
                            return (
                                <div key={key} className="flex items-center gap-2 px-4 py-3 hover:bg-[var(--background)]/50 transition-colors">
                                    <span className="w-[100px] flex-shrink-0 font-bold text-sub truncate" title={friendlyField(key)}>
                                        {friendlyField(key)}
                                    </span>
                                    <span className="flex-1 min-w-0 text-primary bg-[var(--primary-light)] border border-[var(--primary-light)] px-2.5 py-1.5 rounded-xl font-semibold truncate" title={val}>
                                        {val || '—'}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
            {d.message && <p className="mt-2 text-xs text-muted-text italic">{d.message}</p>}
        </div>
    );
};

// ─── Profile Change Request Detail Renderer ──────────────────────────────────
const ProfileChangeDetails = ({ entry }) => {
    const changes = entry.requested_changes || {};
    const entries = Object.entries(changes);
    if (entries.length === 0) return null;

    const statusColors = {
        approved: 'bg-[var(--success-light)] text-success border-[var(--success-light)]',
        rejected: 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)]',
        pending: 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]',
    };
    const StatusIcon = entry.status === 'approved' ? Check : entry.status === 'rejected' ? X : Clock;

    return (
        <div className="mt-3 space-y-3">
            {/* Status row */}
            <div className="flex flex-wrap items-center gap-3">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ring-1 ring-inset ${statusColors[entry.status] || statusColors.pending}`}>
                    <StatusIcon className="w-3 h-3" />
                    {entry.status?.charAt(0).toUpperCase() + entry.status?.slice(1)}
                </span>
                {entry.reviewed_by && (
                    <span className="text-xs text-muted-text">
                        Reviewed by <span className="font-semibold text-sub">{String(entry.reviewed_by).replace(/\s*\([^)]*(?:emp|hrms)[^)]*\)/gi, '').trim() || entry.reviewed_by}</span>
                    </span>
                )}
                {entry.updated_at && entry.status !== 'pending' && (
                    <span className="text-xs text-muted-text flex items-center gap-1">
                        <CalendarClock className="w-3 h-3" />
                        {formatDate(entry.updated_at)}
                    </span>
                )}
            </div>

            {/* Field diff table */}
            <div className="rounded-2xl border border-border overflow-hidden text-xs shadow-sm bg-surface">
                <div className="flex items-center bg-[var(--background)]/80 border-b border-border px-4 py-2.5 gap-2 font-bold uppercase tracking-widest text-[10px] text-muted-text">
                    <span className="w-[110px] flex-shrink-0">Field</span>
                    <span className="flex-1 text-info">Requested Value</span>
                </div>
                <div className="divide-y divide-border">
                    {entries.map(([key, value]) => (
                        <div key={key} className="flex items-center gap-2 px-4 py-3 hover:bg-[var(--background)]/50 transition-colors">
                            <span className="w-[110px] flex-shrink-0 font-bold text-sub truncate" title={friendlyField(key)}>
                                {friendlyField(key)}
                            </span>
                            <span className="flex-1 min-w-0 text-info bg-[var(--primary-light)] border border-[var(--primary-light)] px-2.5 py-1.5 rounded-xl font-semibold truncate" title={String(value ?? '')}>
                                {String(value ?? '—') || '—'}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Admin comments */}
            {entry.comments && (
                <p className="text-xs text-sub bg-background border border-border rounded-xl px-3 py-2 italic">
                    "{entry.comments}"
                </p>
            )}
        </div>
    );
};

// ─── Registration Stages (5 stages) ──────────────────────────────────────────
const RegistrationSnapshot = ({ student }) => {
    if (!student) return null;
    const sd = typeof student.student_data === 'string'
        ? (() => { try { return JSON.parse(student.student_data); } catch { return {}; } })()
        : (student.student_data || {});

    const stages = [
        {
            label: 'Student Mobile Verified', icon: CheckCircle2,
            done: sd.is_student_mobile_verified === true,
            desc: sd.is_student_mobile_verified === true ? 'Verified ✓' : 'Not verified'
        },
        {
            label: 'Parent Mobile Verified', icon: CheckCircle2,
            done: sd.is_parent_mobile_verified === true,
            desc: sd.is_parent_mobile_verified === true ? 'Verified ✓' : 'Not verified'
        },
        {
            label: 'Certificate Status', icon: FileText,
            done: ['verified', 'submitted', 'originals returned'].includes((student.certificates_status || '').toLowerCase()),
            desc: student.certificates_status || 'Pending'
        },
        {
            label: 'Fee Status', icon: Shield,
            done: ['no due', 'no_due', 'permitted'].includes((student.fee_status || '').toLowerCase()),
            desc: student.fee_status || 'Pending'
        },
        {
            label: 'Overall Registration', icon: Star,
            done: (student.registration_status || '').toLowerCase() === 'completed',
            desc: student.registration_status || 'Pending'
        },
    ];

    const completedCount = stages.filter(s => s.done).length;
    const allDone = completedCount === stages.length;

    return (
        <div className="mt-3 rounded-xl border border-border overflow-hidden">
            <div className={`flex items-center justify-between px-3 py-2 ${allDone ? 'bg-[var(--success-light)]' : 'bg-background'}`}>
                <p className="text-xs font-semibold text-sub uppercase tracking-wide">Registration Progress</p>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${allDone ? 'bg-[var(--success-light)] text-success' : 'bg-[var(--warning-light)] text-warning'}`}>
                    {completedCount}/{stages.length} Complete
                </span>
            </div>
            <div className="divide-y divide-border bg-surface">
                {stages.map((stage, i) => {
                    const Ic = stage.icon;
                    return (
                        <div key={stage.label} className="flex items-center gap-3 px-3 py-2.5">
                            <div className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${stage.done ? 'bg-[var(--success-light)]' : 'bg-background'}`}>
                                <Ic className={`w-3.5 h-3.5 ${stage.done ? 'text-success' : 'text-muted-text'}`} strokeWidth={2.5} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-main">{i + 1}. {stage.label}</p>
                                <p className="text-xs text-muted-text truncate capitalize">{stage.desc}</p>
                            </div>
                            <div className={`text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${stage.done ? 'bg-[var(--success-light)] text-success' : 'bg-background text-muted-text'}`}>
                                {stage.done ? 'Done' : 'Pending'}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

// ─── Role Badge ────────────────────────────────────────────────────────────────
const ROLE_LABELS = {
    super_admin: 'Super Admin',
    admin: 'Admin',
    college_principal: 'Principal',
    branch_hod: 'HOD',
    hod: 'HOD',
    college_ao: 'AO',
    ao: 'Admin Officer',
    cashier: 'Cashier',
    office_assistant: 'Office Assistant',
    faculty: 'Faculty',
    manager: 'Manager',
};

const parseDetailsObject = (raw) => {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    if (typeof raw === 'string') {
        try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch {
            return null;
        }
    }
    return null;
};

const resolvePortalInfo = (log) => {
    const details = parseDetailsObject(log?.details);
    const source = log?.portal_source || details?.source || null;
    const rawLabel = log?.portal_label || details?.portal_label || details?.portal || null;

    if (source === 'ems_portal' || String(rawLabel || '').toUpperCase() === 'EMS') {
        return { source: 'ems_portal', label: 'EMS Portal' };
    }
    if (source === 'fee_portal' || String(rawLabel || '').toUpperCase() === 'FEES') {
        return { source: 'fee_portal', label: 'Fee Portal' };
    }
    if (source === 'sdms_portal' || String(rawLabel || '').toUpperCase() === 'SDMS' || log?.admin_id || log?.rbac_user_id) {
        return { source: 'sdms_portal', label: 'SDMS Portal' };
    }
    if (rawLabel || source) {
        return { source: source || 'external', label: rawLabel || source };
    }
    return null;
};

const formatPerformerLabel = (log) => {
    const details = parseDetailsObject(log?.details);
    const name =
        log.performed_by_name ||
        log.admin_full_name ||
        log.rbac_user_name ||
        details?.updated_by_name ||
        details?.updated_by;
    const username =
        log.rbac_username ||
        log.admin_username ||
        details?.updated_by_email;
    if (name && username && name !== username && !String(name).includes(String(username))) {
        return `${name} (@${username})`;
    }
    return name || username || null;
};

const resolvePerformerDisplay = (log) => {
    const label = formatPerformerLabel(log);
    if (label) return label;
    if (log.admin_id || log.rbac_user_id) return 'Unknown user';
    return 'System';
};

const PortalBadge = ({ portal }) => {
    if (!portal?.label) return null;
    const isEms = portal.source === 'ems_portal';
    const isFee = portal.source === 'fee_portal';
    return (
        <span
            className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium border ${
                isEms
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800'
                    : isFee
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-background text-sub border-border'
            }`}
        >
            {portal.label}
        </span>
    );
};

const RoleBadge = ({ role }) => {
    if (!role) return null;
    return (
        <span className="inline-flex items-center gap-1 text-xs bg-[var(--primary-light)] text-primary border border-[var(--primary-light)] px-2 py-0.5 rounded-full font-medium">
            <Shield className="w-3 h-3" />
            {ROLE_LABELS[role] || role}
        </span>
    );
};

// ─── Main Component ────────────────────────────────────────────────────────────
const StudentHistoryLogs = ({ student }) => {
    const [logs, setLogs] = useState([]);
    const [profileChanges, setProfileChanges] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [refreshing, setRefreshing] = useState(false);

    const fetchLogs = async (isRefresh = false) => {
        if (!student?.admission_number) return;
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError(null);
        try {
            const [auditRes, profileRes] = await Promise.allSettled([
                api.get(`/student-history/audit/${encodeURIComponent(student.admission_number)}`, {
                    params: { limit: 500 }
                }),
                api.get(`/profile-changes/by-student/${student.admission_number}`)
            ]);

            if (auditRes.status === 'fulfilled' && auditRes.value.data?.success) {
                const sorted = [...(auditRes.value.data.data || [])].sort(
                    (a, b) => new Date(b.created_at) - new Date(a.created_at)
                );
                setLogs(sorted);
            } else {
                throw new Error('Failed to fetch history');
            }

            if (profileRes.status === 'fulfilled' && profileRes.value.data?.success) {
                setProfileChanges(profileRes.value.data.data || []);
            }
        } catch (err) {
            console.error('Error fetching student history logs:', err);
            setError('Could not load edit history. Please try again.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => { fetchLogs(); }, [student?.admission_number]);

    // ── Loading state ──
    if (loading) {
        return (
            <div className="p-4 sm:p-6 h-full">
                <div className="mb-5 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl animate-pulse bg-[var(--primary-light)]" />
                    <div className="space-y-1.5">
                        <SkeletonPulse className="h-4 w-40" />
                        <SkeletonPulse className="h-3 w-56" />
                    </div>
                </div>
                <LogSkeleton />
            </div>
        );
    }

    // ── Error state ──
    if (error) {
        return (
            <div className="p-6 flex flex-col items-center justify-center gap-3 text-center">
                <div className="w-12 h-12 rounded-2xl bg-[var(--danger-light)] flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-danger" />
                </div>
                <div>
                    <p className="font-semibold text-main">Failed to load history</p>
                    <p className="text-sm text-muted-text mt-0.5">{error}</p>
                </div>
                <button
                    onClick={() => fetchLogs(true)}
                    className="mt-1 inline-flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary-hover transition-colors font-medium"
                >
                    <RefreshCw className="w-4 h-4" /> Try Again
                </button>
            </div>
        );
    }

    // ── Build timeline entries — merge audit logs + profile change requests ──
    const profileChangeEntries = profileChanges.map(pc => ({
        ...pc,
        _type: 'profile_change',
        action_type: 'PROFILE_CHANGE_REQUEST',
        requested_changes: typeof pc.requested_changes === 'string'
            ? (() => { try { return JSON.parse(pc.requested_changes); } catch { return {}; } })()
            : (pc.requested_changes || {}),
    }));

    const allEntries = [...logs, ...profileChangeEntries].sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );

    // Registration date from student.created_at
    const registeredAt = student?.created_at ? formatDate(student.created_at) : null;

    return (
        <div className="flex flex-col h-full">
            {/* Header / Summary Bar */}
            <div className="px-5 py-4 border-b border-border flex items-center justify-between bg-[var(--background)]/30 flex-shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-2xl bg-surface shadow-sm border border-border flex items-center justify-center">
                        <History className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                        <h3 className="font-bold text-main text-xs uppercase tracking-widest">History Log</h3>
                        <p className="text-[10px] text-muted-text font-bold">
                            {logs.length} AUDIT EVENT{logs.length !== 1 ? 'S' : ''} &bull; {profileChanges.length} PROFILE CHANGE REQUEST{profileChanges.length !== 1 ? 'S' : ''}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    {registeredAt && (
                        <div className="hidden sm:flex items-center gap-1.5 bg-surface border border-border rounded-xl px-3 py-2 shadow-sm text-xs text-muted-text">
                            <CalendarClock className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                            <span>Registered <span className="font-semibold text-sub">{registeredAt}</span></span>
                        </div>
                    )}
                    <button
                        onClick={() => fetchLogs(true)}
                        disabled={refreshing}
                        className="p-2.5 bg-surface border border-border rounded-xl hover:border-[var(--primary-light)] hover:text-primary transition-all shadow-sm active:scale-95 disabled:opacity-50"
                    >
                        <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </div>

            {/* Timeline */}
            <div className="overflow-y-auto flex-1 px-5 py-5 space-y-0">
                {allEntries.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
                        <div className="w-14 h-14 rounded-2xl bg-background flex items-center justify-center">
                            <History className="w-7 h-7 text-muted-text" />
                        </div>
                        <p className="text-muted-text text-sm">No edit history found for this student.</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {allEntries.map((log, idx) => {
                            const cfg = getActionConfig(log.action_type);
                            const IconComp = cfg.icon;
                            const isFirst = idx === 0;
                            const isCreate = log.action_type?.toUpperCase() === 'CREATE';
                            const isProfileChange = log._type === 'profile_change';
                            const performerName = isProfileChange
                                ? (log.reviewed_by ? `Reviewed by ${String(log.reviewed_by).replace(/\s*\([^)]*(?:emp|hrms)[^)]*\)/gi, '').trim() || log.reviewed_by}` : 'Awaiting review')
                                : resolvePerformerDisplay(log);
                            const performerRole = isProfileChange
                                ? null
                                : (log.performed_by_role || log.admin_role || parseDetailsObject(log.details)?.updated_by_role);
                            const portalInfo = isProfileChange ? null : resolvePortalInfo(log);

                            return (
                                <div key={log.id} className="flex gap-3 group">
                                    {/* Dot + Line */}
                                    <div className="flex flex-col items-center flex-shrink-0 pt-4">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shadow-md ring-4 ring-white ${cfg.dot} flex-shrink-0 z-10 scale-90`}>
                                            <IconComp className="w-4 h-4 text-white" strokeWidth={3} />
                                        </div>
                                        {idx < allEntries.length - 1 && (
                                            <div className="w-0.5 flex-1 bg-background mt-2 min-h-[40px] rounded-full" />
                                        )}
                                    </div>

                                    {/* Card */}
                                    <div className={`flex-1 mb-2 bg-surface rounded-3xl border border-border shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 overflow-hidden ${isFirst ? 'ring-2 ring-[var(--primary-light)] border-[var(--primary-light)]' : ''}`}>
                                        {isFirst && (
                                            <div className="h-1 bg-gradient-to-r from-primary via-secondary to-primary" />
                                        )}
                                        <div className="p-4">
                                            {/* Top row: badge + time */}
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ring-1 ring-inset ${cfg.badge}`}>
                                                        <IconComp className="w-3.5 h-3.5" strokeWidth={2.5} />
                                                        {cfg.label}
                                                    </span>
                                                    {isFirst && (
                                                        <span className="text-xs bg-primary text-white px-2 py-0.5 rounded-full font-medium">Latest</span>
                                                    )}
                                                </div>
                                                <span className="flex items-center gap-1.5 text-xs text-muted-text font-medium whitespace-nowrap">
                                                    <Clock className="w-3.5 h-3.5" />
                                                    {formatDate(log.created_at)}
                                                </span>
                                            </div>

                                            {/* Performer row */}
                                            <div className="flex flex-wrap items-center gap-2 mt-2.5">
                                                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-[var(--background)] to-[var(--background)] flex items-center justify-center flex-shrink-0">
                                                    <User className="w-3.5 h-3.5 text-sub" />
                                                </div>
                                                <span className="text-sm font-semibold text-main">{performerName}</span>
                                                {performerRole && <RoleBadge role={performerRole} />}
                                                {portalInfo && <PortalBadge portal={portalInfo} />}
                                            </div>

                                            {/* Details */}
                                            {isProfileChange
                                                ? <ProfileChangeDetails entry={log} />
                                                : <LogDetails log={log} />
                                            }

                                            {/* Show registration snapshot on first CREATE */}
                                            {isCreate && (
                                                <RegistrationSnapshot student={student} />
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}

                    </div>
                )}
            </div>
        </div>
    );
};

export default StudentHistoryLogs;
