import React, { useMemo, useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Bell, BellRing, ArrowLeft } from 'lucide-react';
import useNotificationStore from '../../store/notificationStore';
import useAuthStore from '../../store/authStore';
import MobileNotificationPopup from './MobileNotificationPopup';

const TopHeaderBar = ({ studentData = null }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user } = useAuthStore();
    const { unreadCount, fetchNotifications, markAllAsRead } = useNotificationStore();
    const [showNotificationModal, setShowNotificationModal] = useState(false);

    useEffect(() => {
        fetchNotifications(1);
        const interval = setInterval(() => {
            fetchNotifications(1);
        }, 60000);
        return () => clearInterval(interval);
    }, [fetchNotifications]);

    // Dynamic time of day greeting
    const timeGreeting = useMemo(() => {
        const hour = new Date().getHours();
        if (hour >= 4 && hour < 12) {
            return 'Good Morning';
        } else if (hour >= 12 && hour < 17) {
            return 'Good Afternoon';
        } else if (hour >= 17 && hour < 22) {
            return 'Good Evening';
        } else {
            return 'Good Night';
        }
    }, []);

    // Mobile App greeting (Good Morning / Good Afternoon / Good Evening)
    const mobileGreeting = useMemo(() => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 17) return 'Good Afternoon';
        return 'Good Evening';
    }, []);

    const student = studentData || user || {};
    const displayBadgeCount = unreadCount > 0 ? (unreadCount > 99 ? '99+' : unreadCount) : 5;
    const initialLetter = (student?.student_name || student?.name || user?.name || user?.student_name || 'S')?.charAt(0)?.toUpperCase() || 'S';
    const studentPhotoUri = student?.avatarUrl || student?.student_photo || user?.student_photo || null;

    const pinNo = student?.pin_no || student?.admission_number || 'N/A';
    const semester = student?.current_semester || '';
    const rawYear =
        student?.current_year ||
        student?.year ||
        student?.year_of_study ||
        (semester && !isNaN(Number(semester)) ? Math.ceil(Number(semester) / 2) : '');
    const formatYearLabel = (yr) => {
        if (!yr) return '';
        const num = Number(yr);
        if (num === 1) return '1st Year';
        if (num === 2) return '2nd Year';
        if (num === 3) return '3rd Year';
        if (num === 4) return '4th Year';
        return `Year ${yr}`;
    };
    const currentYearText = formatYearLabel(rawYear);
    const dashboardSubtitle = `PIN: ${pinNo}${currentYearText ? ` • ${currentYearText}` : ''}${semester ? ` • Sem ${semester}` : ''}`;

    const routeHeaderMeta = useMemo(() => {
        const p = location.pathname;
        if (p === '/student/dashboard') return null;
        if (p.startsWith('/student/attendance')) return { title: 'Attendance Tracker', subtitle: 'SDMS Day-wise Attendance' };
        if (p.startsWith('/student/fees')) return { title: 'Fee Management', subtitle: 'SDMS Financial Records & Dues' };
        if (p.startsWith('/student/announcements')) return { title: 'Events & Updates', subtitle: 'Circulars, Campus Events & Polls' };
        if (p.startsWith('/student/profile')) return { title: 'My Profile', subtitle: 'Account & Academic Records' };
        if (p.startsWith('/student/services')) return { title: 'Campus Services', subtitle: 'Certificates, Bonafides & Requests' };
        if (p.startsWith('/student/library')) return { title: 'Digital Library', subtitle: 'Books, Resources & Catalog' };
        if (p.startsWith('/student/hostel')) return { title: 'Hostel Portal', subtitle: 'Room, Mess Menu & Outpasses' };
        if (p.startsWith('/student/transport')) return { title: 'Transport Tracking', subtitle: 'Bus Routes, Passes & Live GPS' };
        if (p.startsWith('/student/timetable')) return { title: 'Time Table', subtitle: 'Weekly Academic Schedule' };
        if (p.startsWith('/student/feedback')) return { title: 'Campus Feedback', subtitle: 'Faculty & Course Evaluations' };
        if (p.startsWith('/student/academic-content')) return { title: 'Academic', subtitle: 'Notes, Assignments & Tests' };
        if (p.startsWith('/student/internal-marks')) return { title: 'Results', subtitle: 'Internal Marks & Assessments' };
        if (p.startsWith('/student/semester-registration')) return { title: 'Sem Registration', subtitle: 'Enrollment & Documentation' };
        if (p.startsWith('/student/clubs')) return { title: 'Campus Clubs', subtitle: 'Student Organizations & Societies' };
        if (p.startsWith('/student/my-tickets') || p.startsWith('/student/raise-ticket')) return { title: 'Complaints', subtitle: 'Campus Maintenance & Helpdesk' };
        if (p.startsWith('/student/scholarship')) return { title: 'Scholarship', subtitle: 'Grants, Fee Waivers & Status' };
        if (p.startsWith('/student/events')) return { title: 'Events Calendar', subtitle: 'College Events & Schedule' };
        if (p.startsWith('/student/id-card')) return { title: 'Digital ID Card', subtitle: 'Official Campus Identity' };
        return null;
    }, [location.pathname]);

    const mobileTitle = routeHeaderMeta ? routeHeaderMeta.title : mobileGreeting;
    const mobileSubtitle = routeHeaderMeta ? routeHeaderMeta.subtitle : dashboardSubtitle;
    const showBuddyTag = !routeHeaderMeta;

    return (
        <>
            {/* Mobile Header Bar (Exact SDMS-Mobile-App Header Replica) */}
            <div className="md:hidden sticky -top-3 sm:-top-4 z-40 bg-white border-b border-[#F1F5F9] flex items-center justify-between px-4 pt-2.5 pb-2.5 -mx-2 sm:-mx-4 -mt-3 sm:-mt-4 mb-0">
                {/* Left: Back Button (optional) + Brand Icon + Divider */}
                <div className="flex items-center mr-2 shrink-0">
                    {location.pathname !== '/student/dashboard' && (
                        <button
                            type="button"
                            onClick={() => navigate('/student/dashboard')}
                            className="py-1 pr-1.5 pl-0 flex items-center justify-center cursor-pointer active:opacity-70"
                            title="Back to Dashboard"
                        >
                            <ArrowLeft size={20} color="#1E293B" />
                        </button>
                    )}
                    <img
                        src="/mobile-screen-dashbaord-pngs/campo-icon.png"
                        alt="CAMPO"
                        className="w-8 h-8 rounded-[8px] object-contain cursor-pointer"
                        onClick={() => navigate('/student/dashboard')}
                    />
                    <div className="w-px h-[22px] bg-[#E2E8F0] ml-2.5" />
                </div>

                {/* Middle: Greeting + Cursive Buddy OR Page Title + Subtitle */}
                <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[16px] font-bold text-[#0F172A] tracking-[-0.2px] truncate leading-tight">
                            {mobileTitle}
                        </span>
                        {showBuddyTag && (
                            <span
                                className="text-[20px] font-bold text-[#1E3A8A] ml-[3px] -translate-y-[1px] leading-none shrink-0"
                                style={{ fontFamily: "'Dancing Script', 'Brush Script MT', 'Caveat', 'Segoe Script', cursive" }}
                            >
                                Buddy
                            </span>
                        )}
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-[2px] truncate leading-tight">
                        {mobileSubtitle}
                    </p>
                </div>

                {/* Right: Notification Bell + Profile Avatar */}
                <div className="flex items-center gap-2 ml-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setShowNotificationModal(true)}
                        className="relative w-[34px] h-[34px] rounded-full bg-[#F1F5F9] flex items-center justify-center cursor-pointer active:opacity-70"
                        title="View Announcements & Notifications"
                    >
                        <BellRing size={19} color="#0047BA" />
                        {unreadCount > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 bg-[#EF4444] min-w-[16px] h-4 rounded-full flex items-center justify-center px-[3px] border-[1.5px] border-white text-[8.5px] font-bold text-white leading-none">
                                {unreadCount > 9 ? '9+' : unreadCount}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate('/student/profile')}
                        className="w-8 h-8 rounded-full bg-[#1E3A8A] flex items-center justify-center overflow-hidden border-[1.5px] border-[#DBEAFE] cursor-pointer active:opacity-70"
                        title="View Profile"
                    >
                        {studentPhotoUri ? (
                            <img src={studentPhotoUri} alt="Profile" className="w-full h-full object-cover" />
                        ) : (
                            <span className="text-white text-[13px] font-bold leading-none">
                                {initialLetter}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* Desktop Header Bar (Unchanged) */}
            <div className="hidden md:flex sticky -top-4 lg:-top-5 xl:-top-6 z-40 bg-[var(--background)]/95 backdrop-blur-md items-center justify-between py-2.5 px-4 lg:px-5 xl:px-6 -mx-4 lg:-mx-5 xl:-mx-6 -mt-4 lg:-mt-5 xl:-mt-6 mb-3 transition-all border-b border-border shadow-2xs min-h-[52px] sm:min-h-[58px]">
                {/* Left: College Logo & Time Wish with Cursive Pydian */}
                <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
                    {location.pathname !== '/student/dashboard' && (
                        <button
                            onClick={() => navigate('/student/dashboard')}
                            className="p-1 -ml-1 text-sub hover:bg-[var(--background)]/80 active:scale-95 rounded-xl transition-all flex items-center justify-center shrink-0 cursor-pointer lg:hidden"
                            title="Back to Dashboard"
                        >
                            <ArrowLeft className="w-5 h-5 text-sub" />
                        </button>
                    )}
                    <img
                        src="/campo-logos/icon-192.png"
                        alt="CAMPO SD"
                        className="h-8 sm:h-9 w-auto object-contain drop-shadow-xs cursor-pointer block rounded-lg"
                        onClick={() => navigate('/student/dashboard')}
                    />
                    <div className="flex items-center border-l border-border-strong pl-2.5 sm:pl-3 h-6 sm:h-7 min-w-0">
                        <span className="text-xs sm:text-base font-extrabold text-main tracking-tight flex items-center gap-1.5 truncate leading-none">
                            <span>{timeGreeting}</span>
                            <span
                                className="text-[#1E3A8A] font-bold tracking-normal text-sm sm:text-lg ml-0.5 inline-block"
                                style={{ fontFamily: "'Dancing Script', 'Brush Script MT', 'Caveat', 'Segoe Script', cursive" }}
                            >
                                buddy
                            </span>
                        </span>
                    </div>
                </div>

                {/* Right: Notification Bell & Profile Initial Avatar */}
                <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
                    {/* Notification Bell */}
                    <button
                        onClick={() => navigate('/student/announcements')}
                        className="relative flex items-center justify-center p-1.5 sm:p-2 rounded-full text-sub hover:bg-background transition-colors cursor-pointer"
                        title="View Announcements & Notifications"
                    >
                        <Bell className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[var(--text-primary)]" />
                        <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-4 px-1 text-[9px] sm:text-[10px] font-bold text-white bg-danger rounded-full shadow-xs border border-surface leading-none">
                            {displayBadgeCount}
                        </span>
                    </button>

                    {/* Profile Placeholder Initial Letter Circle Button */}
                    <button
                        onClick={() => navigate('/student/profile')}
                        className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 aspect-square rounded-full bg-[var(--primary)] text-white flex items-center justify-center shadow-xs border-2 border-[var(--primary-light)] cursor-pointer hover:bg-primary-hover transition-all font-black text-xs sm:text-sm uppercase leading-none"
                        title="View Profile"
                    >
                        {initialLetter}
                    </button>
                </div>
            </div>
            {/* Mobile Notifications Popup Modal (SDMS-Mobile-App Replica) */}
            <MobileNotificationPopup
                visible={showNotificationModal}
                onClose={() => setShowNotificationModal(false)}
                onMarkAllAsRead={markAllAsRead}
            />
        </>
    );
};

export default TopHeaderBar;
