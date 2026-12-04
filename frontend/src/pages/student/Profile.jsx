import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { getStaticFileUrlDirect } from '../../config/api';
import {
    User, Mail, Phone, MapPin, Calendar, Book, Hash, Lock, Shield,
    Clock, CheckCircle, Building2, GraduationCap, LogOut, Edit3,
    AlertCircle, CreditCard, Printer, X, RotateCw, ExternalLink,
    Users, UserCheck, ShieldAlert, FileText, Award, Compass, Heart, PhoneCall
} from 'lucide-react';
import { SkeletonBox } from '../../components/SkeletonLoader';
import useAuthStore from '../../store/authStore';
import { VerifyProfileDialog } from '../../components/student/VerifyProfileDialog';
import LogoutConfirmModal from '../../components/LogoutConfirmModal';
import DigitalStudentCard from '../../components/DigitalStudentCard';
import DigitalIdCardBack from '../../components/DigitalIdCardBack';
import { printIdCardFrontAndBack } from '../../utils/printDigitalIdCard';
import { toast } from 'react-hot-toast';

const Profile = () => {
    const { user, userType } = useAuthStore();
    const navigate = useNavigate();

    // Enforce strict student role visibility
    const userRole = String(user?.role || userType || '').toLowerCase();
    const isStudent = (userRole === 'student' || userType === 'student') &&
        !['staff', 'faculty', 'admin', 'super_admin', 'superadmin', 'employee', 'principal'].includes(userRole);
    const [studentData, setStudentData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showVerifyProfile, setShowVerifyProfile] = useState(false);
    const [showLogoutModal, setShowLogoutModal] = useState(false);

    // Change Password State
    const [showChangePassModal, setShowChangePassModal] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [changePassLoading, setChangePassLoading] = useState(false);

    // Digital ID Card State
    const [showIdCardModal, setShowIdCardModal] = useState(false);
    const [idCardSide, setIdCardSide] = useState('both');
    const [idCardBackOrientation, setIdCardBackOrientation] = useState(() => {
        try {
            return localStorage.getItem('id_card_back_orientation') || 'straight';
        } catch {
            return 'straight';
        }
    });
    const [colleges, setColleges] = useState([]);

    // Profile Requests State
    const [pendingRequest, setPendingRequest] = useState(null);
    const [latestRequest, setLatestRequest] = useState(null);

    // Mobile-app active tab ('personal' | 'contact' | 'academic')
    const [mobileActiveTab, setMobileActiveTab] = useState('personal');


    const handleChangePassword = async (e) => {
        e.preventDefault();
        if (!newPassword) return;

        setChangePassLoading(true);
        try {
            const response = await api.post('/students/change-password', { newPassword });
            if (response.data.success) {
                toast.success('Password updated successfully');
                setShowChangePassModal(false);
                setNewPassword('');
            } else {
                toast.error(response.data.message || 'Failed to update password');
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to update password');
        } finally {
            setChangePassLoading(false);
        }
    };

    const fetchStudentRequests = useCallback(async () => {
        try {
            const res = await api.get('/profile-changes/my-requests');
            if (res.data?.success && Array.isArray(res.data.data)) {
                const pending = res.data.data.find(r => r.status === 'pending');
                setPendingRequest(pending || null);
                if (res.data.data.length > 0) {
                    setLatestRequest(res.data.data[0]);
                }
            }
        } catch (err) {
            console.error('Failed to fetch profile requests', err);
        }
    }, []);

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const response = await api.get(`/students/${user.admission_number}`);

                if (response.data.success) {
                    setStudentData(response.data.data);
                }
            } catch (error) {
                console.error('Error fetching profile:', error);
                toast.error('Failed to load profile details');
            } finally {
                setLoading(false);
            }
        };

        if (user?.admission_number) {
            fetchProfile();
            fetchStudentRequests();
        }
    }, [user, fetchStudentRequests]);

    useEffect(() => {
        api.get('/colleges')
            .then((res) => {
                if (res.data?.success) setColleges(res.data.data || []);
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setShowIdCardModal(false);
            }
        };
        if (showIdCardModal) {
            window.addEventListener('keydown', handleKeyDown);
            document.body.style.overflow = 'hidden';
        }
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = '';
        };
    }, [showIdCardModal]);

    // Keep these before any early return so hook count is stable every render
    const displayData = studentData || user;
    const getStudentData = useCallback((key, fallback = 'N/A') => {
        if (!displayData || !displayData.student_data) return fallback;
        const dataKeys = Object.keys(displayData.student_data);
        const foundKey = dataKeys.find(k => k.toLowerCase() === key.toLowerCase());
        const val = foundKey ? displayData.student_data[foundKey] : undefined;
        return val !== undefined && val !== null && val !== '' ? val : fallback;
    }, [displayData]);

    const getSd = useCallback((key, fallback = '') => {
        if (!displayData) return fallback;
        if (displayData[key] !== undefined && displayData[key] !== null && String(displayData[key]).trim() !== '') {
            return String(displayData[key]);
        }
        const sd = displayData.student_data || {};
        if (sd[key] !== undefined && sd[key] !== null && String(sd[key]).trim() !== '') {
            return String(sd[key]);
        }
        const foundKey = Object.keys(sd).find(k => k.toLowerCase() === String(key).toLowerCase());
        if (foundKey && sd[foundKey] !== undefined && sd[foundKey] !== null && String(sd[foundKey]).trim() !== '') {
            return String(sd[foundKey]);
        }
        return fallback;
    }, [displayData]);

    const activeCollege = colleges.find(c => {
        const cName = String(c.name || c.college_name || '').trim().toLowerCase();
        const studCol = String(displayData?.college || getStudentData('College') || '').trim().toLowerCase();
        return cName && studCol && (cName === studCol || studCol.includes(cName) || cName.includes(studCol));
    }) || displayData?.college || getStudentData('College');

    const principalSignatureUrl = activeCollege?.principal_signature || activeCollege?.signature_url || null;

    const handlePrintIdCard = () => {
        try {
            printIdCardFrontAndBack('.id-card-print-front', '.id-card-print-back', {
                backOrientation: idCardBackOrientation,
            });
        } catch (e) {
            console.error('Print error:', e);
            window.print();
        }
    };

    const handleToggleIdCardOrientation = () => {
        const next = idCardBackOrientation === 'straight' ? 'rotate180' : 'straight';
        setIdCardBackOrientation(next);
        try {
            localStorage.setItem('id_card_back_orientation', next);
        } catch {}
    };



    const formatDate = (rawDate) => {
        if (!rawDate || rawDate === 'N/A' || rawDate === '—') return 'N/A';
        try {
            const str = rawDate.toString().trim();
            if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
                const parts = str.split('T')[0].split('-');
                if (parts.length === 3) {
                    const [y, m, d] = parts;
                    return `${d}/${m}/${y}`;
                }
            }
            const parsed = new Date(str);
            if (!isNaN(parsed.getTime())) {
                const day = String(parsed.getDate()).padStart(2, '0');
                const month = String(parsed.getMonth() + 1).padStart(2, '0');
                const year = parsed.getFullYear();
                return `${day}/${month}/${year}`;
            }
        } catch (e) {}
        return rawDate;
    };

    if (loading) {
        return (
            <div className="space-y-4 lg:space-y-6 flex flex-col p-1 w-full max-w-full overflow-x-hidden animate-pulse">
                {/* Header Skeleton */}
                <div className="relative mb-6 shrink-0">
                    <SkeletonBox height="h-28 lg:h-32" className="rounded-2xl" />
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-14 lg:-mt-16 relative z-10">
                        <div className="bg-surface rounded-2xl shadow-lg border border-border p-4 lg:p-5 flex flex-col md:flex-row items-center md:items-end gap-5">
                            <SkeletonBox height="h-28 w-28 lg:h-32 lg:w-32" className="rounded-full border-[5px] border-surface shrink-0" />
                            <div className="flex-1 text-center md:text-left pb-1 space-y-2">
                                <SkeletonBox height="h-8" width="w-48" className="mx-auto md:mx-0" />
                                <SkeletonBox height="h-4" width="w-32" className="mx-auto md:mx-0" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Grid Skeleton */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 pb-2">
                    {Array.from({ length: 2 }).map((_, i) => (
                        <div key={i} className="bg-surface rounded-xl shadow border border-border p-4 h-64 flex flex-col gap-4">
                            <div className="flex items-center gap-3 border-b border-border pb-2">
                                <SkeletonBox height="h-8" width="w-8" className="rounded-lg" />
                                <SkeletonBox height="h-4" width="w-32" />
                            </div>
                            <div className="space-y-3 flex-1">
                                {Array.from({ length: 4 }).map((_, j) => (
                                    <div key={j} className="space-y-1">
                                        <SkeletonBox height="h-3" width="w-24" />
                                        <SkeletonBox height="h-4" width="w-32" />
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    // Helpers used only after loading (no hooks below)
    const getCertificateStatus = () => {
        const status = displayData.certificates_status || getStudentData('Certificates Status') || 'Pending';
        return status;
    };

    const profileActionBtn =
        'inline-flex items-center justify-center gap-1 sm:gap-2 flex-1 min-w-0 px-2 sm:px-4 py-2.5 sm:py-3.5 rounded-xl sm:rounded-2xl text-[10px] sm:text-xs font-black uppercase tracking-tight sm:tracking-wider shadow-md sm:shadow-lg transition-all hover:-translate-y-0.5 active:scale-95 text-center min-h-[44px] cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

    const mobileCourseBranch = (() => {
        const c = displayData?.course || getStudentData('Program', '') || getStudentData('Course', '');
        const b = displayData?.branch || getStudentData('Branch', '') || getStudentData('Branch Name', '');
        if (c && b && c !== b) return `${c} - ${b}`;
        return c || b || '—';
    })();

    const MobileDetailRow = ({ icon: RowIcon, label, value, isLast }) => (
        <div className={`flex items-center gap-3 px-4 py-3 ${!isLast ? 'border-b border-[#F1F5F9]' : ''}`}>
            <div className="w-[34px] h-[34px] rounded-[10px] bg-[#EFF6FF] flex items-center justify-center shrink-0">
                <RowIcon size={16} color="#0047BA" />
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-[11px] font-semibold text-[#64748B]">{label}</p>
                <p className="text-[13.5px] font-bold text-[#0F172A] mt-0.5 break-words">{value || '—'}</p>
            </div>
        </div>
    );

    return (
        <>
        {/* Mobile View: Exact SDMS-Mobile-App Profile Replica */}
        <div className="md:hidden -mx-2 sm:-mx-4 bg-[#F8FAFC] min-h-full px-4 pt-3.5 pb-6 max-w-[720px] mx-auto">
            {/* 1. HERO BANNER CARD (Vibrant Royal Blue Gradient with Building Watermark) */}
            <div
                className="relative rounded-[20px] p-4 pb-8 overflow-hidden shadow-[0_6px_14px_rgba(0,71,186,0.22)]"
                style={{
                    background: 'linear-gradient(135deg, #0047BA 0%, #0052CC 50%, #0284C7 100%)',
                }}
            >
                <Building2
                    size={135}
                    color="rgba(255, 255, 255, 0.13)"
                    className="absolute -right-4 -top-2 pointer-events-none"
                />

                <div className="relative z-10 flex items-center gap-3.5">
                    <div className="w-[74px] h-[74px] rounded-full p-[3px] bg-white/30 shrink-0">
                        <div className="w-full h-full rounded-full bg-white overflow-hidden flex items-center justify-center">
                            {displayData.student_photo ? (
                                <img
                                    src={displayData.student_photo}
                                    alt={displayData.student_name || 'Student'}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <User size={40} color="#0052CC" />
                            )}
                        </div>
                    </div>

                    <div className="flex-1 min-w-0">
                        <h1 className="text-[18px] font-bold text-white leading-tight tracking-[-0.2px] line-clamp-2">
                            {displayData.student_name || user?.name || 'Student'}
                        </h1>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                            <span className="px-2 py-0.5 rounded-[10px] bg-white/20 text-white text-[10.5px] font-bold">
                                Adm: {displayData.admission_number || user?.admission_number || '—'}
                            </span>
                            <span className="px-2 py-0.5 rounded-[10px] bg-white/20 text-white text-[10.5px] font-bold">
                                Pin: {displayData.pin_no || displayData.pin_number || displayData.pin || getStudentData('PIN', '') || getStudentData('Pin Number', '') || 'Not Assigned'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Overlapping Academic Floating Subcard */}
            <div className="bg-white rounded-[16px] px-4 py-1 mx-2 -mt-5 mb-3.5 border border-[#E2E8F0] shadow-[0_3px_10px_rgba(15,23,42,0.06)] relative z-10">
                <div className="flex items-center gap-2.5 py-2.5 border-b border-[#F1F5F9]">
                    <Building2 size={17} color="#0052CC" className="shrink-0" />
                    <span className="text-[12.5px] font-bold text-[#1E293B] truncate">
                        {displayData.college || getStudentData('College')}
                    </span>
                </div>
                <div className="flex items-center gap-2.5 py-2.5 border-b border-[#F1F5F9]">
                    <GraduationCap size={17} color="#1E293B" className="shrink-0" />
                    <span className="text-[12.5px] font-bold text-[#1E293B] truncate">
                        {mobileCourseBranch}
                    </span>
                </div>
                <div className="flex items-center gap-2.5 py-2.5">
                    <Calendar size={17} color="#EA580C" className="shrink-0" />
                    <span className="text-[12.5px] font-bold text-[#1E293B] truncate">
                        Year {displayData.current_year || getStudentData('Year')} / Sem {displayData.current_semester || getStudentData('Semister')}
                    </span>
                </div>
            </div>

            {/* 2. ACTION BUTTONS ROW */}
            <div className="grid grid-cols-3 gap-2 mb-3.5">
                <button
                    type="button"
                    onClick={() => setShowVerifyProfile(true)}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-[12px] text-white text-[12px] font-bold shadow-xs active:opacity-85 ${
                        pendingRequest ? 'bg-[#D97706]' : 'bg-[#0047BA]'
                    }`}
                >
                    {pendingRequest ? <Clock size={14} color="#FFFFFF" /> : <Edit3 size={14} color="#FFFFFF" />}
                    <span className="truncate">{pendingRequest ? 'Pending' : 'Edit Profile'}</span>
                </button>
                <button
                    type="button"
                    onClick={() => setShowChangePassModal(true)}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-[12px] bg-[#1E293B] text-white text-[12px] font-bold shadow-xs active:opacity-85"
                >
                    <Lock size={14} color="#FFFFFF" />
                    <span className="truncate">Password</span>
                </button>
                {isStudent && (
                    <button
                        type="button"
                        onClick={() => setShowIdCardModal(true)}
                        className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-[12px] bg-[#EA580C] text-white text-[12px] font-bold shadow-xs active:opacity-85"
                    >
                        <CreditCard size={14} color="#FFFFFF" />
                        <span className="truncate">ID Card</span>
                    </button>
                )}
            </div>

            {/* Pending Request Banner */}
            {pendingRequest && (
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-[14px] p-3.5 mb-3.5">
                    <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-[#D97706] flex items-center justify-center shrink-0">
                            <Clock size={15} color="#FFFFFF" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-[12.5px] font-bold text-[#92400E]">Profile Change Request Under Review</p>
                            <p className="text-[11px] text-[#B45309] mt-0.5">
                                Your requested changes are awaiting approval from the College Principal and Super Admin.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowVerifyProfile(true)}
                        className="mt-2.5 w-full py-2 rounded-lg bg-[#D97706] text-white text-[11.5px] font-bold flex items-center justify-center gap-1.5"
                    >
                        <Clock size={13} color="#FFFFFF" />
                        <span>View Request</span>
                    </button>
                </div>
            )}

            {/* 3. SEGMENTED TABS PILL BAR: Personal | Contact | Academic */}
            <div className="flex bg-[#F1F5F9] rounded-[12px] p-1 gap-1 mb-3.5 border border-[#E2E8F0]">
                {[
                    { key: 'personal', label: 'Personal' },
                    { key: 'contact', label: 'Contact' },
                    { key: 'academic', label: 'Academic' },
                ].map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setMobileActiveTab(t.key)}
                        className={`flex-1 py-2 rounded-[9px] text-[12.5px] font-bold transition-all ${
                            mobileActiveTab === t.key ? 'bg-[#0047BA] text-white shadow-2xs' : 'text-[#64748B]'
                        }`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {/* 4. DETAILS CARD WITH ICON ROWS */}
            <div className="bg-white rounded-[18px] border border-[#E2E8F0] overflow-hidden shadow-2xs mb-4">
                <div className="flex items-center gap-2.5 px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                    <div className="w-7 h-7 rounded-[8px] bg-[#0047BA] flex items-center justify-center">
                        {mobileActiveTab === 'personal' && <User size={15} color="#FFFFFF" />}
                        {mobileActiveTab === 'contact' && <Phone size={15} color="#FFFFFF" />}
                        {mobileActiveTab === 'academic' && <GraduationCap size={15} color="#FFFFFF" />}
                    </div>
                    <h2 className="text-[13.5px] font-bold text-[#0F172A]">
                        {mobileActiveTab === 'personal' ? 'Personal Details' : mobileActiveTab === 'contact' ? 'Contact Details' : 'Academic Details'}
                    </h2>
                </div>

                {mobileActiveTab === 'personal' && (
                    <div>
                        <MobileDetailRow icon={User} label="Father Name" value={displayData.father_name || getStudentData('Father Name')} />
                        <MobileDetailRow icon={UserCheck} label="Gender" value={displayData.gender || getStudentData('Gender')} />
                        <MobileDetailRow icon={Calendar} label="Date of Birth" value={formatDate(displayData.dob || getStudentData('DOB'))} />
                        <MobileDetailRow icon={Users} label="Caste / Subcaste" value={displayData.caste || getStudentData('Caste')} />
                        <MobileDetailRow icon={CreditCard} label="Aadhar Number" value={displayData.adhar_no || getStudentData('Adhar No')} isLast={!(displayData.mother_name || displayData.blood_group)} />
                        {(displayData.mother_name || getStudentData('Mother Name', '') !== '') && (
                            <MobileDetailRow icon={Heart} label="Mother Name" value={displayData.mother_name || getStudentData('Mother Name')} isLast={!displayData.blood_group} />
                        )}
                        {(displayData.blood_group || getStudentData('Blood Group', '') !== '') && (
                            <MobileDetailRow icon={ShieldAlert} label="Blood Group" value={displayData.blood_group || getStudentData('Blood Group')} isLast />
                        )}
                    </div>
                )}

                {mobileActiveTab === 'contact' && (
                    <div>
                        <MobileDetailRow icon={Phone} label="Student Mobile" value={displayData.student_mobile || getStudentData('Student Mobile number')} />
                        <MobileDetailRow icon={Mail} label="Student Email" value={displayData.student_email || displayData.email || getStudentData('Student Email')} />
                        <MobileDetailRow icon={PhoneCall} label="Parent Mobile 1" value={displayData.parent_mobile1 || getStudentData('Parent Mobile Number 1')} />
                        <MobileDetailRow icon={PhoneCall} label="Parent Mobile 2" value={displayData.parent_mobile2 || getStudentData('Parent Mobile Number 2')} />
                        <MobileDetailRow icon={MapPin} label="Full Address" value={displayData.student_address || getStudentData('Student Address')} />
                        <MobileDetailRow icon={Building2} label="City / Village" value={displayData.city_village || getStudentData('City')} />
                        <MobileDetailRow icon={Compass} label="Mandal" value={displayData.mandal_name || getStudentData('Mandal')} />
                        <MobileDetailRow icon={MapPin} label="District" value={displayData.district || getStudentData('District')} isLast />
                    </div>
                )}

                {mobileActiveTab === 'academic' && (
                    <div>
                        <MobileDetailRow icon={FileText} label="Admission Number" value={displayData.admission_number || user?.admission_number} />
                        <MobileDetailRow icon={CreditCard} label="PIN / Roll No" value={displayData.pin_no || displayData.pin_number || displayData.pin || getStudentData('PIN')} />
                        <MobileDetailRow icon={Building2} label="College" value={displayData.college || getStudentData('College')} />
                        <MobileDetailRow icon={GraduationCap} label="Course" value={displayData.course || getStudentData('Course')} />
                        <MobileDetailRow icon={Book} label="Branch" value={displayData.branch || getStudentData('Branch')} />
                        <MobileDetailRow icon={Calendar} label="Year & Semester" value={`Year ${displayData.current_year || getStudentData('Year')} / Sem ${displayData.current_semester || getStudentData('Semister')}`} />
                        <MobileDetailRow icon={Clock} label="Section / Batch" value={displayData.section || getStudentData('Section') || displayData.batch || getStudentData('Batch')} />
                        <MobileDetailRow icon={Award} label="Regulation" value={displayData.regulation || getStudentData('Regulation')} isLast />
                    </div>
                )}
            </div>

            {/* Bottom Logout Button */}
            <button
                type="button"
                onClick={() => setShowLogoutModal(true)}
                className="w-full py-3.5 rounded-[14px] bg-[#DC2626] text-white font-bold text-[13.5px] uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm active:opacity-85"
            >
                <LogOut size={18} color="#FFFFFF" />
                <span>LOGOUT</span>
            </button>
        </div>

        {/* Desktop View (Unchanged) */}
        <div className="hidden md:flex space-y-4 sm:space-y-6 lg:space-y-8 flex-col p-1 sm:p-2 w-full max-w-full overflow-x-hidden scroll-smooth bg-[var(--background)]/80">
            {/* Header */}
            <div className="relative mb-1 shrink-0">
                <div className="h-28 sm:h-36 lg:h-44 rounded-2xl sm:rounded-[2.5rem] bg-gradient-to-r from-[var(--primary)] via-[var(--primary)] to-[var(--primary)] shadow-xl overflow-hidden relative">
                    <div className="absolute inset-0 bg-[var(--surface)]/5" />
                    <div className="absolute -top-16 -right-16 w-64 h-64 bg-[var(--surface)]/10 rounded-full blur-2xl" />
                    <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-[var(--surface)]/10 rounded-full blur-2xl" />
                </div>

                <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-10 -mt-16 sm:-mt-20 lg:-mt-24 relative z-10">
                    <div className="bg-surface rounded-2xl sm:rounded-[2.5rem] shadow-2xl shadow-border/40 border border-border p-4 sm:p-6 lg:p-8 flex flex-col gap-4 sm:gap-6 animate-in fade-in slide-in-from-bottom-8 duration-700">
                        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 sm:gap-6 lg:gap-8 min-w-0">
                            {/* Profile Image (Circle) */}
                            <div className="relative group shrink-0 -mt-10 sm:-mt-14 lg:-mt-16">
                                <div className="h-24 w-24 sm:h-32 sm:w-32 lg:h-36 lg:w-36 rounded-full border-4 border-surface bg-surface shadow-xl overflow-hidden flex items-center justify-center">
                                    {displayData.student_photo ? (
                                        <img
                                            src={displayData.student_photo}
                                            alt={displayData.student_name}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <User size={48} className="text-muted-text sm:w-16 sm:h-16" />
                                    )}
                                </div>
                            </div>

                            {/* Name & Details */}
                            <div className="flex-1 min-w-0 text-center sm:text-left pb-0 sm:pb-1 w-full">
                                <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-main leading-tight tracking-tight mb-1 break-words">
                                    {displayData.student_name || user.name}
                                </h1>
                                <div className="flex flex-row items-center justify-center sm:justify-start gap-2 sm:gap-3 text-[11px] sm:text-xs font-black tracking-wide my-1.5 flex-wrap">
                                    <span className="bg-[var(--primary-light)] text-primary px-2.5 sm:px-3 py-1 rounded-xl border border-[var(--primary-light)] shadow-xs shrink-0">
                                        Adm: {displayData.admission_number || user?.admission_number || '20230353'}
                                    </span>
                                    <span className="bg-[var(--primary-light)] text-primary px-2.5 sm:px-3 py-1 rounded-xl border border-[var(--primary-light)] shadow-xs shrink-0">
                                        Pin: {displayData.pin_no || displayData.pin_number || displayData.pin || getStudentData('PIN') || getStudentData('Pin Number') || getStudentData('Pin No') || 'Not Assigned'}
                                    </span>
                                </div>

                                {/* College, Branch & Year side-by-side with Lucide Icons */}
                                <div className="mt-2.5 sm:mt-3 flex flex-row flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-4 text-[11px] sm:text-xs text-sub font-bold bg-background p-2.5 sm:p-3 rounded-xl border border-border w-full">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <Building2 size={14} className="text-primary shrink-0" />
                                        <span className="truncate">{displayData.college || getStudentData('College') || '—'}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <GraduationCap size={14} className="text-success shrink-0" />
                                        <span className="truncate">
                                            {(() => {
                                                const c = displayData.course || getStudentData('Program') || getStudentData('Course');
                                                const b = displayData.branch || getStudentData('Branch') || getStudentData('Branch Name');
                                                if (c && b && c !== b) return `${c} - ${b}`;
                                                return c || b || '—';
                                            })()}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <Calendar size={14} className="text-warning shrink-0" />
                                        <span>Year {displayData.current_year || getStudentData('Year') || '—'} / Sem {displayData.current_semester || getStudentData('Semister') || '—'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Actions — horizontal row with accessible touch targets & labels */}
                        <div className="flex flex-row items-center gap-1.5 sm:gap-3 w-full min-w-0 border-t border-border pt-3.5 sm:pt-5">
                            <button
                                type="button"
                                onClick={() => setShowVerifyProfile(true)}
                                aria-label={pendingRequest ? 'View Pending Profile Change Request' : 'Edit Profile'}
                                aria-haspopup="dialog"
                                className={`${profileActionBtn} ${pendingRequest ? 'bg-warning hover:bg-warning shadow-warning/80' : 'bg-primary hover:bg-primary-hover shadow-primary/80'} text-white`}
                            >
                                <Edit3 size={13} className="shrink-0 sm:w-4 sm:h-4" aria-hidden="true" />
                                <span className="truncate">{pendingRequest ? 'Pending Request' : 'Edit Profile'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowChangePassModal(true)}
                                aria-label="Change Password"
                                aria-haspopup="dialog"
                                aria-expanded={showChangePassModal}
                                className={`${profileActionBtn} bg-sidebar hover:bg-sidebar text-white shadow-border/80`}
                            >
                                <Lock size={13} className="shrink-0 sm:w-4 sm:h-4" aria-hidden="true" />
                                <span className="truncate">Change Password</span>
                            </button>
                            {isStudent && (
                                <button
                                    type="button"
                                    onClick={() => setShowIdCardModal(true)}
                                    aria-label="View ID Card"
                                    aria-haspopup="dialog"
                                    aria-expanded={showIdCardModal}
                                    className={`${profileActionBtn} bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30`}
                                >
                                    <CreditCard size={13} className="shrink-0 sm:w-4 sm:h-4" aria-hidden="true" />
                                    <span className="truncate">ID Card</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Pending Request Status Banner */}
            {pendingRequest && (
                <div className="bg-[var(--warning-light)] border border-[var(--warning-light)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 shadow-sm">
                    <div className="flex items-start gap-3 min-w-0">
                        <div className="p-2.5 bg-warning text-white rounded-xl shadow-xs shrink-0 mt-0.5 sm:mt-0">
                            <Clock size={18} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-xs sm:text-sm font-black text-warning">Profile Change Request Under Review</h4>
                                <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-[var(--warning-light)] text-warning rounded-full">
                                    Pending Approval
                                </span>
                            </div>
                            <p className="text-[11px] sm:text-xs text-warning font-medium mt-1">
                                Your requested changes are awaiting approval from the College Principal and Super Admin.
                            </p>
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {(() => {
                                    let ch = pendingRequest.requested_changes;
                                    if (typeof ch === 'string') {
                                        try { ch = JSON.parse(ch); } catch { ch = {}; }
                                    }
                                    return Object.entries(ch || {}).map(([k, v]) => (
                                        <span key={k} className="text-[10px] sm:text-[11px] font-bold bg-surface text-warning px-2 py-0.5 rounded-lg border border-[var(--warning-light)] shadow-2xs">
                                            {String(k).replace(/_/g, ' ')}: <strong className="text-primary">{String(v || '—')}</strong>
                                        </span>
                                    ));
                                })()}
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={() => setShowVerifyProfile(true)}
                        className="px-3.5 py-2 bg-warning hover:bg-warning active:scale-95 text-white font-bold text-xs rounded-xl shadow-xs transition-all shrink-0 self-end sm:self-center flex items-center gap-1.5"
                    >
                        <Clock size={14} /> View Request
                    </button>
                </div>
            )}

            {/* Rejection Notification Banner */}
            {!pendingRequest && latestRequest && latestRequest.status === 'rejected' && (
                <div className="bg-[var(--danger-light)] border border-[var(--danger-light)] rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-start gap-3">
                        <div className="p-2 bg-danger text-white rounded-xl shadow-xs shrink-0 mt-0.5">
                            <AlertCircle size={18} />
                        </div>
                        <div>
                            <h4 className="text-xs sm:text-sm font-black text-danger">Previous Profile Update Request Not Approved</h4>
                            <p className="text-[11px] sm:text-xs text-danger font-medium mt-0.5">
                                {latestRequest.comments ? `Remarks: "${latestRequest.comments}"` : 'Your previous change request was not approved.'} You can review and submit an updated request.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={() => setShowVerifyProfile(true)}
                        className="px-3.5 py-1.5 bg-danger hover:bg-danger text-white font-bold text-xs rounded-xl transition-all shrink-0 self-end sm:self-center flex items-center gap-1.5"
                    >
                        <Edit3 size={13} /> Edit Profile
                    </button>
                </div>
            )}

            {/* Content Cards — Personal Card & Connect Card Stacked Vertically */}
            <div className="flex flex-col gap-4 sm:gap-5 flex-1 min-h-0 pb-2">
                {/* Personal Information Card */}
                <div className="bg-[var(--primary-light)] rounded-2xl shadow-sm border border-[var(--primary-light)] p-3 sm:p-5 hover:shadow-md transition-all flex flex-col min-w-0">
                    <div className="flex items-center gap-2.5 mb-3 sm:mb-4 shrink-0 border-b border-[var(--primary-light)] pb-2.5">
                        <div className="p-2 bg-primary text-white rounded-xl shadow-xs">
                            <User size={18} />
                        </div>
                        <h2 className="text-xs sm:text-sm font-black text-primary uppercase tracking-widest">Personal Details</h2>
                    </div>

                    <div className="space-y-3 flex-1">
                        {/* Row 1: Father Name | Gender | Date of Birth */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                            <InfoItem className="col-span-2 sm:col-span-1" label="Father" value={displayData.father_name || getStudentData('Father Name')} />
                            <InfoItem label="Gender" value={displayData.gender || getStudentData('Gender')} />
                            <InfoItem label="DOB" value={formatDate(displayData.dob || getStudentData('DOB'))} />
                        </div>

                        {/* Row 2: Caste/Subcaste | Aadhar Number */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 border-t border-dashed border-border pt-2.5">
                            <InfoItem label="Caste / Subcaste" value={displayData.caste || getStudentData('Caste')} />
                            <InfoItem label="Aadhar Number" value={displayData.adhar_no || getStudentData('Adhar No')} />
                        </div>
                    </div>
                </div>

                {/* Connect / Contact Information Card */}
                <div className="bg-[var(--warning-light)] rounded-2xl shadow-sm border border-[var(--warning-light)] p-3 sm:p-5 hover:shadow-md transition-all flex flex-col min-w-0">
                    <div className="flex items-center gap-2.5 mb-3 sm:mb-4 shrink-0 border-b border-[var(--warning-light)] pb-2.5">
                        <div className="p-2 bg-warning text-white rounded-xl shadow-xs">
                            <MapPin size={18} />
                        </div>
                        <h2 className="text-xs sm:text-sm font-black text-warning uppercase tracking-widest">Connect Details</h2>
                    </div>

                    <div className="space-y-3 flex-1">
                        {/* Row 1: Student Mobile | Parent Mobile 1 | Parent Mobile 2 */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                            <InfoItem className="col-span-2 sm:col-span-1" label="Student Mobile" value={displayData.student_mobile || getStudentData('Student Mobile number')} />
                            <InfoItem label="Parent 1" value={displayData.parent_mobile1 || getStudentData('Parent Mobile Number 1')} />
                            <InfoItem label="Parent 2" value={displayData.parent_mobile2 || getStudentData('Parent Mobile Number 2')} />
                        </div>

                        {/* Row 2: Full Address | City/Village */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 border-t border-dashed border-border pt-2.5">
                            <InfoItem label="Full Address" value={displayData.student_address || getStudentData('Student Address')} />
                            <InfoItem label="City / Village" value={displayData.city_village || getStudentData('City')} />
                        </div>

                        {/* Row 3: Mandal | District */}
                        <div className="grid grid-cols-2 gap-2 sm:gap-3 border-t border-dashed border-border pt-2.5">
                            <InfoItem label="Mandal" value={displayData.mandal_name || getStudentData('Mandal')} />
                            <InfoItem label="District" value={displayData.district || getStudentData('District')} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom Logout Button */}
            <div className="pt-2 pb-6 flex justify-center">
                <button
                    type="button"
                    onClick={() => setShowLogoutModal(true)}
                    className="w-full sm:max-w-md flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl bg-danger hover:bg-danger text-white font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-danger/80 hover:shadow-xl hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer group"
                >
                    <LogOut size={18} className="transition-transform group-hover:-translate-x-0.5" />
                    <span>Logout</span>
                </button>
            </div>
        </div>

            {/* Digital ID Card Modal / Bottom Sheet (Visible only to students) */}
            {isStudent && showIdCardModal && (
                <div
                    className="fixed inset-0 bg-black/60 backdrop-blur-xs sm:backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setShowIdCardModal(false);
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="digital-id-modal-title"
                        className="w-full sm:max-w-4xl max-h-[92vh] sm:max-h-[90vh] bg-surface rounded-t-3xl sm:rounded-3xl shadow-2xl border border-border flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-8 sm:zoom-in-95 duration-200"
                    >
                        {/* Mobile bottom sheet drag handle */}
                        <div className="w-12 h-1.5 bg-border rounded-full mx-auto mt-2.5 mb-1 sm:hidden shrink-0" />

                        {/* Modal Header */}
                        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-border shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0">
                                    <CreditCard size={18} />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h3 id="digital-id-modal-title" className="text-base sm:text-lg font-black text-main leading-tight truncate">
                                            ID Card
                                        </h3>
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            Verified
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setShowIdCardModal(false)}
                                    aria-label="Close ID Card dialog"
                                    className="p-2 rounded-xl text-muted-text hover:text-main hover:bg-background border border-transparent hover:border-border transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* View Switcher Bar */}
                        <div className="flex items-center justify-center sm:justify-start px-4 sm:px-6 py-2.5 bg-background/60 border-b border-border shrink-0">
                            <div className="inline-flex p-1 bg-surface rounded-xl border border-border gap-1">
                                <button
                                    type="button"
                                    onClick={() => setIdCardSide('both')}
                                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                                        idCardSide === 'both' ? 'bg-primary text-white shadow-xs' : 'text-sub hover:text-main'
                                    }`}
                                >
                                    Both Sides
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIdCardSide('front')}
                                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                                        idCardSide === 'front' ? 'bg-primary text-white shadow-xs' : 'text-sub hover:text-main'
                                    }`}
                                >
                                    Front
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIdCardSide('back')}
                                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                                        idCardSide === 'back' ? 'bg-primary text-white shadow-xs' : 'text-sub hover:text-main'
                                    }`}
                                >
                                    Back
                                </button>
                            </div>
                        </div>

                        {/* Card Preview Container */}
                        <div className="flex-1 overflow-y-auto px-2 py-4 sm:p-6 min-h-0">
                            <div className={`flex items-start justify-center ${
                                idCardSide === 'both'
                                    ? 'flex-row flex-nowrap gap-2 sm:gap-6 md:gap-8 w-full max-w-full overflow-x-auto sm:overflow-x-visible py-2 sm:py-0'
                                    : 'flex-col gap-6 sm:gap-8'
                            }`}>
                                {(idCardSide === 'both' || idCardSide === 'front') && (
                                    <div className={`flex flex-col items-center ${
                                        idCardSide === 'both'
                                            ? 'w-auto max-w-[180px] sm:max-w-[360px] shrink-0'
                                            : 'w-full max-w-[360px]'
                                    }`}>
                                        <p className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-muted-text mb-1.5 sm:mb-2 text-center">
                                            Front Side
                                        </p>
                                        <div className={`id-card-preview-scaler-box ${idCardSide === 'both' ? '!p-0 sm:!p-2' : ''}`}>
                                            <div className={idCardSide === 'both' ? 'id-card-scaler-dual-mobile' : 'id-card-preview-scaler'}>
                                                <DigitalStudentCard
                                                    className="id-card-print-front"
                                                    student={displayData}
                                                    getStudentData={getSd}
                                                    college={activeCollege}
                                                    principalSignatureUrl={principalSignatureUrl}
                                                    showWatermark={true}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {(idCardSide === 'both' || idCardSide === 'back') && (
                                    <div className={`flex flex-col items-center ${
                                        idCardSide === 'both'
                                            ? 'w-auto max-w-[180px] sm:max-w-[360px] shrink-0'
                                            : 'w-full max-w-[360px]'
                                    }`}>
                                        <p className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-muted-text mb-1.5 sm:mb-2 text-center">
                                            Back Side
                                        </p>
                                        <div className={`id-card-preview-scaler-box ${idCardSide === 'both' ? '!p-0 sm:!p-2' : ''}`}>
                                            <div className={idCardSide === 'both' ? 'id-card-scaler-dual-mobile' : 'id-card-preview-scaler'}>
                                                <DigitalIdCardBack
                                                    className="id-card-print-back"
                                                    student={displayData}
                                                    getStudentData={getSd}
                                                    college={activeCollege}
                                                    rotate180={false}
                                                    showWatermark={true}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Change Password Modal */}
            {showChangePassModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-surface rounded-2xl shadow-2xl max-w-sm w-full p-6 relative animate-in fade-in zoom-in duration-200 border border-border">
                        <button
                            onClick={() => setShowChangePassModal(false)}
                            className="absolute top-4 right-4 text-muted-text hover:text-sub transition-colors bg-background hover:bg-background rounded-full p-1"
                        >
                            <span className="text-xl font-bold px-2">&times;</span>
                        </button>

                        <div className="mb-6 text-center">
                            <div className="h-12 w-12 bg-[var(--primary-light)] text-primary rounded-full flex items-center justify-center mx-auto mb-3">
                                <Lock size={24} />
                            </div>
                            <h3 className="text-xl font-bold text-main">Change Password</h3>
                            <p className="text-sm text-muted-text mt-1">Protect your account with a strong password</p>
                        </div>

                        <form onSubmit={handleChangePassword}>
                            <div className="mb-5">
                                <label className="block text-xs font-bold text-sub uppercase tracking-wide mb-2">New Password</label>
                                <input
                                    type="password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    className="w-full px-4 py-3 border border-border rounded-xl focus:ring-2 focus:ring-primary focus:border-primary focus:outline-none transition-all bg-background focus:bg-surface text-sm"
                                    placeholder="Min. 6 characters"
                                    minLength={6}
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={changePassLoading}
                                className="w-full bg-primary text-white py-3 rounded-xl font-bold hover:bg-primary-hover disabled:opacity-70 disabled:cursor-not-allowed flex justify-center items-center gap-2 transform active:scale-95 transition-all shadow-md hover:shadow-lg"
                            >
                                {changePassLoading ? 'Updating...' : 'Update Password'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Verify Profile Dialog */}
            <VerifyProfileDialog
                isOpen={showVerifyProfile}
                onClose={() => setShowVerifyProfile(false)}
                studentData={displayData}
                onRequestSubmitted={fetchStudentRequests}
            />

            {/* Logout Confirmation Modal */}
            <LogoutConfirmModal
                isOpen={showLogoutModal}
                onClose={() => setShowLogoutModal(false)}
            />
        </>
    );
};

const InfoItem = ({ label, value, className = '' }) => (
    <div className={`flex flex-col bg-[var(--surface)]/70 p-2 sm:p-2.5 rounded-xl border border-border hover:bg-surface transition-colors min-w-0 ${className}`}>
        <dt className="text-[9px] sm:text-[10px] font-bold text-muted-text uppercase tracking-wider mb-0.5 leading-tight truncate">{label}</dt>
        <dd className="text-main font-extrabold text-xs sm:text-sm break-words leading-tight" title={value?.toString()}>
            {value || 'N/A'}
        </dd>
    </div>
);

export default Profile;


