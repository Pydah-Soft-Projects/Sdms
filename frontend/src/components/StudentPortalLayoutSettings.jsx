import React, { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import {
    Save,
    Layout,
    Megaphone,
    Calendar,
    FileText,
    Briefcase,
    Ticket,
    MessageSquare,
    Eye,
    EyeOff,
    Bus,
    Award,
    BookMarked,
    Building2,
    MapPin
} from 'lucide-react';
import api from '../config/api';

const DEFAULT_LAYOUT = {
    dashboard: true,
    classes: true,
    pay: true,
    exams: true,
    me: true,
    'live-bus': true,
    hostel: true,
    library: true,
    placements: true,
    assignments: true,
    events: true,
    requests: true,
    certificates: true,
    newsletter: true,
    achievements: true,
    feedback: true,
    'internship-attendance': true
};

const StudentPortalLayoutSettings = ({ readOnly = false }) => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [layout, setLayout] = useState(DEFAULT_LAYOUT);

    useEffect(() => {
        fetchLayoutSettings();
    }, []);

    const fetchLayoutSettings = async () => {
        try {
            setLoading(true);
            const response = await api.get('/settings/student-layout');
            if (response.data.success) {
                const settings = response.data.data || {};
                setLayout(Object.fromEntries(
                    Object.keys(DEFAULT_LAYOUT).map((key) => [
                        key,
                        typeof settings[key] === 'boolean' ? settings[key] : DEFAULT_LAYOUT[key]
                    ])
                ));
            }
        } catch (error) {
            console.error('Failed to load layout settings:', error);
            toast.error('Failed to load layout settings');
        } finally {
            setLoading(false);
        }
    };

    const handleToggle = (key) => {
        setLayout(prev => ({
            ...prev,
            [key]: !prev[key]
        }));
    };

    const handleSave = async () => {
        try {
            setSaving(true);
            const response = await api.put('/settings/student-layout', { layout });
            if (response.data.success) {
                toast.success('Student portal layout updated successfully');
            } else {
                toast.error(response.data.message || 'Failed to update student portal layout');
            }
        } catch (error) {
            console.error('Failed to save layout settings:', error);
            toast.error('Failed to save layout settings');
        } finally {
            setSaving(false);
        }
    };

    const components = [
        { key: 'dashboard', label: 'Home (Dashboard)', icon: Layout, description: 'Home tab and student dashboard' },
        { key: 'classes', label: 'Classes', icon: BookMarked, description: 'Classes, timetable, attendance, and feedback entry point' },
        { key: 'pay', label: 'Pay', icon: Briefcase, description: 'Student fee and payment tab' },
        { key: 'exams', label: 'Exams', icon: FileText, description: 'Exams, results, and exam information tab' },
        { key: 'me', label: 'Me (Profile)', icon: Eye, description: 'Student profile and account tab' },
        { key: 'live-bus', label: 'Live Bus', icon: Bus, description: 'Live transport route, driver contact, and status sharing' },
        { key: 'hostel', label: 'Hostel', icon: Building2, description: 'Dynamic room, mess, attendance, leave, and complaint details' },
        { key: 'library', label: 'Library', icon: BookMarked, description: 'Search the college library catalog and book availability' },
        { key: 'placements', label: 'Placements', icon: Briefcase, description: 'Placement portal access, currently linked to CRT' },
        { key: 'assignments', label: 'Assignments', icon: FileText, description: 'View due dates and submit assignment files' },
        { key: 'events', label: 'Events', icon: Calendar, description: 'Upcoming college events and schedules' },
        { key: 'requests', label: 'Requests', icon: Ticket, description: 'Raise and track student service requests' },
        { key: 'certificates', label: 'Certificates', icon: Briefcase, description: 'Request certificates and track their status' },
        { key: 'newsletter', label: 'Newsletter', icon: Megaphone, description: 'Official college notices and circulars' },
        { key: 'achievements', label: 'Achievements', icon: Award, description: 'Student achievement and recognition posts' },
        { key: 'feedback', label: 'Feedback in Classes', icon: MessageSquare, description: 'Feedback surveys available from the Classes page' },
        { key: 'internship-attendance', label: 'Internship Attendance', icon: MapPin, description: 'Daily internship check-in, check-out, and location attendance' },
    ];

    if (loading) {
        return (
            <div className="p-12 flex items-center justify-center">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
                    <p className="mt-4 text-muted-text text-sm">Loading layout settings...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                    <h2 className="text-lg font-bold text-main flex items-center gap-2">
                        <Layout size={20} className="text-primary" />
                        Student Portal Layout
                    </h2>
                    <p className="text-sm text-muted-text">Control the student bottom bar and the available student pages</p>
                </div>
                {!readOnly && (
                <button
                    onClick={handleSave}
                    disabled={saving}
                    className="px-5 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover flex items-center gap-2 text-sm font-medium shadow-sm transition-all disabled:opacity-50"
                >
                    <Save size={16} />
                    {saving ? 'Saving...' : 'Save Changes'}
                </button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {components.map((comp) => {
                    const Icon = comp.icon;
                    const isEnabled = layout[comp.key];

                    return (
                        <div
                            key={comp.key}
                            className={`p-4 rounded-xl border transition-all duration-300 ${isEnabled
                                ? 'bg-surface border-[var(--primary-light)] shadow-sm'
                                : 'bg-background border-border'
                                }`}
                        >
                            <div className="flex items-start justify-between mb-3">
                                <div className={`p-2 rounded-lg ${isEnabled ? 'bg-[var(--primary-light)] text-primary' : 'bg-background text-muted-text'
                                    }`}>
                                    <Icon size={18} />
                                </div>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={Boolean(isEnabled)}
                                    aria-label={`Toggle ${comp.label}`}
                                    onClick={() => handleToggle(comp.key)}
                                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${isEnabled
                                        ? 'border-primary bg-primary'
                                        : 'border-slate-400 bg-slate-300'
                                        }`}
                                >
                                    <span
                                        className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-sm transition-transform ${isEnabled ? 'translate-x-[18px]' : 'translate-x-1'
                                            }`}
                                    />
                                </button>
                            </div>

                            <div>
                                <h3 className={`font-bold text-sm mb-1 ${isEnabled ? 'text-main' : 'text-muted-text'}`}>
                                    {comp.label}
                                </h3>
                                <p className="text-[11px] text-muted-text leading-tight h-8 overflow-hidden">
                                    {comp.description}
                                </p>
                            </div>

                            <div className="mt-3 pt-3 border-t border-border flex items-center justify-between">
                                <span className={`text-[10px] font-bold uppercase tracking-wider ${isEnabled ? 'text-success' : 'text-muted-text'
                                    }`}>
                                    {isEnabled ? 'Visible' : 'Hidden'}
                                </span>
                                {isEnabled ? (
                                    <Eye size={14} className="text-success" />
                                ) : (
                                    <EyeOff size={14} className="text-muted-text" />
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="bg-[var(--primary-light)] p-4 rounded-xl border border-[var(--primary-light)] flex gap-3">
                <div className="p-2 bg-[var(--primary-light)] rounded-lg text-primary h-fit">
                    <Layout size={18} />
                </div>
                <div>
                    <h4 className="font-bold text-primary text-xs">Portal Visibility Note</h4>
                    <p className="text-primary text-[11px] mt-0.5">
                        Changes here apply immediately across student accounts. Core bottom-bar pages and the listed student pages can each be shown or hidden.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default StudentPortalLayoutSettings;
