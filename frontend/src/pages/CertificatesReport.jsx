import React, { useState, useEffect, useMemo } from 'react';
import {
  FileCheck,
  Search,
  RefreshCw,
  Download,
  Filter,
  Users,
  Award,
  CheckCircle,
  Clock,
  AlertCircle,
  Building2,
  BookOpen,
  GitBranch,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Eye,
  XCircle,
  X,
  Lock,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../config/api';
import useAuthStore from '../store/authStore';
import { BACKEND_MODULES, hasPermission, isFullAccessRole } from '../constants/rbac';
import { useStudents } from '../hooks/useStudents';
import {
  getCourseType,
  getCertificatesForCourse,
  certificateConfig as defaultCertificateConfig,
  getCertificateValue,
  isCertificatePresent,
  formatCertificateCell,
  computeOverallCertificateStatus
} from '../config/certificateConfig';

const CERTIFICATE_STATUS_OPTIONS = [
  'Verified',
  'Not Verified',
  'Temporary'
];

const STUDENT_STATUS_OPTIONS = [
  'Regular',
  'Admission Cancelled',
  'Course Completed',
  'Detained',
  'Discontinued',
  'Long Absent',
  'Re-Joined',
  'Rejoined'
];

const getStudentStatusBadgeClass = (status) => {
  const norm = String(status || '').trim().toLowerCase();
  if (norm === 'regular') return 'bg-[var(--success-light)] text-success border-[var(--success-light)]';
  if (norm === 'course completed') return 'bg-[var(--primary-light)] text-primary border-[var(--primary-light)]';
  if (norm.includes('rejoined') || norm.includes('re-joined')) return 'bg-[var(--primary-light)] text-secondary border-[var(--primary-light)]';
  if (norm === 'detained') return 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]';
  if (norm === 'discontinued' || norm === 'admission cancelled') return 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)]';
  if (norm === 'long absent') return 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]';
  return 'bg-background text-main border-border';
};

const getCertificateBadgeClass = (status) => {
  const norm = String(status || '').trim().toLowerCase();
  if (norm === 'verified') return 'bg-[var(--success-light)] text-success border-[var(--success-light)]';
  if (norm === 'temporary') return 'bg-[var(--primary-light)] text-info border-[var(--primary-light)]';
  if (norm === 'memo') return 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]';
  if (norm === 'original') return 'bg-[var(--primary-light)] text-primary border-[var(--primary-light)]';
  if (norm === 'pc') return 'bg-[var(--primary-light)] text-info border-[var(--primary-light)]';
  if (norm === 'od') return 'bg-[var(--primary-light)] text-primary border-[var(--primary-light)]';
  if (norm === 'submitted' || norm === 'yes') return 'bg-[var(--success-light)] text-success border-[var(--success-light)]';
  if (norm === 'unverified' || norm === 'not verified') return 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]';
  if (norm === 'no' || norm === 'pending') return 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)]';
  if (norm === 'partial') return 'bg-[var(--primary-light)] text-secondary border-[var(--primary-light)]';
  if (norm === 'originals returned') return 'bg-[var(--primary-light)] text-primary border-[var(--primary-light)]';
  if (norm === 'not required') return 'bg-background text-sub border-border';
  return 'bg-[var(--warning-light)] text-warning border-[var(--warning-light)]';
};

const getOptionValue = (item) => {
  if (!item) return '';
  if (typeof item === 'object') return item.name || item.label || item.value || String(item.id || '');
  return String(item);
};

const getOptionLabel = (item) => {
  if (!item) return '';
  if (typeof item === 'object') return item.name || item.label || item.value || String(item.id || '');
  return String(item);
};

const CertificatesReport = () => {
  const { user } = useAuthStore();

  const hasAccess = useMemo(() => {
    if (!user) return false;
    if (isFullAccessRole(user.role)) return true;
    return hasPermission(user.permissions, BACKEND_MODULES.REPORTS, 'view_certificates');
  }, [user]);

  // Filters State
  const [filters, setFilters] = useState({
    college: '',
    level: '',
    batch: '',
    course: '',
    branch: '',
    section: '',
    stud_type: [],
    student_status: ['Regular'],
    certificates_status: []
  });

  const [hasFetched, setHasFetched] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [settingsCertConfig, setSettingsCertConfig] = useState(null);

  // Dynamic filter options from quick-filters & Settings certificate config
  const [filterOptions, setFilterOptions] = useState({
    colleges: [],
    batches: [],
    courses: [],
    branches: [],
    sections: ['A', 'B', 'C', 'D', 'E'],
    quotas: [],
    student_statuses: STUDENT_STATUS_OPTIONS
  });

  // Fetch quick filter options, Settings certificate config, and dropdown filter options
  useEffect(() => {
    const fetchInitialOptions = async () => {
      try {
        const [quickRes, certsRes, filterOptionsRes] = await Promise.allSettled([
          api.get('/students/quick-filters?applyExclusions=true'),
          api.get('/settings/certificates'),
          api.get('/students/filter-options')
        ]);

        let dynamicStatuses = STUDENT_STATUS_OPTIONS;
        let dynamicQuotas = [];
        if (filterOptionsRes.status === 'fulfilled' && filterOptionsRes.value.data?.success) {
          const apiStatuses = filterOptionsRes.value.data.data?.student_status || [];
          const apiQuotas = filterOptionsRes.value.data.data?.stud_type || [];
          if (Array.isArray(apiQuotas) && apiQuotas.length > 0) {
            dynamicQuotas = apiQuotas.map(q => (typeof q === 'object' ? q.name || q.code || q.id || q : q)).filter(Boolean);
          }
          if (Array.isArray(apiStatuses) && apiStatuses.length > 0) {
            const merged = Array.from(new Set([
              ...STUDENT_STATUS_OPTIONS,
              ...apiStatuses.map(s => (typeof s === 'object' ? s.name || s.id || s : s)).filter(Boolean)
            ]));
            dynamicStatuses = merged;
          }
        }

        if (quickRes.status === 'fulfilled' && quickRes.value.data?.success) {
          const d = quickRes.value.data.data || {};
          setFilterOptions(prev => ({
            ...prev,
            colleges: d.colleges || [],
            batches: d.batches || [],
            courses: d.courses || [],
            branches: d.branches || [],
            quotas: dynamicQuotas,
            student_statuses: dynamicStatuses
          }));
        } else {
          setFilterOptions(prev => ({
            ...prev,
            quotas: dynamicQuotas,
            student_statuses: dynamicStatuses
          }));
        }

        if (certsRes.status === 'fulfilled' && certsRes.value.data?.data) {
          setSettingsCertConfig(certsRes.value.data.data);
        }
      } catch (err) {
        console.warn('Failed to load initial settings / filter options:', err);
      }
    };
    fetchInitialOptions();
  }, []);

  // Update dynamic dependent options
  useEffect(() => {
    const updateOptions = async () => {
      try {
        const params = new URLSearchParams();
        if (filters.college) params.append('college', filters.college);
        if (filters.level) params.append('level', filters.level.toLowerCase());
        if (filters.batch) params.append('batch', filters.batch);
        if (filters.course) params.append('course', filters.course);
        if (filters.branch) params.append('branch', filters.branch);
        params.append('applyExclusions', 'true');

        const res = await api.get(`/students/quick-filters?${params.toString()}`);
        if (res.data?.success) {
          const d = res.data.data || {};
          setFilterOptions(prev => ({
            ...prev,
            colleges: d.colleges || prev.colleges,
            batches: d.batches || prev.batches,
            courses: d.courses || [],
            branches: d.branches || []
          }));
        }
      } catch (err) {
        console.warn('Failed to update options:', err);
      }
    };
    updateOptions();
  }, [filters.college, filters.level, filters.batch, filters.course, filters.branch]);

  // Use student query (Only runs when hasFetched is true and level is selected)
  const { data: studentData, isLoading, isError, refetch } = useStudents({
    page,
    pageSize,
    filters,
    search: searchTerm,
    sortBy,
    sortOrder,
    enabled: hasAccess && hasFetched && !!filters.level
  });

  const students = studentData?.students || [];
  const totalStudents = studentData?.pagination?.total || 0;
  const totalPages = studentData?.pagination?.totalPages || 1;

  // Toggle Roll Number sort order (Ascending <-> Descending)
  const handleToggleRollSort = () => {
    if (sortBy !== 'roll_number') {
      setSortBy('roll_number');
      setSortOrder('asc');
    } else {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    }
    setPage(1);
  };

  const getStudentRollNumber = (student) => {
    if (!student) return '';
    const val = typeof (student.pin || student.pin_no || student.roll_number) === 'object'
      ? (student.pin?.name || student.pin_no?.name || '')
      : (student.pin || student.pin_no || student.roll_number || '');
    if (val && val !== '—') return String(val).trim();
    const sd = student.student_data || {};
    const sdVal = sd['Roll Number'] || sd['roll_number'] || sd['PIN Number'] || sd['pin_no'] || sd['Pin Number'] || sd['Temporary Roll Number'] || '';
    return String(sdVal).trim();
  };

  // Sort displayed students by Roll Number when roll_number sort is active
  const displayedStudents = useMemo(() => {
    if (!students || students.length === 0) return [];
    if (sortBy !== 'roll_number') return students;

    return [...students].sort((a, b) => {
      const rollA = getStudentRollNumber(a);
      const rollB = getStudentRollNumber(b);
      if (!rollA && !rollB) return 0;
      if (!rollA) return 1;
      if (!rollB) return -1;
      const cmp = rollA.localeCompare(rollB, undefined, { numeric: true, sensitivity: 'base' });
      return sortOrder === 'desc' ? -cmp : cmp;
    });
  }, [students, sortBy, sortOrder]);

  const handleFilterChange = (key, value) => {
    setFilters(prev => {
      const next = { ...prev, [key]: value };
      if (key === 'college') {
        next.course = '';
        next.branch = '';
        next.section = '';
      } else if (key === 'level') {
        next.course = '';
        next.branch = '';
        next.section = '';
      } else if (key === 'course') {
        next.branch = '';
        next.section = '';
      }
      return next;
    });
    setPage(1);
    if (key === 'level' && !value) {
      setHasFetched(false);
    }
  };

  const handleFetchData = () => {
    if (!filters.level) {
      toast.error('Please select a Level (Diploma, UG, or PG) before fetching students.');
      return;
    }
    setHasFetched(true);
    setPage(1);
    if (hasFetched) {
      refetch();
    }
  };

  const handleClearFilters = () => {
    setFilters({
      college: '',
      level: '',
      batch: '',
      course: '',
      branch: '',
      section: '',
      stud_type: [],
      student_status: ['Regular'],
      certificates_status: []
    });
    setSearchTerm('');
    setSortBy('');
    setSortOrder('asc');
    setPage(1);
    setHasFetched(false);
  };

  const handleViewStudent = (student) => {
    setSelectedStudent(student);
    setIsModalOpen(true);
  };

  // Calculate unique certificate columns based on selected Level filter (or all levels if empty)
  const allCertColumns = useMemo(() => {
    const activeConfig = settingsCertConfig || defaultCertificateConfig;
    const list = [];
    const addedKeys = new Set();
    const selectedLevelKey = String(filters.level || '').trim().toLowerCase();
    const levelsToInclude = selectedLevelKey
      ? [selectedLevelKey]
      : ['diploma', 'ug', 'pg'];

    levelsToInclude.forEach((level) => {
      const certs = activeConfig[level] || defaultCertificateConfig[level] || [];
      certs.forEach((c) => {
        const key = c.id || c.key;
        if (key && !addedKeys.has(key)) {
          addedKeys.add(key);
          list.push({
            key,
            name: c.name || c.label,
            level: level.toUpperCase()
          });
        }
      });
    });

    return list;
  }, [settingsCertConfig, filters.level]);

  // Export Certificates Report as CSV for ALL filtered students (not limited to current page count)
  const [isExporting, setIsExporting] = useState(false);

  const handleExportCSV = async () => {
    if (!filters.level) {
      toast.error('Please select a Level before exporting report');
      return;
    }

    const toastId = toast.loading('Preparing CSV export for all filtered students...');
    try {
      setIsExporting(true);

      const queryParams = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0)) {
          const formattedVal = Array.isArray(value) ? value.join(',') : value;
          if (key === 'batch') queryParams.append('filter_batch', formattedVal);
          else if (key === 'course') queryParams.append('filter_course', formattedVal);
          else if (key === 'branch') queryParams.append('filter_branch', formattedVal);
          else if (key === 'section') queryParams.append('filter_section', formattedVal);
          else if (key === 'student_status') queryParams.append('filter_student_status', formattedVal);
          else if (key.startsWith('filter_')) queryParams.append(key, formattedVal);
          else queryParams.append(`filter_${key}`, formattedVal);
        }
      });
      if (searchTerm && searchTerm.trim()) {
        queryParams.append('search', searchTerm.trim());
      }
      if (sortBy && sortBy.trim()) {
        queryParams.append('sort_by', sortBy.trim());
        queryParams.append('sort_order', sortOrder === 'desc' ? 'desc' : 'asc');
      }
      queryParams.append('limit', 'all');

      const response = await api.get(`/students?${queryParams.toString()}`);
      const exportStudents = response.data?.data || [];

      if (!exportStudents.length) {
        toast.error('No student records found matching current filters', { id: toastId });
        return;
      }

      const headers = [
        'Student Name',
        'Roll Number',
        'Adm No',
        'Student Mobile',
        'Batch',
        'Branch',
        'Quota',
        'Student Status',
        'Overall Certificates Status',
        ...allCertColumns.map(c => `${c.name} (${c.level})`)
      ];

      const rows = exportStudents.map(s => {
        const studentName = typeof (s.student_name || s.name) === 'object'
          ? (s.student_name?.name || s.name?.name || '')
          : (s.student_name || s.name || '');
        const rollNumber = typeof (s.pin || s.pin_no || s.roll_number) === 'object'
          ? (s.pin?.name || s.pin_no?.name || '')
          : (s.pin || s.pin_no || s.roll_number || '');
        const admNo = typeof (s.admission_number || s.adm_no || s.admNo) === 'object'
          ? (s.admission_number?.name || s.adm_no?.name || '')
          : (s.admission_number || s.adm_no || s.admNo || '');
        const studentMobile = typeof (s.student_mobile || s.mobile_number || s.mobile || s.phone || s.student_phone) === 'object'
          ? (s.student_mobile?.name || s.mobile_number?.name || '')
          : (s.student_mobile || s.mobile_number || s.mobile || s.phone || s.student_phone || '');
        const batch = typeof s.batch === 'object' ? (s.batch?.name || '') : (s.batch || '');
        const branch = typeof (s.branch_name || s.branch) === 'object'
          ? (s.branch_name?.name || s.branch?.name || '')
          : (s.branch_name || s.branch || '');
        const rawQuota = s.stud_type ?? s.quota ?? s.student_data?.['Quota'] ?? s.student_data?.['StudType'] ?? s.student_data?.['Student Type'] ?? '';
        const quota = typeof rawQuota === 'object' ? (rawQuota?.name || rawQuota?.code || '') : String(rawQuota || '');
        const studentStatus = typeof s.student_status === 'object' ? (s.student_status?.name || 'Regular') : (s.student_status || 'Regular');
        const p = s.course_name || s.program || s.course || '';
        const courseLvl = getCourseType(p) || 'UG';
        const typeKey = courseLvl.toLowerCase();
        const activeConfig = settingsCertConfig || defaultCertificateConfig;
        const reqCerts = activeConfig[typeKey] || defaultCertificateConfig[typeKey] || [];
        const certStatus = computeOverallCertificateStatus(s, reqCerts);

        const certValues = allCertColumns.map(certCol => {
          const isApplicable = reqCerts.some(c => (c.id || c.key) === certCol.key);
          if (!isApplicable) return 'N/A';

          const val = getCertificateValue(s, certCol);
          const cellInfo = formatCertificateCell(val);
          return cellInfo.text;
        });

        return [
          `"${String(studentName).replace(/"/g, '""')}"`,
          `"${String(rollNumber).replace(/"/g, '""')}"`,
          `"${String(admNo).replace(/"/g, '""')}"`,
          `"${String(studentMobile).replace(/"/g, '""')}"`,
          `"${String(batch).replace(/"/g, '""')}"`,
          `"${String(branch).replace(/"/g, '""')}"`,
          `"${String(quota).replace(/"/g, '""')}"`,
          `"${String(studentStatus).replace(/"/g, '""')}"`,
          `"${String(certStatus).replace(/"/g, '""')}"`,
          ...certValues.map(v => `"${v}"`)
        ];
      });

      const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `certificates_report_${filters.level || 'all'}_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success(`Exported ${exportStudents.length} student records successfully`, { id: toastId });
    } catch (err) {
      console.error('Export error:', err);
      toast.error('Failed to export certificate records', { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  if (!hasAccess && user) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-200px)] p-4 text-center">
        <div className="w-16 h-16 bg-[var(--danger-light)] rounded-full flex items-center justify-center mb-4">
          <Lock className="text-danger" size={32} />
        </div>
        <h2 className="text-xl font-bold text-main mb-2">Access Denied</h2>
        <p className="text-sub max-w-sm">
          You do not have permission to view Certificates Reports.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-5">
      {/* Header & Filter Controls Section */}
      <div className="space-y-4">
        {/* Top Header & Search Controls Row */}
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 pb-1">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[var(--primary-light)] text-primary rounded-lg">
              <FileCheck size={24} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-main">Certificate Reports</h1>
              <p className="text-sm text-muted-text">
                View student database and certificate submission status for enrolled students
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full xl:w-auto justify-start xl:justify-end">
            {/* Decreased width Search Input */}
            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-text" size={16} />
              <input
                type="text"
                placeholder="Search name, roll no, adm no..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-8 pr-7 py-2 text-xs border border-border-strong rounded-lg focus:ring-2 focus:ring-primary focus:border-primary outline-none"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-text hover:text-sub"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              onClick={handleFetchData}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-primary hover:bg-primary-hover rounded-lg shadow-sm transition-colors whitespace-nowrap"
            >
              <Search size={14} />
              Fetch Data
            </button>

            <button
              onClick={() => {
                if (hasFetched && filters.level) refetch();
                else if (!filters.level) toast.error('Please select a Level before fetching');
              }}
              disabled={!hasFetched}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-sub bg-surface border border-border-strong rounded-lg hover:bg-background disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              Refresh
            </button>

            <button
              onClick={handleExportCSV}
              disabled={isExporting}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-sub bg-surface border border-border-strong rounded-lg hover:bg-background disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Download size={14} className={isExporting ? 'animate-spin' : ''} />
              {isExporting ? 'Exporting...' : 'Export Report'}
            </button>

            {(filters.college || filters.level || filters.batch || filters.course || filters.branch || filters.section || (Array.isArray(filters.stud_type) ? filters.stud_type.length > 0 : !!filters.stud_type) || (Array.isArray(filters.student_status) ? (filters.student_status.length !== 1 || filters.student_status[0] !== 'Regular') : (filters.student_status && filters.student_status !== 'Regular')) || (Array.isArray(filters.certificates_status) ? filters.certificates_status.length > 0 : !!filters.certificates_status) || searchTerm) && (
              <button
                onClick={handleClearFilters}
                className="flex items-center gap-1 px-2.5 py-2 text-xs text-danger hover:bg-[var(--danger-light)] rounded-lg transition-colors border border-[var(--danger-light)] whitespace-nowrap"
              >
                <X size={14} />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Dropdown Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3">
          {/* Level Filter */}
          <div>
            <label className="block text-xs font-semibold text-sub mb-1">
              Level <span className="text-danger font-bold">*</span>
            </label>
            <select
              value={filters.level}
              onChange={(e) => handleFilterChange('level', e.target.value)}
              className={`w-full text-xs border rounded-lg p-2 bg-surface focus:ring-2 focus:ring-primary outline-none ${!filters.level ? 'border-warning bg-[var(--warning-light)]' : 'border-border-strong'}`}
            >
              <option value="">Select Level (Required)</option>
              <option value="Diploma">Diploma</option>
              <option value="UG">UG</option>
              <option value="PG">PG</option>
            </select>
          </div>

          {/* College Filter */}
          <div>
            <label className="block text-xs font-semibold text-sub mb-1">College</label>
            <select
              value={(() => {
                if (!filters.college) return '';
                const match = (filterOptions.colleges || []).find(c => 
                  String(c.id) === String(filters.college) || c.name === filters.college
                );
                return match ? String(match.id !== undefined && match.id !== null ? match.id : match.name) : String(filters.college);
              })()}
              onChange={(e) => handleFilterChange('college', e.target.value)}
              className="w-full text-xs border border-border-strong rounded-lg p-2 bg-surface focus:ring-2 focus:ring-primary outline-none"
            >
              <option value="">All Colleges</option>
              {(filterOptions.colleges || []).map((c, idx) => {
                const val = c.id !== undefined && c.id !== null ? String(c.id) : (c.name || getOptionValue(c));
                const label = c.name || getOptionLabel(c);
                return <option key={c.id || val || idx} value={val}>{label}</option>;
              })}
            </select>
          </div>

          {/* Batch Filter */}
          <div>
            <label className="block text-xs font-semibold text-sub mb-1">Batch</label>
            <select
              value={filters.batch}
              onChange={(e) => handleFilterChange('batch', e.target.value)}
              className="w-full text-xs border border-border-strong rounded-lg p-2 bg-surface focus:ring-2 focus:ring-primary outline-none"
            >
              <option value="">All Batches</option>
              {filterOptions.batches.map((b, idx) => {
                const val = getOptionValue(b);
                const label = getOptionLabel(b);
                return <option key={val || idx} value={val}>{label}</option>;
              })}
            </select>
          </div>

          {/* Program / Course Filter */}
          <div>
            <label className="block text-xs font-semibold text-sub mb-1">Program</label>
            <select
              value={(() => {
                if (!filters.course) return '';
                const match = (filterOptions.courses || []).find(c => 
                  String(c.id) === String(filters.course) || c.name === filters.course
                );
                return match ? (!filters.college ? (match.name || filters.course) : String(match.id || match.name)) : String(filters.course);
              })()}
              onChange={(e) => handleFilterChange('course', e.target.value)}
              className="w-full text-xs border border-border-strong rounded-lg p-2 bg-surface focus:ring-2 focus:ring-primary outline-none"
            >
              <option value="">All Programs</option>
              {(() => {
                const seenNames = new Set();
                return (filterOptions.courses || [])
                  .filter(course => {
                    const name = (course?.name || course || '').trim();
                    if (!name) return false;
                    if (filters.level && course.level) {
                      if (course.level.toLowerCase() !== filters.level.toLowerCase()) return false;
                    }
                    if (!filters.college) {
                      if (seenNames.has(name.toLowerCase())) return false;
                      seenNames.add(name.toLowerCase());
                    }
                    return true;
                  })
                  .map((cr, idx) => {
                    const courseName = cr.name || cr;
                    const courseVal = !filters.college ? courseName : (cr.id ? String(cr.id) : courseName);
                    return (
                      <option key={cr.id || courseName || idx} value={courseVal}>
                        {courseName}
                      </option>
                    );
                  });
              })()}
            </select>
          </div>

          {/* Branch Filter */}
          <div>
            <label className="block text-xs font-semibold text-sub mb-1">Branch</label>
            <select
              value={(() => {
                if (!filters.branch) return '';
                const match = (filterOptions.branches || []).find(br => 
                  String(br.id) === String(filters.branch) || br.name === filters.branch
                );
                return match ? String(match.id || match.name || filters.branch) : String(filters.branch);
              })()}
              onChange={(e) => handleFilterChange('branch', e.target.value)}
              className="w-full text-xs border border-border-strong rounded-lg p-2 bg-surface focus:ring-2 focus:ring-primary outline-none"
            >
              <option value="">All Branches</option>
              {(filterOptions.branches || []).map((br, idx) => {
                const val = br.id !== undefined && br.id !== null ? String(br.id) : (br.name || getOptionValue(br));
                const label = br.name || getOptionLabel(br);
                return <option key={br.id || val || idx} value={val}>{label}</option>;
              })}
            </select>
          </div>

          {/* Section Filter */}
          <div>
            <label className="block text-xs font-semibold text-sub mb-1">Section</label>
            <select
              value={filters.section}
              onChange={(e) => handleFilterChange('section', e.target.value)}
              className="w-full text-xs border border-border-strong rounded-lg p-2 bg-surface focus:ring-2 focus:ring-primary outline-none"
            >
              <option value="">All Sections</option>
              {filterOptions.sections.map((sec, idx) => {
                const val = getOptionValue(sec);
                const label = getOptionLabel(sec);
                return <option key={val || idx} value={val}>{label}</option>;
              })}
            </select>
          </div>

          {/* Quota Filter (Multi-Check Dropdown) */}
          <div>
            <MultiSelectQuotaDropdown
              options={filterOptions.quotas || []}
              selectedQuotas={filters.stud_type}
              onChange={(selected) => handleFilterChange('stud_type', selected)}
            />
          </div>

          {/* Student Status Filter (Multi-Check Dropdown) */}
          <div>
            <MultiSelectStudentStatusDropdown
              options={filterOptions.student_statuses || STUDENT_STATUS_OPTIONS}
              selectedStatuses={filters.student_status}
              onChange={(selected) => handleFilterChange('student_status', selected)}
            />
          </div>

          {/* Certificates Status Filter (Multi-Check Dropdown) */}
          <div>
            <MultiSelectStatusDropdown
              selectedStatuses={filters.certificates_status}
              onChange={(selected) => handleFilterChange('certificates_status', selected)}
            />
          </div>
        </div>
      </div>

      {/* Student Certificates Table */}
      <div className="bg-surface rounded-xl border border-border shadow-sm overflow-hidden">
        {!hasFetched ? (
          <div className="text-center py-16 px-4 bg-[var(--background)]/50">
            <div className="w-12 h-12 rounded-full bg-[var(--primary-light)] text-primary flex items-center justify-center mx-auto mb-3">
              <Search size={24} />
            </div>
            <h4 className="text-base font-semibold text-main mb-1">Select Level & Click "Fetch Data"</h4>
            <p className="text-xs text-muted-text max-w-md mx-auto mb-4">
              Select a mandatory <span className="font-semibold text-primary">Level (Diploma, UG, PG)</span> and optional filters above, then click <span className="font-semibold text-primary">"Fetch Data"</span> to view student certificate records.
            </p>
            <button
              onClick={handleFetchData}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
            >
              <Search size={14} />
              Fetch Data Now
            </button>
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-border flex justify-between items-center bg-[var(--background)]/50">
          <div className="text-sm font-semibold text-sub">
            Total Students Found: <span className="text-primary font-bold">{totalStudents}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-text">Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="text-xs border border-border-strong rounded p-1 bg-surface"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-sub">
            <thead className="bg-[var(--background)]/70 text-sub text-xs uppercase font-semibold border-b border-border">
              <tr>
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-border bg-background">Student Name</th>
                <th
                  rowSpan={2}
                  onClick={handleToggleRollSort}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleRollSort();
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-sort={sortBy === 'roll_number' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                  title={`Click to sort by Roll Number (${sortBy === 'roll_number' && sortOrder === 'asc' ? 'currently Ascending — click for Descending' : sortBy === 'roll_number' && sortOrder === 'desc' ? 'currently Descending — click for Ascending' : 'click for Ascending'})`}
                  className="py-3 px-4 whitespace-nowrap align-middle border-r border-border bg-background cursor-pointer select-none hover:bg-[var(--primary-light)]/40 transition-colors group"
                >
                  <div className="inline-flex items-center gap-1.5 font-semibold text-main group-hover:text-primary transition-colors">
                    <span>Roll Number</span>
                    <span className="shrink-0">
                      {sortBy === 'roll_number' ? (
                        sortOrder === 'asc' ? (
                          <ArrowUp size={14} className="text-primary font-bold animate-in fade-in duration-150" />
                        ) : (
                          <ArrowDown size={14} className="text-primary font-bold animate-in fade-in duration-150" />
                        )
                      ) : (
                        <ArrowUpDown size={13} className="text-muted-text opacity-40 group-hover:opacity-100 transition-opacity" />
                      )}
                    </span>
                  </div>
                </th>
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-border bg-background">Adm No</th>
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-border bg-background">Student Mobile</th>
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-border bg-background">Batch</th>
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-border bg-background">Branch</th>
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-border bg-background">Status</th>
                <th rowSpan={2} className="py-3 px-4 whitespace-nowrap align-middle border-r border-border bg-background">Overall Status</th>
                <th colSpan={allCertColumns.length || 1} className="py-2.5 px-4 text-center bg-[var(--primary-light)] text-primary font-bold text-xs uppercase tracking-wider border-b border-[var(--primary-light)]">
                  Certificate Breakdown
                </th>
              </tr>
              <tr>
                {allCertColumns.map((c) => (
                  <th key={c.key} className="py-2.5 px-3 text-center whitespace-nowrap min-w-[115px] bg-[var(--background)]/80 border-r border-border last:border-r-0" title={`${c.name} (${c.level})`}>
                    <div className="font-semibold text-main text-[11px] normal-case">{c.name}</div>
                    <div className="text-[9px] text-muted-text font-normal lowercase">{c.level}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={8 + (allCertColumns.length || 1)} className="text-center py-12 text-muted-text">
                    <RefreshCw className="animate-spin mx-auto mb-2 text-primary" size={24} />
                    Loading student certificate records...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={8 + (allCertColumns.length || 1)} className="text-center py-12 text-danger">
                    Failed to fetch student data. Please select Level and click Refresh to try again.
                  </td>
                </tr>
              ) : displayedStudents.length === 0 ? (
                <tr>
                  <td colSpan={8 + (allCertColumns.length || 1)} className="text-center py-12 text-muted-text">
                    No student certificate records found matching the criteria.
                  </td>
                </tr>
              ) : (
                displayedStudents.map((student, idx) => {
                  const studentName = typeof (student.student_name || student.name) === 'object'
                    ? (student.student_name?.name || student.name?.name || '—')
                    : (student.student_name || student.name || '—');
                  const rollNumber = typeof (student.pin || student.pin_no || student.roll_number) === 'object'
                    ? (student.pin?.name || student.pin_no?.name || '—')
                    : (student.pin || student.pin_no || student.roll_number || '—');
                  const admNo = typeof (student.admission_number || student.adm_no || student.admNo) === 'object'
                    ? (student.admission_number?.name || student.adm_no?.name || '—')
                    : (student.admission_number || student.adm_no || student.admNo || '—');
                  const studentMobile = typeof (student.student_mobile || student.mobile_number || student.mobile || student.phone || student.student_phone) === 'object'
                    ? (student.student_mobile?.name || student.mobile_number?.name || '—')
                    : (student.student_mobile || student.mobile_number || student.mobile || student.phone || student.student_phone || '—');
                  const batch = typeof student.batch === 'object' ? (student.batch?.name || '—') : (student.batch || '—');
                  const branch = typeof (student.branch_name || student.branch) === 'object'
                    ? (student.branch_name?.name || student.branch?.name || '—')
                    : (student.branch_name || student.branch || '—');
                  const program = typeof (student.course_name || student.program || student.course) === 'object'
                    ? (student.course_name?.name || student.program?.name || student.course?.name || '—')
                    : (student.course_name || student.program || student.course || '—');
                  const courseLvl = getCourseType(program) || 'UG';
                  const typeKey = courseLvl.toLowerCase();
                  const activeConfig = settingsCertConfig || defaultCertificateConfig;
                  const reqCerts = activeConfig[typeKey] || defaultCertificateConfig[typeKey] || [];
                  const certStatus = computeOverallCertificateStatus(student, reqCerts);

                  return (
                    <tr key={student.id || idx} className="hover:bg-[var(--background)]/80 transition-colors">
                      <td className="py-3.5 px-4 align-middle font-semibold text-main whitespace-nowrap border-r border-border">
                        <button
                          onClick={() => handleViewStudent(student)}
                          className="text-left font-semibold text-primary hover:text-primary hover:underline focus:outline-none"
                          title="Click to view/update full details"
                        >
                          {studentName}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 align-middle whitespace-nowrap border-r border-border">
                        <span className="font-mono text-xs font-medium text-primary bg-[var(--primary-light)] rounded px-1.5 py-0.5 inline-block">
                          {rollNumber}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-middle text-xs text-sub whitespace-nowrap border-r border-border">
                        {admNo}
                      </td>
                      <td className="py-3.5 px-4 align-middle text-xs font-mono text-sub whitespace-nowrap border-r border-border">
                        {studentMobile}
                      </td>
                      <td className="py-3.5 px-4 align-middle text-xs font-medium text-sub whitespace-nowrap border-r border-border">
                        {batch}
                      </td>
                      <td className="py-3.5 px-4 align-middle text-xs font-medium text-sub whitespace-nowrap border-r border-border">
                        {branch}
                      </td>
                      <td className="py-3.5 px-4 align-middle whitespace-nowrap border-r border-border">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${getStudentStatusBadgeClass(student.student_status || 'Regular')}`}>
                          {student.student_status || 'Regular'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-middle whitespace-nowrap border-r border-border">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${getCertificateBadgeClass(certStatus)}`}>
                          {certStatus}
                        </span>
                      </td>
                      {allCertColumns.map((certCol) => {
                        const isApplicable = reqCerts.some((c) => (c.id || c.key) === certCol.key);

                        if (!isApplicable) {
                          return (
                            <td key={certCol.key} className="py-3.5 px-3 align-middle text-center text-xs text-muted-text border-r border-border last:border-r-0">
                              —
                            </td>
                          );
                        }

                        const val = getCertificateValue(student, certCol);
                        const cellInfo = formatCertificateCell(val);

                        return (
                          <td key={certCol.key} className="py-3.5 px-3 align-middle text-center border-r border-border last:border-r-0">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded text-[11px] font-bold border ${cellInfo.badgeClass}`}>
                              {cellInfo.text}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-border flex flex-col sm:flex-row justify-between items-center gap-4 bg-[var(--background)]/50">
            <div className="text-xs text-muted-text">
              Showing page <span className="font-semibold text-main">{page}</span> of{' '}
              <span className="font-semibold text-main">{totalPages}</span> ({totalStudents} total records)
            </div>

            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage(prev => Math.max(1, prev - 1))}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-sub bg-surface border border-border-strong rounded-lg hover:bg-background disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft size={14} />
                Previous
              </button>

              <div className="text-xs font-medium px-2 text-sub">
                {page} / {totalPages}
              </div>

              <button
                disabled={page >= totalPages}
                onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-sub bg-surface border border-border-strong rounded-lg hover:bg-background disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
          </>
        )}
      </div>

      {/* Student Certificate Details Modal */}
      {isModalOpen && selectedStudent && (
        <StudentCertificateModal
          student={selectedStudent}
          settingsCertConfig={settingsCertConfig}
          onClose={() => {
            setIsModalOpen(false);
            setSelectedStudent(null);
          }}
          onUpdateStatus={() => {
            refetch();
          }}
        />
      )}
    </div>
  );
};

/* --- Sub-component: Student Certificate Modal --- */
const StudentCertificateModal = ({ student, settingsCertConfig, onClose, onUpdateStatus }) => {
  const [updating, setUpdating] = useState(false);

  const studentName = typeof (student?.student_name || student?.name) === 'object'
    ? (student?.student_name?.name || student?.name?.name || '—')
    : (student?.student_name || student?.name || '—');
  const rollNumber = typeof (student?.pin || student?.pin_no || student?.roll_number) === 'object'
    ? (student?.pin?.name || student?.pin_no?.name || '—')
    : (student?.pin || student?.pin_no || student?.roll_number || '—');
  const admNo = typeof (student?.admission_number || student?.adm_no || student?.admNo) === 'object'
    ? (student?.admission_number?.name || student?.adm_no?.name || '—')
    : (student?.admission_number || student?.adm_no || student?.admNo || '—');
  const batch = typeof student?.batch === 'object' ? (student.batch?.name || '—') : (student?.batch || '—');
  const college = typeof (student?.college_name || student?.college) === 'object'
    ? (student?.college_name?.name || student?.college?.name || '—')
    : (student?.college_name || student?.college || '—');
  const program = typeof (student?.course_name || student?.program || student?.course) === 'object'
    ? (student?.course_name?.name || student?.program?.name || student?.course?.name || '—')
    : (student?.course_name || student?.program || student?.course || '—');
  const branch = typeof (student?.branch_name || student?.branch) === 'object'
    ? (student?.branch_name?.name || student?.branch?.name || '—')
    : (student?.branch_name || student?.branch || '—');
  const section = typeof student?.section === 'object' ? (student.section?.name || '—') : (student?.section || '—');

  // Course level resolution (Diploma, UG, PG)
  const courseLevel = useMemo(() => getCourseType(program) || 'UG', [program]);
  const typeKey = courseLevel.toLowerCase();

  // Dynamic level-based certificates list from Settings or default config
  const levelCertList = useMemo(() => {
    const activeConfig = settingsCertConfig || defaultCertificateConfig;
    const items = activeConfig[typeKey] || defaultCertificateConfig[typeKey] || [];
    return items.map(c => ({
      id: c.id || c.key,
      key: c.id || c.key,
      name: c.name || c.label,
      required: c.required !== false,
      options: c.options || []
    }));
  }, [settingsCertConfig, typeKey]);

  const [currentCertStatus, setCurrentCertStatus] = useState(() =>
    computeOverallCertificateStatus(student, levelCertList)
  );

  // State for individual certificate fields
  const [certFields, setCertFields] = useState(() => {
    const initial = {};
    levelCertList.forEach(cert => {
      const val = getCertificateValue(student, cert);
      const cellInfo = formatCertificateCell(val);
      initial[cert.key] = cellInfo.text;
    });
    return initial;
  });

  const handleCertFieldChange = (certKey, value) => {
    setCertFields(prev => {
      const next = { ...prev, [certKey]: value };
      let allFilled = true;
      let hasTemp = false;
      levelCertList.forEach(cert => {
        const v = next[cert.key];
        const cell = formatCertificateCell(v);
        if (cell.text === 'No') {
          allFilled = false;
        } else if (cell.text === 'Memo' || cell.text === 'Temporary') {
          hasTemp = true;
        }
      });
      if (allFilled && levelCertList.length > 0) {
        setCurrentCertStatus(hasTemp ? 'Temporary' : 'Verified');
      } else {
        setCurrentCertStatus('Not Verified');
      }
      return next;
    });
  };

  const handleSaveCertStatus = async () => {
    try {
      setUpdating(true);
      const identifier = student.admission_number || student.adm_no || student.pin || student.id;
      if (identifier) {
        const payload = {
          certificates_status: currentCertStatus,
          ...certFields
        };
        await api.put(`/students/${identifier}`, { studentData: payload });
        toast.success(`Certificates updated successfully for ${studentName}`);
        if (onUpdateStatus) onUpdateStatus();
      }
    } catch (err) {
      console.warn('Failed to update cert status:', err);
      toast.error('Failed to update certificates status');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in">
      <div className="bg-surface rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto border border-border">
        {/* Header */}
        <div className="flex justify-between items-center p-5 border-b border-border bg-[var(--background)]/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[var(--primary-light)] text-primary rounded-lg">
              <FileCheck size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-main">{studentName}</h2>
                <span className="px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase bg-[var(--primary-light)] text-primary rounded">
                  {courseLevel} Level
                </span>
              </div>
              <p className="text-xs text-muted-text font-mono mt-0.5">
                Roll No: <span className="font-semibold text-primary">{rollNumber}</span> | Adm No: <span className="font-semibold text-sub">{admNo}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-muted-text hover:text-sub rounded-lg hover:bg-background transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Overall Certificates Status Card */}
          <div className="p-4 bg-[var(--primary-light)] rounded-xl border border-[var(--primary-light)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                Overall Certificates Status
              </span>
              <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${getCertificateBadgeClass(currentCertStatus)}`}>
                {currentCertStatus}
              </span>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <select
                value={currentCertStatus}
                onChange={(e) => setCurrentCertStatus(e.target.value)}
                className="flex-1 text-xs border border-border-strong rounded-lg p-2.5 bg-surface focus:ring-2 focus:ring-primary outline-none font-medium"
              >
                {CERTIFICATE_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <button
                onClick={handleSaveCertStatus}
                disabled={updating}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-primary hover:bg-primary-hover rounded-lg transition-colors shadow-sm disabled:opacity-50"
              >
                {updating ? 'Saving...' : 'Update All Changes'}
              </button>
            </div>
          </div>

          {/* Level-Based Configured Certificates List */}
          <div className="bg-[var(--background)]/80 p-4 rounded-xl border border-border space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Award size={18} className="text-primary" />
                <h3 className="text-xs font-bold text-main uppercase tracking-wider">
                  {courseLevel} Program Certificates Checklist
                </h3>
              </div>
              <span className="text-[11px] text-muted-text font-medium">
                Configured in Settings for {courseLevel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {levelCertList.length === 0 ? (
                <div className="col-span-2 text-center py-4 text-xs text-muted-text">
                  No certificate requirements configured for {courseLevel} program level.
                </div>
              ) : (
                levelCertList.map((cert) => {
                  const val = certFields[cert.key] || 'Pending';

                  return (
                    <div
                      key={cert.key}
                      className="p-3 bg-surface rounded-lg border border-border shadow-2xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-main leading-snug">
                          {cert.name}
                        </span>
                        {cert.required ? (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[var(--danger-light)] text-danger border border-[var(--danger-light)] shrink-0">
                            Required
                          </span>
                        ) : (
                          <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-background text-muted-text shrink-0">
                            Optional
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {(() => {
                          const configuredOptions = (cert.options || [])
                            .map(opt => (typeof opt === 'object' ? opt.value : opt))
                            .map(opt => typeof opt === 'string' ? opt.split(/[\u0001\x01]/)[0].trim() : opt)
                            .filter(Boolean);
                          const baseOptions = configuredOptions.length > 0
                            ? ['No', ...configuredOptions]
                            : ['No', 'Yes'];
                          const uniqueOptions = Array.from(new Set(
                            val && !baseOptions.includes(val)
                              ? [...baseOptions, val]
                              : baseOptions
                          ));

                          return (
                            <select
                              value={val}
                              onChange={(e) => handleCertFieldChange(cert.key, e.target.value)}
                              className="w-full text-xs border border-border-strong rounded p-1.5 bg-background focus:bg-surface focus:ring-1 focus:ring-primary outline-none"
                            >
                              {uniqueOptions.map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Academic & Institution Details */}
          <div>
            <h3 className="text-xs font-bold text-muted-text uppercase tracking-wider mb-3">
              Academic & Institution Details
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Batch</span>
                <span className="font-semibold text-main">{batch}</span>
              </div>
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Status</span>
                <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${getStudentStatusBadgeClass(student?.student_status || 'Regular')}`}>
                  {student?.student_status || 'Regular'}
                </span>
              </div>
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">College</span>
                <span className="font-semibold text-main">{college}</span>
              </div>
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Program</span>
                <span className="font-semibold text-main">{program} ({courseLevel})</span>
              </div>
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Branch</span>
                <span className="font-semibold text-main">{branch}</span>
              </div>
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Section</span>
                <span className="font-semibold text-main">{section}</span>
              </div>
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Year / Semester</span>
                <span className="font-semibold text-main">
                  Year {student?.current_year || 1} - Sem {student?.current_semester || 1}
                </span>
              </div>
            </div>
          </div>

          {/* Personal & Contact Details */}
          <div>
            <h3 className="text-xs font-bold text-muted-text uppercase tracking-wider mb-3">
              Student Contact & Details
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Student Mobile</span>
                <span className="font-medium text-main">{student?.student_mobile || student?.mobile || '—'}</span>
              </div>
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Parent Mobile</span>
                <span className="font-medium text-main">{student?.parent_mobile1 || student?.parent_mobile || '—'}</span>
              </div>
              <div className="p-3 bg-background rounded-lg border border-border">
                <span className="text-muted-text block mb-1">Father Name</span>
                <span className="font-medium text-main">{student?.father_name || '—'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border bg-[var(--background)]/50 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-5 py-2 text-xs font-medium text-sub bg-surface border border-border-strong rounded-lg hover:bg-background transition-colors"
          >
            Close
          </button>
          <button
            onClick={handleSaveCertStatus}
            disabled={updating}
            className="px-5 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary-hover rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {updating ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* --- Sub-component: Multi-Select Status Dropdown --- */
const MultiSelectStatusDropdown = ({ selectedStatuses = [], onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = React.useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedArray = Array.isArray(selectedStatuses)
    ? selectedStatuses
    : (selectedStatuses ? String(selectedStatuses).split(',').filter(Boolean) : []);

  const toggleOption = (opt) => {
    let next;
    if (selectedArray.includes(opt)) {
      next = selectedArray.filter(item => item !== opt);
    } else {
      next = [...selectedArray, opt];
    }
    onChange(next);
  };

  const handleSelectAll = () => {
    onChange([...CERTIFICATE_STATUS_OPTIONS]);
  };

  const handleClearAll = () => {
    onChange([]);
  };

  const displayText = () => {
    if (selectedArray.length === 0 || selectedArray.length === CERTIFICATE_STATUS_OPTIONS.length) {
      return 'All Statuses';
    }
    if (selectedArray.length === 1) return selectedArray[0];
    return `${selectedArray.length} Selected (${selectedArray.slice(0, 2).join(', ')}${selectedArray.length > 2 ? '...' : ''})`;
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      <label className="block text-xs font-semibold text-sub mb-1">
        Certificates Status
      </label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full text-xs border rounded-lg p-2 bg-surface flex justify-between items-center hover:border-primary focus:ring-2 focus:ring-primary outline-none transition-colors ${selectedArray.length > 0 && selectedArray.length < CERTIFICATE_STATUS_OPTIONS.length ? 'border-primary bg-[var(--primary-light)]' : 'border-border-strong'}`}
      >
        <span className="truncate font-medium text-sub">
          {displayText()}
        </span>
        <div className="flex items-center gap-1 shrink-0 ml-1">
          {selectedArray.length > 0 && selectedArray.length < CERTIFICATE_STATUS_OPTIONS.length && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-primary text-white rounded-full">
              {selectedArray.length}
            </span>
          )}
          <ChevronDown size={14} className={`text-muted-text transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {isOpen && (
        <div className="absolute right-0 left-0 sm:left-auto sm:w-64 z-30 mt-1 bg-surface border border-border rounded-lg shadow-xl p-2.5 space-y-2 text-xs animate-fade-in max-h-72 overflow-y-auto">
          <div className="flex justify-between items-center border-b border-border pb-1.5 px-1">
            <span className="text-[11px] font-bold text-muted-text uppercase tracking-wider">Select Statuses</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[11px] font-semibold text-primary hover:text-primary transition-colors"
              >
                Select All
              </button>
              <span className="text-muted-text">|</span>
              <button
                type="button"
                onClick={handleClearAll}
                className="text-[11px] font-semibold text-danger hover:text-danger transition-colors"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {CERTIFICATE_STATUS_OPTIONS.map((st) => {
              const isChecked = selectedArray.includes(st);
              return (
                <label
                  key={st}
                  className={`flex items-center justify-between px-2 py-1.5 hover:bg-[var(--primary-light)] rounded cursor-pointer transition-colors ${isChecked ? 'bg-[var(--primary-light)]' : ''}`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleOption(st)}
                      className="w-3.5 h-3.5 text-primary rounded border-border-strong focus:ring-primary cursor-pointer"
                    />
                    <span className="text-xs font-medium text-sub">{st}</span>
                  </div>
                  <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded border ${getCertificateBadgeClass(st)}`}>
                    {st}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* --- Sub-component: Multi-Select Student Status Dropdown --- */
const MultiSelectStudentStatusDropdown = ({
  options = STUDENT_STATUS_OPTIONS,
  selectedStatuses = ['Regular'],
  onChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = React.useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedArray = Array.isArray(selectedStatuses)
    ? selectedStatuses
    : (selectedStatuses ? String(selectedStatuses).split(',').filter(Boolean) : []);

  const toggleOption = (opt) => {
    let next;
    if (selectedArray.includes(opt)) {
      next = selectedArray.filter(item => item !== opt);
    } else {
      next = [...selectedArray, opt];
    }
    onChange(next);
  };

  const handleSelectAll = () => {
    onChange([...options]);
  };

  const handleClearAll = () => {
    onChange([]);
  };

  const displayText = () => {
    if (selectedArray.length === 0 || selectedArray.length === options.length) {
      return 'All Statuses';
    }
    if (selectedArray.length === 1) return selectedArray[0];
    return `${selectedArray.length} Selected (${selectedArray.slice(0, 2).join(', ')}${selectedArray.length > 2 ? '...' : ''})`;
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      <label className="block text-xs font-semibold text-sub mb-1">
        Status
      </label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full text-xs border rounded-lg p-2 bg-surface flex justify-between items-center hover:border-primary focus:ring-2 focus:ring-primary outline-none transition-colors ${selectedArray.length > 0 && selectedArray.length < options.length ? 'border-primary bg-[var(--primary-light)]' : 'border-border-strong'}`}
      >
        <span className="truncate font-medium text-sub">
          {displayText()}
        </span>
        <div className="flex items-center gap-1 shrink-0 ml-1">
          {selectedArray.length > 0 && selectedArray.length < options.length && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-primary text-white rounded-full">
              {selectedArray.length}
            </span>
          )}
          <ChevronDown size={14} className={`text-muted-text transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {isOpen && (
        <div className="absolute right-0 left-0 sm:left-auto sm:w-64 z-30 mt-1 bg-surface border border-border rounded-lg shadow-xl p-2.5 space-y-2 text-xs animate-fade-in max-h-72 overflow-y-auto">
          <div className="flex justify-between items-center border-b border-border pb-1.5 px-1">
            <span className="text-[11px] font-bold text-muted-text uppercase tracking-wider">Select Status</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[11px] font-semibold text-primary hover:text-primary transition-colors"
              >
                Select All
              </button>
              <span className="text-muted-text">|</span>
              <button
                type="button"
                onClick={handleClearAll}
                className="text-[11px] font-semibold text-danger hover:text-danger transition-colors"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {options.map((st) => {
              const isChecked = selectedArray.includes(st);
              return (
                <label
                  key={st}
                  className={`flex items-center justify-between px-2 py-1.5 hover:bg-[var(--primary-light)] rounded cursor-pointer transition-colors ${isChecked ? 'bg-[var(--primary-light)]' : ''}`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleOption(st)}
                      className="w-3.5 h-3.5 text-primary rounded border-border-strong focus:ring-primary cursor-pointer"
                    />
                    <span className="text-xs font-medium text-sub">{st}</span>
                  </div>
                  <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded border ${getStudentStatusBadgeClass(st)}`}>
                    {st}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* --- Sub-component: Multi-Select Quota Dropdown --- */
const MultiSelectQuotaDropdown = ({
  options = [],
  selectedQuotas = [],
  onChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = React.useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const normalizedOptions = useMemo(() => {
    const seen = new Set();
    return (options || [])
      .map((q) => ({
        value: getOptionValue(q),
        label: getOptionLabel(q)
      }))
      .filter((item) => {
        if (!item.value || seen.has(item.value)) return false;
        seen.add(item.value);
        return true;
      });
  }, [options]);

  const selectedArray = Array.isArray(selectedQuotas)
    ? selectedQuotas
    : (selectedQuotas ? String(selectedQuotas).split(',').filter(Boolean) : []);

  const toggleOption = (val) => {
    const next = selectedArray.includes(val)
      ? selectedArray.filter((item) => item !== val)
      : [...selectedArray, val];
    onChange(next);
  };

  const handleSelectAll = () => {
    onChange(normalizedOptions.map((o) => o.value));
  };

  const handleClearAll = () => {
    onChange([]);
  };

  const isSubsetSelected = selectedArray.length > 0 && selectedArray.length < normalizedOptions.length;

  const displayText = () => {
    if (selectedArray.length === 0 || (normalizedOptions.length > 0 && selectedArray.length === normalizedOptions.length)) {
      return 'All Quotas';
    }
    if (selectedArray.length === 1) return selectedArray[0];
    return `${selectedArray.length} Selected (${selectedArray.slice(0, 2).join(', ')}${selectedArray.length > 2 ? '...' : ''})`;
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      <label className="block text-xs font-semibold text-sub mb-1">
        Quota
      </label>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full text-xs border rounded-lg p-2 bg-surface flex justify-between items-center hover:border-primary focus:ring-2 focus:ring-primary outline-none transition-colors ${isSubsetSelected ? 'border-primary bg-[var(--primary-light)]' : 'border-border-strong'}`}
      >
        <span className="truncate font-medium text-sub">
          {displayText()}
        </span>
        <div className="flex items-center gap-1 shrink-0 ml-1">
          {isSubsetSelected && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-primary text-white rounded-full">
              {selectedArray.length}
            </span>
          )}
          <ChevronDown size={14} className={`text-muted-text transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {isOpen && (
        <div className="absolute right-0 left-0 sm:left-auto sm:w-64 z-30 mt-1 bg-surface border border-border rounded-lg shadow-xl p-2.5 space-y-2 text-xs animate-fade-in max-h-72 overflow-y-auto">
          <div className="flex justify-between items-center border-b border-border pb-1.5 px-1">
            <span className="text-[11px] font-bold text-muted-text uppercase tracking-wider">Select Quotas</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="text-[11px] font-semibold text-primary hover:text-primary transition-colors"
              >
                Select All
              </button>
              <span className="text-muted-text">|</span>
              <button
                type="button"
                onClick={handleClearAll}
                className="text-[11px] font-semibold text-danger hover:text-danger transition-colors"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {normalizedOptions.length === 0 ? (
              <div className="px-2 py-2 text-xs text-muted-text text-center">No quotas available</div>
            ) : (
              normalizedOptions.map((q) => {
                const isChecked = selectedArray.includes(q.value);
                return (
                  <label
                    key={q.value}
                    className={`flex items-center gap-2 px-2 py-1.5 hover:bg-[var(--primary-light)] rounded cursor-pointer transition-colors ${isChecked ? 'bg-[var(--primary-light)]' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleOption(q.value)}
                      className="w-3.5 h-3.5 text-primary rounded border-border-strong focus:ring-primary cursor-pointer"
                    />
                    <span className="text-xs font-medium text-sub">{q.label}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CertificatesReport;
