import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, User, CheckCircle, CheckCircle2, Smartphone, MapPin, BarChart3, Clock, Vote, FileText, ArrowRight, Calendar, X, Users, AlertCircle, RefreshCw, BadgeCheck, ShieldAlert, Sparkles, LogOut, ChevronRight, IndianRupee, Megaphone, Award, Bell, Ticket, WifiOff } from 'lucide-react';
import useNetworkStatus from '../../utils/useNetworkStatus';
import { SkeletonBox, SkeletonCard } from '../../components/SkeletonLoader';
import { VerifyProfileDialog } from '../../components/student/VerifyProfileDialog';
import TopHeaderBar from '../../components/student/TopHeaderBar';
import useAuthStore from '../../store/authStore';
import api from '../../config/api';
import { serviceService } from '../../services/serviceService';
import clubService from '../../services/clubService';
import { toast } from 'react-hot-toast';
import { navigateToCrtApp } from '../../utils/crtAppUrl';
import RegistrationPendingModal from '../../components/RegistrationPendingModal';
import { isRegistrationPortalUnlocked, normalizeRegistrationOverallStatus } from '../../config/registrationStages.jsx';
import EventPoster from '../../components/EventPoster';
import {
    RiCheckboxCircleLine,
    RiBookOpenLine,
    RiFileList3Line,
    RiBusLine,
    RiMapPinLine,
    RiAwardLine,
    RiQuestionAnswerLine,
    RiServiceLine,
    RiSparklingLine,
    RiTicketLine,
    RiBook2Line,
    RiBuilding4Line
} from 'react-icons/ri';

const Dashboard = () => {
    const { user } = useAuthStore();
    const navigate = useNavigate();
    const [studentData, setStudentData] = useState(null);

    // Helper to check if a component is enabled
    const isEnabled = (key) => {
        if (!layoutSettings) return true; // Default to true if settings haven't loaded
        return layoutSettings[key] !== false;
    };

    const [loading, setLoading] = useState(!user?.admission_number);

    // Additional Data States
    const [attendanceHistory, setAttendanceHistory] = useState(null);
    const [polls, setPolls] = useState([]);
    const [announcements, setAnnouncements] = useState([]);
    const [serviceRequests, setServiceRequests] = useState([]);

    const [events, setEvents] = useState([]);
    const [clubs, setClubs] = useState([]);
    const [layoutSettings, setLayoutSettings] = useState(null);
    const [hourlySummary, setHourlySummary] = useState(null);
    const [academicContent, setAcademicContent] = useState({ tests: 0, notes: 0 });
    const [internalMarksCount, setInternalMarksCount] = useState(0);
    const [todayTimetable, setTodayTimetable] = useState([]);
    const [hasInternship, setHasInternship] = useState(false);
    const [hasTransportPass, setHasTransportPass] = useState(false);
    const [hasHostelAccount, setHasHostelAccount] = useState(false);

    // UI States
    const [showAnnouncement, setShowAnnouncement] = useState(false);
    const [currentAnnouncement, setCurrentAnnouncement] = useState(null);
    const hasCheckedAnnouncements = useRef(false);
    const [showEventModal, setShowEventModal] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState(null);
    const [eventRegistrationResponses, setEventRegistrationResponses] = useState({});
    const [eventRegistrationSubmitting, setEventRegistrationSubmitting] = useState(false);
    const [showBirthday, setShowBirthday] = useState(false);
    const [showVerifyProfile, setShowVerifyProfile] = useState(false);
    const { isOffline, retry: retryNetwork } = useNetworkStatus();
    const portalScrollRef = useRef(null);
    const [portalItemWidth, setPortalItemWidth] = useState(74);

    useEffect(() => {
        const el = portalScrollRef.current;
        if (!el) return;
        const updateWidth = () => {
            const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null;
            const padL = style ? parseFloat(style.paddingLeft) || 0 : 0;
            const padR = style ? parseFloat(style.paddingRight) || 0 : 0;
            const w = el.clientWidth - padL - padR;
            if (!w || w <= 0) return;
            const gap = 12;
            const whole = Math.max(3, Math.floor((w + gap) / (72 + gap)));
            setPortalItemWidth(Math.floor((w - whole * gap) / (whole + 0.5)));
        };
        updateWidth();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateWidth) : null;
        if (ro) ro.observe(el);
        window.addEventListener('resize', updateWidth);
        return () => {
            if (ro) ro.disconnect();
            window.removeEventListener('resize', updateWidth);
        };
    }, [loading]);

    // Is today the student's birthday? (for theme and welcome styling)
    const isBirthday = useMemo(() => {
        const data = studentData || user;
        if (!data) return false;
        const dobStr = data.dob || data.student_data?.['DOB (Date of Birth - DD-MM-YYYY)'] || data.student_data?.dob;
        if (!dobStr) return false;
        const dob = new Date(dobStr);
        const today = new Date();
        if (isNaN(dob.getTime())) return false;
        return dob.getDate() === today.getDate() && dob.getMonth() === today.getMonth();
    }, [studentData, user]);

    // Animated gender avatar based on student's gender (Ultra-fast WebP format)
    const genderAvatar = useMemo(() => {
        const data = studentData || user;
        let genderVal = '';

        if (data) {
            let parsedData = {};
            if (data.student_data) {
                if (typeof data.student_data === 'string') {
                    try { parsedData = JSON.parse(data.student_data); } catch (e) { }
                } else {
                    parsedData = data.student_data;
                }
            }

            genderVal = (
                data.gender ||
                parsedData.gender ||
                parsedData['Gender'] ||
                parsedData['M/F'] ||
                parsedData['Sex'] ||
                parsedData['m/f'] ||
                user?.gender ||
                ''
            ).toString().trim().toLowerCase();
        }

        const isFemale = genderVal === 'f' || genderVal === 'female' || genderVal === 'girl' || genderVal === 'woman';
        return {
            icon: isFemale ? '/images/girlanimated.webp' : '/images/boy-animated-final.webp',
            alt: isFemale ? 'Female Student Avatar' : 'Male Student Avatar'
        };
    }, [studentData, user]);

    // Pre-cache avatar and banner images in memory for zero-latency instant rendering
    useEffect(() => {
        const pre1 = new Image();
        pre1.src = '/images/boy-animated-final.webp';
        const pre2 = new Image();
        pre2.src = '/images/girlanimated.webp';
        const pre3 = new Image();
        pre3.src = '/images/explore-learn-build.webp';
    }, []);

    // Check if profile is verified
    const isProfileVerified = useMemo(() => {
        if (!studentData) return true; // Default true while loading to prevent flashes
        let parsedData = {};
        if (studentData.student_data) {
            if (typeof studentData.student_data === 'string') {
                try { parsedData = JSON.parse(studentData.student_data); } catch (e) { }
            } else {
                parsedData = studentData.student_data;
            }
        }
        return !!parsedData.profile_verified;
    }, [studentData]);

    // Initial Data Fetch
    useEffect(() => {
        if (studentData) {
            const checkBirthday = () => {
                const dobStr = studentData.dob || studentData.student_data?.['DOB (Date of Birth - DD-MM-YYYY)'] || studentData.student_data?.dob;
                if (!dobStr) return;

                const dob = new Date(dobStr);
                const today = new Date();

                // Check if date is valid
                if (isNaN(dob.getTime())) return;

                const isBirthday =
                    dob.getDate() === today.getDate() &&
                    dob.getMonth() === today.getMonth();

                if (isBirthday) {
                    const sessionKey = `birthday_shown_${new Date().getFullYear()}`;
                    if (!sessionStorage.getItem(sessionKey)) {
                        setShowBirthday(true);
                        sessionStorage.setItem(sessionKey, 'true');
                        // Trigger confetti effect if available or just clean UI (UI is handled)
                    }
                }
            };
            checkBirthday();

            // Auto popup verify profile
            if (!isProfileVerified) {
                const sessionKey = `verify_profile_shown`;
                if (!sessionStorage.getItem(sessionKey)) {
                    // Small delay to let the page render properly before popping up
                    const timer = setTimeout(() => {
                        setShowVerifyProfile(true);
                        sessionStorage.setItem(sessionKey, 'true');
                    }, 1000);
                    return () => clearTimeout(timer);
                }
            }
        }
    }, [studentData, isProfileVerified]);

    // Initial Data Fetch
    useEffect(() => {
        // Reset the check flag when user changes (new session)
        hasCheckedAnnouncements.current = false;

        const fetchAllData = async () => {
            if (!user?.admission_number) return;

            // Tier 1: Fast Critical Data (Profile, Attendance, Layout Settings)
            // Immediately completes the initial screen loading without waiting for secondary widgets
            const fetchTier1 = async () => {
                try {
                    const [profileRes, attendanceRes, layoutRes] = await Promise.allSettled([
                        api.get(`/students/${user.admission_number}`),
                        api.get('/attendance/student', { params: { _t: Date.now() } }),
                        api.get('/settings/student-layout')
                    ]);

                    // Handle Profile
                    if (profileRes.status === 'fulfilled' && profileRes.value.data.success) {
                        setStudentData(profileRes.value.data.data);
                    }

                    // Handle Attendance
                    if (attendanceRes.status === 'fulfilled' && attendanceRes.value.data.success) {
                        setAttendanceHistory(attendanceRes.value.data.data);
                    } else if (attendanceRes.status === 'rejected') {
                        console.error('Failed to fetch attendance:', attendanceRes.reason);
                    }

                    // Handle Layout Settings
                    if (layoutRes && layoutRes.status === 'fulfilled' && layoutRes.value.data?.success) {
                        setLayoutSettings(layoutRes.value.data.data);
                    }
                } catch (error) {
                    console.error('Error fetching critical student data:', error);
                } finally {
                    setLoading(false);
                }
            };

            // Tier 2: Non-blocking Secondary Data (Render each widget independently as soon as it arrives)
            const fetchTier2 = () => {
                // 1. Announcements (renders immediately within ~100ms)
                api.get('/announcements/student')
                    .then(res => {
                        if (res.data?.success && Array.isArray(res.data.data)) {
                            const sortedAnnouncements = [...res.data.data].sort((a, b) =>
                                new Date(b.created_at) - new Date(a.created_at)
                            );
                            setAnnouncements(sortedAnnouncements);

                            if (!hasCheckedAnnouncements.current && !showAnnouncement && sortedAnnouncements.length > 0) {
                                hasCheckedAnnouncements.current = true;
                                const latestAnnouncement = sortedAnnouncements[0];
                                const seenIds = JSON.parse(localStorage.getItem('seen_announcements') || '[]');
                                const seenIdsStr = seenIds.map(id => String(id));
                                if (!seenIdsStr.includes(String(latestAnnouncement.id))) {
                                    setCurrentAnnouncement(latestAnnouncement);
                                    setShowAnnouncement(true);
                                }
                            }
                        }
                    })
                    .catch(err => console.error('Failed to load announcements:', err));

                // 2. Clubs (renders immediately without waiting for other widgets)
                clubService.getClubs()
                    .then(res => {
                        if (res?.success) {
                            setClubs(res.data || []);
                        }
                    })
                    .catch(err => console.error('Failed to load clubs:', err));

                // 3. Polls
                api.get('/polls/student')
                    .then(res => {
                        if (res.data?.success) setPolls(res.data.data || []);
                    })
                    .catch(err => console.error('Failed to load polls:', err));

                // 4. Events
                api.get('/events/student')
                    .then(res => {
                        if (res.data?.success) setEvents(res.data.data || []);
                    })
                    .catch(err => console.error('Failed to load events:', err));

                // 5. Service Requests
                serviceService.getRequests()
                    .then(res => {
                        if (res?.data) setServiceRequests(res.data);
                    })
                    .catch(err => console.error('Failed to load service requests:', err));

                // Check Internship Status
                api.get('/internship/my-assignment')
                    .then(res => {
                        if (res.data?.success && res.data?.assignment) {
                            setHasInternship(true);
                        }
                    })
                    .catch(() => { });

                // Check Transport Status (Active Pass)
                api.get('/transport/my-details')
                    .then(res => {
                        if (res.data?.success && res.data?.hasActivePass) {
                            setHasTransportPass(true);
                        } else {
                            setHasTransportPass(false);
                        }
                    })
                    .catch(() => {
                        setHasTransportPass(false);
                    });

                // Check Hostel Status (Registered Account)
                api.get('/hostel/my-details')
                    .then(res => {
                        if (res.data?.success && res.data?.hasHostelAccount) {
                            setHasHostelAccount(true);
                        } else {
                            setHasHostelAccount(false);
                        }
                    })
                    .catch(() => {
                        setHasHostelAccount(false);
                    });



                // 6. Hourly Summary
                api.get('/hourly-attendance/student-summary')
                    .then(res => {
                        if (res.data?.success && res.data?.data) setHourlySummary(res.data.data);
                    })
                    .catch(err => console.error('Failed to load hourly summary:', err));

                // 7. Academic Content
                api.get('/academic-content')
                    .then(res => {
                        if (res.data?.success && Array.isArray(res.data?.data)) {
                            const list = res.data.data;
                            const now = new Date().toISOString().slice(0, 10);
                            setAcademicContent({
                                tests: list.filter((c) => c.type === 'test' && (!c.due_date || c.due_date >= now)).length,
                                notes: list.filter((c) => c.type === 'note').length,
                            });
                        }
                    })
                    .catch(err => console.error('Failed to load academic content:', err));

                // 8. Internal Marks
                api.get('/internal-marks/student/me')
                    .then(res => {
                        if (res.data?.success && Array.isArray(res.data?.data)) {
                            setInternalMarksCount(res.data.data.length);
                        }
                    })
                    .catch(err => console.error('Failed to load internal marks:', err));

                // 9. Timetable & Period Slots (matching StudentTimetable.jsx)
                const branchId = user?.branch_id || user?.course_branch_id || user?.branchId;
                const collegeId = user?.college_id || user?.collegeId;
                const selectedYear = Number(user?.current_year) || 1;
                const selectedSem = Number(user?.current_semester) || 1;

                Promise.allSettled([
                    api.get('/timetable/my-timetable', {
                        params: {
                            branch_id: branchId,
                            branch: user?.branch,
                            year: selectedYear,
                            semester: selectedSem
                        }
                    }).catch(async () => {
                        return await api.get('/timetable', {
                            params: {
                                branch_id: branchId,
                                branch: user?.branch,
                                year: selectedYear,
                                semester: selectedSem
                            }
                        });
                    }),
                    api.get('/period-slots', {
                        params: collegeId ? { college_id: collegeId } : {}
                    })
                ]).then(([timetableRes, periodSlotsRes]) => {
                    let allTimetable = [];
                    let allSlots = [];

                    if (timetableRes.status === 'fulfilled' && timetableRes.value.data?.success) {
                        allTimetable = Array.isArray(timetableRes.value.data.data) ? timetableRes.value.data.data : [];
                        if (Array.isArray(timetableRes.value.data.slots) && timetableRes.value.data.slots.length > 0) {
                            allSlots = timetableRes.value.data.slots;
                        }
                    }

                    if (allSlots.length === 0 && periodSlotsRes.status === 'fulfilled' && periodSlotsRes.value.data?.success && Array.isArray(periodSlotsRes.value.data.data)) {
                        allSlots = periodSlotsRes.value.data.data;
                    }

                    const normalizeSlotTimings = (rawSlots) => {
                        if (!Array.isArray(rawSlots) || rawSlots.length === 0) return [];
                        return rawSlots.map(slot => ({
                            ...slot,
                            id: slot.id ?? slot.sort_order ?? slot.slot_order ?? 1,
                            sort_order: slot.sort_order ?? slot.slot_order ?? slot.id ?? 1,
                            slot_name: slot.slot_name || slot.name || slot.label || `P${slot.sort_order || slot.slot_order || slot.id || ''}`,
                            start_time: slot.start_time || '',
                            end_time: slot.end_time || '',
                            slot_type: slot.slot_type || ''
                        }));
                    };

                    let effectiveSlots = normalizeSlotTimings(allSlots);

                    if (effectiveSlots.length === 0 && allTimetable.length > 0) {
                        const slotMap = new Map();
                        allTimetable.forEach(item => {
                            const order = Number(item.slot_order || item.slot_order_id || item.period_slot_id || 1);
                            const label = item.slot_label || `P${order}`;
                            if (!slotMap.has(order)) {
                                slotMap.set(order, {
                                    id: item.period_slot_id || item.timing_slot_id || order,
                                    sort_order: order,
                                    slot_order: order,
                                    slot_name: label,
                                    name: label,
                                    start_time: item.start_time || '',
                                    end_time: item.end_time || '',
                                    slot_type: item.type || 'period'
                                });
                            }
                        });
                        effectiveSlots = Array.from(slotMap.values()).sort((a, b) => a.sort_order - b.sort_order);
                    }

                    const normalizeDay = (d) => {
                        if (!d) return '';
                        const str = String(d).trim().toUpperCase();
                        if (str.startsWith('MON')) return 'MON';
                        if (str.startsWith('TUE')) return 'TUE';
                        if (str.startsWith('WED')) return 'WED';
                        if (str.startsWith('THU')) return 'THUR';
                        if (str.startsWith('FRI')) return 'FRI';
                        if (str.startsWith('SAT')) return 'SAT';
                        if (str.startsWith('SUN')) return 'SUN';
                        return str;
                    };

                    const days = ['SUN', 'MON', 'TUE', 'WED', 'THUR', 'FRI', 'SAT'];
                    const currentDayName = days[new Date().getDay()];

                    const getEntryForSlot = (day, slotObj, slotIndex) => {
                        if (!slotObj) return undefined;
                        const targetId = Number(typeof slotObj === 'object' ? (slotObj.id ?? slotObj.sort_order ?? slotObj.slot_order) : slotObj);
                        const targetSortOrder = Number(typeof slotObj === 'object' ? (slotObj.sort_order ?? slotObj.slot_order ?? slotObj.id) : slotObj);
                        const targetLabel = String(typeof slotObj === 'object' ? (slotObj.slot_name || slotObj.name || '') : '').trim().toUpperCase();

                        return allTimetable.find(item => {
                            const itemDay = normalizeDay(item.day_of_week || item.day);
                            const targetDay = normalizeDay(day);
                            if (itemDay !== targetDay) return false;

                            const itemSlotId = Number(item.period_slot_id || item.timing_slot_id || item.slot_id);
                            const itemSlotOrder = Number(item.slot_order || item.slot_order_id || item.period_slot_id);
                            const itemLabel = String(item.slot_label || item.label || '').trim().toUpperCase();

                            return (
                                (itemSlotId && (itemSlotId === targetId || itemSlotId === targetSortOrder)) ||
                                (itemSlotOrder && (itemSlotOrder === targetSortOrder || itemSlotOrder === targetId)) ||
                                (slotIndex != null && itemSlotOrder === (slotIndex + 1)) ||
                                (targetLabel && itemLabel && targetLabel === itemLabel)
                            );
                        });
                    };

                    const merged = effectiveSlots.map((slot, index) => {
                        let entry = getEntryForSlot(currentDayName, slot, index);
                        if (!entry) {
                            for (let i = 0; i < index; i++) {
                                const prevEntry = getEntryForSlot(currentDayName, effectiveSlots[i], i);
                                if (prevEntry && prevEntry.span > (index - i)) {
                                    entry = { ...prevEntry, isCovered: true };
                                    break;
                                }
                            }
                        }
                        return { ...slot, entry };
                    });
                    setTodayTimetable(merged);
                }).catch(err => console.error('Failed to load timetable:', err));
            };

            // Run Tier 1 and Tier 2 concurrently
            fetchTier1();
            fetchTier2();
        };

        fetchAllData();

        // Refresh attendance when page becomes visible (user switches back to tab)
        // Throttle to at most once every 2 minutes to avoid hammering the server
        let lastAttendanceRefresh = 0;
        const ATTENDANCE_REFRESH_INTERVAL = 2 * 60 * 1000; // 2 minutes

        const handleVisibilityChange = () => {
            if (!document.hidden && user?.admission_number) {
                const now = Date.now();
                if (now - lastAttendanceRefresh < ATTENDANCE_REFRESH_INTERVAL) return;
                lastAttendanceRefresh = now;
                // Refresh attendance data when user comes back to the tab
                api.get('/attendance/student')
                    .then(response => {
                        if (response.data.success) {
                            setAttendanceHistory(response.data.data);
                        }
                    })
                    .catch(error => {
                        console.error('Error refreshing attendance:', error);
                    });
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [user]);

    // Derived Attendance Stats
    const attendanceStats = useMemo(() => {
        if (!attendanceHistory?.semester?.series) return null;

        const series = attendanceHistory.semester.series;
        let present = 0;
        let absent = 0;
        let activeDays = 0; // Working days (excluding holidays)

        // Find Today's status from history if available
        // Use local date (not UTC) to avoid timezone shift in IST
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const isTodaySunday = now.getDay() === 0;
        let todayStatus = 'not marked';

        const todayEntry = series.find(d => d.date.startsWith(todayStr));
        if (todayEntry) {
            todayStatus = todayEntry.status === 'present' ? 'present' :
                todayEntry.status === 'absent' ? 'absent' :
                    todayEntry.isHoliday ? 'holiday' : 'not marked';
        }

        // If today is Sunday and not yet marked, treat as holiday (no class)
        if (todayStatus === 'not marked' && isTodaySunday) {
            todayStatus = 'holiday';
        }

        // Process entire semester
        series.forEach(day => {
            if (!day.isHoliday) {
                activeDays++;
                if (day.status === 'present') present++;
                else if (day.status === 'absent') absent++;
            }
        });

        const markedDays = present + absent;
        const percentage = markedDays > 0 ? ((present / markedDays) * 100).toFixed(1) : '0.0';

        return {
            todayStatus,
            present,
            absent,
            percentage
        };
    }, [attendanceHistory]);

    // Quick helper for percentages
    const calcPct = (present, absent) => {
        const marked = (present || 0) + (absent || 0);
        if (!marked) return 0;
        return (present / marked) * 100;
    };

    const [isRefreshingFeed, setIsRefreshingFeed] = useState(false);
    const refreshFeed = async () => {
        if (!user?.admission_number || isRefreshingFeed) return;
        setIsRefreshingFeed(true);
        try {
            const [announcementsRes, pollsRes] = await Promise.allSettled([
                api.get('/announcements/student?limit=5'),
                api.get('/polls/student')
            ]);

            if (announcementsRes.status === 'fulfilled' && announcementsRes.value.data.success) {
                const sortedAnnouncements = [...announcementsRes.value.data.data].sort((a, b) =>
                    new Date(b.created_at) - new Date(a.created_at)
                );
                setAnnouncements(sortedAnnouncements);
            }
            if (pollsRes.status === 'fulfilled' && pollsRes.value.data.success) {
                setPolls(pollsRes.value.data.data);
            }
        } catch (error) {
            console.error('Error refreshing feed:', error);
            toast.error('Failed to refresh feed');
        } finally {
            setIsRefreshingFeed(false);
        }
    };


    // Combined Feed (Announcements + Active Polls)
    const feedItems = useMemo(() => {
        const items = [];

        polls.forEach(poll => {
            items.push({
                type: 'poll',
                date: new Date(poll.created_at),
                data: poll
            });
        });

        announcements.forEach(ann => {
            items.push({
                type: 'announcement',
                date: new Date(ann.created_at),
                data: ann
            });
        });

        events
            .filter(event => String(event.event_type || '').toLowerCase() === 'event')
            .forEach(event => {
                items.push({
                    type: 'event',
                    date: new Date(event.event_date),
                    data: event
                });
            });

        return items.sort((a, b) => b.date - a.date);
    }, [polls, announcements, events]);

    // Filter Upcoming Events
    const upcomingEvents = useMemo(() => {
        const now = new Date();
        now.setHours(0, 0, 0, 0); // Include today's events from start of day
        return events
            .filter(e => new Date(e.event_date) >= now)
            .sort((a, b) => new Date(a.event_date) - new Date(b.event_date));
    }, [events]);

    const parseEventRegistrationFields = (fields) => {
        if (Array.isArray(fields)) return fields;
        if (typeof fields !== 'string' || !fields.trim()) return [];
        try {
            const parsed = JSON.parse(fields);
            return Array.isArray(parsed) ? parsed : [];
        } catch (error) {
            console.error('Failed to parse event registration fields:', error);
            return [];
        }
    };

    const openEventDetails = (event) => {
        setSelectedEvent(event);
        setShowEventModal(true);
        const profile = studentData || user || {};
        const profileValues = {
            name: profile.student_name || profile.name || '',
            pin: profile.admission_number || profile.pin_no || '',
            college: profile.college || '',
            branch: profile.branch || '',
            year: [profile.current_year ? `Year ${profile.current_year}` : '', profile.current_semester ? `Semester ${profile.current_semester}` : ''].filter(Boolean).join(' / ') || profile.batch || '',
            phone: profile.student_mobile || profile.phone || '',
            email: profile.email || ''
        };
        const responses = {};
        parseEventRegistrationFields(event.registration_form_fields).forEach(field => {
            const identifier = `${field.id || ''} ${field.label || ''}`.toLowerCase();
            let value = '';
            if (identifier.includes('name')) value = profileValues.name;
            else if (identifier.includes('pin') || identifier.includes('roll')) value = profileValues.pin;
            else if (identifier.includes('college')) value = profileValues.college;
            else if (identifier.includes('branch') || identifier.includes('department')) value = profileValues.branch;
            else if (identifier.includes('year') || identifier.includes('semester')) value = profileValues.year;
            else if (identifier.includes('mobile') || identifier.includes('phone')) value = profileValues.phone;
            else if (identifier.includes('email')) value = profileValues.email;
            responses[field.id || field.label] = value;
        });
        setEventRegistrationResponses(responses);
    };

    const handleEventRegistration = async (e) => {
        e.preventDefault();
        if (!selectedEvent) return;
        const fields = parseEventRegistrationFields(selectedEvent.registration_form_fields);
        for (const field of fields) {
            if (field.required && !String(eventRegistrationResponses[field.id || field.label] || '').trim()) {
                toast.error(`Please complete: ${field.label}`);
                return;
            }
        }

        setEventRegistrationSubmitting(true);
        try {
            const response = await api.post(`/events/${selectedEvent.id}/register`, {
                form_responses: eventRegistrationResponses
            });
            toast.success(response.data?.message || 'Successfully registered for the event');
            const updatedEvent = {
                ...selectedEvent,
                my_registration_id: selectedEvent.my_registration_id || 'registered',
                registered_count: Number(selectedEvent.registered_count || 0) + 1
            };
            setSelectedEvent(updatedEvent);
            setEvents(current => current.map(event => event.id === updatedEvent.id ? updatedEvent : event));
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to register for this event');
        } finally {
            setEventRegistrationSubmitting(false);
        }
    };


    // Helpers
    const displayData = studentData || user;
    const get = (path, fallback = 'N/A') => displayData?.[path] || fallback;

    const normalizeFeeStatus = () => {
        const rawSource = displayData?.fee_status
            || (displayData?.student_data ? (displayData.student_data['Fee Status'] || displayData.student_data.fee_status) : '')
            || '';
        const raw = String(rawSource).trim().toLowerCase();
        const normalized = raw.replace(/\s+/g, '_');
        const isCompleted = normalized === 'completed' || normalized === 'no_due' || normalized === 'nodue' || raw.includes('complete') || raw.includes('paid');
        const isPartial = normalized === 'partially_completed' || normalized === 'permitted' || raw.includes('partial');
        if (isCompleted) return 'Completed';
        if (isPartial) return 'Partially Completed';
        return 'Pending';
    };

    const normalizeRegistrationStatus = () => {
        const rawSource = displayData?.registration_status
            || (displayData?.student_data ? (displayData.student_data['Registration Status'] || displayData.student_data.registration_status) : '')
            || '';
        const raw = String(rawSource).trim().toLowerCase();
        return raw === 'completed' ? 'Completed' : 'Pending';
    };

    const registrationLabel = normalizeRegistrationStatus();
    // User Request: If registration is completed, change fee status to 'Completed' (No Due) automatically
    const feeStatusLabel = registrationLabel === 'Completed' ? 'Completed' : normalizeFeeStatus();

    // Registration is considered fully complete if the registration status says so
    const isRegistrationCompleted = registrationLabel === 'Completed';
    const [showCrtRestrictionModal, setShowCrtRestrictionModal] = useState(false);
    const isRegPendingForCrt = (() => {
        const raw = displayData?.registration_status || user?.registration_status;
        if (!raw || String(raw).trim() === '') return false;
        return !isRegistrationPortalUnlocked(normalizeRegistrationOverallStatus(raw));
    })();
    const handleCrtNavigation = () => {
        if (isRegPendingForCrt) {
            setShowCrtRestrictionModal(true);
            return;
        }
        navigateToCrtApp('/student/dashboard');
    };

    // All portal menu items representing every function from the student menu
    const menuActions = useMemo(() => {
        return [
            {
                key: 'attendance',
                label: 'Attendance',
                path: '/student/attendance',
                image: '/mobile-screen-dashbaord-pngs/attendance.webp',
                icon: RiCheckboxCircleLine,
                iconBg: 'bg-[var(--success-light)]',
                iconColor: 'text-[var(--success)]',
                enabled: isEnabled('attendance')
            },
            {
                key: 'academic',
                label: 'Academic',
                path: '/student/academic-content',
                image: '/mobile-screen-dashbaord-pngs/academic.webp',
                icon: BookOpen,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--primary)]',
                enabled: isEnabled('academic')
            },
            {
                key: 'fees',
                label: 'Fees',
                path: '/student/fees',
                image: '/mobile-screen-dashbaord-pngs/fees.webp',
                icon: IndianRupee,
                iconBg: 'bg-[var(--danger-light)]',
                iconColor: 'text-[var(--danger)]',
                enabled: isEnabled('fees')
            },
            {
                key: 'timetable',
                label: 'Timetable',
                path: '/student/timetable',
                image: '/mobile-screen-dashbaord-pngs/timetable.webp',
                icon: Calendar,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--primary)]',
                enabled: isEnabled('timetable')
            },
            {
                key: 'internal-marks',
                label: 'Results',
                path: '/student/internal-marks',
                image: '/mobile-screen-dashbaord-pngs/results.webp',
                icon: FileText,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--info)]',
                enabled: isEnabled('internal-marks')
            },
            {
                key: 'examinations',
                label: 'Examinations',
                path: '/student/examinations',
                image: '/mobile-screen-dashbaord-pngs/results.webp',
                icon: RiFileList3Line,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--primary)]',
                enabled: isEnabled('examinations')
            },
            {
                key: 'library',
                label: 'Library',
                path: '/student/library',
                image: '/mobile-screen-dashbaord-pngs/resources.webp',
                icon: RiBook2Line,
                iconBg: 'bg-[var(--success-light)]',
                iconColor: 'text-[var(--success)]',
                enabled: isEnabled('library')
            },
            {
                key: 'semester-registration',
                label: 'Sem Reg.',
                path: '/student/semester-registration',
                image: '/mobile-screen-dashbaord-pngs/semester-registration.webp',
                icon: RiFileList3Line,
                iconBg: 'bg-[var(--warning-light)]',
                iconColor: 'text-[var(--warning)]',
                enabled: isEnabled('semester-registration')
            },
            {
                key: 'announcements',
                label: 'Updates',
                path: '/student/announcements',
                icon: Megaphone,
                iconBg: 'bg-[var(--warning-light)]',
                iconColor: 'text-[var(--warning)]',
                enabled: isEnabled('announcements')
            },
            {
                key: 'events',
                label: 'Events',
                path: '/student/events',
                icon: Award,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--secondary)]',
                enabled: isEnabled('events')
            },
            {
                key: 'clubs',
                label: 'Clubs',
                path: '/student/clubs',
                image: '/mobile-screen-dashbaord-pngs/clubs.webp',
                icon: Users,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--info)]',
                enabled: isEnabled('clubs')
            },
            {
                key: 'crt-portal',
                label: 'CRT Portal',
                isCrt: true,
                image: '/mobile-screen-dashbaord-pngs/crt-portal.webp',
                icon: RiBookOpenLine,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--primary)]',
                enabled: isEnabled('academic')
            },
            {
                key: 'services',
                label: 'Services',
                path: '/student/services',
                image: '/mobile-screen-dashbaord-pngs/services.webp',
                icon: RiServiceLine,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--accent)]',
                enabled: isEnabled('services')
            },
            {
                key: 'my-tickets',
                label: 'Maintenance',
                path: '/student/my-tickets',
                image: '/mobile-screen-dashbaord-pngs/my-tickets.webp',
                icon: RiTicketLine,
                iconBg: 'bg-[var(--success-light)]',
                iconColor: 'text-[var(--success)]',
                enabled: true
            },
            {
                key: 'internship',
                label: 'Internship',
                path: '/student/internship',
                image: '/mobile-screen-dashbaord-pngs/internship.webp',
                icon: RiMapPinLine,
                iconBg: 'bg-[var(--primary-light)]',
                iconColor: 'text-[var(--primary)]',
                enabled: hasInternship && isEnabled('internship')
            },
            {
                key: 'transport',
                label: 'Transport',
                path: '/student/transport',
                image: '/mobile-screen-dashbaord-pngs/transport.webp',
                icon: RiBusLine,
                iconBg: 'bg-[var(--warning-light)]',
                iconColor: 'text-[var(--warning)]',
                enabled: hasTransportPass && isEnabled('transport')
            },
            {
                key: 'hostel',
                label: 'Hostel',
                path: '/student/hostel',
                image: '/mobile-screen-dashbaord-pngs/hostel.webp',
                icon: RiBuilding4Line,
                iconBg: 'bg-[var(--warning-light)]',
                iconColor: 'text-[var(--warning)]',
                enabled: hasHostelAccount && isEnabled('hostel')
            },
            {
                key: 'scholarship',
                label: 'Scholarship',
                path: '/student/scholarship',
                image: '/mobile-screen-dashbaord-pngs/scholarship.webp',
                icon: RiAwardLine,
                iconBg: 'bg-[var(--danger-light)]',
                iconColor: 'text-[var(--danger)]',
                enabled: isEnabled('scholarship')
            },
            {
                key: 'feedback',
                label: 'Feedback',
                path: '/student/feedback',
                image: '/mobile-screen-dashbaord-pngs/feedback.webp',
                icon: RiQuestionAnswerLine,
                iconBg: 'bg-[var(--background)]',
                iconColor: 'text-[var(--text-secondary)]',
                enabled: isEnabled('feedback')
            }
        ].filter(item => item.enabled);
    }, [layoutSettings, hasInternship, hasTransportPass, hasHostelAccount]);

    // Mobile-app-matched Portals & Services carousel items (SDMS-Mobile-App)
    const mobileMenuActions = useMemo(() => {
        return [
            { key: 'attendance', label: 'Attendance', path: '/student/attendance', image: '/mobile-screen-dashbaord-pngs/attendance.webp', enabled: isEnabled('attendance') },
            { key: 'academic', label: 'Academic', path: '/student/academic-content', image: '/mobile-screen-dashbaord-pngs/academic.webp', enabled: isEnabled('academic') },
            { key: 'fees', label: 'Fees', path: '/student/fees', image: '/mobile-screen-dashbaord-pngs/fees.webp', enabled: isEnabled('fees') },
            { key: 'timetable', label: 'Timetable', path: '/student/timetable', image: '/mobile-screen-dashbaord-pngs/timetable.webp', enabled: isEnabled('timetable') },
            { key: 'internal-marks', label: 'Results', path: '/student/internal-marks', image: '/mobile-screen-dashbaord-pngs/results.webp', enabled: isEnabled('internal-marks') },
            { key: 'examinations', label: 'Examinations', path: '/student/examinations', image: '/mobile-screen-dashbaord-pngs/results.webp', enabled: isEnabled('examinations') },
            { key: 'library', label: 'Library', path: '/student/library', image: '/mobile-screen-dashbaord-pngs/resources.webp', enabled: isEnabled('library') },
            { key: 'semester-registration', label: 'Sem Reg.', path: '/student/semester-registration', image: '/mobile-screen-dashbaord-pngs/semester-registration.webp', enabled: isEnabled('semester-registration') },
            { key: 'clubs', label: 'Clubs', path: '/student/clubs', image: '/mobile-screen-dashbaord-pngs/clubs.webp', enabled: isEnabled('clubs') },
            { key: 'crt-portal', label: 'CRT Portal', isCrt: true, image: '/mobile-screen-dashbaord-pngs/crt-portal.webp', enabled: isEnabled('crt') },
            { key: 'services', label: 'Services', path: '/student/services', image: '/mobile-screen-dashbaord-pngs/services.webp', enabled: isEnabled('services') },
            { key: 'my-tickets', label: 'Complaints', path: '/student/my-tickets', image: '/mobile-screen-dashbaord-pngs/my-tickets.webp', enabled: isEnabled('my-tickets') },
            { key: 'internship', label: 'Internship', path: '/student/internship', image: '/mobile-screen-dashbaord-pngs/internship.webp', enabled: hasInternship && isEnabled('internship') },
            { key: 'transport', label: 'Transport', path: '/student/transport', image: '/mobile-screen-dashbaord-pngs/transport.webp', enabled: hasTransportPass && isEnabled('transport') },
            { key: 'hostel', label: 'Hostel', path: '/student/hostel', image: '/mobile-screen-dashbaord-pngs/hostel.webp', enabled: hasHostelAccount && isEnabled('hostel') },
            { key: 'scholarship', label: 'Scholarship', path: '/student/scholarship', image: '/mobile-screen-dashbaord-pngs/scholarship.webp', enabled: isEnabled('scholarship') },
            { key: 'feedback', label: 'Feedback', path: '/student/feedback', image: '/mobile-screen-dashbaord-pngs/feedback.webp', enabled: isEnabled('feedback') },
            { key: 'polls', label: 'Polls', path: '/student/announcements', image: '/mobile-screen-dashbaord-pngs/polls.webp', enabled: isEnabled('polls') },
        ].filter(item => item.enabled);
    }, [layoutSettings, hasInternship, hasTransportPass, hasHostelAccount]);

    const mobileGenderAvatar = useMemo(() => {
        const isFemale = genderAvatar.icon.includes('girl');
        return {
            icon: isFemale ? '/mobile-screen-dashbaord-pngs/girl-animated.webp' : '/mobile-screen-dashbaord-pngs/boy-animated.webp',
            alt: genderAvatar.alt,
        };
    }, [genderAvatar]);

    const mobileTodayAttendance = useMemo(() => {
        const now = new Date();
        const isSunday = now.getDay() === 0;
        const dateText = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        let rawStatus = (attendanceStats?.todayStatus || displayData?.today_attendance_status || 'not marked').toLowerCase();
        if (rawStatus === 'not marked yet') rawStatus = 'not marked';
        if (isSunday && (rawStatus === 'present' || rawStatus === 'not marked')) rawStatus = 'holiday';

        if (rawStatus === 'present') {
            return { status: 'Present', color: '#15803D', bg: '#EDFBF4', border: '#DCFCE7', dateText };
        }
        if (rawStatus === 'absent') {
            return { status: 'Absent', color: '#DC2626', bg: '#FEF2F2', border: '#FEE2E2', dateText };
        }
        if (rawStatus === 'holiday' || rawStatus === 'weekend' || rawStatus === 'no class work') {
            return { status: 'Holiday', color: '#D97706', bg: '#FEF3C7', border: '#FDE68A', dateText };
        }
        return { status: 'Active Session', color: '#0284C7', bg: '#F0F9FF', border: '#E0F2FE', dateText };
    }, [attendanceStats, displayData]);

    const mobileProgressInfo = useMemo(() => {
        const markedDays = (attendanceStats?.present || 0) + (attendanceStats?.absent || 0);
        if (!attendanceStats || markedDays === 0) {
            return { percentage: null, rating: 'No Data', color: '#64748B' };
        }
        const pct = Number(attendanceStats.percentage);
        if (isNaN(pct)) {
            return { percentage: null, rating: 'No Data', color: '#64748B' };
        }
        let rating = 'Good';
        let color = '#15803D';
        if (pct < 65) {
            rating = 'Low';
            color = '#DC2626';
        } else if (pct < 75) {
            rating = 'Average';
            color = '#D97706';
        }
        return { percentage: pct.toFixed(1), rating, color };
    }, [attendanceStats]);

    const mobileDisplayClubs = useMemo(() => {
        if (!Array.isArray(clubs) || clubs.length === 0) return [];
        const nonApproved = clubs.filter((c) => c.userStatus !== 'approved');
        return nonApproved.length > 0 ? nonApproved : clubs;
    }, [clubs]);

    // Helper function to truncate content to 1-2 lines
    const truncateContent = (text, maxLength = 150) => {
        if (!text) return '';
        // Remove extra whitespace and newlines
        const cleanText = text.replace(/\s+/g, ' ').trim();
        if (cleanText.length <= maxLength) return cleanText;
        // Find the last space before maxLength to avoid cutting words
        const truncated = cleanText.substring(0, maxLength);
        const lastSpace = truncated.lastIndexOf(' ');
        return lastSpace > 0 ? truncated.substring(0, lastSpace) + '...' : truncated + '...';
    };

    const closeAnnouncement = () => {
        if (currentAnnouncement) {
            const seenIds = JSON.parse(localStorage.getItem('seen_announcements') || '[]');
            // Convert all IDs to strings for consistent comparison
            const seenIdsStr = seenIds.map(id => String(id));
            const currentIdStr = String(currentAnnouncement.id);

            if (!seenIdsStr.includes(currentIdStr)) {
                // Store the original ID format (number or string) as it was
                seenIds.push(currentAnnouncement.id);
                localStorage.setItem('seen_announcements', JSON.stringify(seenIds));
            }
        }
        setShowAnnouncement(false);
        setCurrentAnnouncement(null);
    };

    const cleanEventDescription = (desc) => {
        if (!desc) return '';
        return String(desc).replace(/\[.*?\]\s*/g, '').trim();
    };

    const formatTime = (timeStr) => {
        if (!timeStr) return '';
        // Handle "09:30:00" or "09:30"
        const [hours, minutes] = timeStr.split(':');
        let h = parseInt(hours, 10);
        const ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12;
        h = h ? h : 12; // the hour '0' should be '12'
        return `${h}:${minutes} ${ampm}`;
    };

    const formatShortDate = (dateStr) => {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
    };

    const getStatusColor = (status) => {
        switch (status) {
            case 'completed': return 'bg-[var(--success-light)] text-success';
            case 'ready_to_collect': return 'bg-[var(--primary-light)] text-secondary';
            case 'pending': return 'bg-[var(--warning-light)] text-warning';
            default: return 'bg-background text-sub';
        }
    };

    if (loading) {
        return (
            <>
                {/* Mobile Loading Skeleton (Exact SDMS-Mobile-App Replica) */}
                <div className="md:hidden -mx-2 sm:-mx-4 px-4 max-[359px]:px-3 pt-4 pb-6 bg-[#F8FAFC] max-w-[720px] mx-auto animate-pulse">
                    <div className="rounded-[20px] bg-[#1E3A8A]/90 p-4 mb-[14px] flex items-center justify-between">
                        <div className="space-y-2.5 flex-1">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-full bg-white/20 shrink-0" />
                                <div className="space-y-1.5 flex-1">
                                    <div className="h-4 w-3/4 rounded bg-white/25" />
                                    <div className="h-3 w-1/2 rounded bg-white/20" />
                                </div>
                            </div>
                            <div className="flex gap-1.5">
                                <div className="h-[22px] w-[85px] rounded-[11px] bg-white/20" />
                                <div className="h-[22px] w-[95px] rounded-[11px] bg-white/20" />
                            </div>
                        </div>
                        <div className="w-20 h-[90px] rounded-[16px] bg-white/15 ml-2 shrink-0" />
                    </div>
                    <div className="grid grid-cols-2 gap-[10px] mb-4">
                        <div className="rounded-[14px] bg-white border border-[#E2E8F0] p-[10px] space-y-2">
                            <div className="h-2.5 w-2/3 rounded bg-slate-200" />
                            <div className="h-5 w-3/4 rounded bg-slate-200" />
                            <div className="h-2.5 w-1/2 rounded bg-slate-100" />
                        </div>
                        <div className="rounded-[14px] bg-white border border-[#E2E8F0] p-[10px] space-y-2">
                            <div className="h-2.5 w-2/3 rounded bg-slate-200" />
                            <div className="h-5 w-1/2 rounded bg-slate-200" />
                            <div className="h-2.5 w-1/2 rounded bg-slate-100" />
                        </div>
                    </div>
                    <div className="h-4 w-32 rounded bg-slate-200 mb-3" />
                    <div className="flex gap-3 overflow-hidden mb-5">
                        {[1, 2, 3, 4].map((i) => (
                            <div key={i} className="flex flex-col items-center gap-1.5 shrink-0 w-[72px]">
                                <div className="w-16 h-16 rounded-full bg-slate-200" />
                                <div className="h-2.5 w-12 rounded bg-slate-200" />
                            </div>
                        ))}
                    </div>
                    <div className="h-[110px] rounded-[20px] bg-slate-200 mb-5" />
                    <div className="h-[180px] rounded-[20px] bg-slate-200" />
                </div>

                {/* Desktop Loading Skeleton (Unchanged) */}
                <div className="hidden md:block space-y-4 sm:space-y-5 lg:space-y-5 w-full animate-pulse relative z-0 pb-8">
                <div className="rounded-2xl p-4 sm:p-5 lg:p-6 bg-[var(--primary-light)] border border-info min-h-[5.5rem] sm:h-32 lg:h-36 flex items-center">
                    <div className="flex items-center gap-3.5 sm:gap-5 w-full">
                        <SkeletonBox height="h-16 w-16 sm:h-20 sm:w-20 lg:h-[4.5rem] lg:w-[4.5rem]" className="rounded-xl lg:rounded-2xl shrink-0" />
                        <div className="flex-1 space-y-2">
                            <SkeletonBox height="h-6 sm:h-8" width="w-48 max-w-xs" />
                            <SkeletonBox height="h-3 sm:h-4" width="w-32 max-w-[160px]" />
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-6">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className={`rounded-xl lg:rounded-2xl p-4 lg:p-5 bg-surface shadow-md border border-border flex flex-col justify-center min-h-[100px] lg:min-h-[7.5rem] ${i === 3 ? 'col-span-2 lg:col-span-1' : ''}`}>
                            <SkeletonBox height="h-3" width="w-24" className="mb-4" />
                            <SkeletonBox height="h-10 sm:h-12" width="w-20" />
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                    <div className="lg:col-span-8 flex flex-col gap-4 sm:gap-6">
                        <div className="bg-surface rounded-xl lg:rounded-2xl shadow-md lg:shadow-lg shadow-info/10 border border-[var(--primary-light)] p-4 sm:p-5 lg:p-5 min-h-[200px]">
                            <SkeletonBox height="h-4" width="w-40" className="mb-6" />
                            <div className="flex gap-4 overflow-hidden">
                                <SkeletonBox height="h-28 sm:h-32" width="w-[160px] sm:w-[200px]" className="rounded-[1.8rem] shrink-0" />
                                <SkeletonBox height="h-28 sm:h-32" width="w-[160px] sm:w-[200px]" className="rounded-[1.8rem] shrink-0" />
                                <SkeletonBox height="h-28 sm:h-32" width="w-[160px] sm:w-[200px]" className="rounded-[1.8rem] shrink-0 hidden sm:block" />
                            </div>
                        </div>
                        <div className="bg-surface rounded-xl lg:rounded-2xl shadow-md lg:shadow-lg shadow-info/10 border border-[var(--primary-light)] p-4 sm:p-5 lg:p-5">
                            <SkeletonBox height="h-4" width="w-48" className="mb-6" />
                            <div className="space-y-3">
                                <SkeletonCard />
                                <SkeletonCard />
                            </div>
                        </div>
                    </div>
                    <div className="lg:col-span-4 flex flex-col gap-4 sm:gap-6">
                        <div className="bg-surface rounded-xl lg:rounded-2xl shadow-md lg:shadow-lg shadow-info/10 border border-[var(--primary-light)] p-5 sm:p-6 min-h-[180px]">
                            <SkeletonBox height="h-4" width="w-32" className="mb-4" />
                            <div className="space-y-3">
                                <SkeletonBox height="h-14" width="w-full" className="rounded-xl" />
                                <SkeletonBox height="h-14" width="w-full" className="rounded-xl" />
                            </div>
                        </div>
                        <div className="bg-surface rounded-xl lg:rounded-2xl shadow-md lg:shadow-lg shadow-info/10 border border-[var(--primary-light)] p-5 sm:p-6 min-h-[160px]">
                            <SkeletonBox height="h-4" width="w-36" className="mb-4" />
                            <SkeletonBox height="h-10" width="w-full" className="rounded-xl" />
                        </div>
                    </div>
                </div>
            </div>
            </>
        );
    }

    return (
        <div className="space-y-4 sm:space-y-5 lg:space-y-5 w-full max-w-none animate-fade-in relative z-0 pb-8 lg:pb-10">
            {/* Announcement Popup */}
            {showAnnouncement && currentAnnouncement && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden animate-scale-in flex flex-col md:flex-row">
                        {currentAnnouncement.image_url && (
                            <div className="md:w-7/12 h-48 sm:h-64 md:h-auto relative bg-surface shrink-0 flex items-center justify-center">
                                <img
                                    src={currentAnnouncement.image_url}
                                    alt="Announcement"
                                    className="w-full h-full object-contain absolute inset-0"
                                />
                            </div>
                        )}
                        <div className="p-4 sm:p-6 md:p-8 flex flex-col flex-1 bg-surface">
                            <h3 className="text-xl sm:text-2xl font-bold text-main mb-3 sm:mb-4 leading-tight shrink-0">{currentAnnouncement.title}</h3>
                            <div className="text-sub mb-4 sm:mb-6 text-sm sm:text-base leading-relaxed" style={{
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis'
                            }}>
                                {truncateContent(currentAnnouncement.content, 120)}
                            </div>
                            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 shrink-0">
                                <button
                                    onClick={() => {
                                        closeAnnouncement();
                                        navigate('/student/announcements');
                                    }}
                                    className="flex-1 py-3 sm:py-3.5 bg-info text-white rounded-xl font-bold hover:bg-info cursor-pointer shadow-lg transform active:scale-[0.98] text-sm sm:text-base flex items-center justify-center gap-2"
                                >
                                    <FileText size={18} />
                                    Read More
                                </button>
                                <button
                                    onClick={closeAnnouncement}
                                    className="flex-1 py-3 sm:py-3.5 bg-background text-sub rounded-xl font-bold hover:bg-background transition-colors cursor-pointer transform active:scale-[0.98] text-sm sm:text-base"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Event Details Modal */}
            {showEventModal && selectedEvent && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
                    <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-scale-in relative border border-border max-h-[78vh] max-h-[78dvh] flex flex-col my-auto">
                        <button
                            onClick={() => setShowEventModal(false)}
                            className="absolute top-3 right-3 p-1.5 bg-black/20 hover:bg-black/40 text-white rounded-full transition-colors z-20 shadow-md backdrop-blur-md cursor-pointer"
                            title="Close"
                        >
                            <X size={18} />
                        </button>

                        <div className="bg-info px-4 py-3 sm:px-5 sm:py-4 text-white relative overflow-hidden shrink-0">
                            <div className="relative z-10 space-y-1.5 pr-6">
                                <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded-full bg-[var(--surface)]/20 text-[9px] font-semibold backdrop-blur-sm border border-surface uppercase tracking-wide">
                                        {selectedEvent.event_type}
                                    </span>
                                </div>
                                <h3 className="text-sm sm:text-lg font-bold leading-snug break-words">{selectedEvent.title}</h3>
                                <div className="flex items-center gap-2 text-white/90 text-[11px] sm:text-xs">
                                    <div className="flex items-center gap-1">
                                        <Calendar size={13} />
                                        <span>{new Date(selectedEvent.event_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="p-3 sm:p-4 space-y-3 overflow-y-auto flex-1 custom-scrollbar">
                            <div className="grid grid-cols-2 gap-2">
                                <div className="bg-background p-2 sm:p-2.5 rounded-lg border border-border">
                                    <p className="text-[9px] text-muted-text uppercase tracking-wider mb-0.5 font-semibold">Start Time</p>
                                    <div className="flex items-center gap-1.5 text-main font-medium text-[11px] sm:text-xs">
                                        <Clock size={14} className="text-accent-dark" />
                                        {selectedEvent.start_time ? formatTime(selectedEvent.start_time) : 'All Day'}
                                    </div>
                                </div>
                                <div className="bg-background p-2 sm:p-2.5 rounded-lg border border-border">
                                    <p className="text-[9px] text-muted-text uppercase tracking-wider mb-0.5 font-semibold">End Time</p>
                                    <div className="flex items-center gap-1.5 text-main font-medium text-[11px] sm:text-xs">
                                        <Clock size={14} className="text-accent-dark" />
                                        {selectedEvent.end_time ? formatTime(selectedEvent.end_time) : 'N/A'}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h4 className="text-[9px] font-bold text-main mb-1 uppercase tracking-wide">Description</h4>
                                <div className="bg-background p-2.5 rounded-lg border border-border max-h-20 overflow-y-auto custom-scrollbar">
                                    <p className="text-sub text-[11px] leading-relaxed whitespace-pre-wrap">
                                        {cleanEventDescription(selectedEvent.description) || 'No description provided.'}
                                    </p>
                                </div>
                            </div>

                            {Boolean(selectedEvent.requires_registration) && (
                                <section className="rounded-xl border border-[var(--primary-light)] bg-[var(--primary-light)] p-3 space-y-2.5">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h4 className="flex items-center gap-1.5 text-xs font-bold text-main">
                                                <Ticket size={14} className="text-primary" /> Event Registration
                                            </h4>
                                            <p className="mt-0.5 text-[10px] text-muted-text">
                                                {selectedEvent.registered_count || 0}
                                                {selectedEvent.max_seats ? ` of ${selectedEvent.max_seats} seats filled` : ' registered'}
                                            </p>
                                        </div>
                                        {selectedEvent.registration_deadline && (
                                            <span className="text-right text-[9px] font-semibold text-muted-text">
                                                Deadline<br />
                                                {new Date(selectedEvent.registration_deadline).toLocaleString()}
                                            </span>
                                        )}
                                    </div>

                                    {selectedEvent.my_registration_id ? (
                                        <div className="rounded-lg border border-[var(--success-light)] bg-[var(--success-light)] p-2.5 text-[11px] font-semibold text-success">
                                            You are registered for this event.
                                        </div>
                                    ) : (
                                        <form onSubmit={handleEventRegistration} className="space-y-2.5">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
                                                {parseEventRegistrationFields(selectedEvent.registration_form_fields).map((field, index) => (
                                                    <label key={field.id || index} className="block min-w-0 text-[10px] font-semibold text-sub">
                                                        {field.label}{field.required && <span className="text-danger"> *</span>}
                                                        {field.type === 'textarea' ? (
                                                            <textarea
                                                                required={Boolean(field.required)}
                                                                value={eventRegistrationResponses[field.id || field.label] || ''}
                                                                onChange={e => setEventRegistrationResponses(current => ({
                                                                    ...current,
                                                                    [field.id || field.label]: e.target.value
                                                                }))}
                                                                rows={3}
                                                                className="mt-0.5 w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-xs font-normal"
                                                            />
                                                        ) : (
                                                            <input
                                                                required={Boolean(field.required)}
                                                                value={eventRegistrationResponses[field.id || field.label] || ''}
                                                                onChange={e => setEventRegistrationResponses(current => ({
                                                                    ...current,
                                                                    [field.id || field.label]: e.target.value
                                                                }))}
                                                                className="mt-0.5 w-full rounded-lg border border-border bg-surface px-2 py-1.5 text-xs font-normal"
                                                            />
                                                        )}
                                                    </label>
                                                ))}
                                            </div>
                                            {selectedEvent.registration_deadline && new Date(selectedEvent.registration_deadline) < new Date() ? (
                                                <p className="rounded-lg bg-[var(--danger-light)] p-3 text-xs font-semibold text-danger">Registration deadline has passed.</p>
                                            ) : selectedEvent.max_seats && Number(selectedEvent.registered_count) >= Number(selectedEvent.max_seats) ? (
                                                <p className="rounded-lg bg-[var(--danger-light)] p-3 text-xs font-semibold text-danger">Registration is full.</p>
                                            ) : (
                                                <button
                                                    type="submit"
                                                    disabled={eventRegistrationSubmitting}
                                                    className="w-full rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50"
                                                >
                                                    {eventRegistrationSubmitting ? 'Please wait…' : 'Register for Event'}
                                                </button>
                                            )}
                                        </form>
                                    )}
                                </section>
                            )}

                            <div className="pt-2 border-t border-border flex justify-end">
                                <button
                                    onClick={() => setShowEventModal(false)}
                                    className="px-4 py-1.5 bg-info text-white rounded-lg font-bold hover:bg-info transition-colors shadow-md text-[10px] uppercase tracking-wider"
                                >
                                    Close Details
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Birthday Modal */}
            {showBirthday && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
                    <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-bounce-in relative text-center pb-8 border-4 border-[var(--warning-light)]">
                        <button
                            onClick={() => setShowBirthday(false)}
                            className="absolute top-2 right-2 p-2 rounded-full hover:bg-background transition-colors z-20 text-muted-text"
                        >
                            <X size={20} />
                        </button>

                        {/* Confetti Background/Header */}
                        <div className="bg-gradient-to-b from-warning to-[var(--warning-light)] h-32 w-full relative flex items-center justify-center overflow-hidden">
                            <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(var(--warning) 2px, transparent 2px)', backgroundSize: '20px 20px' }}></div>
                            <div className="text-6xl animate-pulse">🎂</div>
                        </div>

                        <div className="px-6 -mt-10 relative z-10">
                            <div className="bg-surface rounded-full p-2 w-24 h-24 mx-auto shadow-lg flex items-center justify-center border-4 border-surface mb-4">
                                <span className="text-4xl">🥳</span>
                            </div>

                            <h2 className="text-2xl font-bold text-main mb-2">Happy Birthday!</h2>
                            <p className="text-sub mb-6 font-medium">
                                {displayData?.student_name?.split(' ')[0]}, wishing you a fantastic day filled with joy and success! 🎈
                            </p>

                            <button
                                onClick={() => setShowBirthday(false)}
                                className="w-full py-3 bg-warning text-white rounded-xl font-bold shadow-md hover:shadow-lg hover:-translate-y-1 transition-all duration-300 text-lg"
                            >
                                Thank You!
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Verify Profile Dialog */}
            <VerifyProfileDialog
                isOpen={showVerifyProfile}
                onClose={() => setShowVerifyProfile(false)}
                studentData={displayData}
            />

            {/* Mobile View (Exact SDMS-Mobile-App Dashboard Replica) */}
            <div className="md:hidden -mx-2 sm:-mx-4 px-4 max-[359px]:px-3 pt-4 pb-6 bg-[#F8FAFC] max-w-[720px] mx-auto">
                {/* 1. STUDENT ACADEMIC INFO BANNER */}
                <div
                    onClick={() => navigate('/student/profile')}
                    className="relative overflow-hidden rounded-[20px] bg-[#1E3A8A] p-4 mb-[14px] shadow-[0_4px_10px_rgba(30,58,138,0.15)] cursor-pointer active:opacity-95"
                >
                    {/* Character Illustration Layered on Right */}
                    <div className="pointer-events-none absolute -right-1 -bottom-1.5 w-[135px] h-[115%] flex items-end justify-end z-[1]">
                        <img
                            src={mobileGenderAvatar.icon}
                            alt={mobileGenderAvatar.alt}
                            loading="eager"
                            decoding="sync"
                            className="w-full h-full object-contain opacity-95"
                        />
                    </div>

                    {/* Left Content */}
                    <div className="relative z-[2] max-w-[68%]">
                        <div className="flex items-center gap-3 mb-[10px]">
                            <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center overflow-hidden border-2 border-white/40 shrink-0">
                                {displayData?.student_photo || user?.student_photo ? (
                                    <img
                                        src={displayData?.student_photo || user?.student_photo}
                                        alt="Profile"
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <User size={24} color="#1E3A8A" />
                                )}
                            </div>
                            <div className="flex-1 min-w-0 text-left">
                                <h1 className="text-white text-[17px] font-bold tracking-[-0.2px] truncate leading-tight">
                                    {displayData?.student_name || user?.name || 'Student'}
                                </h1>
                                <p className="text-white/85 text-[11.5px] font-semibold mt-0.5 truncate leading-tight">
                                    {(displayData?.course || user?.course) && (displayData?.branch || user?.branch)
                                        ? `${displayData?.course || user?.course} - ${displayData?.branch || user?.branch}`
                                        : (displayData?.course || user?.course || displayData?.branch || user?.branch || 'Student')}
                                </p>
                            </div>
                        </div>

                        {/* Badges Row */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <Link
                                to="/student/semester-registration"
                                onClick={(e) => e.stopPropagation()}
                                className={`inline-flex items-center gap-1 px-2 py-[3px] rounded-[12px] text-[10px] font-bold active:opacity-75 ${
                                    isRegistrationCompleted
                                        ? 'bg-[#DCFCE7] text-[#15803D]'
                                        : 'bg-[#FEE2E2] text-[#DC2626]'
                                }`}
                            >
                                <CheckCircle2 size={11} color={isRegistrationCompleted ? '#15803D' : '#DC2626'} />
                                <span>{isRegistrationCompleted ? 'Registered' : 'Not Completed'}</span>
                            </Link>

                            <span className="inline-flex items-center gap-1 px-2 py-[3px] rounded-[12px] bg-[#DBEAFE] text-[#1D4ED8] text-[10px] font-bold">
                                <CheckCircle2 size={11} color="#1D4ED8" />
                                <span>Profile {isProfileVerified ? '100%' : '90%'}</span>
                            </span>
                        </div>
                    </div>
                </div>

                {/* 2. SIDE-BY-SIDE METRICS: TODAY'S ATTENDANCE & OVERALL ATTENDANCE */}
                {isEnabled('attendance') && (
                    <div className="grid grid-cols-2 gap-[10px] mb-4">
                        {/* Card 1: Today's Attendance */}
                        <button
                            type="button"
                            onClick={() => navigate('/student/attendance')}
                            className="min-w-0 rounded-[14px] border p-[10px] text-left cursor-pointer active:opacity-80"
                            style={{
                                backgroundColor: mobileTodayAttendance.bg,
                                borderColor: mobileTodayAttendance.border,
                            }}
                        >
                            <div
                                className="mb-1 text-[11px] font-bold truncate"
                                style={{ color: mobileTodayAttendance.color }}
                            >
                                Today's Attendance
                            </div>
                            <div className="flex items-end justify-between gap-1">
                                <div className="flex-1 min-w-0">
                                    <p
                                        className="text-[18px] max-[359px]:text-[15px] font-bold tracking-[-0.3px] leading-tight truncate"
                                        style={{ color: mobileTodayAttendance.color }}
                                    >
                                        {mobileTodayAttendance.status}
                                    </p>
                                    <div className="flex items-center gap-0.5 mt-0.5">
                                        <ChevronRight size={10} color={mobileTodayAttendance.color} className="shrink-0" />
                                        <span
                                            className="text-[10px] font-bold truncate"
                                            style={{ color: mobileTodayAttendance.color }}
                                        >
                                            {mobileTodayAttendance.dateText}
                                        </span>
                                    </div>
                                </div>
                                <div
                                    className="w-7 h-7 rounded-[14px] border flex items-center justify-center shrink-0"
                                    style={{
                                        backgroundColor: mobileTodayAttendance.border,
                                        borderColor: mobileTodayAttendance.border,
                                    }}
                                >
                                    <Calendar size={15} color={mobileTodayAttendance.color} />
                                </div>
                            </div>
                        </button>

                        {/* Card 2: Overall Attendance */}
                        <button
                            type="button"
                            onClick={() => navigate('/student/attendance')}
                            className="min-w-0 rounded-[14px] border border-[#EDE9FE] bg-[#F6F5FF] p-[10px] text-left cursor-pointer active:opacity-80"
                        >
                            <div className="mb-1 text-[11px] font-bold text-[#6D28D9] truncate">
                                Overall Attendance
                            </div>
                            <div className="flex items-end justify-between gap-1">
                                <div className="flex-1 min-w-0">
                                    <p
                                        className="text-[18px] max-[359px]:text-[15px] font-bold tracking-[-0.3px] leading-tight truncate"
                                        style={{ color: mobileProgressInfo.color }}
                                    >
                                        {mobileProgressInfo.percentage === null ? '—' : `${mobileProgressInfo.percentage}%`}
                                    </p>
                                    <div className="flex items-center gap-0.5 mt-0.5">
                                        <ChevronRight size={10} color="#6D28D9" className="shrink-0" />
                                        <span
                                            className="text-[10px] font-bold truncate"
                                            style={{ color: mobileProgressInfo.color }}
                                        >
                                            {mobileProgressInfo.rating} Rating
                                        </span>
                                    </div>
                                </div>
                                <div className="w-7 h-7 rounded-[14px] bg-[#EDE9FE] border border-[#DDD6FE] flex items-center justify-center shrink-0">
                                    <BarChart3 size={15} color="#6D28D9" />
                                </div>
                            </div>
                        </button>
                    </div>
                )}

                {/* 3. DYNAMIC SDMS PORTALS & SERVICES */}
                {isOffline && (
                    <div className="mb-4 flex items-center justify-between gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                        <div className="flex items-center gap-2 min-w-0">
                            <WifiOff size={15} className="text-red-600 shrink-0" />
                            <span className="font-semibold leading-snug">
                                No internet connection. Connect to the internet to load updates.
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={retryNetwork}
                            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-600"
                        >
                            <RefreshCw size={11} />
                            <span>Retry</span>
                        </button>
                    </div>
                )}
                <div className="flex items-center justify-between mb-3">
                    <h2 className="text-[15px] font-bold text-[#1E293B]">Portals &amp; Services</h2>
                </div>

                <div
                    className="flex items-start gap-3 overflow-x-auto no-scrollbar py-1 mb-5 scroll-smooth"
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                >
                    {mobileMenuActions.map((action) => {
                        const content = (
                            <div className="w-[72px] flex flex-col items-center shrink-0 cursor-pointer active:opacity-75">
                                <div className="w-16 h-16 rounded-full bg-white border border-[#E2E8F0] shadow-[0_2px_4px_rgba(0,0,0,0.05)] flex items-center justify-center">
                                    <img
                                        src={action.image}
                                        alt={action.label}
                                        className="w-[50px] h-[50px] object-contain"
                                    />
                                </div>
                                <span className="text-[11px] font-bold text-[#334155] text-center mt-1.5 w-full truncate leading-tight">
                                    {action.label}
                                </span>
                            </div>
                        );

                        if (action.isCrt) {
                            return (
                                <button
                                    key={action.key}
                                    type="button"
                                    onClick={handleCrtNavigation}
                                    className="shrink-0"
                                >
                                    {content}
                                </button>
                            );
                        }

                        return (
                            <Link key={action.key} to={action.path} className="shrink-0">
                                {content}
                            </Link>
                        );
                    })}
                </div>

                {/* 4. CAMPUS EVENTS SECTION */}
                {isEnabled('announcements') && feedItems.length > 0 && (
                    <div className="mb-5">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-[15px] font-bold text-[#1E293B]">Campus Events</h2>
                            <Link
                                to="/student/announcements?tab=events"
                                className="flex items-center gap-1 text-[12px] font-bold text-[#2563EB]"
                            >
                                <span>View All</span>
                                <ArrowRight size={13} color="#2563EB" />
                            </Link>
                        </div>

                        <div
                            className="flex items-stretch gap-3 overflow-x-auto no-scrollbar py-0.5 scroll-smooth"
                            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                        >
                            {feedItems.map((item) => {
                                const isPoll = item.type === 'poll';
                                const isEvent = item.type === 'event';
                                const data = item.data;
                                const title = isPoll ? data.question : data.title;
                                const dateRaw = isEvent ? data.event_date : data.created_at;
                                const dateFormatted = dateRaw && !isNaN(new Date(dateRaw).getTime())
                                    ? new Date(dateRaw).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                                    : (isEvent ? 'Upcoming' : 'Recent');
                                const categoryLabel = isEvent
                                    ? String(data.event_type || 'EVENT').toUpperCase()
                                    : isPoll
                                    ? 'POLL'
                                    : String(data.category || 'ANNOUNCEMENT').toUpperCase();

                                return (
                                    <div
                                        key={`${item.type}-${data.id}`}
                                        onClick={() => {
                                            if (isPoll) navigate('/student/announcements');
                                            else if (isEvent) openEventDetails(data);
                                            else {
                                                setCurrentAnnouncement(data);
                                                setShowAnnouncement(true);
                                            }
                                        }}
                                        className="w-[220px] shrink-0 bg-white rounded-[12px] border border-[#E2E8F0] overflow-hidden flex flex-col justify-between cursor-pointer active:opacity-85"
                                    >
                                        <div>
                                            <div className="w-full h-[110px] bg-[#0F172A] relative overflow-hidden flex items-center justify-center p-1">
                                                {isEvent ? (
                                                    <EventPoster event={data} className="!object-contain" />
                                                ) : (
                                                    <img
                                                        src={data.image_url || '/event-poster-default.svg'}
                                                        alt={title}
                                                        className="w-full h-full object-contain"
                                                        onError={(e) => {
                                                            if (!e.currentTarget.src.endsWith('/event-poster-default.svg')) {
                                                                e.currentTarget.src = '/event-poster-default.svg';
                                                            }
                                                        }}
                                                    />
                                                )}
                                            </div>

                                            <div className="p-[10px]">
                                                <h4 className="text-[12px] font-bold text-[#1E293B] leading-[16px] line-clamp-2">
                                                    {title}
                                                </h4>
                                                <div className="flex items-center justify-between gap-1.5 mt-1.5">
                                                    <div className="flex items-center gap-1 text-[10px] text-[#64748B] truncate">
                                                        <Clock size={11} color="#94A3B8" className="shrink-0" />
                                                        <span>{dateFormatted}</span>
                                                    </div>
                                                    <span
                                                        className="px-1.5 py-[2.5px] rounded-[5px] text-[8.5px] font-bold tracking-[0.3px] uppercase shrink-0"
                                                        style={{
                                                            backgroundColor: isEvent ? '#F3E8FF' : '#EEF2FF',
                                                            color: isEvent ? '#7E22CE' : '#4338CA',
                                                        }}
                                                    >
                                                        {categoryLabel}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="px-[10px] py-2 border-t border-[#F1F5F9] flex items-center justify-between">
                                            <span className="text-[11px] font-semibold text-[#2563EB]">
                                                Read Update
                                            </span>
                                            <ArrowRight size={12} color="#2563EB" />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* 5. EXPLORE LEARN BUILD BANNER */}
                <div
                    onClick={() => navigate('/student/clubs')}
                    className="mb-4 rounded-[20px] overflow-hidden shadow-[0_4px_8px_rgba(30,58,138,0.16)] cursor-pointer active:opacity-90"
                >
                    <div
                        className="w-full min-h-[110px] rounded-[20px] overflow-hidden bg-cover bg-center flex items-center"
                        style={{
                            backgroundImage: `url('/mobile-screen-dashbaord-pngs/learn-build.webp')`,
                        }}
                    >
                        <div
                            className="w-full min-h-[110px] py-[18px] px-[18px] flex items-center justify-between"
                            style={{
                                background: 'linear-gradient(to right, rgba(3, 14, 45, 0.78) 0%, rgba(3, 14, 45, 0.38) 55%, rgba(3, 14, 45, 0) 100%)',
                            }}
                        >
                            <div className="flex-1 pr-2.5">
                                <h3 className="text-white text-[17px] font-bold leading-[22px] tracking-[-0.2px] truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]">
                                    Explore Learn Build
                                </h3>
                                <p className="text-white/92 text-[12px] mt-1 leading-[16.5px] font-medium drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]">
                                    Join Clubs, Workshops<br />and Maker Space
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 6. CLUBS TO JOIN SECTION */}
                {isEnabled('clubs') && (
                    <div className="mb-5">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-1.5">
                                <h2 className="text-[15px] font-bold text-[#1E293B]">Clubs to Join</h2>
                                {mobileDisplayClubs.length > 0 && (
                                    <span className="bg-[#EFF6FF] text-[#1D4ED8] text-[10px] font-bold px-2 py-0.5 rounded-[10px]">
                                        {mobileDisplayClubs.length} Available
                                    </span>
                                )}
                            </div>
                            <Link
                                to="/student/clubs"
                                className="flex items-center gap-1 text-[12px] font-bold text-[#2563EB]"
                            >
                                <span>View All</span>
                                <ArrowRight size={13} color="#2563EB" />
                            </Link>
                        </div>

                        <div
                            className="flex items-stretch gap-3 overflow-x-auto no-scrollbar py-0.5 scroll-smooth"
                            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                        >
                            {mobileDisplayClubs.length > 0 ? (
                                mobileDisplayClubs.map((club) => (
                                    <div
                                        key={club.id}
                                        onClick={() => navigate('/student/clubs', { state: { selectedClubId: club.id } })}
                                        className="w-[225px] shrink-0 bg-white rounded-[16px] border border-[#E2E8F0] overflow-hidden cursor-pointer flex flex-col justify-between active:opacity-85"
                                    >
                                        <div>
                                            <div className="relative w-full h-[110px] bg-[#0F172A] overflow-hidden flex items-center justify-center p-1">
                                                <img
                                                    src={club.image_url || '/mobile-screen-dashbaord-pngs/campo-logo.png'}
                                                    alt={club.name}
                                                    className={`w-full h-full object-contain ${!club.image_url ? 'opacity-85' : ''}`}
                                                    onError={(e) => {
                                                        if (!e.currentTarget.src.endsWith('/mobile-screen-dashbaord-pngs/campo-logo.png')) {
                                                            e.currentTarget.src = '/mobile-screen-dashbaord-pngs/campo-logo.png';
                                                        }
                                                    }}
                                                />
                                                <div
                                                    className="absolute top-2 right-2 flex items-center gap-1 px-2 py-[3px] rounded-[12px] z-[2]"
                                                    style={{
                                                        backgroundColor: club.userStatus === 'pending' ? '#B45309' : '#10B981',
                                                    }}
                                                >
                                                    {club.userStatus === 'pending' ? (
                                                        <Clock size={10} color="#FFFFFF" />
                                                    ) : (
                                                        <Sparkles size={10} color="#FFFFFF" />
                                                    )}
                                                    <span className="text-white text-[9px] font-bold tracking-[0.3px] uppercase leading-none">
                                                        {club.userStatus === 'pending' ? 'PENDING' : 'OPEN TO JOIN'}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="p-[10px]">
                                                <h4 className="text-[13px] font-bold text-[#1E293B] truncate mb-1">
                                                    {club.name}
                                                </h4>
                                                <p className="text-[11px] text-[#64748B] leading-[15px] line-clamp-2 mb-2.5">
                                                    {club.description || 'Join activities, workshops, and build skills.'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="px-[10px] pb-[10px]">
                                            <div className="flex items-center justify-between border-t border-[#F1F5F9] pt-2">
                                                <span className="text-[10px] text-[#64748B] font-semibold">
                                                    {club.memberCount || club.member_count || 0} Members
                                                </span>
                                                <span
                                                    className={`px-2.5 py-1 rounded-[6px] text-[10px] font-bold ${
                                                        club.userStatus === 'pending'
                                                            ? 'bg-[#DCFCE7] text-[#15803D]'
                                                            : 'bg-[#1E3A8A] text-white'
                                                    }`}
                                                >
                                                    {club.userStatus === 'pending' ? 'Pending' : 'View & Join'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="w-full p-[18px] rounded-[16px] bg-white border border-dashed border-[#CBD5E1] flex flex-col items-center justify-center text-center">
                                    <Users size={24} color="#94A3B8" />
                                    <p className="text-[13px] font-bold text-[#475569] mt-1.5">No Clubs Available</p>
                                    <p className="text-[11px] text-[#94A3B8] mt-0.5">
                                        Campus student clubs will appear here once active.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* 7. ANY ISSUES BUDDY? - REPORT US SECTION */}
                {isEnabled('my-tickets') && (
                    <div className="mb-5">
                        <div
                            onClick={() => navigate('/student/my-tickets')}
                            className="bg-white rounded-[20px] border-[1.5px] border-[#E2E8F0] shadow-[0_4px_12px_rgba(30,58,138,0.08)] mb-2 overflow-hidden cursor-pointer active:opacity-90"
                        >
                            <div className="relative w-full h-[150px] bg-[#1E3A8A] overflow-hidden">
                                <img
                                    src="/mobile-screen-dashbaord-pngs/maintenance-report.webp"
                                    alt="Any Issues Buddy"
                                    className="w-full h-full object-cover"
                                />
                                <div className="absolute inset-0 px-5 py-4 flex items-center justify-start bg-[#0F172A]/32">
                                    <h3 className="text-[23px] font-bold text-white text-left leading-[29px] tracking-[-0.4px] drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
                                        Any Issues<br />Buddy?
                                    </h3>
                                </div>
                            </div>

                            <div className="p-4 flex flex-col gap-3">
                                <p className="text-[12px] text-[#64748B] leading-[18px]">
                                    Spot something that needs fixing on campus? Flag it in seconds and track real-time resolution right from your pocket.
                                </p>

                                <div className="flex items-center justify-center gap-1.5 bg-[#1E3A8A] py-3 px-4 rounded-[12px]">
                                    <span className="text-white text-[13px] font-bold tracking-[0.2px]">
                                        Raise Maintenance Ticket
                                    </span>
                                    <ChevronRight size={16} color="#FFFFFF" />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Desktop View (Unchanged) */}
            <div className="hidden md:block space-y-4 sm:space-y-5 lg:space-y-5">
            {/* Premium Welcome Header (Image 1 Exact Replica) */}
            <header className={`relative overflow-hidden rounded-[20px] p-3.5 sm:p-4 w-full shadow-md border border-primary text-white ${isBirthday ? 'bg-gradient-to-br from-warning to-warning' : 'bg-gradient-to-r from-[var(--primary)] via-[var(--primary)] to-[var(--primary)]'}`}>
                {/* Subtle Background Glow */}
                <div className="absolute top-0 right-0 w-40 h-40 rounded-full bg-[var(--surface)]/10 -mr-12 -mt-12 blur-2xl pointer-events-none"></div>

                {/* Gender Avatar Background Image */}
                <div
                    onClick={() => navigate('/student/profile')}
                    className="absolute right-0 top-0 bottom-0 h-full w-[48%] sm:w-[42%] md:w-[36%] pointer-events-auto cursor-pointer z-0 flex items-center justify-end overflow-hidden"
                    title="View Profile"
                >
                    <img
                        src={genderAvatar.icon}
                        alt={genderAvatar.alt}
                        loading="eager"
                        fetchpriority="high"
                        decoding="sync"
                        className="h-[110%] sm:h-[120%] w-auto max-w-none object-cover object-right opacity-95 filter drop-shadow-xl hover:scale-105 transition-transform duration-300 pointer-events-none"
                    />
                </div>

                <div className="relative z-10 flex items-center justify-between gap-3 pointer-events-none">
                    <div className="flex items-center gap-3 min-w-0 pointer-events-auto max-w-[58%] sm:max-w-[58%] md:max-w-[64%]">
                        {/* Profile Photo */}
                        <div className="relative shrink-0">
                            <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full p-0.5 bg-[var(--surface)]/20 backdrop-blur-md shadow-md border border-surface">
                                <div className="h-full w-full rounded-full overflow-hidden bg-surface">
                                    {displayData?.student_photo || user?.student_photo ? (
                                        <img
                                            src={displayData?.student_photo || user?.student_photo}
                                            alt="Profile"
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <div className="h-full w-full flex items-center justify-center bg-[var(--primary-light)] text-primary">
                                            <User className="w-6 h-6" />
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Text Content */}
                        <div className="flex-1 min-w-0 text-left">
                            <div className="flex items-center gap-1 min-w-0 my-0.5">
                                <h1 className="text-base sm:text-xl font-bold text-white truncate tracking-tight">
                                    {displayData?.student_name || user?.name || ''}
                                </h1>
                                {isBirthday && <Sparkles className="text-warning animate-pulse w-4 h-4 shrink-0" />}
                            </div>
                            <p className="text-[11px] font-normal text-white/80 truncate mb-1.5">
                                {[displayData?.course || user?.course, displayData?.branch || user?.branch, (displayData?.current_year || user?.current_year) ? `Year ${displayData?.current_year || user?.current_year}` : null].filter(Boolean).join(' • ')}
                            </p>

                            {/* Image 1 Badges: Light green & light blue pills side-by-side */}
                            <div className="flex items-center gap-1.5 mt-1">
                                {/* Desktop View: Original Regular Badge */}
                                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--success-light)] text-[var(--success)] shrink-0">
                                    <CheckCircle size={11} className="text-[var(--success)]" /> Regular
                                </span>

                                {/* Mobile View: Replaces Regular with Registration Status & Redirects to Semester Registration */}
                                <Link
                                    to="/student/semester-registration"
                                    className={`sm:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 transition-transform active:scale-95 cursor-pointer ${isRegistrationCompleted
                                        ? 'bg-[var(--success-light)] text-[var(--success)]'
                                        : 'bg-[var(--danger-light)] text-[var(--danger)]'
                                        }`}
                                >
                                    {isRegistrationCompleted ? (
                                        <>
                                            <CheckCircle size={11} className="text-[var(--success)]" /> Registered
                                        </>
                                    ) : (
                                        <>
                                            <AlertCircle size={11} className="text-[var(--danger)]" /> Not Completed
                                        </>
                                    )}
                                </Link>

                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--primary-light)] text-[var(--primary)] shrink-0">
                                    <CheckCircle size={11} className="text-[var(--primary)]" /> Profile {isProfileVerified ? '100%' : '90%'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            {/* Top Stats Cards Row (Today's Attendance + Overall Progress) */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
                {/* Today's Status */}
                {isEnabled('attendance') && (
                    <div className="rounded-xl p-2 sm:p-2.5 bg-[var(--success-light)] border border-[var(--success-light)] flex flex-col justify-start gap-0.5 shadow-xs relative overflow-hidden">
                        {(() => {
                            let status = (attendanceStats?.todayStatus || displayData.today_attendance_status || 'not marked').toLowerCase();
                            if (status === 'not marked yet') status = 'not marked';
                            const isSunday = new Date().getDay() === 0;
                            if (isSunday && (status === 'present' || status === 'not marked')) status = 'holiday';

                            let label = 'Present';
                            let labelColor = 'text-[var(--success)]';

                            if (status === 'absent') {
                                label = 'Absent';
                                labelColor = 'text-danger';
                            } else if (status === 'holiday' || status === 'no class work') {
                                label = 'Holiday';
                                labelColor = 'text-warning';
                            } else if (status === 'not marked') {
                                label = 'Active Session';
                                labelColor = 'text-info';
                            }

                            return (
                                <>
                                    <div>
                                        <span className="text-[9px] sm:text-[10px] font-bold text-[var(--success)] truncate block">Today's Attendance</span>
                                    </div>
                                    <div className="flex items-end justify-between gap-1 min-w-0">
                                        <div className="min-w-0">
                                            <p className={`text-sm sm:text-base font-extrabold ${labelColor} leading-tight tracking-tight`}>{label}</p>
                                            <p className="text-[8px] sm:text-[9px] font-medium text-[var(--success)]/75 mt-0.5 truncate flex items-center gap-0.5">
                                                <ChevronRight size={8} className="text-[var(--success)]/60 shrink-0" />
                                                {new Date().toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })}
                                            </p>
                                        </div>
                                        <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[var(--success-light)] flex items-center justify-center text-[var(--success)] shrink-0">
                                            <Calendar size={12} />
                                        </div>
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                )}

                {/* Overall Progress */}
                {isEnabled('attendance') && (
                    <div className="rounded-xl p-2 sm:p-2.5 bg-[var(--primary-light)] border border-[var(--primary-light)] flex flex-col justify-start gap-0.5 shadow-xs relative overflow-hidden">
                        <div>
                            <span className="text-[9px] sm:text-[10px] font-bold text-[var(--secondary)] truncate block">Overall Progress</span>
                        </div>
                        <div className="flex items-end justify-between gap-1 min-w-0">
                            <div className="min-w-0">
                                <p className="text-sm sm:text-base font-extrabold text-[var(--secondary)] leading-tight tracking-tight">
                                    {attendanceStats?.percentage || '46.3'}%
                                </p>
                                <p className="text-[8px] sm:text-[9px] font-medium text-[var(--secondary)]/75 mt-0.5 truncate flex items-center gap-0.5">
                                    <ChevronRight size={8} className="text-[var(--secondary)]/60 shrink-0" />
                                    Average
                                </p>
                            </div>
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[var(--primary-light)] flex items-center justify-center text-[var(--secondary)] shrink-0">
                                <BarChart3 size={12} />
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Quick Action Buttons Side-by-Side Horizontal Row (All Portal Functions from Menu) */}
            {isOffline && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
                    <div className="flex items-center gap-2">
                        <WifiOff size={16} className="text-red-600 shrink-0" />
                        <span className="font-semibold">
                            No internet connection. Please connect to the internet to refresh data.
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={retryNetwork}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-50 transition cursor-pointer"
                    >
                        <RefreshCw size={12} />
                        <span>Retry</span>
                    </button>
                </div>
            )}
            <div ref={portalScrollRef} className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0 my-1 scroll-smooth">
                {menuActions.map((action) => {
                    const Icon = action.icon;
                    const itemStyle = { width: `${portalItemWidth}px` };
                    const cardContent = (
                        <div className="flex flex-col items-center justify-center w-full group cursor-pointer">
                            <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full ${action.image ? 'bg-surface border border-border shadow-xs' : `${action.iconBg} ${action.iconColor}`} flex items-center justify-center group-hover:scale-105 group-active:scale-95 transition-all`}>
                                {action.image ? (
                                    <img src={action.image} alt={action.label} className="w-11 h-11 sm:w-12 sm:h-12 object-contain drop-shadow-xs" />
                                ) : (
                                    <Icon size={22} />
                                )}
                            </div>
                            <span className="text-[11px] font-bold text-sub mt-1.5 text-center leading-tight whitespace-nowrap overflow-hidden text-ellipsis max-w-full">
                                {action.label}
                            </span>
                        </div>
                    );

                    if (action.isCrt) {
                        return (
                            <button
                                key={action.key}
                                type="button"
                                style={itemStyle}
                                className="shrink-0"
                                onClick={handleCrtNavigation}
                            >
                                {cardContent}
                            </button>
                        );
                    }

                    if (action.isExternal) {
                        return (
                            <a key={action.key} href={action.href} style={itemStyle} className="shrink-0">
                                {cardContent}
                            </a>
                        );
                    }

                    return (
                        <Link key={action.key} to={action.path} style={itemStyle} className="shrink-0">
                            {cardContent}
                        </Link>
                    );
                })}
            </div>

            {/* Campus Events Section (Image 1 Style) */}
            {isEnabled('announcements') && (
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-main">Campus Events</h2>
                        <Link to="/student/announcements?tab=events" className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1">
                            View All <ArrowRight size={14} />
                        </Link>
                    </div>

                    {/* Horizontal Scrolling Side-by-Side Cards */}
                    <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar py-1 px-2 sm:px-0 scroll-smooth snap-x" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                        {feedItems.length > 0 ? (
                            feedItems.map((item, index) => {
                                const isPoll = item.type === 'poll';
                                const isEvent = item.type === 'event';
                                const data = item.data;
                                const title = isPoll ? data.question : data.title;
                                const content = isPoll ? (data.has_voted ? 'Voted' : 'Poll active') : data.content;
                                const dateStr = formatShortDate(isEvent ? data.event_date : data.created_at);

                                return (
                                    <div
                                        key={`${item.type}-${data.id}`}
                                        onClick={() => {
                                            if (isPoll) navigate('/student/announcements');
                                            else if (isEvent) {
                                                openEventDetails(data);
                                            }
                                            else {
                                                setCurrentAnnouncement(data);
                                                setShowAnnouncement(true);
                                            }
                                        }}
                                        className="w-[220px] sm:w-[235px] xl:w-[215px] 2xl:w-[235px] shrink-0 rounded-[22px] bg-surface border border-border shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group snap-start overflow-hidden"
                                    >
                                        <div>
                                            {/* Card Image Banner */}
                                            <div className="h-28 w-full bg-sidebar relative overflow-hidden shrink-0">
                                                {isEvent ? (
                                                    <EventPoster event={data} className="group-hover:scale-105 transition-transform duration-300" />
                                                ) : (
                                                    <img
                                                        src={data.image_url || '/images/announcement-fallback.jpg'}
                                                        alt={title}
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                        onError={(e) => {
                                                            if (e.currentTarget.src !== window.location.origin + '/images/announcement-fallback.jpg') {
                                                                e.currentTarget.src = '/images/announcement-fallback.jpg';
                                                            }
                                                        }}
                                                    />
                                                )}
                                            </div>

                                            {/* Card Content */}
                                            <div className="p-3">
                                                <h4 className="text-sm font-bold text-main line-clamp-2 group-hover:text-[var(--primary)] transition-colors leading-snug">
                                                    {title}
                                                </h4>
                                                <div className="flex items-center justify-between gap-1.5 mt-2">
                                                    <div className="flex items-center gap-1 text-[11px] font-medium text-muted-text">
                                                        <Clock size={12} className="text-muted-text shrink-0" />
                                                        <span>{dateStr || 'Recent'}</span>
                                                    </div>
                                                    <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider shrink-0 ${isEvent
                                                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
                                                        : isPoll
                                                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                                            : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                                                        }`}>
                                                        {isEvent ? 'Event' : isPoll ? 'Poll' : (data.category || 'Notice')}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Card Footer: Action Hint */}
                                        <div className="px-3 pb-3 pt-1 flex items-center justify-between text-[11px] font-bold text-[var(--primary)]">
                                            <span>{isPoll ? 'Vote in Poll' : isEvent ? (data.requires_registration ? 'View & Register' : 'View Event') : 'Read Update'}</span>
                                            <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <div className="w-full p-4 text-center rounded-[22px] bg-surface border border-dashed border-border">
                                <p className="text-xs font-semibold text-muted-text">No campus events</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Explore Learn Build Banner (Full Card Background) */}
            <div
                onClick={() => navigate('/student/clubs')}
                className="rounded-[22px] p-5 sm:p-6 text-white shadow-lg relative overflow-hidden cursor-pointer group flex items-center justify-between min-h-[125px] bg-cover bg-right sm:bg-center transition-all hover:scale-[1.008]"
                style={{
                    backgroundImage: `linear-gradient(to right, rgba(2, 10, 35, 0.85) 0%, rgba(2, 10, 35, 0.48) 50%, rgba(2, 10, 35, 0.1) 100%), url('/images/explore-learn-build.webp')`
                }}
            >
                <div className="relative z-10">
                    <h3 className="text-lg sm:text-xl font-black tracking-tight text-white leading-tight drop-shadow-sm">
                        Explore<br />Learn<br />Build
                    </h3>
                    <p className="text-xs font-normal text-white/90 mt-1 drop-shadow-sm">
                        Join Clubs, Workshops<br />and Maker Space
                    </p>
                </div>
            </div>

            {/* Clubs to Join Section */}
            {isEnabled('clubs') && (
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <h2 className="text-base font-bold text-main">Clubs to Join</h2>
                            {clubs.length > 0 && (
                                <span className="bg-[var(--primary-light)] text-primary text-[10px] font-black px-2 py-0.5 rounded-full">
                                    {(clubs.filter(c => c.userStatus !== 'approved').length || clubs.length)} Available
                                </span>
                            )}
                        </div>
                        <Link to="/student/clubs" className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1">
                            View All <ArrowRight size={14} />
                        </Link>
                    </div>

                    {/* Horizontal Scrolling Club Cards */}
                    <div
                        className="flex items-stretch gap-3 overflow-x-auto no-scrollbar py-1 px-2 sm:px-0 scroll-smooth snap-x"
                        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                    >
                        {clubs.length > 0 ? (
                            (clubs.filter(c => c.userStatus !== 'approved').length > 0
                                ? clubs.filter(c => c.userStatus !== 'approved')
                                : clubs
                            ).map((club) => (
                                <div
                                    key={club.id}
                                    onClick={() => navigate('/student/clubs', { state: { selectedClubId: club.id } })}
                                    className="w-[230px] sm:w-[250px] shrink-0 rounded-[22px] bg-surface border border-border shadow-xs hover:shadow-md hover:border-[var(--primary-light)] transition-all cursor-pointer flex flex-col justify-between group snap-start overflow-hidden"
                                >
                                    <div>
                                        {/* Card Image Banner */}
                                        <div className="h-28 w-full bg-sidebar relative overflow-hidden shrink-0">
                                            {club.image_url ? (
                                                <img
                                                    src={club.image_url}
                                                    alt={club.name}
                                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                                />
                                            ) : (
                                                <div className="w-full h-full bg-gradient-to-br from-primary via-primary to-[var(--sidebar)] flex items-center justify-center text-primary">
                                                    <Users size={32} />
                                                </div>
                                            )}
                                            <div className="absolute inset-0 bg-gradient-to-t from-[var(--sidebar)] via-transparent to-transparent" />
                                            <div className="absolute top-2 right-2">
                                                {club.userStatus === 'pending' ? (
                                                    <span className="bg-[var(--warning-light)] text-white text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider backdrop-blur-xs flex items-center gap-1 shadow-xs animate-pulse">
                                                        <Clock size={10} /> Pending
                                                    </span>
                                                ) : (
                                                    <span className="bg-[var(--success-light)] text-white text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider backdrop-blur-xs flex items-center gap-1 shadow-xs">
                                                        <Sparkles size={10} /> Open to Join
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Card Content */}
                                        <div className="p-3">
                                            <h4 className="text-sm font-bold text-main line-clamp-1 group-hover:text-primary transition-colors leading-snug">
                                                {club.name}
                                            </h4>
                                            <p className="text-[11px] font-medium text-muted-text line-clamp-2 mt-1 leading-relaxed">
                                                {club.description || 'Join activities, workshops, and build skills.'}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Card Footer: Action Hint */}
                                    <div className="px-3 pb-3 pt-1 border-t border-border flex items-center justify-between text-[11px] font-bold text-primary">
                                        <span className="font-extrabold">
                                            {club.userStatus === 'pending' ? 'View Status' : 'View & Join'}
                                        </span>
                                        <div className="w-6 h-6 rounded-full bg-[var(--primary-light)] group-hover:bg-primary group-hover:text-white flex items-center justify-center transition-colors">
                                            <ArrowRight size={12} className="group-hover:translate-x-0.5 transition-transform" />
                                        </div>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="w-full p-4 text-center rounded-[22px] bg-surface border border-dashed border-border">
                                <Users size={24} className="mx-auto text-muted-text mb-1" />
                                <p className="text-xs font-semibold text-muted-text">No clubs available right now</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* SEM Registration Card */}
            {isEnabled('semester-registration') && (
                <div className={`hidden sm:block rounded-[22px] p-4 sm:p-5 shadow-md border border-surface relative overflow-hidden ${isRegistrationCompleted ? 'bg-gradient-to-r from-primary to-success text-white' : 'bg-gradient-to-r from-secondary via-secondary to-primary text-white'}`}>
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-white/80">SEM REGISTRATION</span>
                        <div className="p-1.5 rounded-lg bg-[var(--surface)]/20 text-white">
                            {isRegistrationCompleted ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                        </div>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h3 className="text-base sm:text-lg font-black text-white leading-tight">
                                {isRegistrationCompleted ? 'Registration Verified' : 'Registration Pending'}
                            </h3>
                            <p className="text-xs text-white/80 mt-0.5">
                                {isRegistrationCompleted ? 'Semester registration complete.' : 'Please complete your semester registration.'}
                            </p>
                        </div>
                        <Link
                            to="/student/semester-registration"
                            className="px-4 py-2 bg-surface text-secondary font-extrabold text-xs rounded-xl shadow-xs hover:bg-[var(--primary-light)] transition-colors uppercase tracking-wider whitespace-nowrap shrink-0"
                        >
                            {isRegistrationCompleted ? 'View Slip' : 'COMPLETE NOW'}
                        </Link>
                    </div>
                </div>
            )}

            {/* Today's Timetable */}
            {isEnabled('timetable') && (
                <div className="bg-surface rounded-2xl p-4 sm:p-5 shadow-sm border border-border">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-xs font-bold text-muted-text uppercase tracking-wider flex items-center gap-2">
                            <Clock size={16} className="text-secondary" />
                            Daily Timeline
                        </h3>
                        <Link to="/student/timetable" className="text-xs font-bold text-info hover:text-info flex items-center gap-1">
                            Full Schedule <ArrowRight size={14} />
                        </Link>
                    </div>

                    {todayTimetable && todayTimetable.length > 0 ? (
                        <div className="overflow-x-auto xl:overflow-x-visible pb-2 custom-scrollbar">
                            <div className="flex xl:grid xl:grid-flow-col xl:auto-cols-fr gap-2 sm:gap-2.5 2xl:gap-3 min-w-max xl:min-w-0 w-full">
                                {todayTimetable.map((slot, sIdx) => {
                                    const entry = slot.entry;
                                    const sName = String(slot.slot_name || `P${sIdx + 1}`).trim().toUpperCase();
                                    const slotType = String(slot.slot_type || '').toLowerCase();
                                    const isBreakSlot =
                                        slotType === 'break' ||
                                        slotType === 'lunch' ||
                                        sName.includes('BREAK') ||
                                        sName.includes('LUNCH') ||
                                        (entry && (String(entry.type || '').toLowerCase() === 'break' || String(entry.type || '').toLowerCase() === 'lunch'));

                                    const entryType = String(entry?.type || '').toLowerCase();
                                    const isLab = entryType === 'lab' || (entry && String(entry.subject_name || entry.title || '').toLowerCase().includes('lab'));
                                    const isBreak = entryType === 'break' || entryType === 'lunch' || isBreakSlot;

                                    // Check if this slot is active right now
                                    const parseTimeToMinutes = (timeStr) => {
                                        if (!timeStr) return null;
                                        const s = String(timeStr).trim().toUpperCase();
                                        const isPm = s.includes('PM');
                                        const isAm = s.includes('AM');
                                        const cleanStr = s.replace(/AM|PM/g, '').trim();
                                        const parts = cleanStr.split(':');
                                        if (parts.length < 2) return null;
                                        let hours = parseInt(parts[0], 10);
                                        const minutes = parseInt(parts[1], 10);
                                        if (isNaN(hours) || isNaN(minutes)) return null;
                                        if (isPm && hours < 12) hours += 12;
                                        if (isAm && hours === 12) hours = 0;
                                        return hours * 60 + minutes;
                                    };

                                    const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
                                    const startMins = parseTimeToMinutes(slot.start_time);
                                    const endMins = parseTimeToMinutes(slot.end_time);
                                    const isCurrent = startMins !== null && endMins !== null && nowMins >= startMins && nowMins < endMins;

                                    let cardStyle = 'bg-[var(--background)]/70 border-border text-muted-text';
                                    let badgeStyle = 'bg-background text-sub border-border';
                                    let badgeText = 'FREE';

                                    if (isLab) {
                                        cardStyle = 'bg-[var(--primary-light)] border-[var(--primary-light)] hover:border-[var(--primary-light)] text-secondary shadow-xs';
                                        badgeStyle = 'bg-[var(--primary-light)] text-secondary border-[var(--primary-light)]';
                                        badgeText = 'LAB';
                                    } else if (isBreak) {
                                        cardStyle = 'bg-[var(--warning-light)] border-[var(--warning-light)] text-warning';
                                        badgeStyle = 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]';
                                        badgeText = sName.includes('LUNCH') || slotType === 'lunch' ? 'LUNCH' : 'BREAK';
                                    } else if (entry) {
                                        cardStyle = 'bg-[var(--primary-light)] border-[var(--primary-light)] hover:border-[var(--primary-light)] text-primary shadow-xs';
                                        badgeStyle = 'bg-[var(--primary-light)] text-primary border-[var(--primary-light)]';
                                        badgeText = 'THEORY';
                                    }

                                    if (isCurrent) {
                                        cardStyle = `${cardStyle} ring-2 ring-primary border-primary shadow-md scale-[1.02] z-10`;
                                    }

                                    const titleText = entry
                                        ? (entry.subject_name || entry.custom_label || entry.title || entry.name || (entry.type ? `${entry.type}` : 'Subject Class'))
                                        : (isBreakSlot ? (sName.includes('LUNCH') || slotType === 'lunch' ? 'Lunch Break' : 'Break') : 'No Session');

                                    const subtitle = entry ? (entry.room_number ? `Room: ${entry.room_number}` : (entry.faculty_name || entry.teacher_name || '')) : '';

                                    const startTimeFormatted = slot.start_time ? slot.start_time.slice(0, 5) : '';
                                    const endTimeFormatted = slot.end_time ? slot.end_time.slice(0, 5) : '';

                                    return (
                                        <div
                                            key={slot.id || `today-slot-${sIdx}`}
                                            onClick={() => navigate('/student/timetable')}
                                            className={`flex-shrink-0 w-[130px] sm:w-[140px] xl:w-auto xl:flex-1 p-2.5 sm:p-3 rounded-2xl border flex flex-col justify-between transition-all hover:scale-[1.02] cursor-pointer group ${cardStyle}`}
                                        >
                                            <div>
                                                <div className="flex items-center justify-between gap-1 mb-1.5">
                                                    <div className="flex items-center gap-1">
                                                        <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider">{sName}</span>
                                                        {isCurrent && (
                                                            <span className="inline-flex items-center gap-1 px-1 py-0.2 rounded bg-success text-white text-[7px] font-black uppercase animate-pulse leading-none">
                                                                NOW
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className={`text-[8px] sm:text-[9px] font-extrabold px-1.5 py-0.2 rounded-md border ${badgeStyle}`}>
                                                        {badgeText}
                                                    </span>
                                                </div>
                                                <p className="text-[10px] sm:text-[11px] font-semibold text-muted-text mb-1.5 flex items-center gap-1">
                                                    <Clock size={10} className="shrink-0 text-muted-text" />
                                                    <span className="truncate">{startTimeFormatted && endTimeFormatted ? `${startTimeFormatted} - ${endTimeFormatted}` : 'Scheduled'}</span>
                                                </p>
                                                <h4 className="text-xs font-bold line-clamp-2 leading-snug group-hover:text-primary transition-colors">
                                                    {titleText}
                                                </h4>
                                            </div>
                                            {subtitle && (
                                                <p className="text-[10px] font-medium text-muted-text truncate mt-2 border-t border-border pt-1">
                                                    {subtitle}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ) : (
                        <div className="py-6 text-center bg-background rounded-xl border border-dashed border-border">
                            <p className="text-xs font-bold text-muted-text">No academic sessions scheduled for today</p>
                        </div>
                    )}
                </div>
            )}

            {/* Events, Help Desk & Digital Services */}
            {(isEnabled('events') || isEnabled('my-tickets') || isEnabled('services')) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full">
                    {/* Upcoming Events Section */}
                    {isEnabled('events') && upcomingEvents.length > 0 && (
                        <div className="bg-surface rounded-2xl shadow-sm border border-border p-4 flex flex-col justify-between">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-xs font-bold text-muted-text uppercase tracking-wider flex items-center gap-2">
                                    <Calendar size={16} className="text-accent" />
                                    Calender
                                </h3>
                                <Link
                                    to="/student/events"
                                    state={{ initialDate: upcomingEvents.length > 0 ? upcomingEvents[0].event_date : new Date() }}
                                    className="text-xs font-bold text-info hover:text-info"
                                >
                                </Link>
                            </div>

                            <div className="space-y-2">
                                {upcomingEvents.slice(0, 3).map((event) => (
                                    <div
                                        key={event.id}
                                        onClick={() => openEventDetails(event)}
                                        className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-background border border-border transition-all cursor-pointer"
                                    >
                                        <div className="w-9 h-9 bg-[var(--primary-light)] text-info rounded-xl flex flex-col items-center justify-center border border-[var(--primary-light)] shrink-0">
                                            <span className="text-[8px] font-bold uppercase">{new Date(event.event_date).toLocaleString('default', { month: 'short' })}</span>
                                            <span className="text-xs font-bold leading-none">{new Date(event.event_date).getDate()}</span>
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-xs font-bold text-main truncate">{event.title}</h4>
                                            <p className="text-[10px] text-muted-text truncate">{cleanEventDescription(event.description) || event.event_type || 'No details'}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Help Desk */}
                    {isEnabled('my-tickets') && (
                        <div className="bg-surface rounded-2xl shadow-sm border border-border p-4 flex flex-col justify-between">
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <h3 className="text-xs font-bold text-muted-text uppercase tracking-wider flex items-center gap-2">
                                        <Users size={16} className="text-info" />
                                        Help Desk
                                    </h3>
                                    <Link to="/student/my-tickets" className="text-info hover:bg-[var(--primary-light)] p-1 rounded-lg">
                                        <ArrowRight size={14} />
                                    </Link>
                                </div>
                                <p className="text-xs font-bold text-sub">Need Assistance?</p>
                                <p className="text-xs text-muted-text mt-0.5">Submit a ticket for technical or campus support.</p>
                            </div>
                            <Link
                                to="/student/my-tickets"
                                className="w-full mt-3 py-2 bg-info text-white text-center font-bold rounded-xl hover:bg-info transition text-xs uppercase tracking-wider"
                            >
                                Raise Complaint
                            </Link>
                        </div>
                    )}


                </div>
            )}
            </div>
            <RegistrationPendingModal
                isOpen={showCrtRestrictionModal}
                onClose={() => setShowCrtRestrictionModal(false)}
            />
        </div>
    );
};

export default Dashboard;
