import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
    ArrowLeft,
    ArrowRight,
    Calendar,
    Check,
    Clock3,
    ExternalLink,
    Hammer,
    ImagePlus,
    Pencil,
    Plus,
    Trash2,
    MapPin,
    Briefcase,
    RefreshCw,
    Search,
    X
} from 'lucide-react';
import api, { getStaticFileUrl } from '../../config/api';
import useAuthStore from '../../store/authStore';
import { BACKEND_MODULES, hasPermission, isFullAccessRole } from '../../constants/rbac';

const DEFAULT_MAKER_SPACE_CONTENT = {
    capabilities: [
        '3D printing (FDM and resin)',
        'Laser cutting and engraving',
        'Arduino, Raspberry Pi and IoT kits',
        'Electronics bench with soldering stations',
        'Weekend workshops and safety training'
    ],
    visit_days: [1, 2, 3, 4, 5, 6],
    visit_time_slots: ['10:00 AM', '12:00 PM', '3:00 PM', '5:00 PM'],
    visit_hours: 'Mon–Sat · 9:00 AM–7:00 PM',
    visit_location: 'Startup Factory building, Ground floor',
    upcoming_title: 'Robotics workshop',
    upcoming_date: 'Coming soon',
    internship_roles: ['IoT intern', '3D design intern', 'Electronics lab assistant'],
    internship_availabilities: ['5–10 hrs/week', '10–20 hrs/week', 'Full-time in holidays']
};

const WEEKDAY_OPTIONS = [
    { value: 0, label: 'Sunday' },
    { value: 1, label: 'Monday' },
    { value: 2, label: 'Tuesday' },
    { value: 3, label: 'Wednesday' },
    { value: 4, label: 'Thursday' },
    { value: 5, label: 'Friday' },
    { value: 6, label: 'Saturday' }
];

const VISIT_STATUS_OPTIONS = ['pending', 'confirmed', 'completed', 'cancelled'];
const INTERNSHIP_STATUS_OPTIONS = ['pending', 'shortlisted', 'accepted', 'rejected'];

const getUpcomingWorkingDays = (count = 4, visitDays = DEFAULT_MAKER_SPACE_CONTENT.visit_days) => {
    const days = [];
    if (!Array.isArray(visitDays) || visitDays.length === 0) return days;
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    let checkedDays = 0;
    while (days.length < count && checkedDays < 366) {
        if (visitDays.includes(cursor.getDay())) {
            const yyyy = cursor.getFullYear();
            const mm = String(cursor.getMonth() + 1).padStart(2, '0');
            const dd = String(cursor.getDate()).padStart(2, '0');
            const dateStr = `${yyyy}-${mm}-${dd}`;
            const label = cursor.toLocaleDateString('en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'short'
            }).replace(',', '');
            days.push({ dateStr, label, isToday: days.length === 0 && new Date().toDateString() === cursor.toDateString() });
        }
        cursor.setDate(cursor.getDate() + 1);
        checkedDays += 1;
    }
    return days;
};

const parseVisitTimeSlot = (label) => {
    const match = String(label).match(/^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i);
    if (!match) return { label, hour: 0, minute: 0 };
    const meridiem = match[3].toUpperCase();
    const hour = (Number(match[1]) % 12) + (meridiem === 'PM' ? 12 : 0);
    return { label, hour, minute: Number(match[2]) };
};

const splitLines = (value) => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const isSlotPast = (dayObj, slot) => {
    if (!dayObj?.isToday) return false;
    const now = new Date();
    const slotTime = new Date();
    slotTime.setHours(slot.hour, slot.minute, 0, 0);
    return now >= slotTime;
};

const formatDisplayDate = (dateStr) => {
    if (!dateStr) return '—';
    const parsed = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return String(dateStr);
    return parsed.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
};

const statusBadgeClasses = (status) => {
    switch (String(status || '').toLowerCase()) {
        case 'confirmed':
        case 'accepted':
            return 'bg-[#E6FBF6] text-[#0F766E] border-[#99F6E4]';
        case 'shortlisted':
        case 'completed':
            return 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]';
        case 'cancelled':
        case 'rejected':
            return 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';
        default:
            return 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]';
    }
};

const MakerSpace = () => {
    const { pathname } = useLocation();
    const isStudentPage = pathname.startsWith('/student/');
    const { user } = useAuthStore();
    const canManageProjects = !isStudentPage && (
        isFullAccessRole(user?.role) ||
        hasPermission(user?.permissions, BACKEND_MODULES.MAKER_SPACE, 'manage')
    );

    const [pageContent, setPageContent] = useState(DEFAULT_MAKER_SPACE_CONTENT);
    const [contentForm, setContentForm] = useState(DEFAULT_MAKER_SPACE_CONTENT);
    const [contentLoading, setContentLoading] = useState(false);
    const [contentSaving, setContentSaving] = useState(false);
    const [pageContentError, setPageContentError] = useState('');
    const upcomingDays = useMemo(
        () => getUpcomingWorkingDays(4, pageContent.visit_days),
        [pageContent.visit_days]
    );
    const visitTimeSlots = useMemo(
        () => pageContent.visit_time_slots.map(parseVisitTimeSlot),
        [pageContent.visit_time_slots]
    );
    const visitSectionRef = useRef(null);
    const internshipSectionRef = useRef(null);

    // Projects state
    const [projects, setProjects] = useState([]);
    const [projectsLoading, setProjectsLoading] = useState(true);
    const [projectsError, setProjectsError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [editingProject, setEditingProject] = useState(null);
    const [projectImage, setProjectImage] = useState(null);
    const [removeImage, setRemoveImage] = useState(false);
    const [form, setForm] = useState({ title: '', team: '', description: '' });

    // Student forms state
    const [activeStudentForm, setActiveStudentForm] = useState(null); // 'visit' | 'internship' | null
    const [selectedDay, setSelectedDay] = useState(() => upcomingDays[0]?.dateStr || '');
    const [selectedSlot, setSelectedSlot] = useState('');
    const [submittingVisit, setSubmittingVisit] = useState(false);
    const [myVisits, setMyVisits] = useState([]);

    const [internForm, setInternForm] = useState({
        role: '',
        availability: '',
        skills: '',
        portfolio_url: '',
        motivation: ''
    });
    const [submittingIntern, setSubmittingIntern] = useState(false);
    const [myApplications, setMyApplications] = useState([]);

    // Admin tabs & submissions state
    const [adminTab, setAdminTab] = useState('projects'); // 'projects' | 'visits' | 'internships' | 'content'
    const [adminVisits, setAdminVisits] = useState([]);
    const [adminInternships, setAdminInternships] = useState([]);
    const [adminLoading, setAdminLoading] = useState(false);
    const [visitSearch, setVisitSearch] = useState('');
    const [visitStatusFilter, setVisitStatusFilter] = useState('all');
    const [internSearch, setInternSearch] = useState('');
    const [internStatusFilter, setInternStatusFilter] = useState('all');
    const [imagePreviewUrl, setImagePreviewUrl] = useState('');

    useEffect(() => {
        if (!projectImage) {
            setImagePreviewUrl('');
            return undefined;
        }
        const url = URL.createObjectURL(projectImage);
        setImagePreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [projectImage]);

    const pendingVisitsCount = useMemo(
        () => adminVisits.filter((v) => String(v.status || '').toLowerCase() === 'pending').length,
        [adminVisits]
    );
    const pendingInternshipsCount = useMemo(
        () => adminInternships.filter((a) => String(a.status || '').toLowerCase() === 'pending').length,
        [adminInternships]
    );

    const filteredAdminVisits = useMemo(() => {
        const q = visitSearch.trim().toLowerCase();
        return adminVisits.filter((v) => {
            if (visitStatusFilter !== 'all' && String(v.status || '').toLowerCase() !== visitStatusFilter) {
                return false;
            }
            if (!q) return true;
            return [v.student_name, v.admission_number, v.branch, v.time_slot, v.visit_date]
                .filter(Boolean)
                .some((val) => String(val).toLowerCase().includes(q));
        });
    }, [adminVisits, visitSearch, visitStatusFilter]);

    const filteredAdminInternships = useMemo(() => {
        const q = internSearch.trim().toLowerCase();
        return adminInternships.filter((a) => {
            if (internStatusFilter !== 'all' && String(a.status || '').toLowerCase() !== internStatusFilter) {
                return false;
            }
            if (!q) return true;
            return [a.student_name, a.admission_number, a.branch, a.role, a.availability, a.skills]
                .filter(Boolean)
                .some((val) => String(val).toLowerCase().includes(q));
        });
    }, [adminInternships, internSearch, internStatusFilter]);

    const fetchPageContent = useCallback(async () => {
        try {
            setContentLoading(true);
            setPageContentError('');
            const response = await api.get('/maker-space/content');
            if (!response.data?.success || !response.data.data) {
                throw new Error(response.data?.message || 'Invalid Maker Space page content response');
            }
            setPageContent(response.data.data);
            setContentForm(response.data.data);
        } catch (error) {
            console.error('Failed to load Maker Space page content:', error);
            const message = error.response?.data?.message || 'Unable to load Maker Space page content';
            setPageContentError(message);
            toast.error(message);
        } finally {
            setContentLoading(false);
        }
    }, []);

    const selectedDayObj = useMemo(
        () => upcomingDays.find((d) => d.dateStr === selectedDay) || upcomingDays[0],
        [upcomingDays, selectedDay]
    );

    useEffect(() => {
        if (!upcomingDays.some((day) => day.dateStr === selectedDay)) {
            setSelectedDay(upcomingDays[0]?.dateStr || '');
            setSelectedSlot('');
        }
    }, [upcomingDays, selectedDay]);

    const fetchProjects = useCallback(async () => {
        try {
            setProjectsLoading(true);
            setProjectsError('');
            const response = await api.get('/maker-space/projects');
            if (!response.data?.success || !Array.isArray(response.data.data)) {
                throw new Error(response.data?.message || 'Invalid Maker Space projects response');
            }
            setProjects(response.data.data);
        } catch (error) {
            console.error('Failed to load Maker Space projects:', error);
            setProjectsError(error.response?.data?.message || 'Unable to load projects. Please try again.');
        } finally {
            setProjectsLoading(false);
        }
    }, []);

    const fetchStudentSubmissions = useCallback(async () => {
        if (!isStudentPage) return;
        try {
            const [visitsRes, internRes] = await Promise.all([
                api.get('/maker-space/visits/my').catch(() => ({ data: { data: [] } })),
                api.get('/maker-space/internships/my').catch(() => ({ data: { data: [] } }))
            ]);
            setMyVisits(Array.isArray(visitsRes.data?.data) ? visitsRes.data.data : []);
            setMyApplications(Array.isArray(internRes.data?.data) ? internRes.data.data : []);
        } catch {
            // Silently ignore on initial fetch
        }
    }, [isStudentPage]);

    const fetchAdminSubmissions = useCallback(async () => {
        if (!canManageProjects) return;
        try {
            setAdminLoading(true);
            const [visitsRes, internRes] = await Promise.all([
                api.get('/maker-space/visits/admin'),
                api.get('/maker-space/internships/admin')
            ]);
            setAdminVisits(Array.isArray(visitsRes.data?.data) ? visitsRes.data.data : []);
            setAdminInternships(Array.isArray(internRes.data?.data) ? internRes.data.data : []);
        } catch (error) {
            console.error('Failed to load Maker Space submissions:', error);
            toast.error(error.response?.data?.message || 'Unable to load submissions');
        } finally {
            setAdminLoading(false);
        }
    }, [canManageProjects]);

    useEffect(() => {
        fetchProjects();
        fetchPageContent();
        fetchStudentSubmissions();
        fetchAdminSubmissions();
    }, [fetchProjects, fetchPageContent, fetchStudentSubmissions, fetchAdminSubmissions]);

    const resetProjectForm = () => {
        setEditingProject(null);
        setProjectImage(null);
        setRemoveImage(false);
        setForm({ title: '', team: '', description: '' });
    };

    const handleEditProject = (project) => {
        setAdminTab('projects');
        setEditingProject(project);
        setProjectImage(null);
        setRemoveImage(false);
        setForm({
            title: project.title,
            team: project.team,
            description: project.description
        });
    };

    const handleSaveProject = async (event) => {
        event.preventDefault();
        const formData = new FormData();
        formData.append('title', form.title);
        formData.append('team', form.team);
        formData.append('description', form.description);
        if (projectImage) formData.append('image', projectImage);
        if (removeImage) formData.append('remove_image', 'true');

        try {
            setIsSaving(true);
            if (editingProject) {
                await api.put(`/maker-space/projects/${editingProject.id}`, formData);
                toast.success('Project updated');
            } else {
                await api.post('/maker-space/projects', formData);
                toast.success('Project added');
            }
            resetProjectForm();
            await fetchProjects();
        } catch (error) {
            console.error('Failed to save Maker Space project:', error);
            toast.error(error.response?.data?.message || 'Unable to save project');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteProject = async (project) => {
        if (!window.confirm(`Remove "${project.title}" from the showcase?`)) return;
        try {
            await api.delete(`/maker-space/projects/${project.id}`);
            toast.success('Project removed');
            if (editingProject?.id === project.id) resetProjectForm();
            await fetchProjects();
        } catch (error) {
            console.error('Failed to delete Maker Space project:', error);
            toast.error(error.response?.data?.message || 'Unable to remove project');
        }
    };

    const handleConfirmVisit = async (event) => {
        event.preventDefault();
        if (!selectedDay) {
            toast.error('Please select a day');
            return;
        }
        if (!selectedSlot) {
            toast.error('Please select a time slot');
            return;
        }
        try {
            setSubmittingVisit(true);
            const res = await api.post('/maker-space/visits', {
                visit_date: selectedDay,
                time_slot: selectedSlot
            });
            if (res.data?.success) {
                toast.success('Visit request submitted and pending approval');
                setSelectedSlot('');
                await fetchStudentSubmissions();
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to book visit');
        } finally {
            setSubmittingVisit(false);
        }
    };

    const handleSubmitInternship = async (event) => {
        event.preventDefault();
        if (!internForm.role) {
            toast.error('Please choose a role');
            return;
        }
        if (!internForm.availability) {
            toast.error('Please choose the time you can give');
            return;
        }
        if (internForm.portfolio_url.trim() && !/^https?:\/\/\S+/i.test(internForm.portfolio_url.trim())) {
            toast.error('Résumé or portfolio link must start with https://');
            return;
        }
        if (internForm.motivation.trim().length < 30) {
            toast.error('Please write at least 30 characters in "Why you?"');
            return;
        }
        try {
            setSubmittingIntern(true);
            const res = await api.post('/maker-space/internships', {
                role: internForm.role,
                availability: internForm.availability,
                skills: internForm.skills.trim(),
                portfolio_url: internForm.portfolio_url.trim(),
                motivation: internForm.motivation.trim()
            });
            if (res.data?.success) {
                toast.success('Application submitted!');
                setInternForm({ role: '', availability: '', skills: '', portfolio_url: '', motivation: '' });
                await fetchStudentSubmissions();
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to submit application');
        } finally {
            setSubmittingIntern(false);
        }
    };

    const handleUpdateVisitStatus = async (visitId, status) => {
        try {
            await api.patch(`/maker-space/visits/${visitId}/status`, { status });
            toast.success('Visit status updated');
            setAdminVisits((prev) => prev.map((v) => (v.id === visitId ? { ...v, status } : v)));
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to update status');
        }
    };

    const handleUpdateInternshipStatus = async (appId, status) => {
        try {
            await api.patch(`/maker-space/internships/${appId}/status`, { status });
            toast.success('Application status updated');
            setAdminInternships((prev) => prev.map((a) => (a.id === appId ? { ...a, status } : a)));
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to update status');
        }
    };

    const updateContentField = (field, value) => {
        setContentForm((current) => ({ ...current, [field]: value }));
    };

    const updateContentList = (field, value) => {
        updateContentField(field, value.split(/\r?\n/));
    };

    const toggleVisitDay = (day) => {
        setContentForm((current) => ({
            ...current,
            visit_days: current.visit_days.includes(day)
                ? current.visit_days.filter((value) => value !== day)
                : [...current.visit_days, day].sort((a, b) => a - b)
        }));
    };

    const handleSavePageContent = async (event) => {
        event.preventDefault();
        try {
            setContentSaving(true);
            const submittedContent = {
                ...contentForm,
                capabilities: splitLines(contentForm.capabilities.join('\n')),
                visit_time_slots: splitLines(contentForm.visit_time_slots.join('\n')),
                internship_roles: splitLines(contentForm.internship_roles.join('\n')),
                internship_availabilities: splitLines(contentForm.internship_availabilities.join('\n'))
            };
            const response = await api.put('/maker-space/content', submittedContent);
            if (!response.data?.success || !response.data.data) {
                throw new Error(response.data?.message || 'Unable to save Maker Space page content');
            }
            setPageContent(response.data.data);
            setContentForm(response.data.data);
            toast.success('Maker Space page content updated');
        } catch (error) {
            console.error('Failed to save Maker Space page content:', error);
            toast.error(error.response?.data?.message || error.message || 'Unable to save Maker Space page content');
        } finally {
            setContentSaving(false);
        }
    };

    const scrollToStudentForm = (type) => {
        setActiveStudentForm(type);
        setTimeout(() => {
            const ref = type === 'visit' ? visitSectionRef : internshipSectionRef;
            ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
    };

    const handleRefreshAllAdmin = useCallback(() => {
        fetchProjects();
        fetchPageContent();
        fetchAdminSubmissions();
    }, [fetchProjects, fetchPageContent, fetchAdminSubmissions]);

    const isAdminRefreshing = adminLoading || projectsLoading || contentLoading;

    const getInitials = (name) => {
        const parts = String(name || 'S').trim().split(/\s+/);
        return parts.slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'S';
    };

    return (
        <main
            className={`mx-auto space-y-5 px-3 py-3 pb-20 sm:px-5 sm:py-5 lg:px-6 lg:pb-8 ${
                canManageProjects ? 'max-w-7xl' : 'max-w-5xl'
            }`}
        >
            {/* Header */}
            {canManageProjects ? (
                <header className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#E2E8F0] sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div className="flex items-start gap-3">
                        <Link
                            to="/"
                            aria-label="Back to dashboard"
                            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F8FAFC] text-[#172554] ring-1 ring-[#E2E8F0] transition hover:bg-[#F1F5F9]"
                        >
                            <ArrowLeft size={18} />
                        </Link>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
                                    Maker Space
                                </h1>
                                <span className="rounded-full bg-[#E6FBF6] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#0F766E] ring-1 ring-[#99F6E4]">
                                    Admin
                                </span>
                            </div>
                            <p className="mt-1 text-xs text-[#64748B] sm:text-sm">
                                Manage showcase projects, visit bookings, internship applications, and student page content.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleRefreshAllAdmin}
                        disabled={isAdminRefreshing}
                        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#DCE6F0] bg-white px-4 text-xs font-bold text-[#1E293B] shadow-sm transition hover:bg-[#F8FAFC] disabled:opacity-60 sm:text-sm cursor-pointer"
                    >
                        <RefreshCw size={15} className={isAdminRefreshing ? 'animate-spin' : ''} />
                        <span>Refresh data</span>
                    </button>
                </header>
            ) : (
                <div className="flex items-center gap-3">
                    <Link
                        to={isStudentPage ? '/student/dashboard' : '/'}
                        aria-label="Back to dashboard"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#172554] shadow-sm ring-1 ring-[#E2E8F0] transition hover:bg-[#F8FAFC]"
                    >
                        <ArrowLeft size={19} />
                    </Link>
                    <h1 className="text-xl font-bold tracking-tight text-[#172554] sm:text-2xl">Maker Space</h1>
                </div>
            )}

            {/* Admin KPI summary cards */}
            {canManageProjects && (
                <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
                    <button
                        type="button"
                        onClick={() => setAdminTab('projects')}
                        className={`flex items-center justify-between gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 transition hover:shadow-md cursor-pointer ${
                            adminTab === 'projects' ? 'ring-[#0D9488]' : 'ring-[#E2E8F0]'
                        }`}
                    >
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                                Showcase Projects
                            </p>
                            <p className="mt-1 text-2xl font-extrabold text-[#0F172A]">{projects.length}</p>
                            <p className="mt-0.5 text-[11px] font-medium text-[#64748B]">Published on student portal</p>
                        </div>
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E6FBF6] text-[#0F766E]">
                            <Hammer size={20} />
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setAdminTab('visits')}
                        className={`flex items-center justify-between gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 transition hover:shadow-md cursor-pointer ${
                            adminTab === 'visits' ? 'ring-[#0D9488]' : 'ring-[#E2E8F0]'
                        }`}
                    >
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                                Visit Bookings
                            </p>
                            <p className="mt-1 text-2xl font-extrabold text-[#0F172A]">{adminVisits.length}</p>
                            <p className="mt-0.5 text-[11px] font-semibold">
                                {pendingVisitsCount > 0 ? (
                                    <span className="text-[#B45309]">{pendingVisitsCount} pending review</span>
                                ) : (
                                    <span className="text-[#0F766E]">All reviewed</span>
                                )}
                            </p>
                        </div>
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                            <Calendar size={20} />
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setAdminTab('internships')}
                        className={`flex items-center justify-between gap-3 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 transition hover:shadow-md cursor-pointer ${
                            adminTab === 'internships' ? 'ring-[#0D9488]' : 'ring-[#E2E8F0]'
                        }`}
                    >
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                                Internship Applications
                            </p>
                            <p className="mt-1 text-2xl font-extrabold text-[#0F172A]">{adminInternships.length}</p>
                            <p className="mt-0.5 text-[11px] font-semibold">
                                {pendingInternshipsCount > 0 ? (
                                    <span className="text-[#B45309]">{pendingInternshipsCount} pending review</span>
                                ) : (
                                    <span className="text-[#0F766E]">All reviewed</span>
                                )}
                            </p>
                        </div>
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#6D28D9]">
                            <Briefcase size={20} />
                        </span>
                    </button>
                </div>
            )}

            {/* Admin segmented tab bar */}
            {canManageProjects && (
                <div className="overflow-x-auto rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-[#E2E8F0]">
                    <div className="flex min-w-max items-center gap-1.5">
                        {[
                            { id: 'projects', label: 'Showcase Projects', count: projects.length, Icon: Hammer },
                            { id: 'visits', label: 'Visit Bookings', count: adminVisits.length, Icon: Calendar },
                            { id: 'internships', label: 'Internship Applications', count: adminInternships.length, Icon: Briefcase },
                            { id: 'content', label: 'Page Content', count: null, Icon: Pencil }
                        ].map((tab) => {
                            const active = adminTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setAdminTab(tab.id)}
                                    className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm cursor-pointer ${
                                        active
                                            ? 'bg-[#0B1E36] text-white shadow-sm'
                                            : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                                    }`}
                                >
                                    <tab.Icon size={15} />
                                    <span>{tab.label}</span>
                                    {tab.count !== null && (
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                                active ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]' : 'bg-[#E2E8F0] text-[#334155]'
                                            }`}
                                        >
                                            {tab.count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ADMIN TAB: SHOWCASE PROJECTS */}
            {canManageProjects && adminTab === 'projects' && (
                <section className="grid items-start gap-5 lg:grid-cols-12">
                    {/* Left: Add / Edit project form */}
                    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-[#E2E8F0] lg:sticky lg:top-6 lg:col-span-5">
                        <div className="mb-4 flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3.5">
                            <div>
                                <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                    <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                                    {editingProject ? 'Edit project' : 'Add showcase project'}
                                </h2>
                                <p className="mt-1 text-xs text-[#64748B]">
                                    {editingProject
                                        ? `Updating "${editingProject.title}"`
                                        : 'Create a project card displayed on web and mobile.'}
                                </p>
                            </div>
                            {editingProject && (
                                <button
                                    type="button"
                                    onClick={resetProjectForm}
                                    className="shrink-0 rounded-lg border border-[#DCE6F0] px-2.5 py-1.5 text-xs font-semibold text-[#334155] transition hover:bg-[#F8FAFC] cursor-pointer"
                                >
                                    Cancel
                                </button>
                            )}
                        </div>

                        <form onSubmit={handleSaveProject} className="space-y-4">
                            <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                <span>Project title</span>
                                <input
                                    required
                                    maxLength={160}
                                    placeholder="e.g. Smart Irrigation System"
                                    value={form.title}
                                    onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                                    className="w-full rounded-xl border border-[#DCE6F0] px-3.5 py-2.5 text-sm font-normal text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                />
                            </label>

                            <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                <span>Team / student details</span>
                                <input
                                    required
                                    maxLength={180}
                                    placeholder="e.g. Team Alpha · ECE 3rd Year"
                                    value={form.team}
                                    onChange={(event) => setForm((current) => ({ ...current, team: event.target.value }))}
                                    className="w-full rounded-xl border border-[#DCE6F0] px-3.5 py-2.5 text-sm font-normal text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                />
                            </label>

                            <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                <span>Project description</span>
                                <textarea
                                    required
                                    maxLength={4000}
                                    rows={4}
                                    placeholder="Briefly describe what the team built and what problem it solves…"
                                    value={form.description}
                                    onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                                    className="w-full resize-y rounded-xl border border-[#DCE6F0] px-3.5 py-2.5 text-sm font-normal text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                />
                            </label>

                            <div className="space-y-2">
                                <span className="block text-xs font-semibold text-[#334155]">Project image (optional)</span>
                                {(imagePreviewUrl || (editingProject?.image_url && !removeImage)) && (
                                    <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                                        <img
                                            src={imagePreviewUrl || getStaticFileUrl(editingProject.image_url)}
                                            alt=""
                                            className="h-14 w-14 shrink-0 rounded-lg object-cover ring-1 ring-[#E2E8F0]"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-xs font-semibold text-[#1E293B]">
                                                {projectImage?.name || 'Current project image'}
                                            </p>
                                            <p className="text-[11px] text-[#64748B]">
                                                {projectImage ? 'Ready to upload' : 'Keep or replace below'}
                                            </p>
                                        </div>
                                    </div>
                                )}
                                <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-4 text-center transition hover:border-[#0D9488] hover:bg-[#F0FDFA]">
                                    <ImagePlus size={20} className="text-[#0F766E]" />
                                    <span className="text-xs font-semibold text-[#334155]">
                                        {projectImage?.name || (editingProject?.image_url ? 'Click to replace image' : 'Click to upload image')}
                                    </span>
                                    <span className="text-[11px] text-[#64748B]">JPEG, PNG, or WebP</span>
                                    <input
                                        key={editingProject?.id || 'new-project'}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={(event) => {
                                            setProjectImage(event.target.files?.[0] || null);
                                            setRemoveImage(false);
                                        }}
                                        className="sr-only"
                                    />
                                </label>
                                {editingProject?.image_url && !projectImage && (
                                    <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={removeImage}
                                            onChange={(event) => setRemoveImage(event.target.checked)}
                                            className="rounded border-[#CBD5E1] text-[#0D9488]"
                                        />
                                        Remove current image
                                    </label>
                                )}
                            </div>

                            <div className="flex items-center gap-2 pt-1">
                                <button
                                    type="submit"
                                    disabled={isSaving}
                                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0B1E36] px-4 text-sm font-bold text-white transition hover:bg-[#163052] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                                >
                                    {editingProject ? <Pencil size={15} /> : <Plus size={16} />}
                                    {isSaving ? 'Saving…' : editingProject ? 'Save changes' : 'Add project'}
                                </button>
                                {editingProject && (
                                    <button
                                        type="button"
                                        onClick={resetProjectForm}
                                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#DCE6F0] px-4 text-sm font-semibold text-[#475569] transition hover:bg-[#F8FAFC] cursor-pointer"
                                    >
                                        Reset
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>

                    {/* Right: Published projects list */}
                    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-[#E2E8F0] lg:col-span-7">
                        <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#F1F5F9] pb-3.5">
                            <div>
                                <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                    <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                                    Published projects
                                </h2>
                                <p className="mt-1 text-xs text-[#64748B]">
                                    Success stories visible to students in the Maker Space.
                                </p>
                            </div>
                            <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-bold text-[#334155]">
                                {projects.length} {projects.length === 1 ? 'project' : 'projects'}
                            </span>
                        </div>

                        {projectsLoading ? (
                            <div className="space-y-3">
                                {[1, 2, 3].map((i) => (
                                    <div key={i} className="h-24 animate-pulse rounded-xl bg-[#F1F5F9]" />
                                ))}
                            </div>
                        ) : projectsError ? (
                            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                                <p className="font-semibold">{projectsError}</p>
                                <button type="button" onClick={fetchProjects} className="mt-2 text-xs font-bold underline cursor-pointer">
                                    Try again
                                </button>
                            </div>
                        ) : projects.length === 0 ? (
                            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-12 text-center">
                                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6FBF6] text-[#0F766E]">
                                    <Hammer size={22} />
                                </span>
                                <p className="mt-3 text-sm font-bold text-[#1E293B]">No showcase projects yet</p>
                                <p className="mt-1 max-w-xs text-xs text-[#64748B]">
                                    Use the form on the left to publish the first Maker Space project.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {projects.map((project) => {
                                    const isEditing = editingProject?.id === project.id;
                                    return (
                                        <article
                                            key={project.id}
                                            className={`flex items-start gap-4 rounded-xl border p-3.5 transition ${
                                                isEditing
                                                    ? 'border-[#0D9488] bg-[#F0FDFA]/60'
                                                    : 'border-[#E2E8F0] bg-[#F8FAFC]/60 hover:border-[#CBD5E1] hover:bg-white'
                                            }`}
                                        >
                                            {project.image_url ? (
                                                <img
                                                    src={getStaticFileUrl(project.image_url)}
                                                    alt=""
                                                    className="h-20 w-20 shrink-0 rounded-xl bg-[#E6FFFB] object-cover ring-1 ring-[#E2E8F0]"
                                                />
                                            ) : (
                                                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#E6FBF6] text-[#0F766E] ring-1 ring-[#99F6E4]/60">
                                                    <Hammer size={26} strokeWidth={1.8} />
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <h3 className="truncate text-sm font-bold text-[#0F172A]">
                                                            {project.title}
                                                        </h3>
                                                        <p className="mt-0.5 text-xs font-medium text-[#0F766E]">
                                                            {project.team}
                                                        </p>
                                                    </div>
                                                    <div className="flex shrink-0 items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleEditProject(project)}
                                                            aria-label={`Edit ${project.title}`}
                                                            title="Edit project"
                                                            className="rounded-lg p-2 text-[#475569] transition hover:bg-[#E6FBF6] hover:text-[#0F766E] cursor-pointer"
                                                        >
                                                            <Pencil size={15} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteProject(project)}
                                                            aria-label={`Remove ${project.title}`}
                                                            title="Delete project"
                                                            className="rounded-lg p-2 text-[#475569] transition hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    </div>
                                                </div>
                                                <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[#475569] line-clamp-3">
                                                    {project.description}
                                                </p>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* ADMIN TAB: PAGE CONTENT */}
            {canManageProjects && adminTab === 'content' && (
                <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-[#E2E8F0]">
                    <div className="mb-5 border-b border-[#F1F5F9] pb-4">
                        <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                            <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                            Edit student page sections
                        </h2>
                        <p className="mt-1 text-xs text-[#64748B]">
                            Changes are saved for both web and mobile Maker Space pages.
                        </p>
                    </div>
                    {pageContentError && (
                        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800" role="alert">
                            {pageContentError}
                        </p>
                    )}
                    {contentLoading ? (
                        <div className="grid gap-4 lg:grid-cols-2">
                            <div className="h-64 animate-pulse rounded-xl bg-[#F1F5F9]" />
                            <div className="h-64 animate-pulse rounded-xl bg-[#F1F5F9]" />
                        </div>
                    ) : (
                        <form onSubmit={handleSavePageContent} className="space-y-5">
                            <div className="grid items-start gap-5 lg:grid-cols-2">
                                {/* Left card: Overview & visit info */}
                                <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 sm:p-5">
                                    <div>
                                        <h3 className="text-sm font-bold text-[#0F172A]">Overview & Visit Info</h3>
                                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                                            Shown on the main Maker Space landing card.
                                        </p>
                                    </div>
                                    <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                        <span>Capabilities (one per line)</span>
                                        <textarea
                                            required
                                            rows={5}
                                            value={contentForm.capabilities.join('\n')}
                                            onChange={(event) => updateContentList('capabilities', event.target.value)}
                                            className="w-full resize-y rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0F172A] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                        />
                                    </label>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                            <span>Visit hours</span>
                                            <input
                                                required
                                                maxLength={120}
                                                value={contentForm.visit_hours}
                                                onChange={(event) => updateContentField('visit_hours', event.target.value)}
                                                className="w-full rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0F172A] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                            />
                                        </label>
                                        <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                            <span>Visit location</span>
                                            <input
                                                required
                                                maxLength={180}
                                                value={contentForm.visit_location}
                                                onChange={(event) => updateContentField('visit_location', event.target.value)}
                                                className="w-full rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0F172A] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                            />
                                        </label>
                                        <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                            <span>Upcoming event / workshop</span>
                                            <input
                                                required
                                                maxLength={120}
                                                value={contentForm.upcoming_title}
                                                onChange={(event) => updateContentField('upcoming_title', event.target.value)}
                                                className="w-full rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0F172A] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                            />
                                        </label>
                                        <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                            <span>Event date or note</span>
                                            <input
                                                required
                                                maxLength={80}
                                                value={contentForm.upcoming_date}
                                                onChange={(event) => updateContentField('upcoming_date', event.target.value)}
                                                className="w-full rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0F172A] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                            />
                                        </label>
                                    </div>
                                </div>

                                {/* Right card: Form options */}
                                <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 sm:p-5">
                                    <div>
                                        <h3 className="text-sm font-bold text-[#0F172A]">Booking & Internship Options</h3>
                                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                                            Controls the selectable options shown inside student forms.
                                        </p>
                                    </div>

                                    <div className="space-y-2">
                                        <p className="text-xs font-semibold text-[#334155]">Visit days</p>
                                        <div className="flex flex-wrap gap-2">
                                            {WEEKDAY_OPTIONS.map((day) => {
                                                const checked = contentForm.visit_days.includes(day.value);
                                                return (
                                                    <label
                                                        key={day.value}
                                                        className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                                            checked
                                                                ? 'border-[#0B1E36] bg-[#0B1E36] text-white'
                                                                : 'border-[#DCE6F0] bg-white text-[#475569] hover:border-[#0D9488]'
                                                        }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            className="sr-only"
                                                            checked={checked}
                                                            onChange={() => toggleVisitDay(day.value)}
                                                        />
                                                        <span>{day.label}</span>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                        <span>Visit time slots (one per line, e.g. 10:00 AM)</span>
                                        <textarea
                                            required
                                            rows={3}
                                            value={contentForm.visit_time_slots.join('\n')}
                                            onChange={(event) => updateContentList('visit_time_slots', event.target.value)}
                                            className="w-full resize-y rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0F172A] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                        />
                                    </label>

                                    <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                        <span>Internship roles (one per line)</span>
                                        <textarea
                                            required
                                            rows={3}
                                            value={contentForm.internship_roles.join('\n')}
                                            onChange={(event) => updateContentList('internship_roles', event.target.value)}
                                            className="w-full resize-y rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0F172A] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                        />
                                    </label>

                                    <label className="block space-y-1.5 text-xs font-semibold text-[#334155]">
                                        <span>Internship availability options (one per line)</span>
                                        <textarea
                                            required
                                            rows={3}
                                            value={contentForm.internship_availabilities.join('\n')}
                                            onChange={(event) => updateContentList('internship_availabilities', event.target.value)}
                                            className="w-full resize-y rounded-xl border border-[#DCE6F0] bg-white px-3.5 py-2.5 text-sm font-normal text-[#0F172A] outline-none transition focus:border-[#0D9488] focus:ring-2 focus:ring-[#0D9488]/15"
                                        />
                                    </label>
                                </div>
                            </div>

                            <div className="flex flex-col gap-3 border-t border-[#F1F5F9] pt-4 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-xs text-[#64748B]">
                                    Updates take effect immediately across student web and mobile apps.
                                </p>
                                <button
                                    type="submit"
                                    disabled={contentSaving}
                                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0B1E36] px-6 text-sm font-bold text-white transition hover:bg-[#163052] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
                                >
                                    {contentSaving ? 'Saving…' : 'Save page content'}
                                </button>
                            </div>
                        </form>
                    )}
                </section>
            )}

            {/* ADMIN TAB: VISIT BOOKINGS */}
            {canManageProjects && adminTab === 'visits' && (
                <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-[#E2E8F0]">
                    <div className="flex flex-col gap-3 border-b border-[#F1F5F9] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                        <div>
                            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                                Visit bookings
                            </h2>
                            <p className="mt-1 text-xs text-[#64748B]">
                                Showing {filteredAdminVisits.length} of {adminVisits.length} requests
                            </p>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <div className="relative">
                                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                                <input
                                    type="text"
                                    value={visitSearch}
                                    onChange={(e) => setVisitSearch(e.target.value)}
                                    placeholder="Search student, ID, branch…"
                                    className="h-9 w-full rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:border-[#0D9488] focus:bg-white sm:w-56"
                                />
                            </div>
                            <select
                                value={visitStatusFilter}
                                onChange={(e) => setVisitStatusFilter(e.target.value)}
                                className="h-9 rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] px-3 text-xs font-semibold capitalize text-[#334155] outline-none transition focus:border-[#0D9488] focus:bg-white cursor-pointer"
                            >
                                <option value="all">All statuses</option>
                                {VISIT_STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st} className="capitalize">
                                        {st}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {adminLoading ? (
                        <div className="space-y-3 p-5">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="h-14 animate-pulse rounded-xl bg-[#F1F5F9]" />
                            ))}
                        </div>
                    ) : filteredAdminVisits.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1D4ED8]">
                                <Calendar size={22} />
                            </span>
                            <p className="mt-3 text-sm font-bold text-[#1E293B]">
                                {adminVisits.length === 0 ? 'No visit bookings yet' : 'No matching visit bookings'}
                            </p>
                            <p className="mt-1 text-xs text-[#64748B]">
                                {adminVisits.length === 0
                                    ? 'Student visit requests will appear here once submitted.'
                                    : 'Try adjusting your search query or status filter.'}
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[680px] text-left text-sm">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                                        <th className="px-5 py-3">Student</th>
                                        <th className="px-4 py-3">Branch / Year</th>
                                        <th className="px-4 py-3">Visit Day</th>
                                        <th className="px-4 py-3">Time Slot</th>
                                        <th className="px-5 py-3 text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#F1F5F9]">
                                    {filteredAdminVisits.map((visit) => (
                                        <tr key={visit.id} className="align-middle transition hover:bg-[#F8FAFC]/80">
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B1E36] text-xs font-bold text-white">
                                                        {getInitials(visit.student_name)}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm font-bold text-[#0F172A]">{visit.student_name}</p>
                                                        <p className="text-xs text-[#64748B]">{visit.admission_number || '—'}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 text-xs font-medium text-[#475569]">
                                                {[visit.branch, visit.current_year ? `Yr ${visit.current_year}` : null].filter(Boolean).join(' · ') || '—'}
                                            </td>
                                            <td className="px-4 py-3.5 text-xs font-semibold text-[#1E293B]">
                                                {formatDisplayDate(visit.visit_date)}
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FBF6] px-2.5 py-1 text-xs font-bold text-[#0F766E]">
                                                    <Clock3 size={12} />
                                                    {visit.time_slot}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <select
                                                    value={visit.status}
                                                    onChange={(e) => handleUpdateVisitStatus(visit.id, e.target.value)}
                                                    className={`rounded-full border px-3 py-1.5 text-xs font-bold capitalize outline-none cursor-pointer ${statusBadgeClasses(visit.status)}`}
                                                >
                                                    {VISIT_STATUS_OPTIONS.map((st) => (
                                                        <option key={st} value={st} className="bg-white text-[#0F172A]">
                                                            {st}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {/* ADMIN TAB: INTERNSHIP APPLICATIONS */}
            {canManageProjects && adminTab === 'internships' && (
                <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#E2E8F0] sm:p-5">
                    <div className="mb-4 flex flex-col gap-3 border-b border-[#F1F5F9] pb-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                                Internship applications
                            </h2>
                            <p className="mt-1 text-xs text-[#64748B]">
                                Showing {filteredAdminInternships.length} of {adminInternships.length} applications
                            </p>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <div className="relative">
                                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                                <input
                                    type="text"
                                    value={internSearch}
                                    onChange={(e) => setInternSearch(e.target.value)}
                                    placeholder="Search student, role, skills…"
                                    className="h-9 w-full rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] pl-9 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none transition focus:border-[#0D9488] focus:bg-white sm:w-56"
                                />
                            </div>
                            <select
                                value={internStatusFilter}
                                onChange={(e) => setInternStatusFilter(e.target.value)}
                                className="h-9 rounded-xl border border-[#DCE6F0] bg-[#F8FAFC] px-3 text-xs font-semibold capitalize text-[#334155] outline-none transition focus:border-[#0D9488] focus:bg-white cursor-pointer"
                            >
                                <option value="all">All statuses</option>
                                {INTERNSHIP_STATUS_OPTIONS.map((st) => (
                                    <option key={st} value={st} className="capitalize">
                                        {st}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {adminLoading ? (
                        <div className="grid gap-4 xl:grid-cols-2">
                            {[1, 2].map((i) => (
                                <div key={i} className="h-44 animate-pulse rounded-2xl bg-[#F1F5F9]" />
                            ))}
                        </div>
                    ) : filteredAdminInternships.length === 0 ? (
                        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-12 text-center">
                            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F3FF] text-[#6D28D9]">
                                <Briefcase size={22} />
                            </span>
                            <p className="mt-3 text-sm font-bold text-[#1E293B]">
                                {adminInternships.length === 0 ? 'No internship applications yet' : 'No matching applications'}
                            </p>
                            <p className="mt-1 text-xs text-[#64748B]">
                                {adminInternships.length === 0
                                    ? 'Student applications will appear here once submitted.'
                                    : 'Try adjusting your search query or status filter.'}
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-4 xl:grid-cols-2">
                            {filteredAdminInternships.map((app) => (
                                <article
                                    key={app.id}
                                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-4 transition hover:border-[#CBD5E1] hover:bg-white"
                                >
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B1E36] text-xs font-bold text-white">
                                                    {getInitials(app.student_name)}
                                                </span>
                                                <div className="min-w-0">
                                                    <h3 className="truncate text-sm font-bold text-[#0F172A]">{app.student_name}</h3>
                                                    <p className="text-xs text-[#64748B]">
                                                        {[
                                                            app.admission_number,
                                                            app.branch,
                                                            app.current_year ? `Year ${app.current_year}` : null
                                                        ].filter(Boolean).join(' · ') || '—'}
                                                    </p>
                                                </div>
                                            </div>
                                            <select
                                                value={app.status}
                                                onChange={(e) => handleUpdateInternshipStatus(app.id, e.target.value)}
                                                className={`rounded-full border px-3 py-1.5 text-xs font-bold capitalize outline-none cursor-pointer ${statusBadgeClasses(app.status)}`}
                                            >
                                                {INTERNSHIP_STATUS_OPTIONS.map((st) => (
                                                    <option key={st} value={st} className="bg-white text-[#0F172A]">
                                                        {st}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className="flex flex-wrap gap-2 text-xs">
                                            <span className="rounded-full bg-[#0B1E36] px-2.5 py-1 font-bold text-white">
                                                {app.role}
                                            </span>
                                            <span className="rounded-full border border-[#CBD5E1] bg-white px-2.5 py-1 font-semibold text-[#334155]">
                                                {app.availability}
                                            </span>
                                            {app.portfolio_url && (
                                                <a
                                                    href={app.portfolio_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 rounded-full border border-[#99F6E4] bg-[#E6FBF6] px-2.5 py-1 font-bold text-[#0F766E] hover:underline"
                                                >
                                                    Portfolio <ExternalLink size={12} />
                                                </a>
                                            )}
                                        </div>

                                        {app.skills && (
                                            <p className="text-xs text-[#475569]">
                                                <strong className="font-semibold text-[#0F172A]">Skills:</strong> {app.skills}
                                            </p>
                                        )}
                                    </div>

                                    <p className="whitespace-pre-line rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs leading-relaxed text-[#334155]">
                                        {app.motivation}
                                    </p>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {/* STUDENT VIEW */}
            {!canManageProjects && (
                <>
                    <div className="aspect-[1.7] overflow-hidden rounded-[22px] bg-[#0B1E36] shadow-sm sm:aspect-[2.3]">
                        <img
                            src="/images/maker-space-workshop.svg"
                            alt="Illustration of a student maker workshop with tools and a 3D printer"
                            className="h-full w-full object-cover"
                        />
                    </div>

                    <section className="space-y-3">
                        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#0F8D82]">Maker Space</p>
                        <h2 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#1E2B50] sm:text-3xl">
                            Build anything
                        </h2>
                        <p className="max-w-3xl text-sm leading-[1.55] text-[#596582] sm:text-[15px]">
                            The Maker Space is the campus workshop where ideas become real things. Any student can walk in,
                            learn the machines and build projects for class, contests or fun.
                        </p>
                        {isStudentPage && (
                            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                                <button
                                    type="button"
                                    onClick={() => scrollToStudentForm('visit')}
                                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#5EEAD4] px-5 text-sm font-bold text-[#073B3B] transition hover:bg-[#2DD4BF] cursor-pointer"
                                >
                                    Book a visit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => scrollToStudentForm('internship')}
                                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#1D274F] px-5 text-sm font-bold text-white transition hover:bg-[#283866] cursor-pointer"
                                >
                                    Apply for internship
                                </button>
                            </div>
                        )}
                    </section>

                    <section id="visit-details" className="scroll-mt-5 rounded-[22px] bg-white p-4 shadow-sm sm:p-5">
                        <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#1E2B50]">
                            <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                            Visit
                        </h3>
                        <dl className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-xs sm:grid-cols-[76px_minmax(0,1fr)] sm:text-[13px]">
                            <dt className="text-[#73809A]">Timings</dt>
                            <dd className="flex items-center gap-2 font-semibold text-[#344263]">
                                <Clock3 size={14} className="shrink-0 text-[#0F8D82]" />
                                {pageContent.visit_hours}
                            </dd>
                            <dt className="text-[#73809A]">Where</dt>
                            <dd className="flex items-start gap-2 font-semibold text-[#344263]">
                                <MapPin size={14} className="mt-0.5 shrink-0 text-[#0F8D82]" />
                                {pageContent.visit_location}
                            </dd>
                        </dl>
                    </section>

                    {/* STUDENT FORMS: BOOK A VISIT & APPLY FOR INTERNSHIP */}
                    {isStudentPage && activeStudentForm && (
                        <div className="grid gap-4 items-start">
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setActiveStudentForm(null)}
                                    aria-label="Close form"
                                    title="Close form"
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#64748B] shadow-sm ring-1 ring-[#E2E8F0] transition hover:bg-[#F1F5F9] hover:text-[#1E293B] cursor-pointer"
                                >
                                    <X size={15} />
                                </button>
                            </div>
                            {/* Book a visit form */}
                            {activeStudentForm === 'visit' && <section
                                ref={visitSectionRef}
                                className="scroll-mt-5 rounded-[22px] border border-[#5EEAD4] bg-white p-4 shadow-sm sm:p-5"
                            >
                                <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                    <span className="h-5 w-1 rounded-full bg-[#0D9488]" />
                                    Book a visit
                                </h3>
                                <form onSubmit={handleConfirmVisit} className="space-y-4">
                                    <div>
                                        <p className="mb-2 text-xs font-semibold text-[#0F172A]">Day</p>
                                        <div className="flex flex-wrap gap-2">
                                            {upcomingDays.map((day) => {
                                                const active = selectedDay === day.dateStr;
                                                return (
                                                    <button
                                                        key={day.dateStr}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedDay(day.dateStr);
                                                            setSelectedSlot('');
                                                        }}
                                                        className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                                                            active
                                                                ? 'border-[#0B1E36] bg-[#0B1E36] text-white'
                                                                : 'border-[#DCE6F0] bg-white text-[#1E293B] hover:border-[#0D9488]'
                                                        }`}
                                                    >
                                                        {day.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div>
                                        <p className="mb-2 text-xs font-semibold text-[#0F172A]">Time</p>
                                        <div className="flex flex-wrap gap-2">
                                            {visitTimeSlots.map((slot) => {
                                                const past = isSlotPast(selectedDayObj, slot);
                                                const active = selectedSlot === slot.label && !past;
                                                return (
                                                    <button
                                                        key={slot.label}
                                                        type="button"
                                                        disabled={past}
                                                        onClick={() => setSelectedSlot(slot.label)}
                                                        className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                                                            past
                                                                ? 'cursor-not-allowed border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8] line-through'
                                                                : active
                                                                ? 'cursor-pointer border-[#0B1E36] bg-[#0B1E36] text-white'
                                                                : 'cursor-pointer border-[#DCE6F0] bg-white text-[#1E293B] hover:border-[#0D9488]'
                                                        }`}
                                                    >
                                                        {slot.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={submittingVisit || !selectedSlot}
                                        className="w-full min-h-11 rounded-xl bg-[#0B1E36] px-5 text-sm font-bold text-white transition hover:bg-[#163052] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                                    >
                                        {submittingVisit ? 'Submitting…' : 'Request visit'}
                                    </button>
                                </form>

                            </section>}

                            {/* Apply for internship form */}
                            {activeStudentForm === 'internship' && <section
                                ref={internshipSectionRef}
                                className="scroll-mt-5 rounded-[22px] border border-[#5EEAD4] bg-white p-4 shadow-sm sm:p-5"
                            >
                                <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-[#0F172A]">
                                    <span className="h-5 w-1 rounded-full bg-[#0D9488]" />
                                    Apply for internship
                                </h3>
                                <form onSubmit={handleSubmitInternship} className="space-y-4">
                                    <div>
                                        <p className="mb-2 text-xs font-semibold text-[#0F172A]">Role</p>
                                        <div className="flex flex-wrap gap-2">
                                            {pageContent.internship_roles.map((role) => {
                                                const active = internForm.role === role;
                                                return (
                                                    <button
                                                        key={role}
                                                        type="button"
                                                        onClick={() => setInternForm((prev) => ({ ...prev, role }))}
                                                        className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                                                            active
                                                                ? 'border-[#0B1E36] bg-[#0B1E36] text-white'
                                                                : 'border-[#DCE6F0] bg-white text-[#1E293B] hover:border-[#0D9488]'
                                                        }`}
                                                    >
                                                        {role}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div>
                                        <p className="mb-2 text-xs font-semibold text-[#0F172A]">Time you can give</p>
                                        <div className="flex flex-wrap gap-2">
                                            {pageContent.internship_availabilities.map((avail) => {
                                                const active = internForm.availability === avail;
                                                return (
                                                    <button
                                                        key={avail}
                                                        type="button"
                                                        onClick={() => setInternForm((prev) => ({ ...prev, availability: avail }))}
                                                        className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                                                            active
                                                                ? 'border-[#0B1E36] bg-[#0B1E36] text-white'
                                                                : 'border-[#DCE6F0] bg-white text-[#1E293B] hover:border-[#0D9488]'
                                                        }`}
                                                    >
                                                        {avail}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <label className="block space-y-1.5 text-xs font-semibold text-[#0F172A]">
                                        <span>Skills and interests (optional)</span>
                                        <input
                                            type="text"
                                            maxLength={500}
                                            placeholder="e.g. React Native, Figma, soldering"
                                            value={internForm.skills}
                                            onChange={(e) => setInternForm((prev) => ({ ...prev, skills: e.target.value }))}
                                            className="w-full rounded-xl border border-[#DCE6F0] px-3.5 py-2.5 text-sm font-normal text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#0D9488]"
                                        />
                                    </label>

                                    <label className="block space-y-1.5 text-xs font-semibold text-[#0F172A]">
                                        <span>Résumé or portfolio link (optional)</span>
                                        <input
                                            type="url"
                                            maxLength={500}
                                            placeholder="https://"
                                            value={internForm.portfolio_url}
                                            onChange={(e) => setInternForm((prev) => ({ ...prev, portfolio_url: e.target.value }))}
                                            className="w-full rounded-xl border border-[#DCE6F0] px-3.5 py-2.5 text-sm font-normal text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#0D9488]"
                                        />
                                    </label>

                                    <label className="block space-y-1.5 text-xs font-semibold text-[#0F172A]">
                                        <span>Why you?</span>
                                        <textarea
                                            rows={3}
                                            maxLength={4000}
                                            placeholder="What would you like to build or learn here?"
                                            value={internForm.motivation}
                                            onChange={(e) => setInternForm((prev) => ({ ...prev, motivation: e.target.value }))}
                                            className="w-full resize-y rounded-xl border border-[#DCE6F0] px-3.5 py-2.5 text-sm font-normal text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#0D9488]"
                                        />
                                        <span className="block text-[11px] font-medium text-[#64748B]">
                                            {internForm.motivation.trim().length}/30 characters minimum
                                        </span>
                                    </label>

                                    <button
                                        type="submit"
                                        disabled={submittingIntern}
                                        className="w-full min-h-11 rounded-xl bg-[#0B1E36] px-5 text-sm font-bold text-white transition hover:bg-[#163052] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                                    >
                                        {submittingIntern ? 'Submitting…' : 'Submit application'}
                                    </button>
                                </form>

                            </section>}
                        </div>
                    )}

                    {isStudentPage && (myVisits.length > 0 || myApplications.length > 0) && (
                        <div className="grid gap-4 lg:grid-cols-2 items-start">
                            {myVisits.length > 0 && (
                                <section className="rounded-[22px] bg-white p-4 shadow-sm sm:p-5">
                                    <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#1E2B50]">
                                        <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                                        Visit bookings
                                    </h3>
                                    <div className="space-y-2">
                                        {myVisits.slice(0, 3).map((visit) => (
                                            <div key={visit.id} className="flex items-center justify-between gap-2 text-xs">
                                                <span className="font-medium text-[#1E293B]">
                                                    {formatDisplayDate(visit.visit_date)} · {visit.time_slot}
                                                </span>
                                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusBadgeClasses(visit.status)}`}>
                                                    {visit.status}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}
                            {myApplications.length > 0 && (
                                <section className="rounded-[22px] bg-white p-4 shadow-sm sm:p-5">
                                    <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#1E2B50]">
                                        <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                                        Internship applications
                                    </h3>
                                    <div className="space-y-2">
                                        {myApplications.slice(0, 3).map((application) => (
                                            <div key={application.id} className="flex items-center justify-between gap-2 text-xs">
                                                <span className="min-w-0 truncate font-medium text-[#1E293B]">
                                                    {application.role} · {application.availability}
                                                </span>
                                                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusBadgeClasses(application.status)}`}>
                                                    {application.status}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}
                        </div>
                    )}

                    <section className="rounded-[22px] bg-white p-4 shadow-sm sm:p-5">
                        <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-[#1E2B50]">
                            <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                            What you can do here
                        </h3>
                        <ul className="space-y-2.5">
                            {pageContent.capabilities.map((capability) => (
                                <li key={capability} className="flex items-start gap-2.5 text-[13px] leading-5 text-[#344263]">
                                    <Check size={15} className="mt-0.5 shrink-0 text-[#11A99A]" strokeWidth={3} />
                                    <span>{capability}</span>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section className="space-y-3">
                        <h3 className="flex items-center gap-2 text-base font-bold text-[#1E2B50]">
                            <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                            Success stories
                        </h3>
                        {canManageProjects && (
                            <section className="rounded-[22px] border border-[#DCE6F0] bg-white p-4 shadow-sm sm:p-5">
                                <div className="mb-4 flex items-center justify-between gap-3">
                                    <div>
                                        <h4 className="text-sm font-bold text-[#1E2B50]">Manage showcase projects</h4>
                                        <p className="mt-1 text-xs text-[#687590]">Add, edit, or remove projects shown to students.</p>
                                    </div>
                                    {editingProject && (
                                        <button
                                            type="button"
                                            onClick={resetProjectForm}
                                            className="shrink-0 rounded-lg border border-[#DCE6F0] px-3 py-2 text-xs font-semibold text-[#344263] hover:bg-[#F8FAFC]"
                                        >
                                            Cancel edit
                                        </button>
                                    )}
                                </div>
                                <form onSubmit={handleSaveProject} className="grid gap-3 sm:grid-cols-2">
                                    <label className="space-y-1 text-xs font-semibold text-[#344263]">
                                        Project title
                                        <input
                                            required
                                            maxLength={160}
                                            value={form.title}
                                            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                                            className="w-full rounded-lg border border-[#DCE6F0] px-3 py-2.5 text-sm font-normal outline-none focus:border-[#0F8D82]"
                                        />
                                    </label>
                                    <label className="space-y-1 text-xs font-semibold text-[#344263]">
                                        Team / student details
                                        <input
                                            required
                                            maxLength={180}
                                            value={form.team}
                                            onChange={(event) => setForm((current) => ({ ...current, team: event.target.value }))}
                                            className="w-full rounded-lg border border-[#DCE6F0] px-3 py-2.5 text-sm font-normal outline-none focus:border-[#0F8D82]"
                                        />
                                    </label>
                                    <label className="space-y-1 text-xs font-semibold text-[#344263] sm:col-span-2">
                                        Project description
                                        <textarea
                                            required
                                            maxLength={4000}
                                            rows={3}
                                            value={form.description}
                                            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                                            className="w-full resize-y rounded-lg border border-[#DCE6F0] px-3 py-2.5 text-sm font-normal outline-none focus:border-[#0F8D82]"
                                        />
                                    </label>
                                    <label className="flex items-center gap-2 rounded-lg border border-dashed border-[#C8D5E3] px-3 py-3 text-xs text-[#52617D] sm:col-span-2">
                                        <ImagePlus size={17} className="shrink-0 text-[#0F8D82]" />
                                        <span className="min-w-0 flex-1 truncate">
                                            {projectImage?.name || (editingProject?.image_url ? 'Replace project image (optional)' : 'Add project image (optional)')}
                                        </span>
                                        <input
                                            key={editingProject?.id || 'new-project'}
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            onChange={(event) => {
                                                setProjectImage(event.target.files?.[0] || null);
                                                setRemoveImage(false);
                                            }}
                                            className="max-w-[190px] text-[11px]"
                                        />
                                    </label>
                                    {editingProject?.image_url && !projectImage && (
                                        <label className="flex items-center gap-2 text-xs text-[#53617E] sm:col-span-2">
                                            <input
                                                type="checkbox"
                                                checked={removeImage}
                                                onChange={(event) => setRemoveImage(event.target.checked)}
                                            />
                                            Remove current image
                                        </label>
                                    )}
                                    <div className="sm:col-span-2">
                                        <button
                                            type="submit"
                                            disabled={isSaving}
                                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#1D274F] px-4 text-sm font-bold text-white transition hover:bg-[#283866] disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                            {editingProject ? <Pencil size={15} /> : <Plus size={16} />}
                                            {isSaving ? 'Saving…' : editingProject ? 'Save changes' : 'Add project'}
                                        </button>
                                    </div>
                                </form>
                            </section>
                        )}
                        {projectsLoading ? (
                            <p className="rounded-xl bg-white p-4 text-sm text-[#687590]">Loading projects…</p>
                        ) : projectsError ? (
                            <div role="alert" className="rounded-xl bg-white p-4 text-sm text-red-700">
                                <p>{projectsError}</p>
                                <button type="button" onClick={fetchProjects} className="mt-2 font-semibold underline">Try again</button>
                            </div>
                        ) : projects.length === 0 ? (
                            <p className="rounded-xl bg-white p-4 text-sm text-[#687590]">
                                {canManageProjects ? 'No projects yet. Add the first project using the form above.' : 'Projects will appear here once they are added.'}
                            </p>
                        ) : null}
                        <div className="grid gap-3 sm:grid-cols-2">
                            {projects.map((project) => (
                                <article key={project.id} className="flex items-start gap-3 rounded-[20px] bg-white p-3 shadow-sm">
                                    {project.image_url ? (
                                        <img
                                            src={getStaticFileUrl(project.image_url)}
                                            alt=""
                                            className="h-[76px] w-[76px] shrink-0 rounded-2xl bg-[#E6FFFB] object-cover"
                                        />
                                    ) : (
                                        <div className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-2xl bg-[#E6FFFB]">
                                            <Hammer size={30} color="#0F766E" strokeWidth={1.8} />
                                        </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <h4 className="text-[13px] font-bold leading-snug text-[#263456]">{project.title}</h4>
                                        <p className="mt-0.5 text-[11px] text-[#687590]">{project.team}</p>
                                        <p className="mt-1 whitespace-pre-line text-[11px] leading-[1.45] text-[#53617E]">{project.description}</p>
                                    </div>
                                    {canManageProjects && (
                                        <div className="flex shrink-0 flex-col gap-1">
                                            <button
                                                type="button"
                                                onClick={() => handleEditProject(project)}
                                                aria-label={`Edit ${project.title}`}
                                                className="rounded-lg p-2 text-[#53617E] hover:bg-[#F1F5F9] hover:text-[#0F766E]"
                                            >
                                                <Pencil size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteProject(project)}
                                                aria-label={`Remove ${project.title}`}
                                                className="rounded-lg p-2 text-[#53617E] hover:bg-red-50 hover:text-red-600"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    )}
                                </article>
                            ))}
                        </div>
                    </section>

                    <section className="rounded-[22px] bg-white p-4 shadow-sm sm:p-5">
                        <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-[#1E2B50]">
                            <span className="h-5 w-1 rounded-full bg-[#22B8A8]" />
                            Upcoming here
                        </h3>
                        <div className="flex items-center justify-between gap-3 border-b border-[#EEF2F7] py-2.5 text-[13px] font-semibold text-[#344263]">
                            <span>{pageContent.upcoming_title}</span>
                            <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#687590]">
                                {pageContent.upcoming_date} <ArrowRight size={13} />
                            </span>
                        </div>
                    </section>
                </>
            )}
        </main>
    );
};

export default MakerSpace;
