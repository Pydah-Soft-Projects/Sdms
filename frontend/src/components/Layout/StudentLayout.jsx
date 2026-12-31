import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, Outlet, useLocation } from 'react-router-dom';
import {
    RiHome4Line,
    RiHome4Fill,
    RiMegaphoneLine,
    RiMegaphoneFill,
    RiGroupLine,
    RiGroupFill,
    RiCalendarEventLine,
    RiCalendarEventFill,
    RiCheckboxCircleLine,
    RiCheckboxCircleFill,
    RiFileList3Line,
    RiFileList3Fill,
    RiServiceLine,
    RiServiceFill,
    RiWallet3Line,
    RiWallet3Fill,
    RiMenuLine,
    RiMenuFill,
    RiCloseLine,
    RiLogoutBoxRLine,
    RiUser3Line,
    RiUser3Fill,
    RiMore2Fill,
    RiNotification3Line,
    RiCustomerService2Line,
    RiCustomerService2Fill,
    RiTicketLine,
    RiTicketFill,
    RiBusLine,
    RiBusFill,
    RiQuestionAnswerLine,
    RiQuestionAnswerFill,
    RiCalendar2Line,
    RiCalendar2Fill,
    RiMapPinLine,
    RiMapPinFill,
    RiBookOpenLine,
    RiBookOpenFill,
    RiAwardLine,
    RiAwardFill,
    RiSparklingLine,
    RiSparklingFill,
    RiBook2Line,
    RiBook2Fill,
    RiHotelBedLine,
    RiHotelBedFill,
    RiBuilding4Line,
    RiBuilding4Fill
} from 'react-icons/ri';
import { Home, CalendarCheck, CreditCard, GraduationCap, User } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import useNotificationStore from '../../store/notificationStore';
import api from '../../config/api';
import toast from 'react-hot-toast';
import NotificationPermissionModal from '../NotificationPermissionModal';
import InstallPrompt from '../PWA/InstallPrompt';
import { getSubscriptionStatus, registerServiceWorker, subscribeUser } from '../../services/pushService';
import RegistrationPendingModal from '../RegistrationPendingModal';
import { resolveRegistrationBranchYear } from '../../config/registrationBranchYear';
import { computeRegistrationStageDisplays, isRegistrationPortalUnlocked, resolveRegistrationOverallStatus } from '../../config/registrationStages.jsx';
import TopHeaderBar from '../student/TopHeaderBar';
import MobileAppInstallGate from '../student/MobileAppInstallGate';
import LogoutConfirmModal from '../LogoutConfirmModal';
import { WifiOff, RefreshCw } from 'lucide-react';
import useNetworkStatus from '../../utils/useNetworkStatus';

const StudentLayout = ({ children }) => {
    // State
    const [sidebarOpen, setSidebarOpen] = useState(false); // Kept for logic compatibility or specialized tablet views
    const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
    const [notificationModalOpen, setNotificationModalOpen] = useState(false);
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [showRestrictionModal, setShowRestrictionModal] = useState(false);
    const [fetchedStatus, setFetchedStatus] = useState(null);
    const [fetchedScholarshipData, setFetchedScholarshipData] = useState(null);
    const [regOptionalStages, setRegOptionalStages] = useState([]);
    const [registrationStageConfig, setRegistrationStageConfig] = useState({});
    const [moreMenuOpen, setMoreMenuOpen] = useState(false); // New: For mobile "More" menu
    const [hasTransportPass, setHasTransportPass] = useState(false);
    const [hasHostelAccount, setHasHostelAccount] = useState(false);
    const [layoutSettings, setLayoutSettings] = useState(null);
    const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
    const [isMobileViewport, setIsMobileViewport] = useState(() => {
        if (typeof window === 'undefined') return false;
        if (window.ReactNativeWebView) return false;
        return window.innerWidth < 768;
    });
    const { isOffline, retry: retryNetwork } = useNetworkStatus();

    useEffect(() => {
        const handleResize = () => {
            if (typeof window === 'undefined') return;
            if (window.ReactNativeWebView) {
                setIsMobileViewport(false);
                return;
            }
            setIsMobileViewport(window.innerWidth < 768);
        };
        handleResize();
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout } = useAuthStore();
    const { unreadCount } = useNotificationStore();

    const rawMobileTabs = [
        { key: 'home', layoutKey: 'dashboard', label: 'Home', path: '/student/dashboard', icon: Home },
        { key: 'classes', layoutKey: 'classes', label: 'Classes', path: '/student/attendance', icon: CalendarCheck },
        { key: 'fees', layoutKey: 'pay', label: 'Pay', path: '/student/fees', icon: CreditCard },
        { key: 'exams', layoutKey: 'exams', label: 'Exams', path: '/student/examinations', icon: GraduationCap },
        { key: 'profile', layoutKey: 'me', label: 'Me', path: '/student/profile', icon: User },
    ];
    const mobileTabs = rawMobileTabs.filter(
        (tab) => !layoutSettings || layoutSettings[tab.layoutKey] !== false
    );
    const activeMobileTabIndex = mobileTabs.findIndex(
        (tab) => location.pathname === tab.path || location.pathname.startsWith(`${tab.path}/`)
    );

    // Guard: Ensure Pydah Universal Portal Switcher is completely suppressed for student portal
    useEffect(() => {
        const cleanupSwitcher = () => {
            const elements = document.querySelectorAll(
                'pydah-portal-switcher, portal-switcher, [data-pydah-switcher], #pydah-portal-switcher, .pydah-switcher-host, pydah-sso-loader'
            );
            elements.forEach(el => {
                el.style.display = 'none';
                try { el.remove(); } catch (_) {}
            });
            const script = document.getElementById('pydah-portal-switcher-cdn');
            if (script) {
                try { script.remove(); } catch (_) {}
            }
        };
        cleanupSwitcher();
    }, []);

    useEffect(() => {
        const fetchStudentStatus = async () => {
            if (user?.admission_number) {
                try {
                    const [studentRes, scholarshipRes] = await Promise.all([
                        api.get(`/students/${user.admission_number}`),
                        api.get(`/student-scholarship/${encodeURIComponent(user.admission_number)}`)
                    ]);
                    if (studentRes.data.success && studentRes.data.data) {
                        setFetchedStatus(studentRes.data.data);
                        const studentData = studentRes.data.data;
                        const branchCode = studentData.branch;
                        const currentYear = studentData.current_year;
                        if (branchCode && currentYear != null) {
                            try {
                                const cfgRes = await api.get(
                                    `/settings/registration-stage-config/branch/${encodeURIComponent(branchCode)}`
                                );
                                if (cfgRes.data?.success) {
                                    const yearData = cfgRes.data.data || {};
                                    const configYear = resolveRegistrationBranchYear(branchCode, currentYear);
                                    setRegOptionalStages(yearData[String(configYear)]?.optionalStages || []);
                                    setRegistrationStageConfig(
                                        Object.fromEntries(
                                            Object.entries(yearData).map(([year, config]) => [
                                                `${String(branchCode).trim()}::${year}`,
                                                config
                                            ])
                                        )
                                    );
                                } else {
                                    setRegOptionalStages([]);
                                    setRegistrationStageConfig({});
                                }
                            } catch {
                                setRegOptionalStages([]);
                                setRegistrationStageConfig({});
                            }
                        } else {
                            setRegOptionalStages([]);
                            setRegistrationStageConfig({});
                        }
                    }
                    if (scholarshipRes.data?.success) {
                        setFetchedScholarshipData(scholarshipRes.data.data);
                    } else {
                        setFetchedScholarshipData(null);
                    }
                } catch (error) {
                    console.error('Failed to fetch student status in layout', error);
                }
            }
        };
        fetchStudentStatus();

        // Re-fetch when the browser tab becomes visible again (e.g. student completes
        // registration in another tab or the page had been backgrounded).
        const handleVisibilityChange = () => {
            if (!document.hidden) {
                fetchStudentStatus();
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, [user?.admission_number]);

    // Check Transport Pass Active State (from Transport DB directly, NOT student accommodation)
    useEffect(() => {
        const checkTransportStatus = async () => {
            if (!user?.admission_number) return;
            try {
                const res = await api.get('/transport/my-details');
                if (res.data?.success && res.data?.hasActivePass) {
                    setHasTransportPass(true);
                } else {
                    setHasTransportPass(false);
                }
            } catch (error) {
                setHasTransportPass(false);
            }
        };
        checkTransportStatus();
    }, [user?.admission_number]);

    // Check Hostel Account State (from Hostel DB directly)
    useEffect(() => {
        const checkHostelStatus = async () => {
            if (!user?.admission_number) return;
            try {
                const res = await api.get('/hostel/my-details');
                if (res.data?.success && res.data?.hasHostelAccount) {
                    setHasHostelAccount(true);
                } else {
                    setHasHostelAccount(false);
                }
            } catch (error) {
                setHasHostelAccount(false);
            }
        };
        checkHostelStatus();
    }, [user?.admission_number]);

    // Fetch Layout Settings
    useEffect(() => {
        const fetchLayoutSettings = async () => {
            try {
                const res = await api.get('/settings/student-layout');
                if (res.data.success) {
                    setLayoutSettings(res.data.data);
                }
            } catch (error) {
                console.error('Failed to fetch layout settings in student layout', error);
            }
        };
        fetchLayoutSettings();
    }, []);

    // Birthday check: is today the student's birthday? (for portal birthday theme)
    const isBirthday = (() => {
        const data = fetchedStatus || user;
        if (!data) return false;
        const dobStr = data.dob
            || (data.student_data && (data.student_data['DOB (Date of Birth - DD-MM-YYYY)'] || data.student_data.dob));
        if (!dobStr) return false;
        const dob = new Date(dobStr);
        const today = new Date();
        if (isNaN(dob.getTime())) return false;
        return dob.getDate() === today.getDate() && dob.getMonth() === today.getMonth();
    })();

    // Re-fetch registration status on route change so that after completing
    // registration on /student/semester-registration, navigating elsewhere
    // immediately unlocks access without requiring a full page reload.
    useEffect(() => {
        if (!user?.admission_number) return;
        const refetch = async () => {
            try {
                const [studentRes, scholarshipRes] = await Promise.all([
                    api.get(`/students/${user.admission_number}`),
                    api.get(`/student-scholarship/${encodeURIComponent(user.admission_number)}`)
                ]);
                if (studentRes.data.success && studentRes.data.data) {
                    setFetchedStatus(studentRes.data.data);
                    const studentData = studentRes.data.data;
                    const branchCode = studentData.branch;
                    const currentYear = studentData.current_year;
                    if (branchCode && currentYear != null) {
                        try {
                            const cfgRes = await api.get(
                                `/settings/registration-stage-config/branch/${encodeURIComponent(branchCode)}`
                            );
                            if (cfgRes.data?.success) {
                                const yearData = cfgRes.data.data || {};
                                const configYear = resolveRegistrationBranchYear(branchCode, currentYear);
                                setRegOptionalStages(yearData[String(configYear)]?.optionalStages || []);
                                setRegistrationStageConfig(
                                    Object.fromEntries(
                                        Object.entries(yearData).map(([year, config]) => [
                                            `${String(branchCode).trim()}::${year}`,
                                            config
                                        ])
                                    )
                                );
                            } else {
                                setRegOptionalStages([]);
                                setRegistrationStageConfig({});
                            }
                        } catch {
                            setRegOptionalStages([]);
                            setRegistrationStageConfig({});
                        }
                    }
                }
                if (scholarshipRes.data?.success) {
                    setFetchedScholarshipData(scholarshipRes.data.data);
                } else {
                    setFetchedScholarshipData(null);
                }
            } catch (error) {
                // silent — main fetch already has error handling
            }
        };
        refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.pathname]);

    // Registration Status Check
    // Use live stage evaluation (same logic as SemesterRegistration page) so that
    // a student whose mobile verification or scholarship was reset after the DB was
    // stamped 'Completed' is correctly treated as pending again.
    // Fast-path: if authStore already has 'Completed' AND fetchedStatus also confirms it,
    // skip the stage computation to avoid showing a flash of the restriction modal
    // during the async fetch on first load.
    const isRegistrationRestricted = () => {
        // If we haven't received the live student data yet, fall back to authStore
        // so the layout doesn't lock the student out during the initial load.
        if (!fetchedStatus) {
            const authReg = (user?.registration_status || '').toLowerCase();
            const authOverall = authReg === 'completed'
              ? 'completed'
              : authReg === 'temporary'
                ? 'Temporary'
                : 'pending';
            return !isRegistrationPortalUnlocked(authOverall);
        }

        const stages = computeRegistrationStageDisplays(
            fetchedStatus,
            fetchedScholarshipData,
            regOptionalStages,
            registrationStageConfig
        );
        const effectiveStatus = resolveRegistrationOverallStatus(
            stages.overallStatus,
            fetchedStatus.registration_status
        );
        return !isRegistrationPortalUnlocked(effectiveStatus);
    };

    const isPending = isRegistrationRestricted();
    const allowedPaths = ['/student/dashboard', '/student/semester-registration', '/student/feedback'];
    const isAllowedPath = (pathname) => {
        if (!pathname) return false;
        return allowedPaths.some(allowed => pathname === allowed || pathname.startsWith(`${allowed}/`));
    };

    useEffect(() => {
        if (isPending && !isAllowedPath(location.pathname)) {
            setShowRestrictionModal(true);
        } else if (!isPending) {
            setShowRestrictionModal(false);
        }
    }, [location.pathname, isPending]);

    // Keep direct student URLs within the supported student-page set.
    useEffect(() => {
        if (!layoutSettings) return;
        const path = location.pathname;
        if (path === '/crt-portal') {
            if (layoutSettings.placements === false) navigate('/student/dashboard', { replace: true });
            return;
        }
        if (!path.startsWith('/student/')) return;
        const slug = path.replace('/student/', '').split('/')[0];
        const corePageKeys = {
            dashboard: 'dashboard',
            attendance: 'classes',
            fees: 'pay',
            examinations: 'exams',
            profile: 'me',
        };
        if (corePageKeys[slug]) {
            if (layoutSettings[corePageKeys[slug]] === false) {
                const fallback = [
                    ['dashboard', '/student/dashboard'],
                    ['classes', '/student/attendance'],
                    ['pay', '/student/fees'],
                    ['exams', '/student/examinations'],
                    ['me', '/student/profile'],
                ].find(([key]) => layoutSettings[key] !== false);
                if (fallback) navigate(fallback[1], { replace: true });
            }
            return;
        }
        if (!slug || slug === 'notifications' || slug === 'semester-registration') return;

        const studentPageKeys = {
            announcements: 'newsletter',
            events: 'events',
            transport: 'live-bus',
            hostel: 'hostel',
            library: 'library',
            feedback: 'feedback',
            'my-tickets': 'requests',
            services: 'certificates',
            'maker-space': 'maker-space',
            internship: 'internship-attendance',
            'internship-attendance': 'internship-attendance',
        };
        const layoutKey = studentPageKeys[slug];
        if (!layoutKey || layoutSettings[layoutKey] === false) {
            navigate('/student/dashboard', { replace: true });
        }
    }, [location.pathname, layoutSettings, navigate]);

    const handleNavigation = (e, path) => {
        if (isPending && !isAllowedPath(path)) {
            e.preventDefault();
            setShowRestrictionModal(true);
        }
        setMoreMenuOpen(false); // Close mobile drawer on nav
    };

    const handleModalClose = () => {
        setShowRestrictionModal(false);
        if (isPending && !isAllowedPath(location.pathname)) {
            navigate('/student/dashboard');
        }
    };

    useEffect(() => {
        checkPushStatus();
    }, []);

    const checkPushStatus = async () => {
        const status = await getSubscriptionStatus();
        if (status === 'granted') {
            setIsSubscribed(true);
        } else if (status === 'default') {
            setIsSubscribed(false);
            setTimeout(() => setNotificationModalOpen(true), 1500);
        } else {
            setIsSubscribed(false);
        }
    };

    const handleAllowNotifications = async () => {
        const registration = await registerServiceWorker();
        if (registration) {
            const success = await subscribeUser(registration);
            if (success) {
                setIsSubscribed(true);
                toast.success('You will now receive notifications!');
                setNotificationModalOpen(false);
            } else {
                toast.error('Failed to subscribe. Please try again.');
            }
        } else {
            toast.error('Push messaging not supported or service worker failed.');
        }
    };

    const handleLogout = () => {
        setIsLogoutModalOpen(true);
    };

    const navItems = [
        { icon: RiMegaphoneLine, activeIcon: RiMegaphoneFill, label: 'Newsletter', path: '/student/announcements', layoutKey: 'newsletter' },
        { icon: RiCalendarEventLine, activeIcon: RiCalendarEventFill, label: 'Events', path: '/student/events', layoutKey: 'events' },
        { icon: RiBookOpenLine, activeIcon: RiBookOpenFill, label: 'Placements', path: '/crt-portal', layoutKey: 'placements', isCrtApp: true },
        { icon: RiServiceLine, activeIcon: RiServiceFill, label: 'Certificates', path: '/student/services', layoutKey: 'certificates' },
        { icon: RiBook2Line, activeIcon: RiBook2Fill, label: 'Library', path: '/student/library', layoutKey: 'library' },
        { icon: RiTicketLine, activeIcon: RiTicketFill, label: 'Requests', path: '/student/my-tickets', layoutKey: 'requests' },
        { icon: RiBuilding4Line, activeIcon: RiBuilding4Fill, label: 'Hostel', path: '/student/hostel', layoutKey: 'hostel' },
        { icon: RiBusLine, activeIcon: RiBusFill, label: 'Live Bus', path: '/student/transport', layoutKey: 'live-bus' },
    ].filter(item => {
        if (item.layoutKey === 'live-bus' && !hasTransportPass) return false;
        if (item.label === 'Hostel' && !hasHostelAccount) return false;

        if (layoutSettings) {
            if (layoutSettings[item.layoutKey] === false) return false;
        }

        return true;
    });

    // Split items for Mobile Navigation
    // The core tabs remain available; student page visibility is controlled separately.
    const mobilePrimaryPaths = isPending
        ? ['/student/dashboard', '/student/attendance', '/student/fees', '/student/semester-registration']
        : ['/student/dashboard', '/student/attendance', '/student/fees', '/student/examinations'];

    // Helper to find item by path
    const findItem = (path) => navItems.find(item => item.path === path);

    const mobilePrimaryItems = mobilePrimaryPaths.map(path => findItem(path)).filter(Boolean);
    const mobileSecondaryItems = navItems.filter(item => !mobilePrimaryPaths.includes(item.path));

    if (isMobileViewport) {
        return (
            <>
                <MobileAppInstallGate user={user} onLogout={handleLogout} />
                <LogoutConfirmModal
                    isOpen={isLogoutModalOpen}
                    onClose={() => setIsLogoutModalOpen(false)}
                />
            </>
        );
    }

    return (
        <div data-student-portal="true" className={`flex h-screen overflow-hidden transition-colors duration-500 ${isBirthday ? 'bg-gradient-to-br from-[var(--warning-light)] via-[var(--warning-light)] to-[var(--primary-light)]' : 'bg-background'}`}>
            {/* Background Pattern - birthday: festive dots; default: gray dots */}
            <div
                className="fixed inset-0 -z-10 pointer-events-none transition-opacity duration-500"
                style={isBirthday ? {
                    opacity: 0.5,
                    backgroundImage: `
                        radial-gradient(var(--warning) 1.2px, transparent 1.2px),
                        radial-gradient(var(--accent) 1px, transparent 1px),
                        radial-gradient(var(--warning) 1px, transparent 1px)
                    `,
                    backgroundSize: '28px 28px, 20px 20px, 24px 24px',
                    backgroundPosition: '0 0, 4px 4px, 12px 12px'
                } : {
                    opacity: 0.4,
                    backgroundImage: 'radial-gradient(var(--primary-light) 1.2px, transparent 1.2px)',
                    backgroundSize: '24px 24px'
                }}
            />

            <InstallPrompt />

            <NotificationPermissionModal
                isOpen={notificationModalOpen}
                onClose={() => setNotificationModalOpen(false)}
                onAllow={handleAllowNotifications}
            />

            <RegistrationPendingModal
                isOpen={showRestrictionModal}
                onClose={handleModalClose}
            />

            {/* Desktop Sidebar Toggle Button */}
            {!desktopSidebarOpen && (
                <button
                    className={`hidden lg:flex fixed top-6 left-6 z-50 p-2 backdrop-blur-md rounded-lg shadow-sm border transition-all hover:scale-105 active:scale-95 ${isBirthday ? 'bg-[var(--warning-light)] border-[var(--warning-light)] text-warning hover:text-warning' : 'bg-[var(--surface)]/80 border-border text-muted-text hover:text-main'}`}
                    onClick={() => setDesktopSidebarOpen(true)}
                    title="Expand Sidebar"
                >
                    <RiMenuLine size={20} />
                </button>
            )}

            {/* Sidebar (HIDDEN on Mobile) */}
            <aside className={`
                hidden lg:flex
                fixed inset-y-0 left-0 z-40 w-72 backdrop-blur-xl border-r transform transition-all duration-500 ease-in-out
                ${isBirthday ? 'bg-[var(--surface)]/95 border-[var(--warning-light)] shadow-[4px_0_24px_-2px_rgba(245,158,11,0.05)]' : 'bg-[var(--surface)]/95 border-border shadow-[4px_0_24px_-2px_rgba(0,0,0,0.02)]'}
                ${desktopSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
            `}>
                <div className="h-full w-full flex flex-col min-h-0 overflow-hidden">
                    {/* Logo Area */}
                    <div className={`shrink-0 h-16 lg:h-[4.25rem] flex items-center justify-between px-5 border-b transition-all duration-300 ${isBirthday ? 'border-[var(--warning-light)] bg-gradient-to-r from-[var(--warning-light)] to-[var(--warning-light)]' : 'border-border bg-[var(--surface)]/50'}`}>
                        <div className="flex items-center gap-3.5 group cursor-pointer" onClick={() => navigate('/student/dashboard')}>
                            {isBirthday ? (
                                <div className="h-11 w-11 rounded-2xl flex items-center justify-center text-white shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 bg-gradient-to-br from-warning to-warning shadow-warning">
                                    <span className="text-xl">🎂</span>
                                </div>
                            ) : (
                                <img
                                    src="/campo-logos/icon-192.png"
                                    alt="CAMPO SD"
                                    className="h-11 w-11 rounded-2xl object-contain shadow-md transition-transform duration-300 group-hover:scale-105"
                                />
                            )}
                            <div className="flex flex-col justify-center">
                                <span className="text-lg font-black text-main tracking-tight leading-none">
                                    {isBirthday ? 'Happy Day!' : 'CAMPO'}
                                </span>
                                {!isBirthday && (
                                    <span className="text-[10px] font-bold text-muted-text uppercase tracking-widest mt-0.5">
                                        Student
                                    </span>
                                )}
                            </div>
                        </div>
                        <button
                            onClick={() => setDesktopSidebarOpen(false)}
                            className="p-2 text-muted-text hover:text-main hover:bg-[var(--background)]/80 rounded-xl transition-all active:scale-90"
                        >
                            <RiMenuLine size={18} />
                        </button>
                    </div>

                    {/* Navigation */}
                    <nav className="flex-1 min-h-0 px-3 py-4 lg:py-5 space-y-0.5 overflow-y-auto no-scrollbar scroll-smooth">
                        {navItems.map((item, index) => (
                            item.isCrtApp ? (
                                <button
                                    key={`${item.path}-${index}`}
                                    type="button"
                                    onClick={() => {
                                        if (isPending) {
                                            setShowRestrictionModal(true);
                                            return;
                                        }
                                        navigateToCrtApp('/student/dashboard');
                                    }}
                                    className={`
                                      relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[12px] font-bold transition-all duration-200 group w-full text-left
                                      ${isBirthday ? 'text-muted-text hover:bg-[var(--warning-light)] hover:text-warning' : 'text-muted-text hover:bg-[var(--primary-light)] hover:text-info'}
                                    `}
                                >
                                    <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full transition-all duration-300 opacity-0 scale-y-0 ${isBirthday ? 'bg-warning' : 'bg-info'}`}></span>
                                    <item.icon size={20} className="transition-transform duration-300 group-hover:scale-110 opacity-80 group-hover:opacity-100" />
                                    <span className="tracking-tight">{item.label}</span>
                                </button>
                            ) : item.isExternal ? (
                                <a
                                    key={`${item.path}-${index}`}
                                    href={item.path}
                                    className={`
                                      relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[12px] font-bold transition-all duration-200 group
                                      ${isBirthday ? 'text-muted-text hover:bg-[var(--warning-light)] hover:text-warning' : 'text-muted-text hover:bg-[var(--primary-light)] hover:text-info'}
                                    `}
                                >
                                    <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full transition-all duration-300 opacity-0 scale-y-0 ${isBirthday ? 'bg-warning' : 'bg-info'}`}></span>
                                    <item.icon size={20} className="transition-transform duration-300 group-hover:scale-110 opacity-80 group-hover:opacity-100" />
                                    <span className="tracking-tight">{item.label}</span>
                                </a>
                            ) : (
                                <NavLink
                                    key={`${item.path}-${index}`}
                                    to={item.path}
                                    onClick={(e) => handleNavigation(e, item.path)}
                                    className={({ isActive }) => `
                                      relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[12px] font-bold transition-all duration-200 group
                                      ${isActive
                                            ? isBirthday ? 'bg-[var(--warning-light)] text-warning shadow-sm' : 'bg-[var(--primary-light)] text-info shadow-sm border border-info'
                                            : 'text-muted-text hover:bg-[var(--background)]/80 hover:text-main'}
                                    `}
                                >
                                    {({ isActive }) => {
                                        const Icon = isActive ? item.activeIcon : item.icon;
                                        return (
                                            <>
                                                <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 rounded-r-full transition-all duration-500 ${isBirthday ? 'bg-warning' : 'bg-info'} ${isActive ? 'opacity-100 translate-x-[-8px]' : 'opacity-0 scale-y-0'}`}></span>
                                                <Icon size={20} className={`transition-all duration-300 ${isActive ? 'scale-110 opacity-100' : 'opacity-70 group-hover:opacity-100 group-hover:scale-110'}`} />
                                                <span className="tracking-tight">{item.label}</span>
                                                {isActive && (
                                                    <div className={`ml-auto w-1.5 h-1.5 rounded-full animate-pulse transition-all ${isBirthday ? 'bg-warning shadow-lg shadow-warning' : 'bg-info shadow-lg shadow-info/40'}`}></div>
                                                )}
                                            </>
                                        );
                                    }}
                                </NavLink>
                            )
                        ))}
                    </nav>

                    {/* User Info Card */}
                    <div
                        onClick={() => navigate('/student/profile')}
                        className={`shrink-0 mx-5 mb-3 p-3.5 rounded-2xl border relative overflow-hidden group cursor-pointer hover:shadow-xl transition-all duration-500 ${isBirthday ? 'bg-surface border-[var(--warning-light)] shadow-warning/20' : 'bg-surface border-[var(--primary-light)] shadow-info/10'}`}
                    >
                        <div className={`absolute top-0 right-0 w-20 h-20 rounded-bl-full -mr-10 -mt-10 transition-transform duration-700 group-hover:scale-110 group-hover:rotate-12 ${isBirthday ? 'bg-[var(--warning-light)]' : 'bg-[var(--primary-light)]'}`}></div>
                        <div className="flex items-center gap-3.5 relative z-10">
                            <div className="relative shrink-0">
                                <div className="h-11 w-11 rounded-full ring-2 ring-white shadow-lg bg-background overflow-hidden relative z-10 transition-transform duration-500 group-hover:scale-105">
                                    {user?.student_photo ? (
                                        <img src={user.student_photo} alt="Profile" className="h-full w-full object-cover" />
                                    ) : (
                                        <div className={`h-full w-full flex items-center justify-center ${isBirthday ? 'bg-[var(--warning-light)] text-warning' : 'bg-[var(--primary-light)] text-info'}`}>
                                            <RiUser3Fill size={20} />
                                        </div>
                                    )}
                                </div>
                                <div className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-surface z-20 ${isBirthday ? 'bg-warning' : 'bg-success'}`}></div>
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between">
                                    <p className="text-[13px] font-black text-main truncate tracking-tight">{user?.name || 'Student'}</p>
                                </div>
                                <p className="text-[11px] font-bold text-muted-text truncate tracking-wide uppercase">{user?.admission_number}</p>
                            </div>
                        </div>
                    </div>

                    {/* Logout */}
                    <div className={`shrink-0 p-4 border-t ${isBirthday ? 'border-[var(--warning-light)] bg-[var(--warning-light)]' : 'border-border bg-[var(--background)]/30'}`}>
                        <button
                            onClick={handleLogout}
                            className={`flex items-center justify-center gap-2.5 px-4 py-3.5 w-full rounded-xl text-sm font-semibold text-white shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all active:scale-95 group ${isBirthday ? 'bg-sidebar hover:bg-background' : 'bg-sidebar hover:bg-sidebar'}`}
                        >
                            <RiLogoutBoxRLine size={18} className="group-hover:-translate-x-1 transition-transform" />
                            Sign Out
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className={`
                flex-1 h-screen overflow-y-auto px-2 py-3 sm:p-4 lg:p-5 xl:p-6 relative transition-all duration-300 bg-[#F8FAFC] md:bg-transparent
                ${desktopSidebarOpen ? 'lg:ml-72' : 'lg:ml-0'}
                pb-24 lg:pb-8
            `}>
                {/* Persistent Top Navigation Bar Header across all Student pages */}
                <TopHeaderBar studentData={fetchedStatus} />

                {/* Birthday banner strip */}
                {isBirthday && (
                    <div className="mb-4 rounded-xl bg-gradient-to-r from-[var(--warning-light)] via-[var(--warning-light)] to-[var(--primary-light)] text-white px-4 py-2.5 shadow-lg shadow-warning/40 flex items-center justify-center gap-2 text-sm font-bold">
                        <span className="text-lg">🎂</span>
                        <span>Happy Birthday! Have a wonderful day.</span>
                        <span className="text-lg">🎈</span>
                    </div>
                )}

                <div className="w-full max-w-none">
                    {isOffline && location.pathname !== '/student/dashboard' ? (
                        <div className="min-h-[60vh] flex items-center justify-center p-4">
                            <div className="w-full max-w-sm rounded-2xl bg-surface border border-border shadow-lg p-6 text-center space-y-4">
                                <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                                    <WifiOff size={30} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-main">Internet Not Connected</h2>
                                    <p className="text-xs text-muted-text mt-1 leading-relaxed">
                                        You are not connected to the internet. Please check your Wi-Fi or mobile data and try again.
                                    </p>
                                </div>
                                <div className="flex flex-col gap-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={retryNetwork}
                                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary-hover text-white py-2.5 text-xs font-bold transition cursor-pointer"
                                    >
                                        <RefreshCw size={14} />
                                        <span>Retry Connection</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/student/dashboard')}
                                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-background border border-border text-sub py-2.5 text-xs font-semibold hover:bg-background/80 transition cursor-pointer"
                                    >
                                        <Home size={14} />
                                        <span>Back to Dashboard</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <Outlet />
                    )}
                </div>
            </main>

            {/* Mobile Bottom Tab Bar (Exact SDMS-Mobile-App Replica) */}
            <nav
                className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E2E8F0] flex items-center shadow-[0_-1px_4px_rgba(0,0,0,0.03)]"
                style={{
                    height: 'calc(58px + env(safe-area-inset-bottom, 0px))',
                    paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                }}
            >
                {activeMobileTabIndex >= 0 && mobileTabs.length > 0 && (
                    <div
                        className="absolute top-0 h-[2.5px] w-[48px] bg-[#1E3A8A] rounded-b-[1px] z-10 transition-all duration-300 ease-out"
                        style={{
                            left: `calc(${activeMobileTabIndex} * ${100 / mobileTabs.length}% + ${50 / mobileTabs.length}% - 24px)`,
                        }}
                    />
                )}
                {mobileTabs.map((tab) => {
                    const Icon = tab.icon;
                    const isFocused =
                        location.pathname === tab.path || location.pathname.startsWith(`${tab.path}/`);
                    return (
                        <NavLink
                            key={tab.key}
                            to={tab.path}
                            onClick={(e) => handleNavigation(e, tab.path)}
                            className="flex-1 flex flex-col items-center justify-center pt-1.5 pb-0.5 min-w-0"
                        >
                            <div className="relative h-7 w-7 flex items-center justify-center">
                                <Icon
                                    size={22}
                                    color={isFocused ? '#1E3A8A' : '#64748B'}
                                    strokeWidth={isFocused ? 2.2 : 1.8}
                                />
                                {tab.showBadge && unreadCount > 0 && (
                                    <span className="absolute -top-1 -right-2 bg-[#DC2626] min-w-[16px] h-4 rounded-full flex items-center justify-center px-[3px] border-[1.5px] border-white text-[9px] font-bold text-white leading-none">
                                        {unreadCount > 9 ? '9+' : unreadCount}
                                    </span>
                                )}
                            </div>
                            <span
                                className="text-[10.5px] mt-0.5 tracking-[-0.1px] truncate max-w-full leading-tight"
                                style={{
                                    color: isFocused ? '#1E3A8A' : '#64748B',
                                    fontWeight: isFocused ? 700 : 500,
                                }}
                            >
                                {tab.label}
                            </span>
                        </NavLink>
                    );
                })}
            </nav>

            
            {/* Logout Confirmation Modal */}
            <LogoutConfirmModal
                isOpen={isLogoutModalOpen}
                onClose={() => setIsLogoutModalOpen(false)}
            />
        </div>
    );
};

export default StudentLayout;
