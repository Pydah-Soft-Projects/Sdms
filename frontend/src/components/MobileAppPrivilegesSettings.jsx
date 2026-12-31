import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Save,
  Smartphone,
  Layout,
  BookMarked,
  Briefcase,
  FileText,
  Eye,
  EyeOff,
  Bus,
  Building2,
  Calendar,
  Megaphone,
  Ticket,
  Award,
  MessageSquare,
  GraduationCap,
  TrendingUp,
  Search,
  CheckSquare,
  MapPin
} from 'lucide-react';
import api from '../config/api';

const MOBILE_PAGE_GROUPS = [
  {
    title: 'Bottom Navigation Tabs',
    subtitle: 'Core tabs visible in the mobile bottom bar (at least one must stay enabled)',
    items: [
      { key: 'dashboard', label: 'Home (Dashboard)', icon: Layout, description: 'Main mobile home dashboard and quick overview' },
      { key: 'classes', label: 'Classes', icon: BookMarked, description: 'Classes tab container (Timetable & Attendance)' },
      { key: 'pay', label: 'Pay (Fees & Payments)', icon: Briefcase, description: 'Fee dues, breakdowns, and online payment screen' },
      { key: 'exams', label: 'Exams', icon: FileText, description: 'Exam notifications, applications, and timetables' },
      { key: 'me', label: 'Me (Profile & ID Card)', icon: Eye, description: 'Student profile, digital ID card, and quick links' },
    ],
  },
  {
    title: 'Page Modules (Sub-Sections)',
    subtitle: 'Disable specific modules inside Classes, Exams, or Dashboard without hiding the entire page',
    items: [
      { key: 'attendance', label: 'Attendance Module', icon: CheckSquare, description: 'Subject-wise attendance in Classes and Dashboard Attendance card' },
      { key: 'timetable', label: 'Timetable Module', icon: Calendar, description: 'Class timetable tab in Classes and Your Day schedule' },
      { key: 'internal-marks', label: 'Internal Marks / Exam Desk', icon: TrendingUp, description: 'Internal marks and Exam Desk summary card' },
      { key: 'feedback', label: 'Faculty Feedback', icon: MessageSquare, description: 'Course & faculty feedback banner and surveys' },
    ],
  },
  {
    title: 'Mobile App Pages',
    subtitle: 'Standalone student pages accessible from Dashboard, Spotlight, and Profile',
    items: [
      { key: 'assignments', label: 'Assignments', icon: FileText, description: 'View due dates and submit assignment files' },
      { key: 'library', label: 'Library', icon: BookMarked, description: 'Search library catalog, availability, and borrowed books' },
      { key: 'events', label: 'Events & Campus Highlights', icon: Calendar, description: 'Upcoming college events and campus highlights' },
      { key: 'announcements', label: 'Notice Board & Announcements', icon: Megaphone, description: 'Official college notices and announcements' },
      { key: 'newsletter', label: 'Campus Chronicle', icon: Megaphone, description: 'College newsletter and student stories' },
      { key: 'achievements', label: 'Achievements & Leaderboard', icon: Award, description: 'Student achievements and leaderboard' },
      { key: 'clubs', label: 'Student Clubs', icon: Award, description: 'Browse and join campus student clubs' },
      { key: 'maker-space', label: 'Maker Space', icon: Layout, description: 'Maker Space projects and visit bookings' },
      { key: 'internship', label: 'Startup Factory / Internship', icon: Briefcase, description: 'Startup Factory and internship applications' },
      { key: 'internship-attendance', label: 'Internship Attendance', icon: MapPin, description: 'Daily internship check-in, check-out, and location attendance' },
      { key: 'placements', label: 'Placements & CRT', icon: TrendingUp, description: 'Placement portal and CRT training updates' },
      { key: 'polls', label: 'Campus Polls', icon: MessageSquare, description: 'Interactive student polls and voting' },
      { key: 'transport', label: 'Live Bus / Transport', icon: Bus, description: 'Live bus GPS map, stops, ETA, and route tracking' },
      { key: 'hostel', label: 'Hostel', icon: Building2, description: 'Hostel room, mess menu, attendance, and leave details' },
      { key: 'semester-registration', label: 'Semester Registration', icon: GraduationCap, description: 'Semester registration banner and registration flow' },
      { key: 'requests', label: 'Services & Support Tickets', icon: Ticket, description: 'Raise and track campus service requests and tickets' },
      { key: 'certificates', label: 'Certificates', icon: FileText, description: 'Request and track official certificates' },
      { key: 'my-documents', label: 'My Documents', icon: FileText, description: 'Uploaded academic and personal documents' },
      { key: 'scholarship', label: 'Scholarship', icon: GraduationCap, description: 'Scholarship eligibility and status details' },
    ],
  },
];

const DEFAULT_PRIVILEGES = MOBILE_PAGE_GROUPS.reduce((acc, group) => {
  group.items.forEach((item) => {
    acc[item.key] = true;
  });
  return acc;
}, {});

const MobileAppPrivilegesSettings = ({ readOnly = false }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [privileges, setPrivileges] = useState(DEFAULT_PRIVILEGES);

  useEffect(() => {
    fetchPrivileges();
  }, []);

  const fetchPrivileges = async () => {
    try {
      setLoading(true);
      const response = await api.get('/settings/mobile-app-privileges');
      if (response.data?.success) {
        const settings = response.data.data || {};
        setPrivileges(
          Object.fromEntries(
            Object.keys(DEFAULT_PRIVILEGES).map((key) => [
              key,
              typeof settings[key] === 'boolean' ? settings[key] : DEFAULT_PRIVILEGES[key],
            ])
          )
        );
      }
    } catch (error) {
      console.error('Failed to load mobile app privileges:', error);
      toast.error('Failed to load mobile app privileges');
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = (key) => {
    if (readOnly) return;
    setPrivileges((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSetAll = (enabled) => {
    if (readOnly) return;
    setPrivileges((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        if (!enabled && key === 'dashboard') {
          next[key] = true;
        } else {
          next[key] = enabled;
        }
      });
      return next;
    });
  };

  const handleSave = async () => {
    if (readOnly) return;
    const hasBottomTab = ['dashboard', 'classes', 'pay', 'exams', 'me'].some(
      (key) => privileges[key]
    );
    if (!hasBottomTab) {
      toast.error('At least one bottom navigation tab must remain enabled');
      return;
    }

    try {
      setSaving(true);
      const response = await api.put('/settings/mobile-app-privileges', { privileges });
      if (response.data?.success) {
        const saved = response.data.data || {};
        setPrivileges((prev) =>
          Object.fromEntries(
            Object.keys(DEFAULT_PRIVILEGES).map((key) => [
              key,
              typeof saved[key] === 'boolean' ? saved[key] : prev[key],
            ])
          )
        );
        toast.success('Mobile app page privileges updated successfully');
      } else {
        toast.error(response.data?.message || 'Failed to update mobile app privileges');
      }
    } catch (error) {
      console.error('Failed to save mobile app privileges:', error);
      toast.error(error.response?.data?.message || 'Failed to save mobile app privileges');
    } finally {
      setSaving(false);
    }
  };

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return MOBILE_PAGE_GROUPS;
    return MOBILE_PAGE_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.key.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
      ),
    })).filter((group) => group.items.length > 0);
  }, [searchQuery]);

  const enabledCount = useMemo(
    () => Object.values(privileges).filter(Boolean).length,
    [privileges]
  );
  const totalCount = Object.keys(DEFAULT_PRIVILEGES).length;

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-text text-sm">Loading mobile app privileges...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="text-lg font-bold text-main flex items-center gap-2">
            <Smartphone size={20} className="text-primary" />
            Mobile App Privileges
          </h2>
          <p className="text-sm text-muted-text">
            Turn individual mobile app tabs and pages ON or OFF ({enabledCount} of {totalCount} enabled)
          </p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSetAll(true)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-border bg-background hover:bg-surface text-main transition-colors"
            >
              Enable All
            </button>
            <button
              type="button"
              onClick={() => handleSetAll(false)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-border bg-background hover:bg-surface text-muted-text transition-colors"
            >
              Disable Optional
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover flex items-center gap-2 text-sm font-medium shadow-sm transition-all disabled:opacity-50"
            >
              <Save size={16} />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </div>

      {/* Search filter */}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-text" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search mobile app pages..."
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-border bg-background text-sm text-main focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      {filteredGroups.map((group) => (
        <div key={group.title} className="space-y-3">
          <div>
            <h3 className="text-sm font-bold text-main">{group.title}</h3>
            <p className="text-xs text-muted-text">{group.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isEnabled = Boolean(privileges[item.key]);

              return (
                <div
                  key={item.key}
                  className={`p-4 rounded-xl border transition-all duration-200 ${
                    isEnabled
                      ? 'bg-surface border-[var(--primary-light)] shadow-sm'
                      : 'bg-background border-border opacity-85'
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div
                      className={`p-2 rounded-lg ${
                        isEnabled
                          ? 'bg-[var(--primary-light)] text-primary'
                          : 'bg-background text-muted-text'
                      }`}
                    >
                      <Icon size={18} />
                    </div>
                    <button
                      type="button"
                      role="switch"
                      disabled={readOnly}
                      aria-checked={isEnabled}
                      aria-label={`Toggle ${item.label}`}
                      onClick={() => handleToggle(item.key)}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
                        readOnly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                      } ${
                        isEnabled
                          ? 'border-primary bg-primary'
                          : 'border-slate-400 bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-sm transition-transform ${
                          isEnabled ? 'translate-x-[18px]' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div>
                    <h4
                      className={`font-bold text-sm mb-1 ${
                        isEnabled ? 'text-main' : 'text-muted-text'
                      }`}
                    >
                      {item.label}
                    </h4>
                    <p className="text-[11px] text-muted-text leading-tight h-8 overflow-hidden">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-3 pt-3 border-t border-border flex items-center justify-between">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isEnabled ? 'text-success' : 'text-muted-text'
                      }`}
                    >
                      {isEnabled ? 'Enabled' : 'Disabled'}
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
        </div>
      ))}

      <div className="bg-[var(--primary-light)] p-4 rounded-xl border border-[var(--primary-light)] flex gap-3">
        <div className="p-2 bg-[var(--primary-light)] rounded-lg text-primary h-fit">
          <Smartphone size={18} />
        </div>
        <div>
          <h4 className="font-bold text-primary text-xs">Mobile App Visibility Note</h4>
          <p className="text-primary text-[11px] mt-0.5">
            Changes saved here control which tabs and pages are turned ON or OFF in the mobile app. Students will see updated permissions on their next app refresh.
          </p>
        </div>
      </div>
    </div>
  );
};

export default MobileAppPrivilegesSettings;
