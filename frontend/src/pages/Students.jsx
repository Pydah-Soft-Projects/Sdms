import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Edit,
  Trash2,
  Download,
  Filter,
  Upload,
  X,
  UserCog,
  Plus,
  Users,
  CheckCircle,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Key,
  FileSpreadsheet,
  FileText,
  Eye,
  EyeOff,
  RefreshCw,
  Book,
  Calendar,
  History,
  MessageSquare,
  User,
  AlertTriangle,
  Shield,
  Mail,
  CreditCard,
  Loader2,
  GitBranch,
  GraduationCap,
  Award,
  Printer,
  MapPin,
  Phone,
  Copy,
  Check,
  Camera,
  Quote,
  Activity,
  Info,
  MoreHorizontal,
  Sparkles,
  Bus,
  Lock
} from 'lucide-react';
import StudentAvatar from '../components/StudentAvatar';
import DigitalStudentCard from '../components/DigitalStudentCard';
import DigitalIdCardBack from '../components/DigitalIdCardBack';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api, { getStaticFileUrlDirect } from '../config/api';
import { printDigitalIdCard, printIdCardFrontAndBack } from '../utils/printDigitalIdCard';
import StudentAttendanceTab from '../components/Students/StudentAttendanceTab';
import ParentEngagementPanel from '../components/Students/ParentEngagementPanel';
import StudentSmsTab from '../components/Students/StudentSmsTab';
import toast from 'react-hot-toast';
import MobileVerificationModal from '../components/Students/MobileVerificationModal';
import StudentPhotoUploadModal from '../components/Students/StudentPhotoUploadModal';
import StudentRemarksModal from '../components/Students/StudentRemarksModal';
import StudentRemarksContent from '../components/Students/StudentRemarksContent';
import StudentHistoryLogs from '../components/Students/StudentHistoryLogs';
import StudentScholarshipHistoryTab from '../components/Students/StudentScholarshipHistoryTab';
import StudentTransportHostelTab from '../components/Students/StudentTransportHostelTab';
import transportService from '../services/transportService';
import StudentMeritStatusTab from '../components/Students/StudentMeritStatusTab';
import StudentExportModal from '../components/Students/StudentExportModal';
import BulkUploadModal from '../components/BulkUploadModal';
import ManualRollNumberModal from '../components/ManualRollNumberModal';
import RejoinModal from '../components/RejoinModal';
import LoadingAnimation from '../components/LoadingAnimation';
import { SkeletonTable, SkeletonStudentsTable } from '../components/SkeletonLoader';
import { formatDate, formatDateToLocalISO } from '../utils/dateUtils';
import {
  buildPartialStudentUpdatePayload,
  cloneStudentFormSnapshot,
  stripReadonlyStudentPayloadFields
} from '../utils/studentUpdatePayload';
import { QRCodeSVG } from 'qrcode.react';
import { useStudents, useUpdateStudent, useDeleteStudent, useBulkDeleteStudents, useInvalidateStudents, usePrefetchAdjacentStudents } from '../hooks/useStudents';
import useStudentQuotas from '../hooks/useStudentQuotas';
import useAuthStore from '../store/authStore';
import { BACKEND_MODULES, hasPermission as hasModulePermission, USER_ROLES, hasModuleAccess, FRONTEND_MODULES, isFullAccessRole } from '../constants/rbac';
import { formatMeritStatusDisplay, MERIT_STATUS_FILTER_OPTIONS } from '../config/studentProgramYears';
import {
  certificateConfig as sharedCertificateConfig,
  getCourseType,
  getCertificatesForCourse,
  getCertificateValue,
  isCertificatePresent,
  getCertificateBadgeClass,
  formatCertificateCell,
  computeOverallCertificateStatus
} from '../config/certificateConfig';
import {
  SCHOLARSHIP_ELIGIBLE_OPTIONS,
  SCHOLARSHIP_STATUS_FILTER_OPTIONS,
  getCurrentScholarshipStatus,
  formatScholarshipStatusDisplay,
  isScholarshipRegistrationComplete,
  getRegistrationScholarshipStatus,
  resolveRegistrationScholarshipDisplay
} from '../config/scholarshipConfig';
import {
  isVerificationCompleteForCycle,
  isStudentMobileVerifiedForCycle,
  isParentMobileVerifiedForCycle,
  isPromotionCompleteForCycle,
  isCertificatesStatusComplete,
  isCertificatesStatusTemporary,
  REGISTRATION_EMPTY_DISPLAY
} from '../config/registrationCycle';
import {
  computeRegistrationStageDisplays,
  resolveRegistrationOverallStatus
} from '../config/registrationStages.jsx';
import { resolveRegistrationBranchYear } from '../config/registrationBranchYear';
import { buildCasteSelectOptions } from '../config/casteConfig';
import useCasteCategories from '../hooks/useCasteCategories';
import {
  hasDuplicateStudentParentMobile,
  checkSameStudentAndParentMobile
} from '../utils/mobileValidation';

const formatRegistrationStatusLabel = (status) => {
  const normalized = String(status || '').trim().toLowerCase();
  if (normalized === 'completed') return 'Completed';
  if (normalized === 'temporary') return 'Temporary';
  return 'Pending';
};

const getRegistrationStatusBadgeClass = (status) => {
  const normalized = String(status || '').trim().toLowerCase();
  if (normalized === 'completed') return 'text-success bg-[var(--success-light)]';
  if (normalized === 'temporary') return 'text-warning bg-[var(--warning-light)] font-medium';
  return 'text-warning bg-[var(--warning-light)]';
};

// Student status options
const STUDENT_STATUS_OPTIONS = [
  'Regular',
  'Admission Cancelled',
  'Detained',
  'Discontinued',
  'Long Absent',
  'Rejoined',
  'Course Completed'
];

// Certificate status options
const CERTIFICATES_STATUS_OPTIONS = [
  'Verified',
  'Temporary',
  'Unverified',
  'Submitted',
  'Pending',
  'Partial',
  'Originals Returned',
  'Not Required'
];

// Fee status options
const FEE_STATUS_OPTIONS = [
  'no due',
  'due',
  'permitted'
];

// Scholarship status options (synced with student_scholarship table)
const SCHOLAR_STATUS_OPTIONS = SCHOLARSHIP_STATUS_FILTER_OPTIONS.map((option) => option.value);


// Registration status options
const REGISTRATION_STATUS_OPTIONS = [
  'Pending',
  'Temporary',
  'Completed'
];

// Utility function to mask mobile number (show only last 3 digits)
const maskMobileNumber = (mobile) => {
  if (!mobile || mobile === '-') return mobile;
  const mobileStr = String(mobile).trim();
  if (mobileStr.length <= 3) return mobileStr;
  const lastThree = mobileStr.slice(-3);
  const maskedPart = 'x'.repeat(mobileStr.length - 3);
  return maskedPart + lastThree;
};

// Helper component for sidebar details
const SidebarDetailItem = ({ label, value, icon, editable, disabled, type = 'text', options = [], onChange, onFocus }) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-center gap-2 text-[10px] font-black text-muted-text uppercase tracking-widest">
      {icon}
      <span>{label}</span>
    </div>
    {editable ? (
      type === 'select' ? (
        <select
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          disabled={disabled}
          className="w-full bg-surface border-2 border-[var(--primary-light)] rounded-xl px-3 py-2 text-sm font-bold text-main focus:outline-none focus:border-primary focus:ring-4 focus:ring-[var(--primary-light)] transition-all font-sans disabled:bg-background disabled:text-muted-text disabled:cursor-not-allowed"
        >
          <option value="">Select {label}</option>
          {options.map((opt) => (
            <option key={opt.id || opt} value={opt.name || opt}>{opt.name || opt}</option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="w-full bg-surface border-2 border-[var(--primary-light)] rounded-xl px-3 py-2 text-sm font-bold text-main focus:outline-none focus:border-primary focus:ring-4 focus:ring-[var(--primary-light)] transition-all font-sans placeholder:text-muted-text disabled:bg-background disabled:text-muted-text disabled:cursor-not-allowed"
          placeholder={`Enter ${label.toLowerCase()}`}
        />
      )
    ) : (
      <div className="text-sm font-bold text-main">{value || '-'}</div>
    )}
  </div>
);

const getStudentSection = (editData = {}, student = null) => {
  if (editData && Object.prototype.hasOwnProperty.call(editData, 'section')) {
    const value = editData.section;
    return value === null || value === undefined ? '' : String(value).trim();
  }
  if (editData?.Section !== undefined && editData?.Section !== null) {
    return String(editData.Section).trim();
  }
  if (student?.section !== undefined && student?.section !== null) {
    return String(student.section).trim();
  }
  return '';
};

const getBranchSectionConfig = (coursesWithLevels = [], courseName, branchName) => {
  if (!branchName) {
    return { enabled: false, items: [] };
  }

  const safeCourses = Array.isArray(coursesWithLevels) ? coursesWithLevels : [];
  const matchesCourse = (c, val) => !val || (c && (c.name === val || String(c.id) === String(val)));
  const matchesBranch = (b, val) => !val || (b && (b.name === val || String(b.id) === String(val)));

  const matchingBranches = [];
  if (courseName) {
    const courseObj = safeCourses.find((course) => matchesCourse(course, courseName));
    const branchObj = (courseObj?.branches || []).find((branch) => matchesBranch(branch, branchName));
    if (branchObj) matchingBranches.push(branchObj);
  } else {
    safeCourses.forEach((course) => {
      if (!course) return;
      const branchObj = (course.branches || []).find((branch) => matchesBranch(branch, branchName));
      if (branchObj) matchingBranches.push(branchObj);
    });
  }

  const branchWithSections = matchingBranches.find((branch) => branch?.metadata?.sections?.enabled);
  if (!branchWithSections) {
    return { enabled: false, items: [] };
  }

  const items = (branchWithSections.metadata?.sections?.items || [])
    .map((item) => item?.name)
    .filter(Boolean);

  return { enabled: items.length > 0, items };
};

// Helper components for Details tab
const SummaryPill = ({ label, value, icon, color }) => {
  const colorClasses = {
    blue: 'bg-[var(--primary-light)] text-primary',
    indigo: 'bg-[var(--primary-light)] text-primary',
    green: 'bg-[var(--success-light)] text-success',
    violet: 'bg-[var(--primary-light)] text-secondary',
    orange: 'bg-[var(--warning-light)] text-warning',
    amber: 'bg-[var(--warning-light)] text-warning',
  };

  return (
    <div className={`flex flex-col gap-2 p-4 rounded-2xl ${colorClasses[color] || 'bg-background text-sub'}`}>
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-[10px] font-black uppercase tracking-widest opacity-80">{label}</span>
      </div>
      <div className="text-sm font-bold truncate">
        {value || '-'}
      </div>
    </div>
  );
};

const SectionHeader = ({ title, sub }) => (
  <div className="flex flex-col gap-1 border-b border-border pb-4 mb-6">
    <h4 className="text-lg font-black text-main tracking-tight">{title}</h4>
    {sub && <p className="text-xs font-bold text-muted-text">{sub}</p>}
  </div>
);

const DetailTile = ({ label, value, icon }) => (
  <div className="flex gap-4 p-4 rounded-2xl border border-border bg-surface hover:border-border hover:shadow-sm transition-all">
    <div className="w-10 h-10 shrink-0 rounded-xl bg-background flex items-center justify-center text-muted-text">
      {icon}
    </div>
    <div className="flex flex-col justify-center min-w-0">
      <p className="text-[10px] font-black text-muted-text uppercase tracking-widest mb-0.5">{label}</p>
      <p className="text-sm font-bold text-main truncate">{value || '-'}</p>
    </div>
  </div>
);

const checkStudentFacilityAllocation = (student, editData, liveFacilityStatus) => {
  const getField = (keys) => {
    const keyArray = Array.isArray(keys) ? keys : [keys];
    for (const source of [editData, student]) {
      if (!source) continue;
      for (const k of keyArray) {
        if (source[k] != null && source[k] !== '') return source[k];
      }
      let sd = source.student_data;
      if (typeof sd === 'string') {
        try { sd = JSON.parse(sd); } catch (_) { sd = null; }
      }
      if (sd && typeof sd === 'object') {
        for (const k of keyArray) {
          if (sd[k] != null && sd[k] !== '') return sd[k];
        }
      }
    }
    return null;
  };

  const isInvalidPlaceholder = (val, extraPlaceholders = []) => {
    if (val == null) return true;
    const str = String(val).trim().toLowerCase();
    const invalidSet = [
      '', 'not assigned', 'not_assigned', 'unassigned', 'none', 'n/a', '-', 'null', 'undefined',
      ...extraPlaceholders
    ];
    return invalidSet.includes(str);
  };

  // Local student record checks
  const transRoute = getField(['transport_route', 'bus_route', 'route_name', 'routeName', 'Route Name', 'Route']);
  const transBusNo = getField(['bus_number', 'bus_no', 'busNo', 'Bus Number', 'Bus No']);
  const transStop = getField(['bus_stop', 'pickup_point', 'stop_name', 'stage_name', 'Pickup Stop', 'Stop']);

  const hasValidRoute = !isInvalidPlaceholder(transRoute, ['route assigned', 'college transport route']);
  const hasValidBus = !isInvalidPlaceholder(transBusNo, ['bus assigned', 'bus 1']);
  const hasValidStop = !isInvalidPlaceholder(transStop, ['stop assigned', 'pickup stop', 'main stage']);
  const hasLocalTransport = Boolean(hasValidRoute || hasValidBus || hasValidStop);

  // 1. Transport Allocation Check:
  // If live status is true, or local student record has valid assigned route/bus
  const isTransportAllocated = Boolean(
    liveFacilityStatus?.transport === true ||
    (liveFacilityStatus?.transport == null && hasLocalTransport) ||
    (hasLocalTransport && (hasValidRoute || hasValidBus))
  );

  // Local hostel record checks
  const hostelName = getField(['hostel_name', 'hostel_code', 'hostelCode', 'hostel', 'Hostel Name', 'Hostel Block']);
  const hostelRoom = getField(['room_number', 'room_no', 'roomNo', 'roomNumber', 'Room Number', 'Room No']);

  const hasValidRoom = !isInvalidPlaceholder(hostelRoom, ['room allocated']);
  const hasValidHostel = !isInvalidPlaceholder(hostelName, ['hostel block', 'college hostel block']);
  const hasLocalHostel = Boolean(hasValidRoom && hasValidHostel);

  // 2. Hostel Allocation Check:
  // If live status is true, or local student record has valid assigned room and hostel
  const isHostelAllocated = Boolean(
    liveFacilityStatus?.hostel === true ||
    (liveFacilityStatus?.hostel == null && hasLocalHostel) ||
    hasLocalHostel
  );

  return { isTransportAllocated, isHostelAllocated };
};

const Students = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { quotas: studentQuotas, loading: studentQuotasLoading } = useStudentQuotas();
  const {
    categories: casteCategories,
    casteOptions: dynamicCasteOptions,
    getCategoryForCaste,
    getCastesForCategory,
    resolveStudentCaste,
    getByCasteId,
    getByCategoryId
  } = useCasteCategories();
  const [dialogCasteCategoryId, setDialogCasteCategoryId] = useState('');
  const [bulkPasswordState, setBulkPasswordState] = useState({
    isOpen: false,
    processing: false,
    results: null,
    summary: null
  });
  const userPermissions = user?.permissions || {};

  // RBAC-derived capabilities for Student Management
  const canViewStudents = hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'view');
  const canAddStudent = hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'add_student');
  const canBulkUploadStudents = hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'bulk_upload');
  // Check if user has edit permissions - check for both edit_details and edit_student permissions
  const canEditDetails = hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'edit_details');
  const canEditStudentsReal = hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'edit_student');
  // User can edit if they have edit_details, edit_student, or college_ao role
  const isCollegeAo = user?.role === USER_ROLES.COLLEGE_AO || user?.role === 'college_ao';
  const canEditStudents = canEditDetails || canEditStudentsReal || isCollegeAo;
  const canEditStudentDetails = canEditStudents || user?.role === 'admin' || user?.role === 'super_admin' || isCollegeAo;
  const canDeleteStudents = hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'delete_student');
  const canUpdatePin = hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'update_pin');
  const canExportStudents = hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'export');
  const isCashier = user?.role === USER_ROLES.CASHIER;
  const isSuperAdmin = ['super_admin', 'superadmin', 'Super Admin'].includes(String(user?.role || '').trim());
  const canEditQuota = isSuperAdmin;
  // SMS tab should be visible for super admin, admin, college AO, or users with view_sms/view_details/view permissions
  const canViewSms = isSuperAdmin || user?.role === 'super_admin' || user?.role === 'admin' || isCollegeAo || canViewStudents || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'view_sms') || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'view_details');
  const canViewMeritStatus = user?.role === 'super_admin' || user?.role === 'admin' || isCollegeAo || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'view_merit_status') || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'edit_merit_status');
  const canEditMeritStatus = user?.role === 'super_admin' || user?.role === 'admin' || isCollegeAo || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'edit_merit_status');
  const smPerms = userPermissions?.[BACKEND_MODULES.STUDENT_MANAGEMENT];
  // Shows by default unless explicitly disabled on the role or user
  const canViewScholarship = user?.role === 'super_admin' || user?.role === 'admin' || isCollegeAo || (
    canViewStudents && (smPerms?.view_scholarship !== false || smPerms?.edit_scholarship === true)
  ) || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'view_scholarship');
  const canEditScholarship = user?.role === 'super_admin' || user?.role === 'admin' || isCollegeAo || (
    canEditStudents && smPerms?.edit_scholarship !== false
  ) || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'edit_scholarship');
  // Table column: show for anyone who can open the Students list (seeded values must be visible)
  const showMeritColumn = canViewStudents && !isCashier;
  // Check if user has access to Attendance module
  const canViewAttendance = hasModuleAccess(userPermissions, FRONTEND_MODULES.ATTENDANCE);
  const canAddRemarks = user?.role === 'super_admin' || user?.role === 'admin' || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'add_remarks');
  const canManageRemarks = user?.role === 'super_admin' || user?.role === 'admin' || hasModulePermission(userPermissions, BACKEND_MODULES.STUDENT_MANAGEMENT, 'manage_remarks');

  // Helper to check field-level permissions
  const canViewField = useCallback((fieldKey) => {
    if (user?.role === 'admin' || user?.role === 'super_admin' || user?.role === USER_ROLES.COLLEGE_AO || user?.role === 'college_ao') return true;
    const fieldPerms = userPermissions?.student_management?.field_permissions;
    if (!fieldPerms) return true;
    return fieldPerms[fieldKey]?.view === true;
  }, [userPermissions, user?.role]);

  // Helper to check field-level edit permissions
  const canEditField = useCallback((fieldKey) => {
    if (user?.role === 'admin' || user?.role === 'super_admin' || user?.role === USER_ROLES.COLLEGE_AO || user?.role === 'college_ao') return true;
    const fieldPerms = userPermissions?.student_management?.field_permissions;
    if (!fieldPerms) return true;
    return fieldPerms[fieldKey]?.edit === true;
  }, [userPermissions, user?.role]);

  const [frozenBatches, setFrozenBatches] = useState({});
  const [frozenBatchesLoading, setFrozenBatchesLoading] = useState(true);

  // Helper to check if a specific field is frozen for a student's batch
  const isFieldFrozen = useCallback((student, fieldKey) => {
    if (!student) return false;
    const batchKey = student.batch || student.student_data?.batch;
    if (!batchKey) return false;
    const batchConfig = frozenBatches[batchKey] || [];
    return batchConfig.includes("ALL") || batchConfig.includes(fieldKey);
  }, [frozenBatches]);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [scholarshipData, setScholarshipData] = useState(null);
  const [scholarshipLoading, setScholarshipLoading] = useState(false);
  const [regOptionalStages, setRegOptionalStages] = useState([]); // optional stages for selected student's branch+year
  const [registrationStageConfig, setRegistrationStageConfig] = useState({});
  const [showModal, setShowModal] = useState(false);
  const [activeStudentTab, setActiveStudentTab] = useState('details');
  const [liveFacilityStatus, setLiveFacilityStatus] = useState({ transport: null, hostel: null, loading: false });
  const facilityCacheRef = useRef({});
  const [historySubTab, setHistorySubTab] = useState('remarks');
  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState({});
  const [editBaseline, setEditBaseline] = useState(null);

  const quotaOptions = useMemo(() => {
    const list = [...(Array.isArray(studentQuotas) ? studentQuotas : [])];
    const currentCode = editData?.stud_type || selectedStudent?.stud_type;
    if (
      currentCode &&
      !list.some(
        (q) =>
          String(q?.code || '').toLowerCase() === String(currentCode).toLowerCase() ||
          String(q?.name || '').toLowerCase() === String(currentCode).toLowerCase()
      )
    ) {
      list.unshift({ id: 'current', code: currentCode, name: currentCode });
    }
    return list;
  }, [studentQuotas, editData?.stud_type, selectedStudent?.stud_type]);
  // Calculate overall statistics
  const [stats, setStats] = useState({ total: 0, completed: 0, averageCompletion: 0 });
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({ student_status: '', level: '' });
  const [colleges, setColleges] = useState([]);
  const [collegesLoading, setCollegesLoading] = useState(false);
  const [filtersLoading, setFiltersLoading] = useState(true); // Track overall filter loading state
  const [quickFilterOptions, setQuickFilterOptions] = useState({
    batches: [],
    colleges: [],
    courses: [],
    branches: [],
    years: [],
    semesters: [],
    sections: []
  });
  const [academicYearOptions, setAcademicYearOptions] = useState([]);
  const [coursesWithLevels, setCoursesWithLevels] = useState([]); // Store courses with level info
  const [availableFields, setAvailableFields] = useState([]);
  const [dropdownFilterOptions, setDropdownFilterOptions] = useState({
    stud_type: [],
    student_status: [],
    scholar_status: [],
    category_id: [],
    gender: [],
    certificates_status: [],
    remarks: [],
    district: [],
    mandal_name: []
  });
  const [showManualRollNumber, setShowManualRollNumber] = useState(false);
  const [showBulkStudentUpload, setShowBulkStudentUpload] = useState(false);
  const [editingRollNumber, setEditingRollNumber] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [showPhotoUploadModal, setShowPhotoUploadModal] = useState(false);
  const [showPhotoViewer, setShowPhotoViewer] = useState(false);
  const [photoUploadTab, setPhotoUploadTab] = useState('file');
  const [revealedMobiles, setRevealedMobiles] = useState({});
  const [filterSameMobilesOnly, setFilterSameMobilesOnly] = useState(false);
  const toggleRevealMobile = useCallback((fieldKey) => {
    setRevealedMobiles((prev) => ({
      ...prev,
      [fieldKey]: !prev[fieldKey]
    }));
  }, []);
  const [tempRollNumber, setTempRollNumber] = useState('');
  const [savingPinNumber, setSavingPinNumber] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [viewingPassword, setViewingPassword] = useState(false);
  const [studentPassword, setStudentPassword] = useState(null);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [completionPercentages, setCompletionPercentages] = useState({});
  const [profileCompletion, setProfileCompletion] = useState({ percentage: 0, filledCount: 0, totalCount: 0 });
  const [profileCompletionFields, setProfileCompletionFields] = useState(null);
  const [showIdCardPreview, setShowIdCardPreview] = useState(false);
  const [idCardColleges, setIdCardColleges] = useState([]);
  const [idCardBackOrientation, setIdCardBackOrientation] = useState(() => {
    try {
      return localStorage.getItem('id_card_back_orientation') || 'straight';
    } catch {
      return 'straight';
    }
  });

  useEffect(() => {
    api.get('/colleges')
      .then((res) => {
        if (res.data?.success) setIdCardColleges(res.data.data || []);
      })
      .catch(() => {});
  }, []);

  const resolveIdCardCollege = useCallback((student) => {
    if (!student) return 'PYDAH GROUP';
    const getSd = (key, fallback = '') => {
      if (!student?.student_data) return fallback;
      const dk = Object.keys(student.student_data).find(
        (k) => k.toLowerCase() === String(key).toLowerCase()
      );
      const v = dk ? student.student_data[dk] : undefined;
      return v !== undefined && v !== null && v !== '' ? v : fallback;
    };
    return student.college || getSd('College') || getSd('college') || 'PYDAH GROUP';
  }, []);

  const resolveIdCardCollegeSignature = useCallback((student) => {
    if (!student || !idCardColleges.length) return null;
    const colName = String(resolveIdCardCollege(student) || '').trim().toLowerCase();
    const colObj = idCardColleges.find(c =>
      (c.id && (c.id === student.college_id || c.id === student.collegeId)) ||
      (c.name && c.name.trim().toLowerCase() === colName) ||
      (c.code && c.code.trim().toLowerCase() === colName)
    );
    const relativeUrl = colObj?.principal_signature_url || null;
    if (!relativeUrl) return null;
    return getStaticFileUrlDirect(relativeUrl);
  }, [idCardColleges, resolveIdCardCollege]);

  const resolveIdCardCollegeObj = useCallback((student) => {
    if (!student) return null;
    const colName = String(resolveIdCardCollege(student) || '').trim().toLowerCase();
    if (idCardColleges.length > 0) {
      const colObj = idCardColleges.find(c =>
        (c.id && (c.id === student.college_id || c.id === student.collegeId)) ||
        (c.name && c.name.trim().toLowerCase() === colName) ||
        (c.code && c.code.trim().toLowerCase() === colName)
      );
      if (colObj) return colObj;
    }
    return resolveIdCardCollege(student);
  }, [idCardColleges, resolveIdCardCollege]);
  const [forms, setForms] = useState([]);
  const [loadingForms, setLoadingForms] = useState(false);
  const [certificateConfig, setCertificateConfig] = useState(sharedCertificateConfig);
  const [selectedAdmissionNumbers, setSelectedAdmissionNumbers] = useState(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [sortConfig, setSortConfig] = useState({ field: null, direction: 'asc' });
  const [editRegistrationStatus, setEditRegistrationStatus] = useState('');
  const [editFeeStatus, setEditFeeStatus] = useState('');
  const [showPermitModal, setShowPermitModal] = useState(false);
  const [permitEndingDate, setPermitEndingDate] = useState('');
  const [permitRemarks, setPermitRemarks] = useState('');
  const [pendingFeeStatusChange, setPendingFeeStatusChange] = useState(null);
  const [pendingPermitAdmissionNumber, setPendingPermitAdmissionNumber] = useState(null);
  const [showRejoinModal, setShowRejoinModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [rejoinStudent, setRejoinStudent] = useState(null);
  const [editingCell, setEditingCell] = useState(null); // { studentId, field }
  const [cellEditValue, setCellEditValue] = useState('');
  const [inlineEditChanges, setInlineEditChanges] = useState(new Map()); // Track changes before saving
  const skipFilterFetchRef = useRef(false);
  const filtersRef = useRef(filters);
  const searchTermRef = useRef(searchTerm);
  const pageSizeRef = useRef(pageSize);
  const pageSizeOptions = [10, 25, 50, 100, 200, 300, 400, 500];

  // React Query hooks
  // --- Action Handlers ---
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [showRemarksHistoryModal, setShowRemarksHistoryModal] = useState(false);

  const handleVerificationComplete = async () => {
    if (!selectedStudent?.admission_number) return;
    try {
      const response = await api.get(`/students/${selectedStudent.admission_number}`);
      if (response.data?.success) {
        setSelectedStudent(response.data.data);
      }
    } catch (error) {
      console.error('Failed to refresh student after verification:', error);
    }
  };

  const updateStudentMutation = useUpdateStudent();
  const deleteStudentMutation = useDeleteStudent();
  const bulkDeleteMutation = useBulkDeleteStudents();
  const invalidateStudents = useInvalidateStudents();

  // Memoize filters for React Query - use stable comparison to prevent unnecessary refetches
  const prevFiltersStringRef = useRef('');
  const prevFiltersObjectRef = useRef({});

  const memoizedFilters = useMemo(() => {
    const filterParams = {};

    // Standard filters
    if (filters.dateFrom) filterParams.dateFrom = filters.dateFrom;
    if (filters.dateTo) filterParams.dateTo = filters.dateTo;
    if (filters.pinNumberStatus) filterParams.pinNumberStatus = filters.pinNumberStatus;
    if (filters.year) filterParams.year = filters.year;
    if (filters.semester) filterParams.semester = filters.semester;
    if (filters.batch) filterParams.batch = filters.batch;
    if (filters.college) filterParams.college = filters.college;
    if (filters.course) filterParams.course = filters.course;
    if (filters.level) filterParams.level = filters.level;
    if (filters.branch) filterParams.branch = filters.branch;
    if (filters.section) filterParams.section = filters.section;
    if (filters.category_id) filterParams.category_id = filters.category_id;

    // All student database fields
    const studentFields = [
      'admission_number', 'pin_no', 'stud_type', 'student_name', 'student_status',
      'scholar_status', 'merit_status', 'student_mobile', 'parent_mobile1', 'parent_mobile2',
      'caste', 'gender', 'father_name', 'dob', 'adhar_no', 'admission_date',
      'student_address', 'city_village', 'mandal_name', 'district',
      'previous_college', 'certificates_status', 'remarks', 'created_at'
    ];

    studentFields.forEach(field => {
      if (filters[field]) {
        filterParams[field] = filters[field];
      }
    });

    // Dynamic field filters (for fields in student_data JSON)
    Object.entries(filters).forEach(([key, value]) => {
      if (key.startsWith('field_') && value) {
        filterParams[key] = value;
      }
    });

    // Compare with previous filters to return same reference if unchanged
    const filtersString = JSON.stringify(filterParams);
    if (prevFiltersStringRef.current === filtersString) {
      return prevFiltersObjectRef.current;
    }

    prevFiltersStringRef.current = filtersString;
    prevFiltersObjectRef.current = filterParams;
    return filterParams;
  }, [filters]);

  // Use React Query to fetch students
  // Only enable students query after filters are loaded
  const combinedFilters = useMemo(() => {
    return {
      ...memoizedFilters,
      ...(filterSameMobilesOnly ? { same_mobiles: 'true' } : {})
    };
  }, [memoizedFilters, filterSameMobilesOnly]);

  const {
    data: studentsData,
    isLoading,
    isFetching,
    isError,
    error
  } = useStudents({
    page: currentPage,
    pageSize: pageSize,
    filters: combinedFilters,
    search: debouncedSearch,
    enabled: !filtersLoading // Disable until filters are loaded
  });

  const students = studentsData?.students || [];
  const totalStudents = studentsData?.pagination?.total || 0;

  // Helper function to extract numeric part from PIN (last 4-5 digits)
  const extractPinNumeric = (pinString) => {
    if (!pinString) return 0;
    const pin = String(pinString);
    const match = pin.match(/(\d{4,5})$/);
    if (match) {
      return parseInt(match[1], 10);
    }
    const allDigits = pin.match(/\d+/g);
    if (allDigits && allDigits.length > 0) {
      return parseInt(allDigits[allDigits.length - 1], 10);
    }
    const parsed = parseFloat(pin);
    return isNaN(parsed) ? 0 : parsed;
  };

  // Helper function to extract series prefix from PIN
  const extractPinSeries = (pinString) => {
    if (!pinString) return '';
    const pin = String(pinString);
    const numericMatch = pin.match(/(\d{4,5})$/);
    if (numericMatch) {
      return pin.substring(0, pin.length - numericMatch[1].length);
    }
    const allDigits = pin.match(/\d+/g);
    if (allDigits && allDigits.length > 0) {
      const lastDigits = allDigits[allDigits.length - 1];
      const lastIndex = pin.lastIndexOf(lastDigits);
      return pin.substring(0, lastIndex);
    }
    return pin;
  };

  // Sorting handler
  const handleSort = (field) => {
    setSortConfig((prev) => {
      if (prev.field === field) {
        return {
          field,
          direction: prev.direction === 'asc' ? 'desc' : 'asc'
        };
      }
      return { field, direction: 'asc' };
    });
  };

  // Sort students based on sortConfig
  const sortedStudents = useMemo(() => {
    if (!Array.isArray(students)) return [];
    if (!sortConfig.field) return students;

    return [...students].sort((a, b) => {
      if (!a) return 1;
      if (!b) return -1;
      let aValue, bValue;
      let isNumeric = false;

      switch (sortConfig.field) {
        case 'pinNumber':
          const aPin = String(a?.pin_no || '');
          const bPin = String(b?.pin_no || '');
          const aSeries = extractPinSeries(aPin);
          const bSeries = extractPinSeries(bPin);

          if (aSeries !== bSeries) {
            const seriesComparison = aSeries.localeCompare(bSeries);
            return sortConfig.direction === 'asc' ? seriesComparison : -seriesComparison;
          }

          aValue = extractPinNumeric(aPin);
          bValue = extractPinNumeric(bPin);
          isNumeric = true;
          break;
        default:
          return 0;
      }

      if (isNumeric) {
        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      }

      const comparison = String(aValue).localeCompare(String(bValue));
      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });
  }, [students, sortConfig]);

  // Server-computed overall count of students with duplicate student and parent mobile numbers
  const duplicateMobilesCount = useMemo(() => {
    if (studentsData?.duplicateMobilesCount !== undefined) {
      return Number(studentsData.duplicateMobilesCount) || 0;
    }
    if (studentsData?.pagination?.duplicateMobilesCount !== undefined) {
      return Number(studentsData.pagination.duplicateMobilesCount) || 0;
    }
    if (!students || !Array.isArray(students)) return 0;
    return students.filter(s => s && hasDuplicateStudentParentMobile(s)?.hasDuplicate).length;
  }, [studentsData, students]);

  // Filter students based on duplicate mobile toggle if active
  const displayedStudents = useMemo(() => {
    if (!Array.isArray(sortedStudents)) return [];
    if (!filterSameMobilesOnly) return sortedStudents;
    return sortedStudents.filter(s => s && hasDuplicateStudentParentMobile(s)?.hasDuplicate);
  }, [sortedStudents, filterSameMobilesOnly]);

  // Compute year and semester dropdown options for the student edit panel
  // Based on the selected student's course+branch structure + additional year from branch metadata
  const studentEditYearOptions = useMemo(() => {
    const courseName = editData?.course || selectedStudent?.course;
    const branchName = editData?.branch || selectedStudent?.branch;

    if (!courseName || !coursesWithLevels?.length) {
      return ['1', '2', '3', '4'];
    }

    const courseObj = (coursesWithLevels || []).find(c => c && c.name === courseName);
    if (!courseObj) return ['1', '2', '3', '4'];

    // Determine total years from branch override or course default
    const branchObj = (courseObj.branches || []).find(b => b.name === branchName);
    const structure = branchObj?.structure || courseObj.structure;
    const totalYears = Number(structure?.totalYears)
      || Number(branchObj?.totalYears || courseObj.totalYears)
      || (Array.isArray(structure?.years) ? structure.years.length : 0)
      || 4;

    const years = Array.from({ length: totalYears }, (_, i) => String(i + 1));

    // If branch has an additional year configured, always show it
    const branchMeta = branchObj?.metadata || {};
    if (branchMeta.hasAdditionalYear && branchMeta.additionalYear) {
      const addYearStr = String(branchMeta.additionalYear);
      if (!years.includes(addYearStr)) {
        years.push(addYearStr);
      }
    }

    return years;
  }, [editData?.course, editData?.branch, selectedStudent?.course, selectedStudent?.branch, coursesWithLevels]);

  const studentEditSemesterOptions = useMemo(() => {
    const courseName = editData?.course || selectedStudent?.course;
    const branchName = editData?.branch || selectedStudent?.branch;
    const currentYear = Number(editData?.current_year || selectedStudent?.current_year) || 1;

    if (!courseName || !coursesWithLevels?.length) {
      return ['1', '2'];
    }

    const courseObj = (coursesWithLevels || []).find(c => c && c.name === courseName);
    if (!courseObj) return ['1', '2'];

    const branchObj = (courseObj.branches || []).find(b => b.name === branchName);
    const branchMeta = branchObj?.metadata || {};

    // Check if current year is the additional year — use its semester count
    if (branchMeta.hasAdditionalYear && branchMeta.additionalYear) {
      if (currentYear === Number(branchMeta.additionalYear)) {
        const addSems = Number(branchMeta.additionalYearSemesters) || 2;
        return Array.from({ length: addSems }, (_, i) => String(i + 1));
      }
    }

    // Use per-year semester config if available
    const structure = branchObj?.structure || courseObj.structure;
    if (structure?.years && Array.isArray(structure.years)) {
      const yearConfig = structure.years.find(y => y.yearNumber === currentYear);
      if (yearConfig?.semesters?.length) {
        return yearConfig.semesters.map(s => String(s.semesterNumber));
      }
    }

    const semPerYear = Number(branchObj?.semestersPerYear || courseObj.semestersPerYear) || 2;
    return Array.from({ length: semPerYear }, (_, i) => String(i + 1));
  }, [editData?.course, editData?.branch, editData?.current_year, selectedStudent?.course, selectedStudent?.branch, selectedStudent?.current_year, coursesWithLevels]);

  const batchOptions = useMemo(() => {
    const batches = Array.isArray(quickFilterOptions?.batches) ? quickFilterOptions.batches : [];
    return [...new Set(batches)]
      .filter(Boolean)
      .sort((a, b) => String(b).localeCompare(String(a)));
  }, [quickFilterOptions.batches]);

  const studentSectionOptions = useMemo(() => {
    const courseName = editData?.course || selectedStudent?.course;
    const branchName = editData?.branch || selectedStudent?.branch;
    return getBranchSectionConfig(coursesWithLevels, courseName, branchName).items;
  }, [editData?.course, editData?.branch, selectedStudent?.course, selectedStudent?.branch, coursesWithLevels]);

  const studentBranchHasSections = useMemo(() => {
    const courseName = editData?.course || selectedStudent?.course;
    const branchName = editData?.branch || selectedStudent?.branch;
    return getBranchSectionConfig(coursesWithLevels, courseName, branchName).enabled;
  }, [editData?.course, editData?.branch, selectedStudent?.course, selectedStudent?.branch, coursesWithLevels]);

  const filterBranchHasSections = useMemo(() => {
    if (!filters.course || !filters.branch) return false;
    return getBranchSectionConfig(coursesWithLevels, filters.course, filters.branch).enabled;
  }, [filters.course, filters.branch, coursesWithLevels]);

  const showSectionColumn = useMemo(() => {
    if (filterBranchHasSections) return true;
    return (students || []).some((student) =>
      student && getBranchSectionConfig(coursesWithLevels, student.course, student.branch)?.enabled
    );
  }, [filterBranchHasSections, students, coursesWithLevels]);

  useEffect(() => {
    if (!filters.section) return;
    if (!filters.course || !filters.branch) return;
    if (!coursesWithLevels.length) return;
    if (!filterBranchHasSections) {
      setFilters((prev) => {
        if (!prev.section) return prev;
        const next = { ...prev };
        delete next.section;
        filtersRef.current = next;
        return next;
      });
    }
  }, [filterBranchHasSections, filters.section, filters.course, filters.branch, coursesWithLevels.length]);

  useEffect(() => {
    if (!filters.section) return;
    const availableSections = quickFilterOptions.sections || [];
    if (availableSections.length > 0 && !availableSections.includes(filters.section)) {
      setFilters((prev) => {
        if (!prev.section) return prev;
        const next = { ...prev };
        delete next.section;
        filtersRef.current = next;
        return next;
      });
    }
  }, [quickFilterOptions.sections, filters.section]);

  const totalPages = studentsData?.pagination?.totalPages ||
    (totalStudents > 0 ? Math.max(1, Math.ceil(totalStudents / (pageSize || 1))) : 1);
  // Only show loading for students table, not the entire page
  // Page structure (header, filters) should always be visible
  // Show loading when filters are still loading OR when students query is loading with no data yet
  const tableLoading = filtersLoading || (isLoading && students.length === 0);
  // Table is fetching when students query is fetching (but filters are already loaded)
  const tableFetching = (isFetching || isLoading) && !filtersLoading;

  const safePageSize = pageSize || 1;
  const showingFromRaw = totalStudents === 0 ? 0 : (currentPage - 1) * safePageSize + 1;
  const showingFrom = totalStudents === 0 ? 0 : Math.min(showingFromRaw, totalStudents);
  const showingTo = totalStudents === 0 ? 0 : Math.min(totalStudents, showingFrom + Math.max(students.length - 1, 0));
  const isFirstPage = currentPage <= 1;
  const isLastPage = currentPage >= totalPages;

  const prefetchAdjacentStudents = usePrefetchAdjacentStudents();

  // Automatically prefetch next and previous pages for instant page clicks
  useEffect(() => {
    if (!filtersLoading && totalPages > 1) {
      prefetchAdjacentStudents({
        page: currentPage,
        pageSize,
        totalPages,
        filters: memoizedFilters,
        search: debouncedSearch
      });
    }
  }, [currentPage, totalPages, pageSize, memoizedFilters, debouncedSearch, filtersLoading, prefetchAdjacentStudents]);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  useEffect(() => {
    searchTermRef.current = searchTerm;
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 500); // 500ms debounce delay for immediate fetch
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Reset ID card preview when switching between students
  useEffect(() => {
    setShowIdCardPreview(false);
    setScholarshipData(null);
    setRegOptionalStages([]);
    setRegistrationStageConfig({});
    setLiveFacilityStatus({ transport: null, hostel: null });
  }, [selectedStudent?.admission_number]);

  const fetchMeritForStudent = useCallback(async (admissionNumber) => {
    if (!admissionNumber || !canViewMeritStatus) return null;

    try {
      const response = await api.get(`/student-merit-status/${encodeURIComponent(admissionNumber)}`);
      if (response.data.success) {
        const data = response.data.data;
        const currentYear = Math.max(1, Number(data?.currentYear) || 1);
        const currentMerit = data?.years?.find(
          (entry) => Number(entry.student_year) === currentYear
        )?.merit_status || '';
        setSelectedStudent((prev) => (prev ? { ...prev, merit_status: currentMerit } : prev));
        return data;
      }
    } catch (error) {
      console.error('Failed to fetch merit status:', error);
    }
    return null;
  }, [canViewMeritStatus]);

  const fetchScholarshipForStudent = useCallback(async (admissionNumber) => {
    if (!admissionNumber || !canViewScholarship) {
      setScholarshipData(null);
      return null;
    }

    setScholarshipLoading(true);
    try {
      const response = await api.get(`/student-scholarship/${encodeURIComponent(admissionNumber)}`);
      if (response.data.success) {
        const data = response.data.data;
        setScholarshipData(data);
        // Derive the most accurate status from the full scholarship payload
        const status = getCurrentScholarshipStatus(data, data?.student);
        setSelectedStudent((prev) => (prev ? { ...prev, scholar_status: status } : prev));
        return data;
      }
    } catch (error) {
      console.error('Failed to fetch scholarship data:', error);
      setScholarshipData(null);
    } finally {
      setScholarshipLoading(false);
    }
    return null;
  }, [canViewScholarship]);

  const fetchFacilityStatusForStudent = useCallback(async (admissionNumber, pinNumber) => {
    const adm = String(admissionNumber || '').trim();
    const pin = String(pinNumber || '').trim();
    const cacheKey = adm || pin;
    if (!cacheKey) {
      setLiveFacilityStatus({ transport: null, hostel: null, loading: false });
      return;
    }

    // Check in-memory cache first for instant 0ms response
    if (facilityCacheRef.current[cacheKey]) {
      setLiveFacilityStatus({
        ...facilityCacheRef.current[cacheKey],
        loading: false
      });
      return;
    }

    setLiveFacilityStatus(prev => ({ ...prev, loading: true }));

    try {
      const hostelQuery = pin && pin !== adm 
        ? `?admission_number=${encodeURIComponent(adm)}&pin_no=${encodeURIComponent(pin)}`
        : `?admission_number=${encodeURIComponent(adm || pin)}`;

      const [transRes, hostelRes] = await Promise.allSettled([
        transportService.getMyTransportDetails(adm, pin),
        api.get(`/hostel/my-details${hostelQuery}`)
      ]);

      const transData = transRes.status === 'fulfilled' ? transRes.value?.data : null;
      const hostelData = hostelRes.status === 'fulfilled' ? hostelRes.value?.data : null;

      // Transport allocation: ONLY if active pass exists or approved non-cancelled request exists
      const hasTransport = Boolean(
        transData?.hasActivePass === true ||
        Boolean(transData?.activePass) ||
        (Array.isArray(transData?.requests) && transData.requests.some(r =>
          r.isActivePass === true ||
          ((String(r.status || '').toLowerCase() === 'approved' || String(r.status || '').toLowerCase() === 'active') && !r.cancelled_at)
        ))
      );

      // Hostel allocation: ONLY if actual assigned room exists and allocation is active
      const allocation = hostelData?.allocation || hostelData?.data?.allocation;
      const rawRoom = allocation?.roomNumber || hostelData?.data?.roomNumber || hostelData?.roomNumber;
      const normalizedRoom = String(rawRoom || '').trim().toLowerCase();
      const hasAssignedRoom = Boolean(
        normalizedRoom &&
        !['not assigned', 'not_assigned', 'unassigned', 'none', 'n/a', '-', 'room allocated', 'null', 'undefined'].includes(normalizedRoom)
      );
      const isAllocationActive = allocation?.isActive !== false &&
        String(allocation?.hostelStatus || allocation?.applicationStatus || 'active').toLowerCase() !== 'inactive';

      const hasHostel = Boolean(hasAssignedRoom && isAllocationActive);

      const resolved = {
        transport: hasTransport,
        hostel: hasHostel,
        loading: false
      };

      if (adm) facilityCacheRef.current[adm] = resolved;
      if (pin) facilityCacheRef.current[pin] = resolved;

      setLiveFacilityStatus(resolved);
    } catch (err) {
      console.error('Failed to fetch facility status:', err);
      setLiveFacilityStatus({ transport: false, hostel: false, loading: false });
    }
  }, []);

  // Fetch certificate settings and forms on mount
  useEffect(() => {
    fetchForms();
  }, []);

  // Fetch full student details (including photo) when opening modal
  useEffect(() => {
    const fetchFullDetails = async () => {
      if (showModal && selectedStudent?.admission_number) {
        try {
          const response = await api.get(`/students/${selectedStudent.admission_number}`);
          if (response.data.success) {
            const freshData = response.data.data;
            setSelectedStudent(prev => ({
              ...prev,
              ...freshData,
              id: prev.id
            }));
            setEditData(prev => ({
              ...prev,
              ...freshData
            }));

            // Fetch optional stages using fresh branch + current_year from DB
            const branchCode = freshData.branch || selectedStudent.branch;
            const currentYear = freshData.current_year ?? selectedStudent.current_year;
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
        } catch (error) {
          console.error("Failed to fetch full student details:", error);
        }
      }
    };

    fetchFullDetails();
    fetchScholarshipForStudent(selectedStudent?.admission_number);
    fetchMeritForStudent(selectedStudent?.admission_number);
    fetchFacilityStatusForStudent(selectedStudent?.admission_number, selectedStudent?.pin_no);
  }, [showModal, selectedStudent?.admission_number, selectedStudent?.pin_no, fetchScholarshipForStudent, fetchMeritForStudent, fetchFacilityStatusForStudent]);

  useEffect(() => {
    pageSizeRef.current = pageSize;
  }, [pageSize]);

  // Get completion percentage for a student from backend
  const getStudentCompletionPercentage = async (admissionNumber) => {
    if (!admissionNumber) {
      return 0; // Return 0 if admission number is missing
    }
    try {
      const response = await api.get(`/submissions/student/${admissionNumber}/completion-status`);
      return response.data.data.completionPercentage;
    } catch (error) {
      // Silently return 0 if completion status can't be fetched
      return 0;
    }
  };

  const syncStageFields = (data, year, semester) => {
    // If year or semester is provided as empty string, respect it (though typically required)
    const y = (year !== undefined && year !== null) ? year : data.current_year;
    const s = (semester !== undefined && semester !== null) ? semester : data.current_semester;

    return {
      ...data,
      current_year: (y !== '' && y !== null && y !== undefined) ? Number(y) : y,
      current_semester: (s !== '' && s !== null && s !== undefined) ? Number(s) : s,
      'Current Academic Year': (y !== '' && y !== null && y !== undefined) ? Number(y) : y,
      'Current Semester': (s !== '' && s !== null && s !== undefined) ? Number(s) : s
    };
  };

  /**
   * Calculate student profile completion percentage using the registration form's required fields
   * @param {Object} student - Student object with all fields
   * @param {Object} studentData - Parsed student_data object
   * @param {Array} formFields - Fields from the student's registration form
   * @returns {Object} { percentage, filledCount, totalCount }
   */
  const calculateProfileCompletion = useCallback((student, studentData = {}, formFields = []) => {
    let parsedData = studentData;
    if (typeof studentData === 'string') {
      try {
        parsedData = JSON.parse(studentData || '{}');
      } catch (e) {
        parsedData = {};
      }
    }

    if (student.student_data && typeof student.student_data === 'string') {
      try {
        const parsed = JSON.parse(student.student_data || '{}');
        parsedData = { ...parsedData, ...parsed };
      } catch (e) {
        parsedData = { ...parsedData };
      }
    } else if (student.student_data && typeof student.student_data === 'object') {
      parsedData = { ...parsedData, ...student.student_data };
    }

    const isValidValue = (value) => {
      if (value === null || value === undefined || value === false) return false;
      if (Array.isArray(value)) return value.length > 0;
      if (typeof value === 'object') return Object.keys(value).length > 0;
      const str = String(value).trim().toLowerCase();
      return str !== '' && str !== 'n/a' && str !== '-' && str !== '{}' && str !== 'null' && str !== 'undefined';
    };

    const PROFILE_FIELD_KEY_ALIASES = {
      admission_number: ['admission_no', 'Admission Number', 'Admission No', 'enquiryNumber'],
      student_name: ['Student Name', 'studentname', 'name', 'fullName'],
      father_name: ['Father Name', 'fathername', 'fatherName'],
      mother_name: ['Mother Name', 'mothername', 'motherName'],
      gender: ['M/F', 'Gender', 'sex'],
      college: ['College Name', 'college_name', 'school_or_college_name'],
      course: ['Program', 'Program Name', 'Course', 'Course Name', 'course_name', 'program_name'],
      branch: ['Branch Name', 'branch_name', 'Branch'],
      batch: ['Batch'],
      current_year: ['Current Academic Year', 'Year', 'academic_year', 'Current Year'],
      current_semester: ['Semester', 'Semister', 'Current Semester'],
      stud_type: ['StudType', 'Student Type', 'student_type', 'quota', 'Quota'],
      student_status: ['Student Status', 'studentstatus'],
      student_mobile: ['Student Mobile number', 'Mobile Number', 'Student Mobile', 'student_mobile_number', 'mobile_number', 'phone'],
      parent_mobile1: ['Parent Mobile 1', 'parent_mobile_1', 'Parent Mobile Number 1', 'father_mobile', 'father_phone', 'fatherPhone'],
      parent_mobile2: ['Parent Mobile 2', 'parent_mobile_2', 'Parent Mobile Number 2', 'mother_mobile', 'mother_phone', 'motherPhone'],
      dob: ['DOB (Date of Birth - DD-MM-YYYY)', 'DOB (Date-Month-Year) Ex: 09-Sep-2003)', 'date_of_birth', 'DOB', 'Date of Birth', 'dateOfBirth'],
      caste: ['Category', 'category', 'category_name', 'category_id', 'caste_id', 'Caste'],
      adhar_no: ['aadhar_no', 'aadhaar_no', 'aadhar_number', 'aadhaar_number', 'aadhaarNumber', 'ADHAR No', 'Aadhar Number', 'Aadhaar Number', 'adhar', 'aadhar', 'aadhaar'],
      city_village: ['city_village_name', 'City/Village', 'City/Village Name', 'city', 'village', 'City', 'Village'],
      mandal_name: ['mandal', 'Mandal Name', 'Mandal'],
      district: ['district_name', 'District', 'District Name'],
      student_address: ['address', 'permanent_address', 'Student Address', 'Permanent Address', 'Student Address (D.No, Str name, Village, Mandal, Dist)'],
      student_photo: ['photo', 'studentphoto', 'Student Photo', 'Photo'],
      certificates_status: ['certificate_status', 'certification_status', 'certificates_verified', 'certificatesstatus', 'Certificates Status', 'Certificate Status'],
      pin_no: ['pin_number', 'roll_number', 'PIN Number', 'Pin Number', 'temporary_roll_no', 'temp_roll_no'],
      apaar_id: ['apaar id', 'APAAR ID', 'apaarId'],
      previous_college: ['previous_college_name', 'Previous College', 'Previous College Name', 'interCollege'],
      admission_date: ['admissionDate', 'Admission Date', 'admission_date'],
      scholar_status: ['scholarstatus', 'Scholar Status', 'isScholarApplicable'],
      remarks: ['Remarks', 'notes']
    };

    const getFieldKeys = (field) => {
      if (!field) return [];
      const keys = [field.key, field.label].filter(Boolean);
      const norm = new Set(keys.map(k => String(k).trim().toLowerCase()));
      for (const [k, aliases] of Object.entries(PROFILE_FIELD_KEY_ALIASES)) {
        if ([k, ...aliases].some(a => norm.has(a.toLowerCase()))) {
          keys.push(k, ...aliases);
        }
      }
      return [...new Set(keys)];
    };

    const requiredFields = formFields.filter(field =>
      field?.key && field.required === true && field.isEnabled !== false
    );

    let filledCount = 0;
    const missingFields = [];
    const totalCount = requiredFields.length;

    requiredFields.forEach(field => {
      const fieldKeys = getFieldKeys(field);
      const value = fieldKeys
        .flatMap(key => [student[key], parsedData[key]])
        .find(isValidValue);
      if (isValidValue(value)) {
        filledCount++;
      } else {
        missingFields.push(field.label || field.key);
      }
    });

    const percentage = totalCount > 0 ? Math.round((filledCount / totalCount) * 100) : 0;

    return {
      percentage,
      filledCount,
      totalCount,
      missingFields
    };
  }, []);

  const selectedCount = selectedAdmissionNumbers.size;
  const isAllSelected = students.length > 0 && selectedCount === students.length;

  const toggleSelectAllStudents = (checked) => {
    if (checked) {
      setSelectedAdmissionNumbers(new Set(students.map((student) => student.admission_number)));
    } else {
      setSelectedAdmissionNumbers(new Set());
    }
  };

  const toggleSelectStudent = (admissionNumber) => {
    setSelectedAdmissionNumbers((prev) => {
      const updated = new Set(prev);
      if (updated.has(admissionNumber)) {
        updated.delete(admissionNumber);
      } else {
        updated.add(admissionNumber);
      }
      return updated;
    });
  };

  useEffect(() => {
    const newStudent = location.state?.newStudent;
    if (newStudent) {
      // Invalidate cache to refetch with new student
      invalidateStudents();
      setCurrentPage(1);
      // Fetch completion percentage for the new student
      if (newStudent.admission_number) {
        getStudentCompletionPercentage(newStudent.admission_number).then(percentage => {
          setCompletionPercentages(prev => ({
            ...prev,
            [newStudent.admission_number]: percentage
          }));
        }).catch(() => {});
      }
      // Safely clear the state with proper URL to avoid re-adding on re-renders
      try {
        window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      } catch (_) {}
    }
  }, [location.state, invalidateStudents]);

  // Prevent background scrolling when modal is open
  useEffect(() => {
    if (showModal) {
      // Save current scroll position
      const scrollY = window.scrollY;
      // Disable body scrolling
      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = '100%';

      return () => {
        // Re-enable body scrolling when modal closes
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.width = '';
        // Restore scroll position
        window.scrollTo(0, scrollY);
      };
    }
  }, [showModal]);

  useEffect(() => {
    const admissionNumber = selectedStudent?.admission_number || selectedStudent?.admission_no;
    if (!showModal || !admissionNumber) {
      setProfileCompletionFields(null);
      return undefined;
    }

    let active = true;
    setProfileCompletionFields(null);
    api.get(`/submissions/student/${encodeURIComponent(admissionNumber)}/completion-status`)
      .then(response => {
        if (active) {
          const statusData = response.data?.data;
          const fields = statusData?.fieldStatus;
          setProfileCompletionFields(Array.isArray(fields) ? fields : []);
          if (statusData && typeof statusData.completionPercentage === 'number') {
            setProfileCompletion({
              percentage: statusData.completionPercentage,
              filledCount: statusData.completedFields || 0,
              totalCount: statusData.totalFields || 0,
              missingFields: (statusData.missingFields || []).map(f => f.label || f.key || f)
            });
          }
        }
      })
      .catch(error => {
        console.error('Failed to load required registration fields for profile completion:', error);
        if (active) {
          setProfileCompletionFields([]);
          toast.error('Failed to load profile completion requirements');
        }
      });

    return () => { active = false; };
  }, [showModal, selectedStudent?.admission_number]);

  // Recalculate profile completion when editData changes (in edit mode)
  useEffect(() => {
    if (showModal && selectedStudent && editData && Array.isArray(profileCompletionFields)) {
      const parsedStudentData = typeof editData === 'string'
        ? JSON.parse(editData || '{}')
        : editData;
      const completion = calculateProfileCompletion(selectedStudent, parsedStudentData, profileCompletionFields);
      setProfileCompletion(completion);
    }
  }, [editData, showModal, selectedStudent, profileCompletionFields, calculateProfileCompletion]);

  // Sync dialog category from category_id, nested caste_id, or students.caste text
  useEffect(() => {
    if (!showModal) {
      setDialogCasteCategoryId('');
      return;
    }
    const byCategoryId = getByCategoryId(selectedStudent?.category_id);
    if (byCategoryId) {
      setDialogCasteCategoryId(String(byCategoryId.id));
      return;
    }
    const byId = getByCasteId(selectedStudent?.caste_id);
    if (byId?.category) {
      setDialogCasteCategoryId(String(byId.category.id));
      return;
    }
    const byName = casteCategories.find(
      (cat) =>
        String(cat.name || '').trim().toLowerCase() ===
        String(selectedStudent?.caste || '').trim().toLowerCase()
    );
    setDialogCasteCategoryId(byName ? String(byName.id) : '');
  }, [showModal, selectedStudent?.admission_number, selectedStudent?.category_id, selectedStudent?.caste_id, selectedStudent?.caste, getByCategoryId, getByCasteId, casteCategories]);

  // Fetch secure QR token for selected student
  const [activeQrToken, setActiveQrToken] = useState(null);
  useEffect(() => {
    if (selectedStudent && selectedStudent.admission_number) {
      if (selectedStudent.qr_token) {
        setActiveQrToken(selectedStudent.qr_token);
      } else {
        setActiveQrToken(null);
        api.get(`/qr/token/${encodeURIComponent(selectedStudent.admission_number)}`)
          .then(res => {
            if (res.data?.success && res.data?.data?.token) {
              setActiveQrToken(res.data.data.token);
              // Optimistically update the student object to avoid refetching
              selectedStudent.qr_token = res.data.data.token;
            }
          })
          .catch(e => console.error('Failed to fetch QR token for UI', e));
      }
    } else {
      setActiveQrToken(null);
    }
  }, [selectedStudent]);

  // Fetch attendance summary for Quick Status card of selected student
  const [quickStatusAttendance, setQuickStatusAttendance] = useState(null);
  const [quickStatusAttendanceLoading, setQuickStatusAttendanceLoading] = useState(false);

  useEffect(() => {
    if (showModal && selectedStudent && selectedStudent.id) {
      setQuickStatusAttendanceLoading(true);
      api.get(`/attendance/student/${selectedStudent.id}/history`)
        .then(res => {
          if (res.data?.success && res.data?.data) {
            setQuickStatusAttendance(res.data.data);
          } else {
            setQuickStatusAttendance(null);
          }
        })
        .catch(err => {
          console.error('Failed to fetch attendance summary for quick status:', err);
          setQuickStatusAttendance(null);
        })
        .finally(() => {
          setQuickStatusAttendanceLoading(false);
        });
    } else {
      setQuickStatusAttendance(null);
      setQuickStatusAttendanceLoading(false);
    }
  }, [showModal, selectedStudent?.id]);

  // Check expired permits on component mount and when students data changes
  useEffect(() => {
    const checkExpiredPermits = async () => {
      try {
        const response = await api.post('/students/check-expired-permits');
        if (response.data?.success && response.data?.updated > 0) {
          // Silently refresh students if any were updated
          invalidateStudents();
        }
      } catch (error) {
        // Silently fail - don't show error to user on background check
        console.error('Failed to check expired permits:', error);
      }
    };

    // Check on mount and when students data is available
    // Only perform this check if user has permission to edit students
    if (students && students.length > 0 && canEditStudentsReal) {
      checkExpiredPermits();
    }
  }, [students, invalidateStudents]);

  // Calculate stats when students or filters change - update immediately
  const studentsLengthRef = useRef(0);
  const studentsIdsRef = useRef('');
  const filtersRefForStats = useRef(JSON.stringify(filters));

  useEffect(() => {
    const currentIds = students.map(s => s.admission_number).sort().join(',');
    const currentLength = students.length;
    const currentFiltersStr = JSON.stringify(filters);

    // Recalculate if students changed OR filters changed
    const studentsChanged = currentLength !== studentsLengthRef.current || currentIds !== studentsIdsRef.current;
    const filtersChanged = currentFiltersStr !== filtersRefForStats.current;

    if (studentsChanged || filtersChanged) {
      studentsLengthRef.current = currentLength;
      studentsIdsRef.current = currentIds;
      filtersRefForStats.current = currentFiltersStr;

      // Call calculateOverallStats directly without including it in dependencies
      (async () => {
        if (students.length === 0) {
          setStats({ total: 0, completed: 0, averageCompletion: 0 });
          return;
        }

        // Filter to only count Regular students
        const regularStudents = students.filter(student => {
          const status = student.student_status || student.student_data?.student_status || student.student_data?.['Student Status'];
          return status === 'Regular';
        });

        const totalStudents = regularStudents.length;
        let completedStudents = 0;
        let totalCompletion = 0;

        // Fetch completion percentages for all regular students in parallel
        const promises = regularStudents
          .filter(student => student.admission_number)
          .map(async (student) => {
            const percentage = await getStudentCompletionPercentage(student.admission_number);
            return { percentage, admissionNumber: student.admission_number };
          });

        const results = await Promise.all(promises);

        results.forEach(result => {
          totalCompletion += result.percentage;
          if (result.percentage >= 80) {
            completedStudents++;
          }
        });

        const averageCompletion = totalStudents > 0 ? Math.round(totalCompletion / totalStudents) : 0;

        setStats({
          total: totalStudents,
          completed: completedStudents,
          averageCompletion
        });
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, filters]);

  // Fetch colleges on component mount
  const fetchColleges = async () => {
    try {
      setCollegesLoading(true);
      const response = await api.get('/colleges');
      if (response.data?.success) {
        setColleges(response.data.data || []);
      } else {
        throw new Error('Failed to fetch colleges');
      }
    } catch (error) {
      console.error('Failed to fetch colleges:', error);
      toast.error(error.response?.data?.message || 'Failed to load colleges');
    } finally {
      setCollegesLoading(false);
    }
  };

  // Fetch courses with level information
  useEffect(() => {
    const fetchCoursesWithLevels = async () => {
      try {
        const response = await api.get('/courses?includeInactive=false');
        if (response.data?.success) {
          setCoursesWithLevels(response.data.data || []);
        }
      } catch (error) {
        console.error('Failed to fetch courses with levels:', error);
      }
    };
    fetchCoursesWithLevels();
  }, []);

  // Load all filters in sequence: colleges → quick filters → dropdown filters
  // This ensures filters are ready before students query runs
  const loadAllFilters = async () => {
    try {
      setFiltersLoading(true);

      // Step 1: Load colleges first (independent)
      await fetchColleges();

      try {
        const academicResponse = await api.get('/academic-years/active');
        if (academicResponse.data?.success) {
          const labels = (academicResponse.data.data || [])
            .map((year) => year.yearLabel || year.year_label)
            .filter(Boolean);
          setAcademicYearOptions(labels);
        }
      } catch (error) {
        console.warn('Failed to load academic years for batch options:', error);
      }

      // Step 2: Load quick filter options (with current filters for cascading)
      await fetchQuickFilterOptions(filters);

      // Step 3: Load dropdown filter options (with current filters for cascading)
      await fetchDropdownFilterOptions(filters);

    } catch (error) {
      console.error('Failed to load filters:', error);
      toast.error('Failed to load some filter options');
    } finally {
      setFiltersLoading(false);
    }
  };

  // Fetch filter fields when component mounts - load in sequence
  useEffect(() => {
    loadAllFilters();
  }, []); // Only run on mount

  // Refetch filter options when filters change (for cascading filters)
  // Use individual filter values to prevent unnecessary refetches
  // Only reload filter options, NOT the entire page
  const prevFiltersRef = useRef({ college: '', course: '', branch: '', batch: '', year: '', semester: '' });
  const isInitialMountRef = useRef(true);

  useEffect(() => {
    // Skip on initial mount (already handled by loadAllFilters)
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    const currentFilters = {
      college: filters.college || '',
      course: filters.course || '',
      branch: filters.branch || '',
      batch: filters.batch || '',
      year: filters.year || '',
      semester: filters.semester || ''
    };

    // Only refetch if filter values actually changed
    const filtersChanged =
      currentFilters.college !== prevFiltersRef.current.college ||
      currentFilters.course !== prevFiltersRef.current.course ||
      currentFilters.branch !== prevFiltersRef.current.branch ||
      currentFilters.batch !== prevFiltersRef.current.batch ||
      currentFilters.year !== prevFiltersRef.current.year ||
      currentFilters.semester !== prevFiltersRef.current.semester;

    if (filtersChanged) {
      prevFiltersRef.current = currentFilters;
      // Update filter options based on new filters (cascading)
      // Don't exclude any field here - this is for background refresh when filters change via other means
      fetchQuickFilterOptions(currentFilters).catch(err => {
        console.warn('Failed to refresh quick filter options:', err);
      });
      fetchDropdownFilterOptions(currentFilters).catch(err => {
        console.warn('Failed to refresh dropdown filter options:', err);
      });
      // Invalidate students query to refetch with new filters immediately
      invalidateStudents();
    }
  }, [filters.college, filters.course, filters.branch, filters.batch, filters.year, filters.semester]);

  // Remove auto-search - only search on button click
  // useEffect removed - search will only trigger on button click

  // Only clear available fields when filters/search actually change (not on every render)
  const prevFiltersSearchRef = useRef({ filters: {}, searchTerm: '' });

  useEffect(() => {
    const filtersString = JSON.stringify(filters);
    const searchChanged = searchTerm !== prevFiltersSearchRef.current.searchTerm;
    const filtersChanged = filtersString !== JSON.stringify(prevFiltersSearchRef.current.filters);

    if (searchChanged || filtersChanged) {
      prevFiltersSearchRef.current = { filters, searchTerm };
      setAvailableFields([]);
    }
  }, [searchTerm, filters]);

  const fetchQuickFilterOptions = async (currentFilters = {}, excludeField = null) => {
    try {
      // Build query params for cascading filters
      // When excludeField is set, exclude that field to show all options for that dropdown
      // Otherwise, include all parent filters for proper cascading
      const params = new URLSearchParams();

      // Always include college if selected (unless college is being changed)
      if (currentFilters.college && excludeField !== 'college') {
        params.append('college', currentFilters.college);
      }

      // Include level if selected (unless level is being changed)
      // Level affects batches and courses, so include it when fetching those options
      if (currentFilters.level && excludeField !== 'level') {
        params.append('level', currentFilters.level);
      }

      // Include course only if:
      // 1. Course is selected AND
      // 2. Course is not being changed
      if (currentFilters.course && excludeField !== 'course') {
        params.append('course', currentFilters.course);
      }

      if (currentFilters.branch && excludeField !== 'branch') {
        params.append('branch', currentFilters.branch);
      }

      // Include batch only if:
      // 1. Batch is selected AND
      // 2. Batch/year/semester are not being changed
      if (currentFilters.batch && excludeField !== 'batch' && excludeField !== 'year' && excludeField !== 'semester') {
        params.append('batch', currentFilters.batch);
      }

      if (currentFilters.year && excludeField !== 'year' && excludeField !== 'semester') {
        params.append('year', currentFilters.year);
      }

      if (currentFilters.semester && excludeField !== 'semester') {
        params.append('semester', currentFilters.semester);
      }

      const queryString = params.toString();
      const url = `/students/quick-filters${queryString ? `?${queryString}` : ''}`;
      const response = await api.get(url);
      if (response.data?.success) {
        const data = response.data.data || {};
        setQuickFilterOptions((prev) => ({
          batches: currentFilters.batch ? prev.batches : [...new Set(data.batches || [])],
          colleges: currentFilters.college ? prev.colleges : [...new Set(data.colleges || [])],
          courses: currentFilters.course ? prev.courses : [...new Set(data.courses || [])],
          branches: currentFilters.branch ? prev.branches : (data.branches || []),
          years: currentFilters.year ? prev.years : [...new Set(data.years || [])],
          semesters: currentFilters.semester ? prev.semesters : [...new Set(data.semesters || [])],
          sections: data.sections || []
        }));
      }
      return true;
    } catch (error) {
      console.warn('Failed to fetch quick filter options:', error);
      // Don't show toast on background refresh, only on initial load
      if (filtersLoading) {
        toast.error('Failed to load filter options');
      }
      throw error;
    }
  };

  const fetchDropdownFilterOptions = async (currentFilters = {}, excludeField = null) => {
    try {
      // Build query params for cascading filters
      // Exclude the field being changed so dropdown shows all available options
      const params = new URLSearchParams();
      if (currentFilters.college && excludeField !== 'college') params.append('college', currentFilters.college);
      if (currentFilters.course && excludeField !== 'course') params.append('course', currentFilters.course);
      if (currentFilters.branch && excludeField !== 'branch') params.append('branch', currentFilters.branch);
      if (currentFilters.batch && excludeField !== 'batch') params.append('batch', currentFilters.batch);
      if (currentFilters.year && excludeField !== 'year') params.append('year', currentFilters.year);
      if (currentFilters.semester && excludeField !== 'semester') params.append('semester', currentFilters.semester);

      const queryString = params.toString();
      const url = `/students/filter-options${queryString ? `?${queryString}` : ''}`;
      const response = await api.get(url);
      if (response.data?.success) {
        const data = response.data.data || {};
        const mergeOptions = (base = [], fallback = []) => {
          const merged = new Set([...(fallback || []), ...(base || [])]);
          return Array.from(merged);
        };

        setDropdownFilterOptions({
          stud_type: data.stud_type || [],
          student_status: data.student_status || [],
          scholar_status: SCHOLAR_STATUS_OPTIONS,
          category_id: data.category_id || [],
          gender: data.gender || [],
          certificates_status: data.certificates_status || [],
          remarks: data.remarks || [],
          district: data.district || [],
          mandal_name: data.mandal_name || []
        });
      }
      return true;
    } catch (error) {
      console.warn('Failed to fetch dropdown filter options:', error);
      // Don't show toast on background refresh, only on initial load
      if (filtersLoading) {
        toast.error('Failed to load dropdown filter options');
      }
      throw error;
    }
  };

  // Fetch completion percentages when students are loaded (in parallel)
  // Use stable comparison to prevent infinite loops
  const completionPercentagesStudentsRef = useRef('');

  useEffect(() => {
    const studentIds = students.map(s => s.admission_number).sort().join(',');

    // Only fetch if student IDs actually changed
    if (studentIds === completionPercentagesStudentsRef.current) {
      return;
    }

    completionPercentagesStudentsRef.current = studentIds;

    const fetchCompletionPercentages = async () => {
      if (students.length === 0) return;

      const percentages = {};
      const promises = students
        .filter(student => student.admission_number) // Only process students with admission numbers
        .map(async (student) => {
          try {
            const response = await api.get(`/submissions/student/${student.admission_number}/completion-status`);
            return { admissionNumber: student.admission_number, percentage: response.data.data.completionPercentage };
          } catch (error) {
            // Silently return 0 if completion status can't be fetched
            return { admissionNumber: student.admission_number, percentage: 0 };
          }
        });

      const results = await Promise.all(promises);
      results.forEach(result => {
        percentages[result.admissionNumber] = result.percentage;
      });
      setCompletionPercentages(percentages);
    };

    fetchCompletionPercentages();
  }, [students]);

  // Update selected admission numbers when students change - use stable comparison
  const selectedStudentsRef = useRef('');

  useEffect(() => {
    const studentIds = students.map(s => s.admission_number).sort().join(',');

    // Only update if student IDs actually changed
    if (studentIds === selectedStudentsRef.current) {
      return;
    }

    selectedStudentsRef.current = studentIds;

    setSelectedAdmissionNumbers((prev) => {
      const updated = new Set();
      students.forEach((student) => {
        if (prev.has(student.admission_number)) {
          updated.add(student.admission_number);
        }
      });
      return updated;
    });
  }, [students]);

  // Extract available fields from students - use stable comparison to prevent infinite loops
  const availableFieldsStudentsRef = useRef('');

  useEffect(() => {
    if (students.length === 0) {
      return;
    }

    const studentIds = students.map(s => s.admission_number).sort().join(',');

    // Only extract fields if student IDs actually changed
    if (studentIds === availableFieldsStudentsRef.current) {
      return;
    }

    availableFieldsStudentsRef.current = studentIds;

    // Extract available fields and their unique values from current students data
    const fieldsMap = {};

    // Keywords to exclude (text fields that shouldn't be filters)
    const excludeKeywords = ['name', 'phone', 'mobile', 'contact', 'address', 'email', 'number', 'guardian', 'parent', 'information'];

    students.forEach(student => {
      if (!student.student_data || typeof student.student_data !== 'object') {
        return; // Skip students without valid student_data
      }
      Object.entries(student.student_data).forEach(([key, value]) => {
        const keyLower = key.toLowerCase();
        const shouldExclude = excludeKeywords.some(keyword => keyLower.includes(keyword));

        if (!shouldExclude && !fieldsMap[key]) {
          fieldsMap[key] = new Set();
        }
        if (!shouldExclude && value && typeof value === 'string') {
          fieldsMap[key].add(value);
        }
      });
    });

    const fieldsArray = Object.entries(fieldsMap).map(([key, values]) => ({
      name: key,
      values: Array.from(values).sort()
    }));

    setAvailableFields(prevFields => {
      const combinedMap = new Map();

      prevFields.forEach(field => {
        combinedMap.set(field.name, new Set(field.values));
      });

      fieldsArray.forEach(field => {
        if (!combinedMap.has(field.name)) {
          combinedMap.set(field.name, new Set(field.values));
        } else {
          const existingValues = combinedMap.get(field.name);
          field.values.forEach(value => existingValues.add(value));
        }
      });

      return Array.from(combinedMap.entries())
        .map(([name, values]) => ({
          name,
          values: Array.from(values).sort()
        }))
        .filter(field => field.values.length >= 2 && field.values.length <= 10);
    });
  }, [students]);

  // Error handling for React Query
  useEffect(() => {
    if (isError && error) {
      toast.error(error.response?.data?.message || 'Failed to fetch students');
    }
  }, [isError, error]);

  const fetchForms = async () => {
    if (loadingForms) {
      return;
    }
    setLoadingForms(true);
    try {
      const formPromise = api.get('/forms');
      const certPromise = api.get('/settings/certificates');
      const coursesPromise = api.get('/courses/options');
      const [formResponse, certResponse, coursesResponse] = await Promise.all([
        formPromise,
        certPromise,
        coursesPromise
      ]);

      if (formResponse.data?.success) {
        setForms(formResponse.data.data || []);
      }

      if (coursesResponse.data?.success) {
        setCoursesWithLevels(coursesResponse.data.data || []);
      }

      if (certResponse.data?.success && certResponse.data.data) {
        // Normalize cert options from old string format to new {value, type} format
        const rawConfig = certResponse.data.data;
        const normalized = {};
        for (const [courseType, certs] of Object.entries(rawConfig)) {
          normalized[courseType] = certs.map(cert => ({
            ...cert,
            options: (cert.options || []).map(opt =>
              typeof opt === 'string' ? { value: opt, type: 'permanent' } : opt
            )
          }));
        }
        setCertificateConfig(normalized);
      }
    } catch (error) {
      console.error('Failed to load form/certificate settings', error);
    } finally {
      setLoadingForms(false);
    }
  };

  const fetchFrozenBatches = async () => {
    try {
      setFrozenBatchesLoading(true);
      const response = await api.get('/settings/frozen-batches');
      if (response.data?.success) {
        setFrozenBatches(response.data.data || {});
      }
    } catch (error) {
      console.error('Failed to load frozen batches:', error);
    } finally {
      setFrozenBatchesLoading(false);
    }
  };

  // Fetch frozen batches on mount
  useEffect(() => {
    fetchFrozenBatches();
  }, []);

  // Apply server-side filtering
  const applyFilters = () => {
    setCurrentPage(1);
  };

  // Legacy function for backward compatibility - now uses server-side filtering
  const handleLocalSearch = () => {
    setDebouncedSearch(searchTerm); // Force immediate search update
    setCurrentPage(1);
  };

  const handleFilterChange = (field, value) => {
    setFilters(prev => {
      const newFilters = {
        ...prev,
        [field]: value || '' // Clear filter if empty value
      };
      // Remove empty filters
      if (!newFilters[field] || newFilters[field] === '') {
        delete newFilters[field];
      }

      // Clear dependent filters when parent filter changes
      if (field === 'college') {
        // If college changes (or is cleared), clear level, course and branch to avoid invalid selections
        delete newFilters.level;
        delete newFilters.course;
        delete newFilters.branch;
        delete newFilters.section;
      } else if (field === 'level') {
        // If level changes (or is cleared), clear batch, course and branch to avoid invalid selections
        delete newFilters.batch;
        delete newFilters.course;
        delete newFilters.branch;
        delete newFilters.section;
      } else if (field === 'course') {
        // If course changes (or is cleared), clear branch to avoid invalid selections
        delete newFilters.branch;
        delete newFilters.section;
      } else if (field === 'branch') {
        delete newFilters.section;
      } else if (field === 'batch' || field === 'year' || field === 'semester') {
        delete newFilters.section;
      }

      // Auto-expand filters when a filter is applied
      if (value && !filtersExpanded) {
        setFiltersExpanded(true);
      }

      // Update ref immediately
      filtersRef.current = newFilters;

      // Always update filter options with cascading when a filter changes
      // This ensures child filters show only relevant options based on parent selections
      fetchQuickFilterOptions(newFilters).catch(err => {
        console.warn('Failed to update filter options:', err);
      });
      fetchDropdownFilterOptions(newFilters).catch(err => {
        console.warn('Failed to update dropdown filter options:', err);
      });

      // Automatically apply filter when changed - React Query will refetch automatically
      setCurrentPage(1);
      return newFilters;
    });
  };

  const clearFilters = () => {
    setFilters({});
    setSearchTerm('');
    setAvailableFields([]);
    setFilterSameMobilesOnly(false);
    setCurrentPage(1);
    skipFilterFetchRef.current = true;
  };

  const handlePageChange = (newPage) => {
    if (newPage === currentPage || newPage < 1 || newPage > totalPages) {
      return;
    }

    setCurrentPage(newPage);
  };

  const handlePageSizeChange = (event) => {
    const newSize = parseInt(event.target.value, 10);

    if (filtersLoading || isLoading || isFetching) {
      return;
    }

    if (Number.isNaN(newSize) || newSize <= 0 || newSize === pageSize) {
      return;
    }

    setPageSize(newSize);
    setCurrentPage(1);
  };

  const refreshStudents = () => {
    invalidateStudents();
  };

  // Inline editing handlers
  const handleCellClick = (student, field, currentValue, fieldType = 'text') => {
    const studentId = student.id || student.admission_number || student.admissionNumber;
    const admissionNumber =
      student.admission_number ||
      student.admissionNumber ||
      student.admissionNo ||
      student.admission_number;

    setEditingCell({
      studentId,
      admissionNumber,
      field,
      fieldType,
      originalValue: currentValue || ''
    });
    setCellEditValue(currentValue || '');
  };

  const handleCellBlur = async (student, overrideValue = null) => {
    if (!editingCell) return;

    const { field } = editingCell;
    const admissionNumber =
      editingCell.admissionNumber ||
      student.admission_number ||
      student.admissionNumber ||
      student.admissionNo ||
      student.id;

    const newValueRaw = overrideValue !== null ? overrideValue : cellEditValue;
    const newValue = (newValueRaw ?? '').toString().trim();
    const originalValue =
      editingCell.originalValue !== undefined
        ? (editingCell.originalValue ?? '').toString().trim()
        : (student[field] || '').toString().trim();

    // If value hasn't changed, just clear editing
    if (newValue === originalValue) {
      setEditingCell(null);
      setCellEditValue('');
      return;
    }

    // Scholarship status is managed only via the Scholarship tab
    if (field === 'scholar_status') {
      setEditingCell(null);
      setCellEditValue('');
      toast.error('Update scholarship status from the Scholarship tab');
      return;
    }

    // Special handling for student_status -> 'Rejoined' (requires batch selection)
    if (field === 'student_status' && newValue === 'Rejoined') {
      // Open rejoin modal
      setRejoinStudent(student);
      setShowRejoinModal(true);
      setEditingCell(null);
      setCellEditValue('');
      return;
    }

    // Special handling for fee_status -> 'permitted' (requires permit details)
    if (field === 'fee_status' && newValue === 'permitted') {
      // Store which student is being permitted so we can save after modal confirmation
      setPendingFeeStatusChange(newValue);
      setPendingPermitAdmissionNumber(admissionNumber);
      setShowPermitModal(true);
      setEditingCell(null);
      setCellEditValue('');
      return;
    }

    if (['student_mobile', 'parent_mobile1', 'parent_mobile2'].includes(field)) {
      const candidateStudentMobile = field === 'student_mobile' ? newValue : (student.student_mobile || '');
      const candidateP1 = field === 'parent_mobile1' ? newValue : (student.parent_mobile1 || '');
      const candidateP2 = field === 'parent_mobile2' ? newValue : (student.parent_mobile2 || '');
      const dupCheck = checkSameStudentAndParentMobile(candidateStudentMobile, candidateP1, candidateP2);
      if (dupCheck.hasDuplicate) {
        toast.error(`Student mobile number and ${dupCheck.matchedLabel} cannot be the same.`);
        setEditingCell(null);
        setCellEditValue('');
        return;
      }
    }

    // Save the change immediately
    try {
      if (field === 'fee_status') {
        await api.put(`/students/${admissionNumber}/fee-status`, {
          fee_status: newValue
        });
      } else if (field === 'registration_status') {
        await api.put(`/students/${admissionNumber}/registration-status`, {
          registration_status: newValue
        });
      } else {
        // Update via general update endpoint
        const updateData = { [field]: newValue };
        await updateStudentMutation.mutateAsync({
          admissionNumber: admissionNumber,
          data: { studentData: updateData }
        });
      }

      toast.success(`${field} updated successfully`);
      invalidateStudents();
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to update ${field}`);
    }

    setEditingCell(null);
    setCellEditValue('');
  };

  const handleCellKeyDown = (e, student) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCellBlur(student);
    } else if (e.key === 'Escape') {
      setEditingCell(null);
      setCellEditValue('');
    }
  };

  // Render editable cell
  const renderEditableCell = (student, field, fieldType = 'text', options = []) => {
    const studentKey = student.id || student.admission_number || student.admissionNumber;

    // Check if user is cashier and restrict editing to only fee_status
    const isEditsAllowedForField = isCashier ? field === 'fee_status' : true;

    // Allow editing if:
    // 1. General edit permission is true AND field-level edit permission is true AND field allows edits
    // 2. OR User is cashier AND field is fee_status (override general permission if needed)
    // 3. AND student's batch is NOT frozen
    const studentBatch = student.batch || student.student_data?.batch;
    const isBatchFrozen = (frozenBatches[studentBatch]?.includes("ALL") || frozenBatches[studentBatch]?.includes(field));
    const hasPermissionToEdit = ((canEditStudents && canEditField(field)) || (isCashier && field === 'fee_status')) && !isBatchFrozen;

    const isEditing = hasPermissionToEdit && isEditsAllowedForField && editingCell?.studentId === studentKey && editingCell?.field === field;
    // Unlinked caste: never fall back to legacy students.caste text for display/options
    const currentValue =
      field === 'caste' && !resolveStudentCaste(student).linked
        ? ''
        : (student[field] || '');

    if (isEditing) {
      if (fieldType === 'select') {
        // While editing, cellEditValue is source of truth (allow empty — don't fall back to old DB value)
        const displayValue = cellEditValue ?? '';
        const allOptions = [...new Set([...options, displayValue, currentValue].filter(Boolean))];

        return (
          <select
            value={displayValue}
            onChange={(e) => {
              const newValue = e.target.value;
              if (newValue === 'permitted' && field === 'fee_status') {
                // Inline edit flow for permitting fees – open modal and remember student
                const admissionNumber =
                  student.admission_number || student.admissionNumber || student.admissionNo;
                setPendingFeeStatusChange(newValue);
                setPendingPermitAdmissionNumber(admissionNumber || null);
                setShowPermitModal(true);
                setEditingCell(null);
                setCellEditValue('');
              } else {
                setCellEditValue(newValue);
                handleCellBlur({ ...student, [field]: newValue }, newValue);
              }
            }}
            onBlur={() => handleCellBlur(student)}
            onKeyDown={(e) => handleCellKeyDown(e, student)}
            autoFocus
            className="w-full px-1 py-0.5 text-xs border border-primary rounded focus:outline-none focus:ring-1 focus:ring-primary bg-surface"
          >
            <option value="">Select...</option>
            {allOptions.map((opt) => (
              <option key={opt} value={opt.id || opt}>{opt.name || opt}</option>
            ))}
          </select>
        );
      } else {
        return (
          <input
            type={fieldType}
            value={cellEditValue}
            onChange={(e) => setCellEditValue(e.target.value)}
            onBlur={() => handleCellBlur(student)}
            onKeyDown={(e) => handleCellKeyDown(e, student)}
            autoFocus
            className="w-full px-1 py-0.5 text-xs border border-primary rounded focus:outline-none focus:ring-1 focus:ring-primary"
          />
        );
      }
    }

    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          handleCellClick(student, field, currentValue, fieldType);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          handleCellClick(student, field, currentValue, fieldType);
        }}
        className="cursor-pointer hover:bg-[var(--primary-light)] px-1 py-0.5 rounded transition-colors"
        title="Click or double-click to edit"
      >
        {currentValue || '-'}
      </div>
    );
  };

  const handleResetPassword = async () => {
    if (!selectedStudent) return;

    if (!window.confirm('Reset this student\'s password? A new login password will be generated, saved, and sent to the student\'s registered mobile via SMS.')) {
      return;
    }

    setResettingPassword(true);
    try {
      const response = await api.post(`/students/${selectedStudent.admission_number}/reset-password`);
      if (response.data.success) {
        setStudentPassword(response.data.data);
        setViewingPassword(true);
        toast.success('Password reset successfully! SMS sent to student.');
      } else {
        toast.error(response.data.message || 'Failed to reset password');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to reset password');
    } finally {
      setResettingPassword(false);
    }
  };

  const handleViewDetails = (student, initialTab = 'details') => {
    setEditMode(false);
    setEditingRollNumber(false);
    setTempRollNumber(student.pin_no || '');
    setViewingPassword(false);
    setStudentPassword(null);
    let targetTab = initialTab;
    if (targetTab === 'scholarship' && !canViewScholarship) targetTab = 'details';
    if (targetTab === 'merit_status' && !canViewMeritStatus) targetTab = 'details';
    if (targetTab === 'sms_tracking' && !canViewSms) targetTab = 'details';
    setActiveStudentTab(targetTab);

    const sAdm = student?.admission_number || student?.admission_no;
    const sPin = student?.pin_no;
    const cachedFacility = (sAdm && facilityCacheRef.current[sAdm]) || (sPin && facilityCacheRef.current[sPin]);
    if (cachedFacility) {
      setLiveFacilityStatus({ ...cachedFacility, loading: false });
    } else {
      setLiveFacilityStatus({ transport: null, hostel: null, loading: true });
      fetchFacilityStatusForStudent(sAdm, sPin);
    }

    // Prepare all possible fields including hidden ones
    const allFields = {
      // From student_data (form submission) - use original field names
      ...student.student_data,
      // Map ALL individual database columns to ensure they're available
      // These override student_data if they exist in individual columns
      ...(student.student_name && { student_name: student.student_name, 'Student Name': student.student_name }),
      ...(student.father_name && { father_name: student.father_name, 'Father Name': student.father_name }),
      ...(student.gender && { gender: student.gender, 'M/F': student.gender }),
      ...(student.dob && { dob: student.dob, 'DOB (Date of Birth - DD-MM-YYYY)': student.dob }),
      ...(student.student_mobile && { student_mobile: student.student_mobile, 'Student Mobile Number': student.student_mobile }),
      ...(student.parent_mobile1 && { parent_mobile1: student.parent_mobile1, 'Parent Mobile Number 1': student.parent_mobile1 }),
      ...(student.parent_mobile2 && { parent_mobile2: student.parent_mobile2, 'Parent Mobile Number 2': student.parent_mobile2 }),
      ...(student.adhar_no && {
        adhar_no: student.adhar_no,
        aadhar_no: student.adhar_no,
        aadhaar_no: student.adhar_no,
        aadhar_number: student.adhar_no,
        aadhaar_number: student.adhar_no,
        'ADHAR No': student.adhar_no,
        'Aadhar Number': student.adhar_no,
        'Aadhaar Number': student.adhar_no
      }),
      ...(student.caste && { caste: student.caste, 'Caste': student.caste }),
      ...(student.batch && { batch: student.batch, 'Batch': student.batch }),
      ...(student.college && { college: student.college, 'College': student.college }),
      // CRITICAL: Ensure course and branch are overridden across all possible JSON keys
      ...(student.course && {
        course: student.course,
        'Course': student.course,
        'Course Name': student.course,
        'Program': student.course,
        'Program Name': student.course
      }),
      ...(student.branch && {
        branch: student.branch,
        'Branch': student.branch,
        'Branch Name': student.branch
      }),
      section: student.section || '',
      Section: student.section || '',
      stud_type: student.stud_type || '',
      StudType: student.stud_type || '',
      'Student Type': student.stud_type || '',
      quota: student.stud_type || '',
      Quota: student.stud_type || '',
      ...(student.student_status && { student_status: student.student_status, 'Student Status': student.student_status }),
      ...(student.student_address && {
        student_address: student.student_address,
        address: student.student_address,
        'Student Address': student.student_address,
        'Permanent Address': student.student_address
      }),
      ...(student.city_village && {
        city_village: student.city_village,
        city_village_name: student.city_village,
        'City/Village': student.city_village,
        'City/Village Name': student.city_village
      }),
      ...(student.mandal_name && {
        mandal_name: student.mandal_name,
        mandal: student.mandal_name,
        'Mandal Name': student.mandal_name,
        'Mandal': student.mandal_name
      }),
      ...(student.district && {
        district: student.district,
        district_name: student.district,
        'District': student.district,
        'District Name': student.district
      }),
      ...(student.pin_no && { pin_no: student.pin_no }),
      ...(student.previous_college && { previous_college: student.previous_college }),
      // Always include certificates_status even if null, so it can be edited
      certificates_status: student.certificates_status || null,
      merit_status: student.merit_status || '',
      ...(student.student_photo && { student_photo: student.student_photo }),
      ...(student.remarks && { remarks: student.remarks, 'Remarks': student.remarks }),
      ...(student.admission_date && { admission_date: student.admission_date, 'Admission Date': student.admission_date }),
      // APAAR ID - can be in student_data or direct column
      ...(student.apaar_id && { apaar_id: student.apaar_id }),
      ...(student.student_data?.apaar_id && !student.apaar_id && { apaar_id: student.student_data.apaar_id })
    };

    const cleanedAllFields = stripReadonlyStudentPayloadFields(allFields);

    console.log('Student data:', student);
    console.log('All fields being set:', allFields);

    const stageSyncedFieldsRaw = syncStageFields(
      cleanedAllFields,
      student.current_year,
      student.current_semester
    );
    // Keep students.caste (category value) in the form; nested caste is optional
    const stageSyncedFields = { ...stageSyncedFieldsRaw };

    const stageSyncedStudent = {
      ...student,
      current_year: stageSyncedFields.current_year || student.current_year,
      current_semester: stageSyncedFields.current_semester || student.current_semester,
      student_data: stageSyncedFields
    };

    // Calculate profile completion BEFORE opening modal (instant calculation)
    const parsedStudentData = typeof stageSyncedFields === 'string'
      ? JSON.parse(stageSyncedFields || '{}')
      : stageSyncedFields;

    const completion = calculateProfileCompletion(stageSyncedStudent, parsedStudentData, profileCompletionFields || []);
    setProfileCompletion(completion);
    console.log('Profile completion calculated:', completion);

    // Fetch relevant courses/branches for THIS student's college to populate modal dropdowns
    if (student.college) {
      fetchQuickFilterOptions({ college: student.college }).catch(err => {
        console.warn('Failed to load filter options for student modal:', err);
      });
    }

    setSelectedStudent(stageSyncedStudent);
    const openDisplay = resolveStudentCaste(student);
    const resolvedStudentName = student.student_name || student.student_data?.student_name || student.student_data?.['Student Name'] || '';
    setEditData({
      ...stageSyncedFields,
      student_name: resolvedStudentName,
      'Student Name': resolvedStudentName,
      caste_id: student.caste_id ?? null,
      category_id: student.category_id ?? null,
      nested_caste: openDisplay.linked ? (openDisplay.casteName || '') : '',
      // Preserve IDs so edits correctly update the ID columns on the backend
      college_id: student.college_id != null ? String(student.college_id) : null,
      course_id: student.course_id != null ? String(student.course_id) : null,
      branch_id: student.branch_id != null ? String(student.branch_id) : null,
    });
    setEditBaseline(cloneStudentFormSnapshot({
      ...stageSyncedFields,
      student_name: resolvedStudentName,
      'Student Name': resolvedStudentName,
      caste_id: student.caste_id ?? null,
      category_id: student.category_id ?? null,
      nested_caste: openDisplay.linked ? (openDisplay.casteName || '') : '',
      college_id: student.college_id != null ? String(student.college_id) : null,
      course_id: student.course_id != null ? String(student.course_id) : null,
      branch_id: student.branch_id != null ? String(student.branch_id) : null,
    }));
    setEditRegistrationStatus(student.registration_status || 'pending');
    setEditFeeStatus(student.fee_status || 'pending');
    setPermitEndingDate(formatDateToLocalISO(student.permit_ending_date) || '');
    setPermitRemarks(student.permit_remarks || '');
    setShowModal(true);
    if (sAdm) {
      api.get(`/students/${sAdm}`).then((res) => {
        const fresh = res.data?.data;
        if (!fresh) return;
        setSelectedStudent((prev) => (prev && (prev.admission_number === fresh.admission_number || prev.id === fresh.id) ? { ...prev, ...fresh } : prev));
        setEditRegistrationStatus(fresh.registration_status || 'pending');
        setEditFeeStatus(fresh.fee_status || 'pending');
        setPermitEndingDate(formatDateToLocalISO(fresh.permit_ending_date) || '');
        setPermitRemarks(fresh.permit_remarks || '');
      }).catch(() => {
        // Non-fatal: keep list row data if single-student refresh fails
      });
    }
    const dupCheck = hasDuplicateStudentParentMobile(stageSyncedStudent);
    if (dupCheck.hasDuplicate) {
      toast(`⚠️ Student mobile and ${dupCheck.matchedLabel} are identical. Please update them.`, {
        id: 'duplicate-mobile-warning',
        duration: 5000,
        style: {
          border: '1px solid var(--warning)',
          padding: '10px 14px',
          color: 'var(--warning)',
          background: 'var(--warning-light)',
          fontSize: '12px',
          fontWeight: 600
        }
      });
    }
  };

  const handleViewHistory = (student) => {
    setSelectedStudent(student);
    setShowRemarksHistoryModal(true);
  };

  const handleEdit = () => {
    // No need to check permission here since button is only shown if user has edit permission
    const linked = resolveStudentCaste(selectedStudent);
    const byCategoryId = getByCategoryId(selectedStudent?.category_id);
    const categoryFromStudent = casteCategories.find(
      (cat) =>
        String(cat.name || '').trim().toLowerCase() ===
        String(selectedStudent?.caste || linked.categoryName || '').trim().toLowerCase()
    );
    const byId = getByCasteId(selectedStudent?.caste_id);
    setDialogCasteCategoryId(
      byCategoryId
        ? String(byCategoryId.id)
        : byId?.category
          ? String(byId.category.id)
          : (categoryFromStudent ? String(categoryFromStudent.id) : '')
    );
    // students.caste is the CATEGORY value (BC-A, OC…) — keep it; nested caste is optional via caste_id
    setEditData((prev) => ({
      ...prev,
      student_name: prev.student_name || selectedStudent?.student_name || selectedStudent?.student_data?.student_name || selectedStudent?.student_data?.['Student Name'] || '',
      'Student Name': prev['Student Name'] || prev.student_name || selectedStudent?.student_name || selectedStudent?.student_data?.student_name || selectedStudent?.student_data?.['Student Name'] || '',
      caste: selectedStudent?.caste || linked.categoryName || '',
      Caste: selectedStudent?.caste || linked.categoryName || '',
      category_id: selectedStudent?.category_id ?? byCategoryId?.id ?? null,
      nested_caste: linked.linked ? (linked.casteName || '') : '',
      merit_status: selectedStudent?.merit_status || '',
      stud_type: prev.stud_type || selectedStudent?.stud_type || '',
      StudType: prev.stud_type || selectedStudent?.stud_type || '',
      quota: prev.stud_type || selectedStudent?.stud_type || '',
      Quota: prev.stud_type || selectedStudent?.stud_type || ''
    }));
    setEditMode(true);
  };

  const handleSaveEdit = async () => {
    if (savingEdit) return; // Prevent double submission

    // Validate mandatory fields
    const mandatoryFields = [
      { key: 'student_name', label: 'Student Name', altKey: 'Student Name' },
      { key: 'student_mobile', label: 'Mobile Number', altKey: 'Student Mobile Number' },
      { key: 'college', label: 'College', altKey: 'College' },
      { key: 'batch', label: 'Batch', altKey: 'Batch' },
      { key: 'course', label: 'Program (Course)', altKey: 'Program' },
      { key: 'branch', label: 'Branch', altKey: 'Branch' },
      { key: 'parent_mobile1', label: 'Parent Mobile Number 1', altKey: 'Parent Mobile Number 1' }
    ];

    for (const field of mandatoryFields) {
      const value = editData[field.key] ?? editData[field.altKey] ?? '';
      if (typeof value === 'string' && value.trim() === '') {
        toast.error(`${field.label} is required`);
        return;
      }
      if (value === null || value === undefined) {
        toast.error(`${field.label} is required`);
        return;
      }
    }

    // Validate that student mobile and parent mobile numbers are not the same
    const sameMobileCheck = checkSameStudentAndParentMobile(
      editData.student_mobile ?? editData['Student Mobile Number'] ?? editData['Student Mobile number'] ?? selectedStudent?.student_mobile,
      editData.parent_mobile1 ?? editData['Parent Mobile Number 1'] ?? editData['Parent Mobile 1'] ?? selectedStudent?.parent_mobile1,
      editData.parent_mobile2 ?? editData['Parent Mobile Number 2'] ?? editData['Parent Mobile 2'] ?? selectedStudent?.parent_mobile2
    );
    if (sameMobileCheck.hasDuplicate) {
      toast.error(`Student mobile number and ${sameMobileCheck.matchedLabel} cannot be the same. Please provide distinct numbers.`);
      return;
    }

    // Check if student status is being changed to "Rejoined"
    if (editData.student_status === 'Rejoined' && selectedStudent.student_status !== 'Rejoined') {
      // Open rejoin modal instead of saving directly
      setRejoinStudent(selectedStudent);
      setShowRejoinModal(true);
      return;
    }

    setSavingEdit(true);
    try {
      console.log('Saving edit data:', editData);
      console.log('Selected student:', selectedStudent);

      const synchronizedData = syncStageFields(
        editData,
        editData.current_year ?? editData['Current Academic Year'],
        editData.current_semester ?? editData['Current Semester']
      );

      // Ensure statuses are included within studentData (backend maps these via FIELD_MAPPING)
      if (editRegistrationStatus) {
        synchronizedData.registration_status = editRegistrationStatus;
      }
      if (editFeeStatus) {
        synchronizedData.fee_status = editFeeStatus;
      }

      // Category stays in students.caste; category_id + optional nested caste → caste_id
      const nestedName = String(synchronizedData.nested_caste || '').trim();
      delete synchronizedData.nested_caste;
      if (dialogCasteCategoryId) {
        const parent = casteCategories.find(
          (c) => String(c.id) === String(dialogCasteCategoryId)
        );
        if (parent?.name) {
          synchronizedData.caste = parent.name;
          synchronizedData.Caste = parent.name;
          synchronizedData.category_id = parent.id;
        }
      } else {
        synchronizedData.category_id = null;
      }
      if (nestedName) {
        const parent =
          (dialogCasteCategoryId
            ? casteCategories.find((c) => String(c.id) === String(dialogCasteCategoryId))
            : null) || getCategoryForCaste(nestedName);
        const nestedRow = (parent?.castes || []).find(
          (c) => String(c.name).trim() === nestedName
        );
        synchronizedData.caste_id = nestedRow?.id ?? null;
      } else {
        synchronizedData.caste_id = null;
      }

      // Only hit the fee-status endpoint when fee status is newly set to permitted,
      // or when permit fields themselves change. Skip for other edits (e.g. mobile)
      // while the student is already permitted — otherwise empty permit fields block save.
      const originalFeeStatus = String(selectedStudent?.fee_status || '').toLowerCase();
      const isEditingPermitted = editFeeStatus === 'permitted';
      const feeStatusChangedToPermitted =
        isEditingPermitted && originalFeeStatus !== 'permitted';
      const originalPermitDate = formatDateToLocalISO(selectedStudent?.permit_ending_date) || '';
      const currentPermitDate = formatDateToLocalISO(permitEndingDate) || String(permitEndingDate || '');
      const permitDataChanged =
        isEditingPermitted &&
        originalFeeStatus === 'permitted' &&
        (
          currentPermitDate !== originalPermitDate ||
          String(permitRemarks || '').trim() !== String(selectedStudent?.permit_remarks || '').trim()
        );
      const shouldUpdateFeeStatus = feeStatusChangedToPermitted || permitDataChanged;

      if (shouldUpdateFeeStatus) {
        if (!permitEndingDate) {
          toast.error('Permit ending date is required when fee status is "permitted"');
          return;
        }
        if (!permitRemarks || !permitRemarks.trim()) {
          toast.error('Permit remarks is required when fee status is "permitted"');
          return;
        }
        try {
          await api.put(`/students/${selectedStudent.admission_number}/fee-status`, {
            fee_status: editFeeStatus,
            permit_ending_date: permitEndingDate,
            permit_remarks: permitRemarks
          });
          toast.success('Fee status updated successfully');
        } catch (error) {
          toast.error(error.response?.data?.message || 'Failed to update fee status');
          throw error;
        }
      }

      const partialStudentData = buildPartialStudentUpdatePayload(
        editBaseline || {},
        synchronizedData,
        {
          registrationStatus: editRegistrationStatus,
          feeStatus: editFeeStatus,
          originalStudent: selectedStudent
        }
      );

      const meritStatusChanged = canEditMeritStatus &&
        editData.merit_status !== undefined &&
        editData.merit_status !== (selectedStudent?.merit_status || '');

      if (Object.keys(partialStudentData).length === 0 && !shouldUpdateFeeStatus && !meritStatusChanged) {
        toast.success('No changes to save');
        setSavingEdit(false);
        return;
      }

      if (Object.keys(partialStudentData).length > 0) {
        await updateStudentMutation.mutateAsync({
          admissionNumber: selectedStudent.admission_number,
          data: {
            studentData: partialStudentData
          }
        });
      }

      if (meritStatusChanged) {
        try {
          const curYear = Math.max(1, Number(synchronizedData.current_year || selectedStudent.current_year) || 1);
          await api.put(`/student-merit-status/${encodeURIComponent(selectedStudent.admission_number)}`, {
            years: [{ student_year: curYear, merit_status: editData.merit_status }]
          });
          setSelectedStudent((prev) => (prev ? { ...prev, merit_status: editData.merit_status } : prev));
        } catch (meritErr) {
          console.warn('Failed to update merit status:', meritErr);
        }
      }

      setEditBaseline(cloneStudentFormSnapshot(synchronizedData));

      // Invalidate students query to ensure fresh data
      invalidateStudents();
      await fetchScholarshipForStudent(selectedStudent.admission_number);

      setEditMode(false);
      setEditData(synchronizedData);
      const linkedCasteName = synchronizedData.caste || synchronizedData.Caste || '';
      setSelectedStudent((prev) =>
        prev
          ? {
            ...prev,
            ...synchronizedData,
            current_year:
              synchronizedData.current_year ?? prev.current_year,
            current_semester:
              synchronizedData.current_semester ?? prev.current_semester,
            student_data: synchronizedData,
            caste: linkedCasteName || prev.caste,
            // ids resolved on client/server; keep latest from save payload
            caste_id: synchronizedData.caste_id ?? prev.caste_id ?? null,
            category_id: synchronizedData.category_id ?? prev.category_id ?? null
          }
          : prev
      );

      // Recalculate profile completion after save (instant, no API call needed)
      const updatedStudent = {
        ...selectedStudent,
        current_year: synchronizedData.current_year || selectedStudent.current_year,
        current_semester: synchronizedData.current_semester || selectedStudent.current_semester,
        student_data: synchronizedData
      };
      const parsedStudentData = typeof synchronizedData === 'string'
        ? JSON.parse(synchronizedData || '{}')
        : synchronizedData;
      const updatedCompletion = calculateProfileCompletion(updatedStudent, parsedStudentData, profileCompletionFields || []);
      setProfileCompletion(updatedCompletion);
      console.log('Profile completion updated after save:', updatedCompletion);

    } catch (error) {
      console.error('Save failed:', error);
      // Error toast is handled by the mutation
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveRollNumber = async () => {
    if (!canUpdatePin) {
      toast.error('You do not have permission to update PIN numbers.');
      return;
    }
    if (savingPinNumber) return; // Prevent double submission

    console.log('[PIN UPDATE] Starting update for:', selectedStudent?.admission_number, 'New PIN:', tempRollNumber);

    setSavingPinNumber(true);
    try {
      const url = `/students/${selectedStudent.admission_number}/pin-number`;
      console.log('[PIN UPDATE] Making API call to:', url);

      // Make the API call - axios throws on non-2xx responses
      const response = await api.put(url, {
        pinNumber: tempRollNumber,
      });

      console.log('[PIN UPDATE] API Response:', response.data);

      // If we reach here, the request was successful (no exception thrown)
      setEditingRollNumber(false);

      // Update selectedStudent state
      setSelectedStudent(prev => ({ ...prev, pin_no: tempRollNumber }));

      // Update editData state as well
      setEditData(prev => ({ ...prev, pin_no: tempRollNumber }));

      // Invalidate the React Query cache to refresh the student list
      invalidateStudents();

      toast.success('PIN number updated successfully');
    } catch (error) {
      console.error('[PIN UPDATE] Error:', error);
      console.error('[PIN UPDATE] Error response:', error.response?.data);
      toast.error(error.response?.data?.message || 'Failed to update PIN number');
    } finally {
      setSavingPinNumber(false);
    }
  };

  const handleDelete = async (admissionNumber) => {
    if (!canDeleteStudents) {
      toast.error('You do not have permission to delete students.');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this student?')) {
      return;
    }
    try {
      await deleteStudentMutation.mutateAsync(admissionNumber);

      // Remove from completion percentages
      setCompletionPercentages(prev => {
        const updated = { ...prev };
        delete updated[admissionNumber];
        return updated;
      });

      setSelectedAdmissionNumbers((prev) => {
        const updated = new Set(prev);
        updated.delete(admissionNumber);
        return updated;
      });

      // Cache invalidation is handled by the mutation

    } catch (error) {
      // Error toast is handled by the mutation
    }
  };

  const handleBulkDelete = async () => {
    if (!canDeleteStudents) {
      toast.error('You do not have permission to delete students.');
      return;
    }
    if (selectedCount === 0 || bulkDeleteMutation.isPending) {
      return;
    }

    if (!window.confirm(`Delete ${selectedCount} selected student${selectedCount === 1 ? '' : 's'}? This action cannot be undone.`)) {
      return;
    }

    const admissionNumbers = Array.from(selectedAdmissionNumbers);

    try {
      await bulkDeleteMutation.mutateAsync(admissionNumbers);

      // Remove from completion percentages
      setCompletionPercentages((prev) => {
        const updated = { ...prev };
        admissionNumbers.forEach((number) => {
          delete updated[number];
        });
        return updated;
      });
      setSelectedAdmissionNumbers(new Set());

      // Cache invalidation is handled by the mutation
    } catch (error) {
      // Error toast is handled by the mutation
    }
  };

  const handleBulkResendPasswords = async () => {
    if (!canUpdatePin) {
      toast.error('You do not have permission to update credentials.');
      return;
    }
    if (selectedCount === 0) return;

    if (!window.confirm(`Send password reset SMS to ${selectedCount} selected student${selectedCount === 1 ? '' : 's'}?`)) {
      return;
    }

    setBulkPasswordState(prev => ({ ...prev, isOpen: true, processing: true, results: null }));

    try {
      const admissionNumbers = Array.from(selectedAdmissionNumbers);
      const response = await api.post('/students/bulk-resend-passwords', {
        students: admissionNumbers
      });

      if (response.data.success) {
        setBulkPasswordState(prev => ({
          ...prev,
          processing: false,
          results: response.data.data,
          summary: response.data.summary
        }));
        toast.success('Bulk password operation completed');
      } else {
        toast.error(response.data.message || 'Failed to process request');
        setBulkPasswordState(prev => ({ ...prev, isOpen: false, processing: false }));
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Server error');
      setBulkPasswordState(prev => ({ ...prev, isOpen: false, processing: false }));
    }
  };

  const downloadBulkPasswordReport = () => {
    const { results } = bulkPasswordState;
    if (!results || results.length === 0) return;

    const headers = ['Admission Number', 'Status', 'Error', 'Mobile (Username)'];
    const csvContent = [
      headers.join(','),
      ...results.map(r => [
        r.admission_number,
        r.status,
        r.error ? `"${r.error.replace(/"/g, '""')}"` : '',
        r.mobile || ''
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `password_resend_report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    if (totalStudents === 0 && students.length === 0) {
      toast.error('No data to export');
      return;
    }
    setShowExportModal(true);
  };

  const updateEditField = (key, value) => {
    setEditData(prev => {
      const newData = { ...prev, [key]: value };

      if (key === 'student_name' || key === 'Student Name') {
        newData.student_name = value;
        newData['Student Name'] = value;
      }
      if (key === 'stud_type' || key === 'quota') {
        newData.stud_type = value;
        newData.StudType = value;
        newData['Student Type'] = value;
        newData.quota = value;
        newData.Quota = value;
      }
      if (key === 'section') {
        newData.Section = value;
      }
      if (key === 'batch') {
        newData.Batch = value;
      }

      // If college changes, resolve college_id from colleges list and clear course/branch
      if (key === 'college') {
        const collegeObj = colleges.find(c => c.name === value);
        if (collegeObj) {
          // Send college_id as a numeric string — backend maps it to college_id column
          newData.college_id = String(collegeObj.id);
        } else {
          newData.college_id = null;
        }
        // Clear dependent fields when college changes
        newData.course = '';
        newData.Course = '';
        newData['Course Name'] = '';
        newData.Program = '';
        newData['Program Name'] = '';
        newData.course_id = null;
        newData.branch = '';
        newData.Branch = '';
        newData['Branch Name'] = '';
        newData.branch_id = null;
        fetchQuickFilterOptions({ college: value }).catch(console.warn);
      }

      // If course/program changes, resolve course_id from coursesWithLevels and clear branch
      if (key === 'course' || key === 'Program') {
        newData.course = value;
        newData.Course = value;
        newData['Course Name'] = value;
        newData.Program = value;
        newData['Program Name'] = value;

        const courseObj = coursesWithLevels.find(c => c.name === value);
        if (courseObj) {
          // Send course_id as a numeric string — backend maps it to course_id column
          newData.course_id = String(courseObj.id);
        } else {
          newData.course_id = null;
        }

        // Clear branch when program changes
        newData.branch = '';
        newData.Branch = '';
        newData['Branch Name'] = '';
        newData.branch_id = null;
        fetchQuickFilterOptions({ college: newData.college, course: value }).catch(console.warn);
      }

      if (key === 'branch' || key === 'Branch') {
        newData.branch = value;
        newData.Branch = value;
        newData['Branch Name'] = value;

        // Resolve branch_id from coursesWithLevels
        const courseName = newData.course || prev.course;
        const courseObj = (coursesWithLevels || []).find(c => c && c.name === courseName);
        const branchObj = (courseObj?.branches || []).find(b => b.name === value);
        if (branchObj) {
          // Send branch_id as a numeric string — backend maps it to branch_id column
          newData.branch_id = String(branchObj.id);
        } else {
          newData.branch_id = null;
        }
      }

      return newData;
    });
  };

  // Helper functions imported from certificateConfig

  // Helper function to check if certificate is present
  const isCertificatePresent = (certKey) => {
    // Check in editData first, then selectedStudent.student_data
    const studentData = editData || selectedStudent?.student_data || {};
    let parsedData = studentData;
    if (typeof studentData === 'string') {
      try {
        parsedData = JSON.parse(studentData || '{}');
      } catch (_) {
        parsedData = {};
      }
    }
    const value = parsedData?.[certKey];
    if (value === true || value === 'Yes' || value === 'yes') return true;
    // Also consider any non-empty string as present if it's from a dropdown
    if (typeof value === 'string' && value.trim() !== '' && value.toLowerCase() !== 'no' && value.toLowerCase() !== 'pending') return true;
    // If no individual cert value stored but overall status is Verified/Temporary, treat all as present
    const overallStatus = editData?.certificates_status || selectedStudent?.certificates_status || '';
    if (!value && (overallStatus === 'Verified' || overallStatus === 'Temporary')) return true;
    return false;
  };

  // Helper function to get certificate status display
  // overallStatus is passed from the render context (editData.certificates_status)
  const getCertificateStatusDisplay = (certKey, overallStatus) => {
    const studentData = editData || selectedStudent?.student_data || {};
    let parsedData = studentData;
    if (typeof studentData === 'string') {
      try {
        parsedData = JSON.parse(studentData || '{}');
      } catch (_) {
        parsedData = {};
      }
    }
    const value = parsedData?.[certKey];

    if (!value || value === false || value === 'No' || value === 'no') {
      // If no individual cert value is stored but the overall status is Verified/Temporary,
      // show "Yes" so verified students don't incorrectly appear as missing certificates
      const resolvedOverall = overallStatus || editData?.certificates_status || selectedStudent?.certificates_status || '';
      if (resolvedOverall === 'Verified' || resolvedOverall === 'Temporary') return 'Yes';
      return 'No';
    }
    if (value === true || value === 'Yes' || value === 'yes') return 'Yes';
    return value; // Return the specific dropdown value like "Original"
  };

  // Update certificate status and auto-evaluate overall certificate status
  const updateCertificateStatus = (certKey, value) => {
    setEditData((prev) => {
      const newEditData = { ...prev, [certKey]: value };

      // Auto-update certificates_status based on all configured certificates
      const courseLevel = getCourseType(
        newEditData.course_level || selectedStudent?.course_level || selectedStudent?.student_data?.course_level || newEditData.course || selectedStudent?.course
      ) || 'UG';
      const typeKey = (courseLevel || 'UG').toLowerCase();
      const certItems = (certificateConfig && certificateConfig[typeKey]) || sharedCertificateConfig[typeKey] || [];
      const certList = certItems.map(c => ({
        key: c.id || c.key,
        id: c.id || c.key,
        name: c.name || c.label,
        label: c.name || c.label,
        required: c.required !== false,
        options: c.options || []
      }));

      const newCertStatus = computeOverallCertificateStatus(newEditData, certList);
      newEditData.certificates_status = newCertStatus;
      if (newCertStatus === 'Temporary') {
        newEditData.registration_status = 'Temporary';
      }

      return newEditData;
    });
  };

// Overall statistics state defined above

  const calculateOverallStats = useCallback(async () => {
    if (students.length === 0) {
      setStats({ total: 0, completed: 0, averageCompletion: 0 });
      return;
    }

    // Filter to only count Regular students
    const regularStudents = students.filter(student => {
      const status = student.student_status || student.student_data?.student_status || student.student_data?.['Student Status'];
      return status === 'Regular';
    });

    const totalStudents = regularStudents.length;
    let completedStudents = 0;
    let totalCompletion = 0;

    // Fetch completion percentages for all regular students in parallel
    const promises = regularStudents
      .filter(student => student.admission_number) // Only process students with admission numbers
      .map(async (student) => {
        const percentage = await getStudentCompletionPercentage(student.admission_number);
        return { percentage, admissionNumber: student.admission_number };
      });

    const results = await Promise.all(promises);

    results.forEach(result => {
      totalCompletion += result.percentage;
      if (result.percentage >= 80) {
        completedStudents++;
      }
    });

    const averageCompletion = totalStudents > 0 ? Math.round(totalCompletion / totalStudents) : 0;

    setStats({
      total: totalStudents,
      completed: completedStudents,
      averageCompletion
    });
  }, [students]);

  // Never show full-page loader - always show page structure
  // Only the table area will show loading state

  // Helper to format academic class as "4-1 A" (Year-Semester Section)
  const getAcademicClassDisplay = (student) => {
    const y = canViewField('current_year') ? (student.current_year || 1) : null;
    const s = canViewField('current_semester') ? (student.current_semester || 1) : null;
    const sec = (showSectionColumn && student.section && student.section !== '-') ? String(student.section).trim() : '';

    if (y && s) {
      return `${y}-${s}${sec ? ` ${sec}` : ''}`;
    }
    if (y) {
      return `Y${y}${sec ? ` ${sec}` : ''}`;
    }
    if (s) {
      return `S${s}${sec ? ` ${sec}` : ''}`;
    }
    if (sec) {
      return `Sec ${sec}`;
    }
    return '-';
  };

  // If user somehow reaches this page without view permission, show a clean access message
  if (!canViewStudents) {
    return (
      <div className="p-6 lg:p-8">
        <div className="max-w-3xl mx-auto bg-surface rounded-xl shadow-sm border border-border p-6 text-center">
          <h2 className="text-lg font-semibold text-main mb-2">No Access to Student Database</h2>
          <p className="text-sm text-sub">
            You have view or edit access disabled for the Student Management module. Please contact an administrator if you need access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden space-y-2 sm:space-y-3 lg:space-y-2">
      <div className="flex flex-col gap-2">
        {/* Search Bar with Action Buttons Inline */}
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 items-stretch sm:items-center">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-text" size={18} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleLocalSearch()}
              className="w-full pl-10 pr-4 py-2 border border-border-strong rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none text-sm touch-manipulation min-h-[38px] shadow-2xs"
              placeholder="Search by name, admission no, PIN, or roll number..."
            />
          </div>
          <button
            onClick={handleLocalSearch}
            className="bg-primary text-white px-4 py-2 rounded-xl hover:bg-primary-hover active:bg-primary transition-colors touch-manipulation min-h-[38px] text-sm font-semibold whitespace-nowrap shadow-2xs"
          >
            Search
          </button>
          {/* Action Buttons Inline - respect RBAC permissions */}
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {canAddStudent && (
              <Link
                to="/students/add"
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-semibold bg-gradient-to-r from-primary to-primary border border-transparent shadow-xs hover:shadow active:scale-95 transition-all duration-300 touch-manipulation min-h-[38px] whitespace-nowrap flex-shrink-0"
              >
                <Plus size={16} />
                <span>Add Student</span>
              </Link>
            )}

            {canBulkUploadStudents && (
              <button
                onClick={async () => {
                  await fetchForms();
                  setShowBulkStudentUpload(true);
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-semibold bg-gradient-to-r from-primary to-primary border border-transparent shadow-xs hover:shadow active:scale-95 transition-all duration-300 touch-manipulation min-h-[38px] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap flex-shrink-0"
                disabled={loadingForms}
              >
                <Upload size={16} />
                <span>{loadingForms ? '...' : 'Bulk Upload'}</span>
              </button>
            )}

            {canUpdatePin && (
              <button
                onClick={() => setShowManualRollNumber(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-semibold bg-gradient-to-r from-primary to-primary border border-transparent shadow-xs hover:shadow active:scale-95 transition-all duration-300 touch-manipulation min-h-[38px] whitespace-nowrap flex-shrink-0"
              >
                <UserCog size={16} />
                <span>Update PIN</span>
              </button>
            )}

            {canDeleteStudents && (
              <button
                onClick={handleBulkDelete}
                disabled={selectedCount === 0 || bulkDeleteMutation.isPending}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-semibold bg-gradient-to-r from-danger to-danger border border-transparent shadow-xs hover:shadow active:scale-95 transition-all duration-300 touch-manipulation min-h-[38px] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap flex-shrink-0"
              >
                <Trash2 size={16} />
                <span>{bulkDeleteMutation.isPending ? '...' : `Delete (${selectedCount})`}</span>
              </button>
            )}

            {canUpdatePin && !isCashier && (
              <button
                onClick={handleBulkResendPasswords}
                disabled={selectedCount === 0 || bulkPasswordState.processing}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-semibold bg-gradient-to-r from-primary to-primary border border-transparent shadow-xs hover:shadow active:scale-95 transition-all duration-300 touch-manipulation min-h-[38px] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap flex-shrink-0"
              >
                <Key size={16} />
                <span>{bulkPasswordState.processing ? '...' : `Resend Pass`}</span>
              </button>
            )}

            {canExportStudents && (
              <button
                onClick={handleExportCSV}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-semibold bg-gradient-to-r from-primary to-primary border border-transparent shadow-xs hover:shadow active:scale-95 transition-all duration-300 touch-manipulation min-h-[38px] whitespace-nowrap flex-shrink-0"
              >
                <Download size={16} />
                <span>Export Excel</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Statistics Cards */}
      {students.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="bg-surface rounded-xl shadow-2xs border border-border p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-muted-text mb-0.5 uppercase tracking-wider">Total Students</p>
                <p className="text-lg font-bold text-primary leading-tight">{totalStudents.toLocaleString()}</p>
                <p className="text-xs text-muted-text mt-0.5">
                  {filters.student_status ? (filters.student_status === 'Regular' ? 'Regular' : 'Filtered') : 'All Students'}
                </p>
              </div>
              <div className="bg-[var(--primary-light)] p-2 rounded-xl">
                <Users className="text-primary" size={18} />
              </div>
            </div>
          </div>

          <div className="bg-surface rounded-xl shadow-2xs border border-border p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-muted-text mb-0.5 uppercase tracking-wider">Profiles Done</p>
                <p className="text-lg font-bold text-primary leading-tight">{stats.completed}</p>
                <p className="text-xs text-muted-text mt-0.5">
                  {stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0}% completion
                </p>
              </div>
              <div className="bg-[var(--primary-light)] p-2 rounded-xl">
                <CheckCircle className="text-primary" size={18} />
              </div>
            </div>
          </div>

          <div className="bg-surface rounded-xl shadow-2xs border border-border p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-muted-text mb-0.5 uppercase tracking-wider">Avg Completion</p>
                <p className="text-lg font-bold text-primary leading-tight">{stats.averageCompletion}%</p>
                <div className="w-full bg-background rounded-full h-1.5 mt-1.5">
                  <div
                    className="bg-primary h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${stats.averageCompletion}%` }}
                  ></div>
                </div>
              </div>
              <div className="bg-[var(--primary-light)] p-2 rounded-xl">
                <TrendingUp className="text-primary" size={18} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filter Section - Always Visible and Expandable */}
      <div className="bg-surface rounded-xl shadow-2xs border border-border overflow-hidden">
        <div className="bg-[var(--background)]/80 border-b border-border px-3.5 py-2">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setFiltersExpanded(!filtersExpanded)}
              className="flex items-center gap-2 text-xs font-bold text-sub uppercase tracking-wider hover:text-main transition-colors"
            >
              <Filter size={14} />
              <span>Filters</span>
              {filtersExpanded ? (
                <ChevronUp size={14} className="text-muted-text" />
              ) : (
                <ChevronDown size={14} className="text-muted-text" />
              )}
            </button>
            <div className="flex items-center gap-3">
              {!filtersExpanded && Object.keys(filters).length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-muted-text">Active:</span>
                  {Object.entries(filters).map(([key, value]) => {
                    if (!value) return null;
                    const displayKey = key
                      .replace(/_/g, ' ')
                      .replace(/\b\w/g, l => l.toUpperCase());
                    return (
                      <span
                        key={key}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[var(--primary-light)] text-primary text-[10px] font-bold rounded"
                      >
                        {displayKey}: {value}
                      </span>
                    );
                  })}
                </div>
              )}
              {duplicateMobilesCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterSameMobilesOnly(prev => !prev);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                    filterSameMobilesOnly
                      ? 'bg-warning text-white shadow-xs ring-2 ring-[var(--warning-light)]'
                      : 'bg-[var(--warning-light)] text-warning border border-[var(--warning-light)] hover:bg-[var(--warning-light)]'
                  }`}
                  title={filterSameMobilesOnly ? 'Click to show all students' : 'Click to filter only students with duplicate mobile numbers'}
                >
                  <AlertTriangle size={13} className={filterSameMobilesOnly ? 'text-white' : 'text-warning animate-pulse'} />
                  <span>Same Mobiles ({duplicateMobilesCount.toLocaleString()})</span>
                  {filterSameMobilesOnly && <X size={12} className="ml-0.5" />}
                </button>
              )}
              {(Object.keys(filters).length > 0 || searchTerm || filterSameMobilesOnly) && (
                <button
                  onClick={clearFilters}
                  className="text-xs text-primary hover:text-primary font-medium transition-colors"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>
        </div>
        {filtersExpanded && (
          <div className="px-2.5 py-2 border-t border-border">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">College</label>
                <select
                  value={(() => {
                    if (!filters.college) return '';
                    const match = colleges.find(c => String(c.id) === String(filters.college) || c.name === filters.college);
                    return match ? String(match.id) : String(filters.college);
                  })()}
                  onChange={(e) => handleFilterChange('college', e.target.value)}
                  disabled={collegesLoading}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">All</option>
                  {colleges.filter(c => c.isActive !== false).map((college) => (
                    <option key={college.id} value={college.id}>{college.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Level</label>
                <select
                  value={filters.level || ''}
                  onChange={(e) => handleFilterChange('level', e.target.value)}
                  className="px-2 py-1.5 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  <option value="diploma">Diploma</option>
                  <option value="ug">UG</option>
                  <option value="pg">PG</option>
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Batch</label>
                <select
                  value={filters.batch || ''}
                  onChange={(e) => handleFilterChange('batch', e.target.value)}
                  className="px-2 py-1.5 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(quickFilterOptions.batches || []).map((batch) => (
                    <option key={batch} value={batch.id || batch}>{batch.name || batch}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Program</label>
                <select
                  value={(() => {
                    if (!filters.course) return '';
                    const match = (quickFilterOptions.courses || []).find(c => String(c.id) === String(filters.course) || c.name === filters.course);
                    return match ? String(match.id || match) : String(filters.course);
                  })()}
                  onChange={(e) => handleFilterChange('course', e.target.value)}
                  onFocus={(e) => {
                    // When user focuses on course dropdown, fetch all courses for selected college
                    // Pass excludeField='course' so it excludes course filter but keeps college filter
                    // This ensures all courses are available when changing from one course to another
                    const filtersForFetch = { ...filters };
                    // Temporarily remove course to get all courses for the college
                    if (filtersForFetch.course) {
                      delete filtersForFetch.course;
                    }
                    fetchQuickFilterOptions(filtersForFetch, 'course').catch(err => {
                      console.warn('Failed to refresh course options:', err);
                    });
                  }}
                  className="px-2 py-1.5 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(() => {
                    const seenNames = new Set();
                    return (quickFilterOptions.courses || [])
                      .filter(course => {
                        const name = (course?.name || course || '').trim();
                        if (!name) return false;
                        // Filter by level if level is selected
                        if (filters.level) {
                          const courseInfo = (coursesWithLevels || []).find(c => 
                            c && (String(c.id) === String(course.id || course) || c.name === name)
                          );
                          if (courseInfo?.level !== filters.level) return false;
                        }
                        // When no college is selected, deduplicate identical course names across colleges
                        if (!filters.college) {
                          if (seenNames.has(name.toLowerCase())) return false;
                          seenNames.add(name.toLowerCase());
                        }
                        return true;
                      })
                      .map((course) => {
                        const courseName = course.name || course;
                        const courseValue = !filters.college ? courseName : (course.id || courseName);
                        return (
                          <option key={course.id || courseName} value={courseValue}>{courseName}</option>
                        );
                      });
                  })()}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Branch</label>
                <select
                  value={(() => {
                    if (!filters.branch) return '';
                    const match = (quickFilterOptions.branches || []).find(b => String(b.id) === String(filters.branch) || (b.name || b) === filters.branch);
                    return match ? String(match.id || match) : String(filters.branch);
                  })()}
                  onChange={(e) => handleFilterChange('branch', e.target.value)}
                  onFocus={(e) => {
                    // When user focuses on branch dropdown, fetch all branches for selected course
                    // Pass excludeField='branch' so it excludes branch filter but keeps course/college filters
                    // This ensures all branches are available when changing from one branch to another
                    const filtersForFetch = { ...filters };
                    // Temporarily remove branch to get all branches for the course
                    if (filtersForFetch.branch) {
                      delete filtersForFetch.branch;
                    }
                    fetchQuickFilterOptions(filtersForFetch, 'branch').catch(err => {
                      console.warn('Failed to refresh branch options:', err);
                    });
                  }}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(quickFilterOptions.branches || []).map((branch) => (
                    <option key={branch.id || branch} value={branch.id || branch}>{branch.name || branch}</option>
                  ))}
                </select>
              </div>
              {filters.course && filters.branch && filterBranchHasSections && (
                <div className="flex flex-col">
                  <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Section</label>
                  <select
                    value={filters.section || ''}
                    onChange={(e) => handleFilterChange('section', e.target.value)}
                    className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                  >
                    <option value="">All</option>
                    {(quickFilterOptions.sections || []).map((section) => (
                      <option key={section} value={section.id || section}>{section.name || section}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Quota</label>
                <select
                  value={filters.stud_type || ''}
                  onChange={(e) => handleFilterChange('stud_type', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(dropdownFilterOptions.stud_type || []).map((type) => (
                    <option key={type} value={type.id || type}>{type.name || type}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Status</label>
                <select
                  value={filters.student_status || ''}
                  onChange={(e) => handleFilterChange('student_status', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(dropdownFilterOptions.student_status || []).map((status) => (
                    <option key={status} value={status.id || status}>{status.name || status}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Scholar Status</label>
                <select
                  value={filters.scholar_status || ''}
                  onChange={(e) => handleFilterChange('scholar_status', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {SCHOLARSHIP_STATUS_FILTER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              {showMeritColumn && (
                <div className="flex flex-col">
                  <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Merit Status</label>
                  <select
                    value={filters.merit_status || ''}
                    onChange={(e) => handleFilterChange('merit_status', e.target.value)}
                    className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                  >
                    <option value="">All</option>
                    {MERIT_STATUS_FILTER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Category</label>
                <select
                  value={filters.category_id || ''}
                  onChange={(e) => handleFilterChange('category_id', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(dropdownFilterOptions.category_id || []).map((catId) => {
                    const cat = (casteCategories || []).find(c => c && String(c.id) === String(catId));
                    return (
                      <option key={catId} value={catId}>{cat ? cat.name : catId}</option>
                    );
                  })}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Gender</label>
                <select
                  value={filters.gender || ''}
                  onChange={(e) => handleFilterChange('gender', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(dropdownFilterOptions.gender || []).map((gender) => (
                    <option key={gender} value={gender.id || gender}>{gender.name || gender}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Fee Status</label>
                <select
                  value={filters.fee_status || ''}
                  onChange={(e) => handleFilterChange('fee_status', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  <option value="pending">Pending</option>
                  <option value="paid">Paid</option>
                  <option value="partially_paid">Partially Paid</option>
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Registration Status</label>
                <select
                  value={filters.registration_status || ''}
                  onChange={(e) => handleFilterChange('registration_status', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  <option value="pending">Pending</option>
                  <option value="temporary">Temporary</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Year</label>
                <select
                  value={filters.year || ''}
                  onChange={(e) => handleFilterChange('year', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(quickFilterOptions.years || []).map((year) => (
                    <option key={year} value={year.id || year}>{year.name || year}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Semester</label>
                <select
                  value={filters.semester || ''}
                  onChange={(e) => handleFilterChange('semester', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(quickFilterOptions.semesters || []).map((sem) => (
                    <option key={sem} value={sem.id || sem}>{sem.name || sem}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Remarks</label>
                <select
                  value={filters.remarks || ''}
                  onChange={(e) => handleFilterChange('remarks', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(dropdownFilterOptions.remarks || []).map((remark) => (
                    <option key={remark} value={remark.id || remark}>{remark.name || remark}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">District</label>
                <select
                  value={filters.district || ''}
                  onChange={(e) => handleFilterChange('district', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(dropdownFilterOptions.district || []).map((district) => (
                    <option key={district} value={district.id || district}>{district.name || district}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col">
                <label className="text-[10px] font-semibold text-muted-text mb-0.5 ml-0.5 uppercase tracking-wide">Mandal</label>
                <select
                  value={filters.mandal_name || ''}
                  onChange={(e) => handleFilterChange('mandal_name', e.target.value)}
                  className="px-2 py-1 text-xs border border-border-strong rounded focus:ring-1 focus:ring-primary focus:border-primary outline-none"
                >
                  <option value="">All</option>
                  {(dropdownFilterOptions.mandal_name || []).map((mandal) => (
                    <option key={mandal} value={mandal.id || mandal}>{mandal.name || mandal}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {tableLoading ? (
        <div className="bg-surface rounded-xl shadow-sm border border-border overflow-hidden">
          <SkeletonStudentsTable rows={pageSize || 10} />
        </div>
      ) : students.length === 0 ? (
        <div className="bg-surface rounded-xl shadow-sm border border-border p-12 text-center">
          <div className="max-w-md mx-auto">
            <div className="bg-background w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
              <Search className="text-muted-text" size={32} />
            </div>
            <h3 className="text-xl font-semibold text-main mb-2">No students found</h3>
            <p className="text-sub">
              {Object.keys(filters).length > 0 || searchTerm
                ? 'No students match the current filters. Try adjusting your search criteria.'
                : 'There are no student records in the database yet.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 bg-surface rounded-xl shadow-sm border border-border overflow-hidden relative flex flex-col">
          {/* Table Container */}
          <div className="flex-1 overflow-auto no-scrollbar">
            {/* Sleek non-blocking top progress bar when table is fetching */}
            {tableFetching && (
              <div className="absolute top-0 inset-x-0 h-1 bg-[var(--primary-light)] overflow-hidden z-30 pointer-events-none">
                <div className="h-full bg-gradient-to-r from-primary via-primary to-secondary shimmer-progress-bar w-1/2 rounded-full shadow-sm" />
              </div>
            )}
            {/* Desktop Table View - Responsive Container */}
            <div className="hidden lg:block responsive-table-container">
              <table className="w-full responsive-table" style={{ tableLayout: 'auto' }}>
                <thead className="bg-background border-b border-border">
                  <tr>
                    <th className="py-3 px-3 text-xs font-bold text-sub uppercase tracking-wider text-center w-12 sticky left-0 bg-background z-20 border-r border-border">
                      <input
                        type="checkbox"
                        className="w-4 h-4 text-primary border-border-strong rounded focus:ring-primary cursor-pointer"
                        disabled={students.length === 0 || bulkDeleteMutation.isPending}
                        checked={isAllSelected}
                        onChange={(e) => toggleSelectAllStudents(e.target.checked)}
                      />
                    </th>
                    {canViewField('student_photo') && (
                      <th className="py-3 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[56px] sticky left-12 bg-background z-20 border-r border-border">
                        Photo
                      </th>
                    )}
                    {canViewField('student_name') && (
                      <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left w-52 min-w-[170px] max-w-[210px]">
                        Student Name
                      </th>
                    )}
                    {canViewField('pin_no') && (
                      <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[90px]">
                        <button
                          onClick={() => handleSort('pinNumber')}
                          className="flex items-center gap-1 hover:text-main transition-colors uppercase font-bold"
                        >
                          PIN
                        </button>
                      </th>
                    )}
                    {canViewField('admission_number') && (
                      <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[95px]">
                        Adm No
                      </th>
                    )}
                    {canViewField('batch') && (
                      <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[70px]">
                        Batch
                      </th>
                    )}
                    {canViewField('course') && (
                      <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[85px] max-w-[100px]">
                        Program
                      </th>
                    )}
                    {canViewField('branch') && (
                      <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[85px] max-w-[110px]">
                        Branch
                      </th>
                    )}
                    {(canViewField('current_year') || canViewField('current_semester') || showSectionColumn) && (
                      <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-center min-w-[95px]">
                        Yr / Sem
                      </th>
                    )}
                    {!isCashier && (
                      <>
                        {canViewField('stud_type') && (
                          <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[75px]">
                            Quota
                          </th>
                        )}
                        {canViewField('student_status') && (
                          <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[85px]">
                            Status
                          </th>
                        )}
                        {canViewField('certificates_status') && (
                          <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[80px]">
                            Certs
                          </th>
                        )}
                      </>
                    )}
                    {canViewField('fee_status') && (
                      <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[80px]">
                        Fees
                      </th>
                    )}
                    {!isCashier && (
                      <>
                        {canViewField('scholar_status') && (
                          <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[85px]">
                            Scholar
                          </th>
                        )}
                        {showMeritColumn && (
                          <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[80px]">
                            Merit
                          </th>
                        )}
                        {canViewField('registration_status') && (
                          <th className="py-2.5 px-3 text-xs font-bold text-sub uppercase tracking-wider text-left min-w-[75px]">
                            Reg
                          </th>
                        )}
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {displayedStudents.map((student, index) => {
                    const dupMobileCheck = hasDuplicateStudentParentMobile(student);
                    const isDuplicateMobile = dupMobileCheck.hasDuplicate;

                    return (
                      <tr
                        key={student.admission_number}
                        style={{ animationDelay: `${Math.min(index, 25) * 22}ms` }}
                        className={`border-b transition-colors cursor-pointer row-cascade ${
                          isDuplicateMobile
                            ? 'border-[var(--warning-light)] bg-[var(--warning-light)] hover:bg-[var(--warning-light)] border-l-4 border-l-warning'
                            : 'border-border hover:bg-[var(--primary-light)]'
                        }`}
                        onClick={(e) => {
                          // Don't trigger view modal if interacting with inputs/selects/inline editors
                          if (
                            e.target.type === 'checkbox' ||
                            e.target.closest('input[type="checkbox"]') ||
                            e.target.closest('select') ||
                            e.target.closest('input') ||
                            e.target.closest('textarea')
                          ) {
                            return;
                          }
                          if (!isCashier) {
                            handleViewDetails(student);
                          } else if (canAddRemarks || canManageRemarks) {
                            // Cashiers with remarks permission can open the modal on the History tab
                            setSelectedStudent(student);
                            setActiveStudentTab('history');
                            setHistorySubTab('remarks');
                            setShowModal(true);
                          }
                        }}
                      >
                        <td
                          className={`py-3 px-3 text-center sticky left-0 z-10 border-r ${
                            isDuplicateMobile ? 'bg-[var(--warning-light)] border-[var(--warning-light)]' : 'bg-surface border-border'
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            className="w-4 h-4 text-primary border-border-strong rounded focus:ring-primary cursor-pointer"
                            disabled={bulkDeleteMutation.isPending}
                            checked={selectedAdmissionNumbers.has(student.admission_number)}
                            onChange={() => toggleSelectStudent(student.admission_number)}
                          />
                        </td>
                        {canViewField('student_photo') && (
                          <td
                            className={`py-2 px-3 sticky left-12 z-10 border-r ${
                              isDuplicateMobile ? 'bg-[var(--warning-light)] border-[var(--warning-light)]' : 'bg-surface border-border'
                            }`}
                          >
                            <div className="flex items-center justify-center mx-auto">
                              <StudentAvatar
                                admissionNumber={student.admission_number}
                                studentName={student.student_name}
                                className="w-8 h-8 rounded-full shadow-xs"
                              />
                            </div>
                          </td>
                        )}
                        {canViewField('student_name') && (
                          <td className="py-2.5 px-3 text-xs text-main leading-snug w-52 min-w-[170px] max-w-[210px]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <div className="font-semibold text-main truncate hover:text-primary transition-colors max-w-[170px]" title={student.student_name}>
                                {student.student_name || '-'}
                              </div>
                              {isDuplicateMobile && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleViewDetails(student);
                                    setEditMode(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[var(--warning-light)] hover:bg-[var(--warning-light)] text-warning border border-[var(--warning-light)] shadow-2xs whitespace-nowrap cursor-pointer transition-colors"
                                  title={`Student mobile and ${dupMobileCheck.matchedLabel} are identical (${dupMobileCheck.number}). Click to open profile and update.`}
                                >
                                  <AlertTriangle size={11} className="text-warning animate-pulse flex-shrink-0" />
                                  Same Mobile
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                        {canViewField('pin_no') && (
                          <td className="py-2.5 px-3 text-xs text-sub whitespace-nowrap">
                            {student.pin_no ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--success-light)] text-success text-xs font-semibold font-mono border border-[var(--success-light)] shadow-xs">
                                {student.pin_no}
                              </span>
                            ) : (
                              <span className="text-muted-text font-medium">-</span>
                            )}
                          </td>
                        )}
                        {canViewField('admission_number') && (
                          <td className="py-2.5 px-3 text-xs font-bold text-main font-mono tracking-tight whitespace-nowrap">{student.admission_number || '-'}</td>
                        )}
                        {canViewField('batch') && (
                          <td className="py-2.5 px-3 text-xs text-main font-medium whitespace-nowrap">{student.batch || '-'}</td>
                        )}
                        {canViewField('course') && (
                          <td className="py-2.5 px-3 text-xs text-main font-medium max-w-[100px] truncate" title={student.course}>
                            {student.course || '-'}
                          </td>
                        )}
                        {canViewField('branch') && (
                          <td className="py-2.5 px-3 text-xs text-main font-medium max-w-[110px] truncate" title={student.branch}>
                            {student.branch || '-'}
                          </td>
                        )}
                        {(canViewField('current_year') || canViewField('current_semester') || showSectionColumn) && (
                          <td className="py-2.5 px-3 text-xs text-center whitespace-nowrap">
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--primary-light)] text-primary font-bold text-xs border border-[var(--primary-light)] font-mono tracking-wide"
                              title={`Year ${student.current_year || 1}, Semester ${student.current_semester || 1}${student.section && student.section !== '-' ? `, Section ${student.section}` : ''}`}
                            >
                              {getAcademicClassDisplay(student)}
                            </span>
                          </td>
                        )}
                        {!isCashier && (
                          <>
                            {canViewField('stud_type') && (
                              <td className="py-2.5 px-3 text-xs text-sub">
                                {student.stud_type ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-background text-sub text-[11px] font-bold uppercase tracking-wider border border-border">
                                    {student.stud_type}
                                  </span>
                                ) : '-'}
                              </td>
                            )}
                            {canViewField('student_status') && (
                              <td className="py-2.5 px-3 text-xs text-main truncate" onClick={(e) => e.stopPropagation()}>
                                {renderEditableCell(student, 'student_status', 'select', STUDENT_STATUS_OPTIONS)}
                              </td>
                            )}
                            {canViewField('certificates_status') && (
                              <td className="py-2.5 px-3 text-xs text-main truncate font-medium">
                                {student.certificates_status || 'Pending'}
                              </td>
                            )}
                          </>
                        )}
                        {canViewField('fee_status') && (
                          <td className="py-2.5 px-3 text-xs text-main" onClick={(e) => e.stopPropagation()}>
                            {renderEditableCell(student, 'fee_status', 'select', FEE_STATUS_OPTIONS)}
                          </td>
                        )}
                        {(!isCashier || canAddRemarks || canManageRemarks) && (
                          <>
                            {canViewField('scholar_status') && !isCashier && (
                              <td
                                className="py-2.5 px-3 text-xs text-main truncate capitalize"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleViewDetails(student, 'scholarship');
                                }}
                              >
                                <div
                                  className="px-2 py-1 rounded hover:bg-[var(--primary-light)] hover:text-secondary transition-colors cursor-pointer capitalize font-medium"
                                  title="Open scholarship details"
                                >
                                  {formatScholarshipStatusDisplay(student.scholar_status)}
                                </div>
                              </td>
                            )}
                            {showMeritColumn && (
                              <td
                                className="py-2.5 px-3 text-xs text-main truncate"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (canViewMeritStatus) {
                                    handleViewDetails(student, 'merit_status');
                                  }
                                }}
                              >
                                <div
                                  className={`px-2 py-1 rounded transition-colors font-medium ${
                                    canViewMeritStatus ? 'cursor-pointer' : ''
                                  } ${
                                    student.merit_status === 'yes'
                                      ? 'text-success hover:bg-[var(--success-light)]'
                                      : student.merit_status === 'no'
                                        ? 'text-danger hover:bg-[var(--danger-light)]'
                                        : 'text-muted-text hover:bg-[var(--warning-light)] hover:text-warning'
                                  }`}
                                  title={canViewMeritStatus ? 'Open merit status' : 'Merit status'}
                                >
                                  {formatMeritStatusDisplay(student.merit_status)}
                                </div>
                              </td>
                            )}
                            {canViewField('registration_status') && !isCashier && (
                              <td className="py-2.5 px-3 text-xs">
                                <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-semibold ${getRegistrationStatusBadgeClass(student.registration_status)}`}>
                                  {formatRegistrationStatusLabel(student.registration_status)}
                                </span>
                              </td>
                            )}
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="lg:hidden space-y-3 p-3 sm:p-4">
              {displayedStudents.map((student, index) => {
                const dupMobileCheck = hasDuplicateStudentParentMobile(student);
                const isDuplicateMobile = dupMobileCheck.hasDuplicate;

                return (
                  <div
                    key={student.admission_number}
                    style={{ animationDelay: `${Math.min(index, 25) * 25}ms` }}
                    className={`rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 row-cascade ${
                      isDuplicateMobile
                        ? 'bg-[var(--warning-light)] border-2 border-warning hover:border-warning'
                        : 'bg-surface border border-border hover:border-[var(--primary-light)]'
                    }`}
                  >
                    <div className="p-4 space-y-3">
                      {/* Header with Photo and Checkbox */}
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="w-5 h-5 text-primary border-border-strong rounded mt-1"
                            disabled={bulkDeleteMutation.isPending}
                            checked={selectedAdmissionNumbers.has(student.admission_number)}
                            onChange={() => toggleSelectStudent(student.admission_number)}
                          />
                        </div>
                        {canViewField('student_photo') && (
                          <div className="flex-shrink-0">
                            <StudentAvatar
                              admissionNumber={student.admission_number}
                              studentName={student.student_name}
                              className="w-16 h-16"
                              iconSize={32}
                            />
                          </div>
                        )}
                        <div
                          className="flex-1 min-w-0"
                          onClick={() => {
                            if (!isCashier) {
                              handleViewDetails(student);
                            }
                          }}
                        >
                          {canViewField('student_name') && (
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-semibold text-main text-base truncate">{student.student_name || '-'}</h3>
                              {isDuplicateMobile && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleViewDetails(student);
                                    setEditMode(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[var(--warning-light)] hover:bg-[var(--warning-light)] text-warning border border-[var(--warning-light)] whitespace-nowrap flex-shrink-0 cursor-pointer"
                                  title="Click to open profile and update duplicate mobile"
                                >
                                  <AlertTriangle size={11} className="text-warning animate-pulse" /> Same Mobile
                                </button>
                              )}
                            </div>
                          )}
                          {canViewField('admission_number') && (
                            <p className="text-sm text-sub mt-1">{student.admission_number || '-'}</p>
                          )}
                          {canViewField('pin_no') && student.pin_no && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--success-light)] text-success text-xs font-medium mt-1">
                              PIN Number: {student.pin_no}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Key Information Grid */}
                      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-border">
                        {canViewField('batch') && (
                          <div>
                            <p className="text-xs text-muted-text font-medium">Batch</p>
                            <p className="text-sm font-semibold text-main">{student.batch || '-'}</p>
                          </div>
                        )}
                        {canViewField('course') && (
                          <div>
                            <p className="text-xs text-muted-text font-medium">Program</p>
                            <p className="text-sm font-semibold text-main truncate" title={student.course || ''}>{student.course || '-'}</p>
                          </div>
                        )}
                        {canViewField('branch') && (
                          <div>
                            <p className="text-xs text-muted-text font-medium">Branch</p>
                            <p className="text-sm font-semibold text-main truncate" title={student.branch || ''}>{student.branch || '-'}</p>
                          </div>
                        )}
                        {(canViewField('current_year') || canViewField('current_semester') || showSectionColumn) && (
                          <div>
                            <p className="text-xs text-muted-text font-medium">
                              Yr / Sem
                            </p>
                            <div className="mt-0.5">
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--primary-light)] text-primary font-bold text-xs border border-[var(--primary-light)] font-mono tracking-wide"
                                title={`Year ${student.current_year || 1}, Semester ${student.current_semester || 1}${student.section && student.section !== '-' ? `, Section ${student.section}` : ''}`}
                              >
                                {getAcademicClassDisplay(student)}
                              </span>
                            </div>
                          </div>
                        )}
                        {!isCashier && (
                          <>
                            {canViewField('student_status') && (
                              <div>
                                <p className="text-xs text-muted-text font-medium">Status</p>
                                <p className="text-sm font-semibold text-main truncate" title={student.student_status || ''}>{student.student_status || '-'}</p>
                              </div>
                            )}
                          </>
                        )}

                        {canViewField('fee_status') && (
                          <div>
                            <p className="text-xs text-muted-text font-medium">Fee Status</p>
                            <p className="text-sm font-semibold text-main">{student.fee_status || 'pending'}</p>
                          </div>
                        )}

                        {!isCashier && (
                          <>
                            {canViewField('scholar_status') && (
                              <div
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleViewDetails(student, 'scholarship');
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleViewDetails(student, 'scholarship');
                                  }
                                }}
                                className="rounded-lg p-1 -m-1 hover:bg-[var(--primary-light)] cursor-pointer"
                                title="Open scholarship details"
                              >
                                <p className="text-xs text-muted-text font-medium">Scholar Status</p>
                                <p className="text-sm font-semibold text-main truncate" title={formatScholarshipStatusDisplay(student.scholar_status)}>
                                  {formatScholarshipStatusDisplay(student.scholar_status)}
                                </p>
                              </div>
                            )}
                            {showMeritColumn && (
                              <div
                                role={canViewMeritStatus ? 'button' : undefined}
                                tabIndex={canViewMeritStatus ? 0 : undefined}
                                onClick={(e) => {
                                  if (!canViewMeritStatus) return;
                                  e.stopPropagation();
                                  handleViewDetails(student, 'merit_status');
                                }}
                                onKeyDown={(e) => {
                                  if (!canViewMeritStatus) return;
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleViewDetails(student, 'merit_status');
                                  }
                                }}
                                className={`rounded-lg p-1 -m-1 ${canViewMeritStatus ? 'hover:bg-[var(--warning-light)] cursor-pointer' : ''}`}
                                title={canViewMeritStatus ? 'Open merit status' : 'Merit status'}
                              >
                                <p className="text-xs text-muted-text font-medium">Merit Status</p>
                                <p className={`text-sm font-semibold truncate ${
                                  student.merit_status === 'yes'
                                    ? 'text-success'
                                    : student.merit_status === 'no'
                                      ? 'text-danger'
                                      : 'text-main'
                                }`}>
                                  {formatMeritStatusDisplay(student.merit_status)}
                                </p>
                              </div>
                            )}
                            {canViewField('registration_status') && (
                              <div>
                                <p className="text-xs text-muted-text font-medium">Registration Status</p>
                                <p className={`text-sm font-semibold inline-flex px-2 py-0.5 rounded ${getRegistrationStatusBadgeClass(student.registration_status)}`}>
                                  {formatRegistrationStatusLabel(student.registration_status)}
                                </p>
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Action Button */}
                      {!isCashier && (
                        <button
                          onClick={() => handleViewDetails(student)}
                          className="w-full mt-2 py-2 px-4 bg-primary text-white rounded-lg hover:bg-primary-hover active:bg-primary transition-colors touch-manipulation font-medium text-sm"
                        >
                          View Details
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-3 px-4 py-3 border-t border-border bg-surface">
            <div className="text-xs sm:text-sm text-sub font-medium">
              {totalStudents === 0
                ? 'No students to display'
                : `Showing ${showingFrom.toLocaleString()}-${showingTo.toLocaleString()} of ${totalStudents.toLocaleString()} students`}
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <label className="flex items-center gap-1.5 text-xs text-sub font-medium">
                <span className="hidden sm:inline">Rows per page:</span>
                <span className="sm:hidden">Per page:</span>
                <select
                  value={pageSize}
                  onChange={handlePageSizeChange}
                  className="px-2 py-1 border border-border-strong rounded-md focus:ring-1 focus:ring-primary-500 focus:border-primary-500 text-xs font-semibold text-sub touch-manipulation min-h-[30px]"
                  disabled={filtersLoading}
                >
                  {pageSizeOptions.map((option) => (
                    <option key={option} value={option.id || option}>{option.name || option}</option>
                  ))}
                </select>
              </label>
              <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={isFirstPage || totalStudents === 0}
                  className="flex-1 sm:flex-none px-3 py-1.5 border border-border-strong rounded-lg text-xs text-sub hover:bg-background active:bg-background disabled:opacity-40 disabled:cursor-not-allowed transition-colors touch-manipulation font-semibold shadow-2xs"
                >
                  Previous
                </button>
                <span className="text-xs text-sub px-1 text-center whitespace-nowrap font-medium">
                  Page {Math.min(currentPage, totalPages).toLocaleString()} of {totalPages.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={isLastPage || totalStudents === 0}
                  className="flex-1 sm:flex-none px-3 py-1.5 border border-border-strong rounded-lg text-xs text-sub hover:bg-background active:bg-background disabled:opacity-40 disabled:cursor-not-allowed transition-colors touch-manipulation font-semibold shadow-2xs"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showModal && selectedStudent && createPortal(
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-[999999] p-2 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            // Close modal when clicking on backdrop
            if (e.target === e.currentTarget) {
              setShowModal(false);
              setActiveStudentTab('details');
            }
          }}
          onWheel={(e) => {
            // Prevent scrolling on backdrop
            e.stopPropagation();
          }}
        >
          <div
            className="bg-background rounded-3xl shadow-2xl w-full max-w-[min(94vw,1240px)] max-h-[96vh] flex flex-col overflow-hidden border border-surface animate-scale-in font-sans"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Banner Section */}
            <div className="bg-surface border-b border-border p-4 sm:p-5 flex flex-col gap-3 shrink-0 relative shadow-2xs">
              {/* Top Row: Breadcrumb & Right Actions */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-muted-text">
                  <span>Students</span>
                  <span>&rsaquo;</span>
                  <span className="text-main font-extrabold">Student Profile</span>
                </div>

                <div className="flex items-center gap-2.5">
                  {!editMode && canEditStudents && !isCashier && (!frozenBatches[selectedStudent?.batch]?.includes("ALL") && !frozenBatches[selectedStudent?.student_data?.batch]?.includes("ALL")) && (
                    <button
                      onClick={handleEdit}
                      className="flex items-center gap-2 bg-primary hover:bg-primary-hover text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md shadow-primary active:scale-95"
                    >
                      <Edit size={14} />
                      <span>Edit Profile</span>
                    </button>
                  )}
                  {editMode && (
                    <button
                      onClick={handleSaveEdit}
                      disabled={savingEdit}
                      className="flex items-center gap-2 bg-success hover:bg-success text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-md shadow-success active:scale-95"
                    >
                      <Check size={14} />
                      <span>{savingEdit ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  )}

                  {/* Reset Password Button */}
                  {!editMode && !isCashier && (
                    <button
                      onClick={handleResetPassword}
                      disabled={resettingPassword}
                      className="flex items-center gap-1.5 bg-[var(--warning-light)] hover:bg-[var(--warning-light)] text-warning border border-[var(--warning-light)] px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs hover:shadow-xs active:scale-95 disabled:opacity-50"
                      title="Reset Student Password"
                    >
                      <RefreshCw size={13} className={resettingPassword ? 'animate-spin text-warning' : 'text-warning'} />
                      <span>{resettingPassword ? 'Resetting...' : 'Reset Password'}</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      if (editMode) {
                        setEditMode(false);
                      } else {
                        setShowModal(false);
                        setActiveStudentTab('details');
                      }
                    }}
                    className="p-2 hover:bg-background rounded-xl text-muted-text hover:text-sub transition-all active:scale-95"
                    title="Close"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* Bottom Row: Student Profile Overview Banner */}
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-4 sm:gap-5">
                  {/* Photo Container - CIRCULAR PHOTO */}
                  <div
                    onClick={() => {
                      setShowPhotoViewer(true);
                    }}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-background border-2 border-[var(--primary-light)] overflow-hidden shrink-0 relative group shadow-md flex items-center justify-center cursor-pointer hover:border-primary transition-all"
                  >
                    {editData.student_photo && editData.student_photo !== '{}' && editData.student_photo !== null && editData.student_photo !== '' ? (
                      <img
                        src={getStaticFileUrlDirect(editData.student_photo)}
                        alt="Profile"
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full text-muted-text">
                        <User size={32} />
                      </div>
                    )}
                    {(editMode || canEditField('student_photo')) && (
                      <div className="absolute inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white rounded-full">
                        <Camera size={18} />
                      </div>
                    )}
                  </div>

                  {/* Main Details Info Header (Merged Subtitle & College) */}
                  <div className="space-y-1">
                    {editMode ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editData.student_name !== undefined ? editData.student_name : (selectedStudent?.student_name || '')}
                          onChange={(e) => updateEditField('student_name', e.target.value)}
                          placeholder="Enter student name"
                          className="text-lg sm:text-2xl font-black text-main bg-surface border border-primary rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-primary/20 max-w-md w-full shadow-xs"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl sm:text-2xl font-black text-main tracking-tight">
                          {editData.student_name || selectedStudent?.student_name || 'Student Name'}
                        </h2>
                        {!editMode && canEditStudents && !isCashier && (!frozenBatches[selectedStudent?.batch]?.includes("ALL") && !frozenBatches[selectedStudent?.student_data?.batch]?.includes("ALL")) && (
                          <button
                            onClick={handleEdit}
                            className="text-muted-text hover:text-primary p-1 rounded-md hover:bg-[var(--primary-light)] transition-colors"
                            title="Edit Student Name"
                          >
                            <Edit size={14} />
                          </button>
                        )}
                      </div>
                    )}

                    <p className="text-xs sm:text-sm font-bold text-sub flex flex-wrap items-center gap-1.5">
                      <span className="font-mono bg-background text-main px-2 py-0.5 rounded-md text-xs font-black">{editData.pin_no || selectedStudent?.pin_no || selectedStudent?.admission_number}</span>
                      <span className="text-muted-text font-bold">|</span>
                      <span>{editData.course || selectedStudent?.course || 'Program'} - {editData.branch || selectedStudent?.branch || 'Branch'}</span>
                      <span className="text-muted-text font-bold">|</span>
                      <span>Year {editData.current_year || selectedStudent?.current_year || 1} &bull; Semester {editData.current_semester || selectedStudent?.current_semester || 1}{getStudentSection(editData, selectedStudent) ? ` • Section ${getStudentSection(editData, selectedStudent)}` : ''}</span>
                      <span className="text-muted-text font-bold">|</span>
                      <span className="text-primary font-extrabold">{editData.college || selectedStudent?.college || 'Pydah College of Engineering'}</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[var(--success-light)] text-success border border-[var(--success-light)] shadow-2xs">
                        <CheckCircle size={14} strokeWidth={2.5} className="text-success" /> Regular
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[var(--primary-light)] text-secondary border border-[var(--primary-light)] shadow-2xs">
                        <Award size={14} strokeWidth={2.5} className="text-secondary shrink-0" />
                        {editMode && canEditQuota ? (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">Quota:</span>
                            <select
                              value={editData.stud_type || selectedStudent?.stud_type || ''}
                              onChange={(e) => updateEditField('stud_type', e.target.value)}
                              disabled={studentQuotasLoading}
                              className="bg-transparent font-black text-secondary text-xs focus:outline-none cursor-pointer border-b border-secondary py-0.5"
                              title="Edit Quota (Super Admin Only)"
                            >
                              <option value="">Select Quota</option>
                              {quotaOptions.map((q) => (
                                <option key={q.id || q.code} value={q.code}>
                                  {q.name ? `${q.name} (${q.code})` : q.code}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          editData.stud_type || selectedStudent?.stud_type || 'Quota'
                        )}
                      </span>
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--success-light)] border border-[var(--success-light)] text-success text-xs font-black">
                        <span>Profile {profileCompletion.percentage}% Complete</span>
                        <div className="w-16 bg-[var(--success-light)] rounded-full h-2 overflow-hidden shadow-inner">
                          <div className="bg-success h-full rounded-full transition-all duration-500" style={{ width: `${profileCompletion.percentage}%` }}></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Inline Alert Banners (Profile Completion & Duplicate Mobile) */}
            {(() => {
              const currentStudMob = editMode
                ? (editData.student_mobile ?? editData['Student Mobile Number'] ?? selectedStudent?.student_mobile)
                : (selectedStudent?.student_mobile || selectedStudent?.student_data?.['Student Mobile Number']);
              const currentP1 = editMode
                ? (editData.parent_mobile1 ?? editData['Parent Mobile Number 1'] ?? editData['Parent Mobile 1'] ?? selectedStudent?.parent_mobile1)
                : (selectedStudent?.parent_mobile1 || selectedStudent?.student_data?.['Parent Mobile Number 1']);
              const currentP2 = editMode
                ? (editData.parent_mobile2 ?? editData['Parent Mobile Number 2'] ?? editData['Parent Mobile 2'] ?? selectedStudent?.parent_mobile2)
                : (selectedStudent?.parent_mobile2 || selectedStudent?.student_data?.['Parent Mobile Number 2']);
              const dupCheck = checkSameStudentAndParentMobile(currentStudMob, currentP1, currentP2);

              const showProfileAlert = profileCompletion.percentage < 100;
              const showDupAlert = Boolean(dupCheck.hasDuplicate);

              if (!showProfileAlert && !showDupAlert) return null;

              return (
                <div className={`mx-4 sm:mx-6 mt-2 grid grid-cols-1 ${showProfileAlert && showDupAlert ? 'md:grid-cols-2' : ''} gap-2 shrink-0`}>
                  {/* Profile Completion Alert Banner */}
                  {showProfileAlert && (
                    <div className="py-1.5 px-3 bg-[var(--warning-light)] border border-[var(--warning-light)] rounded-xl flex items-center justify-between gap-2 shadow-2xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle size={14} className="text-warning shrink-0" />
                        <div className="flex items-center gap-1.5 text-xs min-w-0">
                          <span className="font-extrabold text-main whitespace-nowrap">
                            Profile {profileCompletion.percentage}%
                          </span>
                          <span className="text-muted-text font-bold">•</span>
                          <span className="text-sub whitespace-nowrap">
                            {profileCompletion.missingFields?.length || 0} missing:
                          </span>
                          <span className="font-semibold text-warning truncate" title={profileCompletion.missingFields?.join(', ')}>
                            {profileCompletion.missingFields?.slice(0, 2).join(', ')}{(profileCompletion.missingFields?.length || 0) > 2 ? '...' : ''}
                          </span>
                        </div>
                      </div>
                      {!editMode && canEditStudents && !isCashier && (
                        <button
                          onClick={handleEdit}
                          className="text-[11px] font-bold text-warning hover:text-warning bg-[var(--warning-light)] hover:bg-[var(--warning-light)] px-2.5 py-0.5 rounded-lg transition-colors shrink-0 whitespace-nowrap flex items-center gap-1 active:scale-95 ml-2"
                        >
                          <span>Complete</span>
                          <span>&rarr;</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Duplicate Mobile Alert Banner */}
                  {showDupAlert && (
                    <div className="py-1.5 px-3 bg-[var(--warning-light)] border border-[var(--warning-light)] rounded-xl flex items-center justify-between gap-2 shadow-2xs animate-fade-in">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle size={14} className="text-warning shrink-0 animate-pulse" />
                        <div className="flex items-center gap-1.5 text-xs min-w-0">
                          <span className="font-extrabold text-warning whitespace-nowrap">
                            Duplicate Mobile:
                          </span>
                          <span className="text-warning font-semibold truncate" title={`Student mobile & ${dupCheck.matchedLabel} are identical (${dupCheck.number})`}>
                            Student &amp; <span className="underline">{dupCheck.matchedLabel}</span>
                          </span>
                          <span className="font-mono font-bold bg-[var(--warning-light)] text-warning px-1.5 py-0.2 rounded text-[11px] border border-[var(--warning-light)] shrink-0">
                            {dupCheck.number}
                          </span>
                        </div>
                      </div>
                      {!editMode && canEditStudents && !isCashier && (
                        <button
                          onClick={() => {
                            handleEdit();
                            setActiveStudentTab('details');
                          }}
                          className="text-[11px] font-bold text-warning hover:text-warning bg-[var(--warning-light)] hover:bg-warning px-2.5 py-0.5 rounded-lg transition-colors shrink-0 whitespace-nowrap flex items-center gap-1 active:scale-95 ml-2"
                        >
                          <Edit size={10} />
                          <span>Change</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Tabs Navigation Bar - Fitted within section */}
            <div className="bg-surface border-b border-border px-4 sm:px-6 shrink-0 shadow-2xs mt-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 py-2">
                <button
                  onClick={() => setActiveStudentTab('details')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                    activeStudentTab === 'details'
                      ? 'bg-primary text-white shadow-md shadow-primary'
                      : 'text-sub hover:bg-background hover:text-main'
                  }`}
                >
                  <User size={14} />
                  <span>Overview</span>
                </button>

                {canViewField('registration_status') && (
                  <button
                    onClick={() => setActiveStudentTab('registration')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                      activeStudentTab === 'registration'
                        ? 'bg-primary text-white shadow-md shadow-primary'
                        : 'text-sub hover:bg-background hover:text-main'
                    }`}
                  >
                    <GraduationCap size={14} />
                    <span>Registration</span>
                  </button>
                )}

                {canViewAttendance && (
                  <button
                    onClick={() => setActiveStudentTab('attendance')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                      activeStudentTab === 'attendance'
                        ? 'bg-primary text-white shadow-md shadow-primary'
                        : 'text-sub hover:bg-background hover:text-main'
                    }`}
                  >
                    <Calendar size={14} />
                    <span>Attendance</span>
                  </button>
                )}

                {canViewScholarship && (
                  <button
                    onClick={() => setActiveStudentTab('scholarship')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                      activeStudentTab === 'scholarship'
                        ? 'bg-primary text-white shadow-md shadow-primary'
                        : 'text-sub hover:bg-background hover:text-main'
                    }`}
                  >
                    <CreditCard size={14} />
                    <span>Fees & Scholarship</span>
                  </button>
                )}

                {canViewMeritStatus && (
                  <button
                    onClick={() => setActiveStudentTab('merit_status')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                      activeStudentTab === 'merit_status'
                        ? 'bg-primary text-white shadow-md shadow-primary'
                        : 'text-sub hover:bg-background hover:text-main'
                    }`}
                  >
                    <Award size={14} />
                    <span>Merit Status</span>
                  </button>
                )}

                <button
                  onClick={() => setActiveStudentTab('transport_hostel')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                    activeStudentTab === 'transport_hostel'
                      ? 'bg-primary text-white shadow-md shadow-primary'
                      : 'text-sub hover:bg-background hover:text-main'
                  }`}
                >
                  <Bus size={14} />
                  <span>Transport/Hostel</span>
                </button>

                {canViewSms && (
                  <button
                    onClick={() => setActiveStudentTab('sms_tracking')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                      activeStudentTab === 'sms_tracking'
                        ? 'bg-primary text-white shadow-md shadow-primary'
                        : 'text-sub hover:bg-background hover:text-main'
                    }`}
                  >
                    <MessageSquare size={15} />
                    <span>Communication</span>
                  </button>
                )}
                <button
                  onClick={() => setActiveStudentTab('history')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                    activeStudentTab === 'history'
                      ? 'bg-primary text-white shadow-md shadow-primary'
                      : 'text-sub hover:bg-background hover:text-main'
                  }`}
                >
                  <History size={14} />
                  <span>History</span>
                </button>

                <button
                  onClick={() => setActiveStudentTab('parent_activity')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all ${
                    activeStudentTab === 'parent_activity'
                      ? 'bg-primary text-white shadow-md shadow-primary'
                      : 'text-sub hover:bg-background hover:text-main'
                  }`}
                >
                  <Eye size={14} />
                  <span>Parent Activity</span>
                </button>
              </div>
            </div>

            {/* Scrollable Content Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Overview Tab (3 Cards per row Grid Layout) */}
              {activeStudentTab === 'details' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Card 1: Student Identity */}
                    <div className="bg-surface rounded-xl border border-border shadow-2xs hover:shadow-sm transition-all p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-3 border-b border-border pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold shadow-xs">
                              <User size={15} />
                            </div>
                            <h3 className="font-extrabold text-xs text-main">Student Identity</h3>
                          </div>
                          {!editMode && canEditStudents && !isCashier && (
                            <button onClick={handleEdit} className="text-[11px] font-bold text-primary hover:text-primary flex items-center gap-1">
                              <Edit size={11} /> Edit
                            </button>
                          )}
                        </div>

                        <div className="space-y-2 text-[11px]">
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Student Name</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.student_name !== undefined ? editData.student_name : (selectedStudent?.student_name || '')}
                                onChange={(e) => updateEditField('student_name', e.target.value)}
                                placeholder="Student Name"
                                className="px-1.5 py-0.5 bg-surface text-main border border-border rounded text-[11px] font-bold text-right w-36 focus:outline-none focus:ring-1 focus:ring-primary"
                              />
                            ) : (
                              <span className="font-extrabold text-main truncate max-w-[150px]" title={editData.student_name || selectedStudent?.student_name || '-'}>
                                {editData.student_name || selectedStudent?.student_name || '-'}
                              </span>
                            )}
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Admission No</span>
                            <span className="font-extrabold text-main font-mono" title="Admission Number - Cannot be edited">
                              {selectedStudent?.admission_number || '-'}
                            </span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Temporary Roll No</span>
                            <span className="font-extrabold text-main font-mono bg-background px-2 py-0.5 rounded text-[11px]" title="Temporary Roll Number - Cannot be edited">
                              {selectedStudent?.roll_number || selectedStudent?.student_data?.['Temporary Roll Number'] || selectedStudent?.student_data?.['temporary_roll_number'] || selectedStudent?.student_data?.['Temp Roll No'] || selectedStudent?.student_data?.['temp_roll_no'] || selectedStudent?.student_data?.['Roll Number'] || '-'}
                            </span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">PIN Number</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.pin_no !== undefined ? editData.pin_no : (selectedStudent?.pin_no || '')}
                                onChange={(e) => updateEditField('pin_no', e.target.value)}
                                placeholder="e.g. 236T1A0521"
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28 font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                              />
                            ) : (
                              <span className="font-extrabold text-main font-mono">{editData.pin_no || selectedStudent?.pin_no || '-'}</span>
                            )}
                          </div>



                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Date of Birth</span>
                            {editMode ? (
                              <input
                                type="date"
                                value={editData.dob ? editData.dob.split('T')[0] : ''}
                                onChange={(e) => updateEditField('dob', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right"
                              />
                            ) : (
                              <span className="font-bold text-main">{formatDate(editData.dob || selectedStudent?.dob)}</span>
                            )}
                          </div>
                          {(() => {
                            const curStud = editMode
                              ? (editData.student_mobile ?? editData['Student Mobile Number'] ?? selectedStudent?.student_mobile)
                              : (selectedStudent?.student_mobile || selectedStudent?.student_data?.['Student Mobile Number']);
                            const curP1 = editMode
                              ? (editData.parent_mobile1 ?? editData['Parent Mobile Number 1'] ?? editData['Parent Mobile 1'] ?? selectedStudent?.parent_mobile1)
                              : (selectedStudent?.parent_mobile1 || selectedStudent?.student_data?.['Parent Mobile Number 1']);
                            const curP2 = editMode
                              ? (editData.parent_mobile2 ?? editData['Parent Mobile Number 2'] ?? editData['Parent Mobile 2'] ?? selectedStudent?.parent_mobile2)
                              : (selectedStudent?.parent_mobile2 || selectedStudent?.student_data?.['Parent Mobile Number 2']);
                            const isDup = checkSameStudentAndParentMobile(curStud, curP1, curP2);

                            return (
                              <div className="flex flex-col items-end">
                                <div className="flex justify-between items-center w-full">
                                  <span className="text-muted-text font-semibold">Mobile Number</span>
                                  {editMode ? (
                                    <input
                                      type="tel"
                                      value={editData.student_mobile || ''}
                                      onChange={(e) => updateEditField('student_mobile', e.target.value)}
                                      className={`px-1.5 py-0.5 border rounded text-[11px] font-bold text-right w-28 ${
                                        isDup.hasDuplicate
                                          ? 'border-danger bg-[var(--danger-light)] text-danger focus:ring-1 focus:ring-danger'
                                          : 'border-border-strong'
                                      }`}
                                    />
                                  ) : (
                                    <div className="flex items-center gap-1 font-mono font-bold text-main">
                                      <span>
                                        {revealedMobiles['student_mobile']
                                          ? (editData.student_mobile || selectedStudent?.student_mobile || '-')
                                          : maskMobileNumber(editData.student_mobile || selectedStudent?.student_mobile || '-')}
                                      </span>
                                      {(editData.student_mobile || selectedStudent?.student_mobile) && (
                                        <button onClick={() => toggleRevealMobile('student_mobile')} className="text-primary p-0.5 hover:bg-[var(--primary-light)] rounded">
                                          {revealedMobiles['student_mobile'] ? <EyeOff size={11} /> : <Eye size={11} />}
                                        </button>
                                      )}
                                      {isDup.hasDuplicate && (
                                        <span className="text-[9px] font-bold bg-[var(--warning-light)] text-warning border border-[var(--warning-light)] px-1 py-0.5 rounded">
                                          Same as Parent
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                                {editMode && isDup.hasDuplicate && (
                                  <span className="text-[10px] text-danger font-bold mt-0.5">
                                    Matches {isDup.matchedLabel}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Aadhaar No</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.adhar_no || ''}
                                onChange={(e) => updateEditField('adhar_no', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28"
                              />
                            ) : (
                              <span className="font-extrabold text-main font-mono">{editData.adhar_no || selectedStudent?.adhar_no || '-'}</span>
                            )}
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">APAAR ID</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.apaar_id || ''}
                                onChange={(e) => updateEditField('apaar_id', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28"
                              />
                            ) : (
                              <span className="font-extrabold text-primary font-mono">{editData.apaar_id || selectedStudent?.apaar_id || selectedStudent?.student_data?.apaar_id || '-'}</span>
                            )}
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Gender</span>
                            {editMode ? (
                              <select
                                value={editData.gender || ''}
                                onChange={(e) => updateEditField('gender', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold"
                              >
                                <option value="">Select</option>
                                <option value="M">Male</option>
                                <option value="F">Female</option>
                                <option value="Other">Other</option>
                              </select>
                            ) : (
                              <span className="font-bold text-main">{editData.gender === 'M' ? 'Male' : editData.gender === 'F' ? 'Female' : editData.gender || selectedStudent?.gender || '-'}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card 2: Quick Status */}
                    <div className="bg-surface rounded-xl border border-border shadow-2xs hover:shadow-sm transition-all p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-3 border-b border-border pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-secondary text-white flex items-center justify-center font-bold shadow-xs">
                              <Activity size={15} />
                            </div>
                            <h3 className="font-extrabold text-xs text-main">Quick Status</h3>
                          </div>
                        </div>

                        <div className="space-y-2.5 text-[11px]">
                          {(() => {
                            if (quickStatusAttendanceLoading) {
                              return (
                                <div>
                                  <div className="flex justify-between items-center mb-0.5">
                                    <span className="text-muted-text font-semibold">Attendance</span>
                                    <span className="text-muted-text text-[10px] animate-pulse">Loading...</span>
                                  </div>
                                  <div className="w-full bg-background rounded-full h-1.5 overflow-hidden">
                                    <div className="bg-background h-full rounded-full w-0 animate-pulse"></div>
                                  </div>
                                </div>
                              );
                            }

                            const totals = quickStatusAttendance?.semester?.totals || quickStatusAttendance?.monthly?.totals || quickStatusAttendance?.weekly?.totals;
                            const present = totals?.present || 0;
                            const absent = totals?.absent || 0;
                            const markedDays = present + absent;

                            if (!totals || markedDays === 0) {
                              return (
                                <div>
                                  <div className="flex justify-between items-center mb-0.5">
                                    <span className="text-muted-text font-semibold">Attendance</span>
                                    <span className="font-bold text-muted-text">N/A</span>
                                  </div>
                                  <div className="w-full bg-background rounded-full h-1.5 overflow-hidden">
                                    <div className="bg-background h-full rounded-full" style={{ width: '0%' }}></div>
                                  </div>
                                </div>
                              );
                            }

                            const pct = Math.round((present / markedDays) * 100);
                            const formattedPct = `${pct}%`;

                            let textColor = 'text-success';
                            let barColor = 'bg-success';
                            if (pct < 75 && pct >= 65) {
                              textColor = 'text-warning';
                              barColor = 'bg-warning';
                            } else if (pct < 65) {
                              textColor = 'text-danger';
                              barColor = 'bg-danger';
                            }

                            return (
                              <div>
                                <div className="flex justify-between items-center mb-0.5">
                                  <span className="text-muted-text font-semibold">Attendance</span>
                                  <span className={`font-bold ${textColor}`}>{formattedPct}</span>
                                </div>
                                <div className="w-full bg-background rounded-full h-1.5 overflow-hidden">
                                  <div className={`${barColor} h-full rounded-full transition-all duration-300`} style={{ width: `${pct}%` }}></div>
                                </div>
                              </div>
                            );
                          })()}

                          {(() => {
                            const rawFee = String(
                              editData?.fee_status ||
                              editFeeStatus ||
                              selectedStudent?.fee_status ||
                              selectedStudent?.student_data?.['Fee Status'] ||
                              selectedStudent?.student_data?.fee_status ||
                              ''
                            ).trim();

                            if (!rawFee) {
                              return (
                                <div className="flex justify-between items-center">
                                  <span className="text-muted-text font-semibold">Fee Status</span>
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-background text-sub border border-border">
                                    —
                                  </span>
                                </div>
                              );
                            }

                            const feeLower = rawFee.toLowerCase();
                            const isFeeNoDue = feeLower === 'no due' || feeLower === 'no_due' || feeLower === 'nodue' || feeLower === 'paid' || feeLower === 'completed' || feeLower === 'cleared' || feeLower === 'nil';
                            const isFeePermitted = !isFeeNoDue && (feeLower === 'permitted' || feeLower === 'partial');
                            const isFeeDue = !isFeeNoDue && !isFeePermitted && (feeLower === 'due' || feeLower === 'pending' || feeLower === 'unpaid' || feeLower.includes('pending') || (feeLower.includes('due') && !feeLower.includes('no')));

                            let feeBadgeClass = 'bg-background text-sub border border-border';
                            if (isFeeNoDue) {
                              feeBadgeClass = 'bg-[var(--success-light)] text-success border border-[var(--success-light)]';
                            } else if (isFeeDue) {
                              feeBadgeClass = 'bg-[var(--danger-light)] text-danger border border-[var(--danger-light)]';
                            } else if (isFeePermitted) {
                              feeBadgeClass = 'bg-[var(--warning-light)] text-warning border border-[var(--warning-light)]';
                            }

                            return (
                              <div className="flex justify-between items-center">
                                <span className="text-muted-text font-semibold">Fee Status</span>
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black capitalize ${feeBadgeClass}`}>
                                  {rawFee}
                                </span>
                              </div>
                            );
                          })()}

                          {(() => {
                            const actualScholar = (
                              selectedStudent?.scholar_status ||
                              getCurrentScholarshipStatus(scholarshipData, selectedStudent) ||
                              selectedStudent?.student_data?.scholar_status ||
                              editData?.scholar_status ||
                              ''
                            ).trim().toLowerCase();

                            const actualQuota = editData?.stud_type || selectedStudent?.stud_type || selectedStudent?.student_data?.['StudType'] || selectedStudent?.student_data?.stud_type || '';

                            let scholarBadgeClass = 'bg-background text-sub border border-border';
                            let scholarLabel = '—';

                            if (!actualScholar) {
                              scholarLabel = actualQuota ? `Not Applied (${actualQuota})` : '—';
                            } else if (actualScholar === 'eligible') {
                              scholarBadgeClass = 'bg-[var(--success-light)] text-success border border-[var(--success-light)]';
                              scholarLabel = actualQuota ? `Eligible (${actualQuota})` : 'Eligible';
                            } else if (actualScholar === 'pending') {
                              scholarBadgeClass = 'bg-[var(--danger-light)] text-danger border border-[var(--danger-light)]';
                              scholarLabel = actualQuota ? `Pending (${actualQuota})` : 'Pending';
                            } else if (actualScholar === 'not_eligible') {
                              scholarBadgeClass = 'bg-[var(--danger-light)] text-danger border border-[var(--danger-light)]';
                              scholarLabel = actualQuota ? `Not Eligible (${actualQuota})` : 'Not Eligible';
                            } else if (actualScholar === 'rejected') {
                              scholarBadgeClass = 'bg-[var(--danger-light)] text-danger border border-[var(--danger-light)]';
                              scholarLabel = actualQuota ? `Rejected (${actualQuota})` : 'Rejected';
                            } else if (actualScholar === 'not_applied') {
                              scholarBadgeClass = 'bg-background text-sub border border-border';
                              scholarLabel = actualQuota ? `Not Applied (${actualQuota})` : 'Not Applied';
                            } else {
                              scholarLabel = actualQuota ? `${actualScholar} (${actualQuota})` : actualScholar;
                            }

                            return (
                              <div className="flex justify-between items-center">
                                <span className="text-muted-text font-semibold">Scholarship</span>
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black ${scholarBadgeClass}`}>
                                  {scholarLabel}
                                </span>
                              </div>
                            );
                          })()}

                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Merit Status</span>
                            {editMode && canEditMeritStatus ? (
                              <select
                                value={(editData?.merit_status ?? selectedStudent?.merit_status ?? '').toLowerCase()}
                                onChange={(e) => updateEditField('merit_status', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold bg-surface focus:ring-1 focus:ring-primary outline-none"
                              >
                                <option value="">Not Set</option>
                                <option value="yes">Yes</option>
                                <option value="no">No</option>
                              </select>
                            ) : (
                              <button
                                type="button"
                                onClick={() => canViewMeritStatus && setActiveStudentTab('merit_status')}
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all ${
                                  selectedStudent?.merit_status === 'yes'
                                    ? 'bg-[var(--success-light)] text-success border-[var(--success-light)] hover:bg-[var(--success-light)]'
                                    : (selectedStudent?.merit_status === 'no' || String(selectedStudent?.merit_status || '').toLowerCase() === 'pending')
                                      ? 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)] hover:bg-[var(--danger-light)]'
                                      : 'bg-background text-sub border-border hover:bg-background'
                                } ${canViewMeritStatus ? 'cursor-pointer' : 'cursor-default'}`}
                                title={canViewMeritStatus ? 'Click to view yearly merit details' : undefined}
                              >
                                {formatMeritStatusDisplay(selectedStudent?.merit_status)}
                              </button>
                            )}
                          </div>

                          {(() => {
                            const isFacilityLoading = liveFacilityStatus?.loading === true && liveFacilityStatus?.transport === null && liveFacilityStatus?.hostel === null;

                            const { isTransportAllocated, isHostelAllocated } = checkStudentFacilityAllocation(
                              selectedStudent,
                              editData,
                              liveFacilityStatus
                            );

                            return (
                              <>
                                <div className="flex justify-between items-center">
                                  <span className="text-muted-text font-semibold">Transport</span>
                                  {isFacilityLoading ? (
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-background text-muted-text border border-border animate-pulse">
                                      Checking...
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setActiveStudentTab('transport_hostel')}
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all cursor-pointer ${
                                        isTransportAllocated
                                          ? 'bg-[var(--success-light)] text-success border-[var(--success-light)] hover:bg-[var(--success-light)]'
                                          : 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)] hover:bg-[var(--danger-light)]'
                                      }`}
                                      title="Click to view Transport details"
                                    >
                                      {isTransportAllocated ? 'Allocated' : 'Not Allocated'}
                                    </button>
                                  )}
                                </div>

                                <div className="flex justify-between items-center">
                                  <span className="text-muted-text font-semibold">Hostel</span>
                                  {isFacilityLoading ? (
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-background text-muted-text border border-border animate-pulse">
                                      Checking...
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setActiveStudentTab('transport_hostel')}
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all cursor-pointer ${
                                        isHostelAllocated
                                          ? 'bg-[var(--success-light)] text-success border-[var(--success-light)] hover:bg-[var(--success-light)]'
                                          : 'bg-[var(--danger-light)] text-danger border-[var(--danger-light)] hover:bg-[var(--danger-light)]'
                                      }`}
                                      title="Click to view Hostel details"
                                    >
                                      {isHostelAllocated ? 'Allocated' : 'Not Allocated'}
                                    </button>
                                  )}
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    </div>

                    {/* Card 4: Parent / Guardian Information */}
                    <div className="bg-surface rounded-xl border border-border shadow-2xs hover:shadow-sm transition-all p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-3 border-b border-border pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-warning text-white flex items-center justify-center font-bold shadow-xs">
                              <Phone size={15} />
                            </div>
                            <h3 className="font-extrabold text-xs text-main">Parent / Guardian</h3>
                          </div>
                          {!editMode && canEditStudents && !isCashier && (
                            <button onClick={handleEdit} className="text-[11px] font-bold text-warning hover:text-warning flex items-center gap-1">
                              <Edit size={11} /> Edit
                            </button>
                          )}
                        </div>

                        <div className="space-y-2 text-[11px]">
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Father Name</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.father_name || ''}
                                onChange={(e) => updateEditField('father_name', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28"
                              />
                            ) : (
                              <span className="font-bold text-main truncate max-w-[120px]">{editData.father_name || selectedStudent?.father_name || '-'}</span>
                            )}
                          </div>
                          {(() => {
                            const curStud = editMode
                              ? (editData.student_mobile ?? editData['Student Mobile Number'] ?? selectedStudent?.student_mobile)
                              : (selectedStudent?.student_mobile || selectedStudent?.student_data?.['Student Mobile Number']);
                            const curP1 = editMode
                              ? (editData.parent_mobile1 ?? editData['Parent Mobile Number 1'] ?? editData['Parent Mobile 1'] ?? selectedStudent?.parent_mobile1)
                              : (selectedStudent?.parent_mobile1 || selectedStudent?.student_data?.['Parent Mobile Number 1']);
                            const p1Match = checkSameStudentAndParentMobile(curStud, curP1, null).hasDuplicate;

                            return (
                              <div className="flex flex-col items-end">
                                <div className="flex justify-between items-center w-full">
                                  <span className="text-muted-text font-semibold">Father Mobile</span>
                                  {editMode ? (
                                    <input
                                      type="tel"
                                      value={editData.parent_mobile1 || ''}
                                      onChange={(e) => updateEditField('parent_mobile1', e.target.value)}
                                      className={`px-1.5 py-0.5 border rounded text-[11px] font-bold text-right w-28 ${
                                        p1Match
                                          ? 'border-danger bg-[var(--danger-light)] text-danger focus:ring-1 focus:ring-danger'
                                          : 'border-border-strong'
                                      }`}
                                    />
                                  ) : (
                                    <div className="flex items-center gap-1 font-mono font-bold text-main">
                                      <span>
                                        {revealedMobiles['parent_mobile1']
                                          ? (editData.parent_mobile1 || selectedStudent?.parent_mobile1 || '-')
                                          : maskMobileNumber(editData.parent_mobile1 || selectedStudent?.parent_mobile1 || '-')}
                                      </span>
                                      {(editData.parent_mobile1 || selectedStudent?.parent_mobile1) && (
                                        <button onClick={() => toggleRevealMobile('parent_mobile1')} className="text-warning p-0.5 hover:bg-[var(--warning-light)] rounded">
                                          {revealedMobiles['parent_mobile1'] ? <EyeOff size={11} /> : <Eye size={11} />}
                                        </button>
                                      )}
                                      {p1Match && (
                                        <span className="text-[9px] font-bold bg-[var(--warning-light)] text-warning border border-[var(--warning-light)] px-1 py-0.5 rounded">
                                          Same as Student
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                                {editMode && p1Match && (
                                  <span className="text-[10px] text-danger font-bold mt-0.5">
                                    Matches Student Mobile
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Mother Name</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.mother_name !== undefined ? editData.mother_name : (selectedStudent?.student_data?.mother_name || selectedStudent?.mother_name || '')}
                                onChange={(e) => updateEditField('mother_name', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28"
                              />
                            ) : (
                              <span className="font-bold text-main truncate max-w-[120px]">{editData.mother_name || selectedStudent?.student_data?.mother_name || selectedStudent?.mother_name || '-'}</span>
                            )}
                          </div>
                          {(() => {
                            const curStud = editMode
                              ? (editData.student_mobile ?? editData['Student Mobile Number'] ?? selectedStudent?.student_mobile)
                              : (selectedStudent?.student_mobile || selectedStudent?.student_data?.['Student Mobile Number']);
                            const curP2 = editMode
                              ? (editData.parent_mobile2 ?? editData['Parent Mobile Number 2'] ?? editData['Parent Mobile 2'] ?? selectedStudent?.parent_mobile2)
                              : (selectedStudent?.parent_mobile2 || selectedStudent?.student_data?.['Parent Mobile Number 2']);
                            const p2Match = checkSameStudentAndParentMobile(curStud, null, curP2).hasDuplicate;

                            return (
                              <div className="flex flex-col items-end">
                                <div className="flex justify-between items-center w-full">
                                  <span className="text-muted-text font-semibold">Mother Mobile</span>
                                  {editMode ? (
                                    <input
                                      type="tel"
                                      value={editData.parent_mobile2 || ''}
                                      onChange={(e) => updateEditField('parent_mobile2', e.target.value)}
                                      className={`px-1.5 py-0.5 border rounded text-[11px] font-bold text-right w-28 ${
                                        p2Match
                                          ? 'border-danger bg-[var(--danger-light)] text-danger focus:ring-1 focus:ring-danger'
                                          : 'border-border-strong'
                                      }`}
                                    />
                                  ) : (
                                    <div className="flex items-center gap-1 font-mono font-bold text-main">
                                      <span>
                                        {revealedMobiles['parent_mobile2']
                                          ? (editData.parent_mobile2 || selectedStudent?.parent_mobile2 || '-')
                                          : maskMobileNumber(editData.parent_mobile2 || selectedStudent?.parent_mobile2 || '-')}
                                      </span>
                                      {(editData.parent_mobile2 || selectedStudent?.parent_mobile2) && (
                                        <button onClick={() => toggleRevealMobile('parent_mobile2')} className="text-warning p-0.5 hover:bg-[var(--warning-light)] rounded">
                                          {revealedMobiles['parent_mobile2'] ? <EyeOff size={11} /> : <Eye size={11} />}
                                        </button>
                                      )}
                                      {p2Match && (
                                        <span className="text-[9px] font-bold bg-[var(--warning-light)] text-warning border border-[var(--warning-light)] px-1 py-0.5 rounded">
                                          Same as Student
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                                {editMode && p2Match && (
                                  <span className="text-[10px] text-danger font-bold mt-0.5">
                                    Matches Student Mobile
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Preferred Mobile</span>
                            {editMode ? (
                              <select
                                value={editData.preferred_parent_mobile || (selectedStudent?.preferred_parent_mobile || selectedStudent?.student_data?.preferred_parent_mobile || 'father')}
                                onChange={(e) => updateEditField('preferred_parent_mobile', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right bg-surface focus:outline-none focus:ring-1 focus:ring-warning"
                              >
                                <option value="father">Father Number</option>
                                <option value="mother">Mother Number</option>
                              </select>
                            ) : (
                              <div className="flex items-center gap-1 font-mono font-bold text-main">
                                <span className="text-[10px] text-warning bg-[var(--warning-light)] px-1.5 py-0.5 rounded font-sans font-semibold border border-[var(--warning-light)]">
                                  {(editData.preferred_parent_mobile || selectedStudent?.preferred_parent_mobile || selectedStudent?.student_data?.preferred_parent_mobile) === 'mother' ? 'Mother Number' : 'Father Number'}
                                </span>
                                <span>
                                  {(() => {
                                    const pref = editData.preferred_parent_mobile || selectedStudent?.preferred_parent_mobile || selectedStudent?.student_data?.preferred_parent_mobile || 'father';
                                    const key = pref === 'mother' ? 'parent_mobile2' : 'parent_mobile1';
                                    const val = editData[key] !== undefined ? editData[key] : (selectedStudent?.[key] || selectedStudent?.student_data?.[key] || '-');
                                    return val !== '-' ? (revealedMobiles[key] ? val : maskMobileNumber(val)) : '-';
                                  })()}
                                </span>
                                {(() => {
                                  const pref = editData.preferred_parent_mobile || selectedStudent?.preferred_parent_mobile || selectedStudent?.student_data?.preferred_parent_mobile || 'father';
                                  const key = pref === 'mother' ? 'parent_mobile2' : 'parent_mobile1';
                                  const val = editData[key] !== undefined ? editData[key] : (selectedStudent?.[key] || selectedStudent?.student_data?.[key] || '');
                                  return val ? (
                                    <button onClick={() => toggleRevealMobile(key)} className="text-warning p-0.5 hover:bg-[var(--warning-light)] rounded">
                                      {revealedMobiles[key] ? <EyeOff size={11} /> : <Eye size={11} />}
                                    </button>
                                  ) : null;
                                })()}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Second Row of Cards (Address & Demographics + Recent Activity) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                    {/* Card 5: Address & Demographics */}
                    <div className="bg-surface rounded-xl border border-border shadow-2xs hover:shadow-sm transition-all p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-3 border-b border-border pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-danger text-white flex items-center justify-center font-bold shadow-xs">
                              <MapPin size={15} />
                            </div>
                            <h3 className="font-extrabold text-xs text-main">Address & Demographics</h3>
                          </div>
                          {!editMode && canEditStudents && !isCashier && (
                            <button onClick={handleEdit} className="text-[11px] font-bold text-danger hover:text-danger flex items-center gap-1">
                              <Edit size={11} /> Edit
                            </button>
                          )}
                        </div>

                        <div className="space-y-2 text-[11px]">
                          <div className="flex justify-between items-start gap-2">
                            <span className="text-muted-text font-semibold shrink-0">Address</span>
                            {editMode ? (
                              <textarea
                                value={editData.student_address || ''}
                                onChange={(e) => updateEditField('student_address', e.target.value)}
                                className="w-full px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right"
                                rows={2}
                              />
                            ) : (
                              <span className="font-bold text-main text-right truncate max-w-[130px]" title={editData.student_address || selectedStudent?.student_address}>
                                {editData.student_address || selectedStudent?.student_address || '-'}
                              </span>
                            )}
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">City / Village</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.city_village || ''}
                                onChange={(e) => updateEditField('city_village', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28"
                              />
                            ) : (
                              <span className="font-bold text-main">{editData.city_village || selectedStudent?.city_village || '-'}</span>
                            )}
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Mandal</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.mandal_name || ''}
                                onChange={(e) => updateEditField('mandal_name', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28"
                              />
                            ) : (
                              <span className="font-bold text-main">{editData.mandal_name || selectedStudent?.mandal_name || '-'}</span>
                            )}
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">District</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.district || ''}
                                onChange={(e) => updateEditField('district', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28"
                              />
                            ) : (
                              <span className="font-bold text-main">{editData.district || selectedStudent?.district || '-'}</span>
                            )}
                          </div>

                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Category / Caste</span>
                            <span className="font-bold text-main">
                              {resolveStudentCaste(selectedStudent).categoryName || resolveStudentCaste(selectedStudent).legacyCaste || '-'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card 6: Recent Activity */}
                    <div className="bg-surface rounded-xl border border-border shadow-2xs hover:shadow-sm transition-all p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-3 border-b border-border pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold shadow-xs">
                              <History size={15} />
                            </div>
                            <h3 className="font-extrabold text-xs text-main">Recent Activity</h3>
                          </div>
                          <button
                            onClick={() => setActiveStudentTab('history')}
                            className="text-[11px] font-bold text-primary hover:text-primary flex items-center gap-1"
                          >
                            <span>View All</span>
                            <span>&rarr;</span>
                          </button>
                        </div>

                        <div className="space-y-2.5 text-[11px]">
                          <div className="flex items-start gap-2.5">
                            <div className="w-2 h-2 rounded-full bg-success mt-1 shrink-0"></div>
                            <div>
                              <p className="font-extrabold text-main">Profile updated</p>
                              <p className="text-[10px] font-semibold text-muted-text">Recent record synced</p>
                            </div>
                          </div>
                          <div className="flex items-start gap-2.5">
                            <div className="w-2 h-2 rounded-full bg-primary mt-1 shrink-0"></div>
                            <div>
                              <p className="font-extrabold text-main">Admission verified</p>
                              <p className="text-[10px] font-semibold text-muted-text">Core parameters confirmed</p>
                            </div>
                          </div>
                          <div className="flex items-start gap-2.5">
                            <div className="w-2 h-2 rounded-full bg-secondary mt-1 shrink-0"></div>
                            <div>
                              <p className="font-extrabold text-main">Account active</p>
                              <p className="text-[10px] font-semibold text-muted-text">Credentials created</p>
                            </div>
                          </div>

                          {/* Hidden QR container */}
                          {selectedStudent?.admission_number && (
                            <div id={`student-qr-${selectedStudent.admission_number}`} className="hidden">
                              <QRCodeSVG
                                value={`${window.location.origin}/qr/${activeQrToken || selectedStudent.qr_token || selectedStudent.admission_number}`}
                                size={120}
                                level="M"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card 7: Admission & Summary */}
                    <div className="bg-surface rounded-xl border border-border shadow-2xs hover:shadow-sm transition-all p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-3 border-b border-border pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-primary text-white flex items-center justify-center font-bold shadow-xs">
                              <Award size={15} />
                            </div>
                            <h3 className="font-extrabold text-xs text-main">Admission & Summary</h3>
                          </div>
                          {!editMode && canEditStudents && !isCashier && (
                            <button onClick={handleEdit} className="text-[11px] font-bold text-primary hover:text-primary flex items-center gap-1">
                              <Edit size={11} /> Edit
                            </button>
                          )}
                        </div>

                        <div className="space-y-2 text-[11px]">
                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Overall Status</span>
                            {editMode ? (
                              <select
                                value={editData.certificates_status || selectedStudent?.certificates_status || 'Pending'}
                                onChange={(e) => updateEditField('certificates_status', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold bg-surface focus:ring-1 focus:ring-primary outline-none"
                              >
                                <option value="Verified">Verified</option>
                                <option value="Unverified">Unverified</option>
                                <option value="Temporary">Temporary</option>
                                <option value="Pending">Pending</option>
                                <option value="Partial">Partial</option>
                                <option value="Originals Returned">Originals Returned</option>
                                <option value="Not Required">Not Required</option>
                              </select>
                            ) : (() => {
                              const courseLevel = getCourseType(
                                selectedStudent?.course_level || selectedStudent?.student_data?.course_level || selectedStudent?.course || selectedStudent?.student_data?.course
                              ) || 'UG';
                              const typeKey = (courseLevel || 'UG').toLowerCase();
                              const certItems = (certificateConfig && certificateConfig[typeKey]) || sharedCertificateConfig[typeKey] || [];
                              const statusToShow = computeOverallCertificateStatus(selectedStudent, certItems);
                              const isCertPending = String(statusToShow).toLowerCase() === 'pending' || String(statusToShow).toLowerCase().includes('pending');
                              const certBadgeClass = isCertPending ? 'bg-[var(--danger-light)] text-danger border border-[var(--danger-light)]' : getCertificateBadgeClass(statusToShow);
                              return (
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black border ${certBadgeClass}`}>
                                  {statusToShow}
                                </span>
                              );
                            })()}
                          </div>

                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-1.5">
                              <span className="text-muted-text font-semibold">Quota</span>
                              {canEditQuota && (
                                <span className="text-[9px] font-extrabold text-secondary bg-[var(--primary-light)] px-1.5 py-0.5 rounded-full border border-[var(--primary-light)]">
                                  Super Admin
                                </span>
                              )}
                            </div>
                            {editMode ? (
                              canEditQuota ? (
                                <select
                                  value={editData.stud_type || selectedStudent?.stud_type || ''}
                                  onChange={(e) => updateEditField('stud_type', e.target.value)}
                                  disabled={studentQuotasLoading}
                                  className="px-1.5 py-0.5 border border-[var(--primary-light)] rounded text-[11px] font-bold bg-[var(--primary-light)] text-secondary focus:ring-1 focus:ring-secondary outline-none max-w-[160px]"
                                  title="Edit Quota (Super Admin Only)"
                                >
                                  <option value="">Select Quota</option>
                                  {quotaOptions.map((quota) => (
                                    <option key={quota.id || quota.code} value={quota.code}>
                                      {quota.name ? `${quota.name} (${quota.code})` : quota.code}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <div className="flex items-center gap-1" title="Only Super Admin can edit Quota">
                                  <Lock size={10} className="text-muted-text" />
                                  <span className="font-extrabold text-muted-text font-mono text-[11px]">
                                    {editData.stud_type || selectedStudent?.stud_type || '-'}
                                  </span>
                                </div>
                              )
                            ) : (
                              <span className="font-extrabold text-secondary font-mono">
                                {editData.stud_type || selectedStudent?.stud_type || '-'}
                              </span>
                            )}
                          </div>

                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Scholarship</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.scholar_status || ''}
                                onChange={(e) => updateEditField('scholar_status', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-28"
                              />
                            ) : (() => {
                              const sStatus = editData.scholar_status || selectedStudent?.scholar_status || 'Regular';
                              const isPend = String(sStatus).toLowerCase().includes('pending');
                              return (
                                <span className={`font-bold capitalize ${isPend ? 'px-2 py-0.5 rounded-full text-[10px] font-black bg-[var(--danger-light)] text-danger border border-[var(--danger-light)]' : 'text-main'}`}>
                                  {sStatus}
                                </span>
                              );
                            })()}
                          </div>

                          <div className="flex justify-between items-center">
                            <span className="text-muted-text font-semibold">Admission Date</span>
                            {editMode ? (
                              <input
                                type="date"
                                value={editData.admission_date ? editData.admission_date.split('T')[0] : ''}
                                onChange={(e) => updateEditField('admission_date', e.target.value)}
                                className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold bg-surface"
                              />
                            ) : (
                              <span className="font-bold text-main font-mono">
                                {formatDate(editData.admission_date || selectedStudent?.admission_date)}
                              </span>
                            )}
                          </div>

                          <div className="flex justify-between items-start gap-2">
                            <span className="text-muted-text font-semibold shrink-0">Previous College</span>
                            {editMode ? (
                              <input
                                type="text"
                                value={editData.previous_college || ''}
                                onChange={(e) => updateEditField('previous_college', e.target.value)}
                                className="w-full px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right"
                              />
                            ) : (
                              <span className="font-bold text-main text-right truncate max-w-[130px]" title={editData.previous_college || selectedStudent?.previous_college}>
                                {editData.previous_college || selectedStudent?.previous_college || '-'}
                              </span>
                            )}
                          </div>

                          {(studentBranchHasSections || getStudentSection(editData, selectedStudent)) && (
                            <div className="flex justify-between items-center">
                              <span className="text-muted-text font-semibold">Section</span>
                              {editMode ? (
                                studentSectionOptions && studentSectionOptions.length > 0 ? (
                                  <select
                                    value={getStudentSection(editData, selectedStudent) || ''}
                                    onChange={(e) => updateEditField('section', e.target.value)}
                                    className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right"
                                  >
                                    <option value="">Select Section</option>
                                    {studentSectionOptions.map((sec) => (
                                      <option key={sec} value={sec}>{sec}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={editData.section !== undefined ? editData.section : (editData.Section !== undefined ? editData.Section : (selectedStudent?.section || ''))}
                                    onChange={(e) => updateEditField('section', e.target.value)}
                                    placeholder="e.g. A"
                                    className="px-1.5 py-0.5 border border-border-strong rounded text-[11px] font-bold text-right w-24"
                                  />
                                )
                              ) : (
                                <span className="font-bold text-main">{getStudentSection(editData, selectedStudent) || '-'}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card 8: Program Certificates Checklist */}
                    <div className="bg-surface rounded-xl border border-border shadow-2xs hover:shadow-sm transition-all p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-3 border-b border-border pb-2.5">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-success text-white flex items-center justify-center font-bold shadow-xs">
                              <CheckCircle size={15} />
                            </div>
                            <h3 className="font-extrabold text-xs text-main">Certificates Checklist</h3>
                          </div>
                          {!editMode && canEditStudents && !isCashier && (
                            <button onClick={handleEdit} className="text-[11px] font-bold text-success hover:text-success flex items-center gap-1">
                              <Edit size={11} /> Edit
                            </button>
                          )}
                        </div>

                        <div className="space-y-2 text-[11px]">
                          {(() => {
                            const courseLvl = getCourseType(
                              (editMode ? (editData?.course_level || editData?.course) : null) ||
                              selectedStudent?.course_level ||
                              selectedStudent?.student_data?.course_level ||
                              selectedStudent?.course ||
                              selectedStudent?.student_data?.course
                            ) || 'UG';
                            const typeKey = (courseLvl || 'UG').toLowerCase();
                            const certItems = (certificateConfig && certificateConfig[typeKey]) || sharedCertificateConfig[typeKey] || [];
                            const certList = certItems.map(c => ({
                              key: c.id || c.key,
                              id: c.id || c.key,
                              label: c.name || c.label,
                              name: c.name || c.label,
                              required: c.required !== false,
                              options: c.options || []
                            }));

                            if (!certList || certList.length === 0) {
                              return (
                                <div className="text-muted-text italic text-center py-2">
                                  No certificates configured.
                                </div>
                              );
                            }

                            return certList.map((cert) => {
                              const rawVal = editData[cert.key] !== undefined
                                ? editData[cert.key]
                                : getCertificateValue(editMode ? editData : selectedStudent, cert);
                              const cellInfo = formatCertificateCell(rawVal);
                              const currentCertVal = cellInfo.text;

                              // Extract configured options from Settings
                              const configuredOptions = (cert.options || [])
                                .map(opt => (typeof opt === 'object' ? opt.value : opt))
                                .map(opt => typeof opt === 'string' ? opt.split(/[\u0001\x01]/)[0].trim() : opt)
                                .filter(Boolean);

                              const baseOptions = configuredOptions.length > 0
                                ? ['No', ...configuredOptions]
                                : ['No', 'Yes'];

                              const selectOptions = Array.from(new Set(
                                currentCertVal && !baseOptions.includes(currentCertVal)
                                  ? [...baseOptions, currentCertVal]
                                  : baseOptions
                              ));

                              return (
                                <div
                                  key={cert.key}
                                  className="flex items-center justify-between gap-1 py-1 border-b border-border last:border-0"
                                >
                                  <div className="flex items-center gap-1 min-w-0">
                                    <span className="font-semibold text-sub truncate max-w-[140px]" title={cert.label}>
                                      {cert.label}
                                    </span>
                                    {cert.required && (
                                      <span className="text-[9px] text-danger font-bold" title="Required">*</span>
                                    )}
                                  </div>

                                  {editMode ? (
                                    <select
                                      value={currentCertVal}
                                      onChange={(e) => updateCertificateStatus(cert.key, e.target.value)}
                                      className="text-[10px] font-bold border border-border-strong rounded px-1.5 py-0.5 bg-surface focus:ring-1 focus:ring-success outline-none shrink-0"
                                    >
                                      {selectOptions.map((opt) => (
                                        <option key={opt} value={opt}>{opt}</option>
                                      ))}
                                    </select>
                                  ) : (() => {
                                      const isPendCert = String(currentCertVal).toLowerCase() === 'pending' || String(currentCertVal).toLowerCase() === 'no';
                                      const cBadgeClass = isPendCert ? 'bg-[var(--danger-light)] text-danger border border-[var(--danger-light)]' : cellInfo.badgeClass;
                                      return (
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 border ${cBadgeClass}`}
                                        >
                                          {currentCertVal}
                                        </span>
                                      );
                                    })()}
                                </div>
                              );
                            });
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>

                  </div>
              )}

              {/* Other Tabs Rendering (Keep exact functionality) */}
              {activeStudentTab === 'registration' && canViewField('registration_status') && (() => {
                const studentData = selectedStudent.student_data || {};
                const currentYear = selectedStudent.current_year || studentData.current_year;
                const currentSem = selectedStudent.current_semester || studentData.current_semester;

                const isStudentVerified = isStudentMobileVerifiedForCycle(studentData, currentYear, currentSem);
                const isParentVerified = isParentMobileVerifiedForCycle(studentData, currentYear, currentSem);
                const isVerificationComplete = isVerificationCompleteForCycle(studentData, currentYear, currentSem);

                const regCourseLevel = getCourseType(
                  selectedStudent?.course_level || studentData?.course_level || selectedStudent?.course || studentData?.course
                ) || 'UG';
                const regCertItems = (certificateConfig && certificateConfig[regCourseLevel.toLowerCase()]) || sharedCertificateConfig[regCourseLevel.toLowerCase()] || [];
                const computedCertStatus = computeOverallCertificateStatus(selectedStudent, regCertItems);
                const rawCertStatus = (selectedStudent.certificates_status || studentData.certificates_status || '').toLowerCase();
                const isRawUnverified = !rawCertStatus || rawCertStatus === 'unverified' || rawCertStatus === 'not verified' || rawCertStatus === 'pending';
                const certStatus = (isRawUnverified && (computedCertStatus === 'Verified' || computedCertStatus === 'Temporary'))
                  ? computedCertStatus.toLowerCase()
                  : rawCertStatus;
                const isCertComplete = isCertificatesStatusComplete(certStatus);
                const isCertTemporary = isCertificatesStatusTemporary(certStatus);

                const feeStatus = (selectedStudent.fee_status || studentData.fee_status || '').toLowerCase();
                const isFeeComplete = ['no due', 'no_due', 'permitted', 'completed', 'nodue'].some(s => feeStatus.includes(s));

                const isPromotionComplete = isPromotionCompleteForCycle(studentData, currentYear, currentSem);

                const optSet = new Set(Array.isArray(regOptionalStages) ? regOptionalStages : []);
                const programYear = resolveRegistrationBranchYear(
                  selectedStudent.branch || studentData.branch,
                  selectedStudent.current_year || studentData.current_year
                );
                const isScholarshipOptional = optSet.has('scholarship');

                const scholarStatus = getRegistrationScholarshipStatus(scholarshipData, { ...selectedStudent, ...studentData }, regOptionalStages, registrationStageConfig);
                const scholarshipCtx = resolveRegistrationScholarshipDisplay(scholarshipData, { ...selectedStudent, ...studentData }, regOptionalStages, registrationStageConfig);
                const isScholarshipComplete = scholarshipCtx.satisfied;

                const registrationStages = computeRegistrationStageDisplays({ ...selectedStudent, ...studentData }, scholarshipData, regOptionalStages, registrationStageConfig);
                const resolvedOverallStatus = resolveRegistrationOverallStatus(registrationStages.overallStatus, selectedStudent.registration_status);
                const isRegistrationComplete = resolvedOverallStatus === 'completed';
                const isRegistrationTemporary = resolvedOverallStatus === 'Temporary';

                const studentMobile = selectedStudent.student_mobile || studentData.student_mobile;
                const parentMobile = selectedStudent.parent_mobile1 || studentData.parent_mobile1;
                const canVerifyMobile = canViewField('registration_status');

                const StatusBadge = ({ completed, optional = false, text }) => {
                  const display = completed ? 'Completed' : (text ? formatScholarshipStatusDisplay(text) : '—');
                  return (
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      completed ? 'bg-[var(--success-light)] text-success' : optional ? 'bg-[var(--primary-light)] text-primary border border-[var(--primary-light)]' : 'bg-background text-main'
                    }`}>
                      {display}
                      {optional && !completed && <span className="text-[10px] opacity-75">(optional)</span>}
                    </span>
                  );
                };

                return (
                  <div className="space-y-6">
                    <div className={`rounded-2xl p-6 border ${
                      isRegistrationComplete ? 'bg-[var(--success-light)] border-[var(--success-light)]' : isRegistrationTemporary ? 'bg-[var(--warning-light)] border-[var(--warning-light)]' : 'bg-surface border-border shadow-sm'
                    }`}>
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-lg font-bold text-main">Registration Status</h3>
                          <p className="text-sm text-muted-text mt-1">Overall registration completion based on all stages</p>
                        </div>
                        <div className={`px-4 py-2 rounded-xl font-bold text-base flex items-center gap-2 ${
                          isRegistrationComplete ? 'bg-[var(--success-light)] text-success' : isRegistrationTemporary ? 'bg-[var(--warning-light)] text-warning' : 'bg-[var(--warning-light)] text-warning'
                        }`}>
                          {isRegistrationComplete ? <><CheckCircle size={20} /> Completed</> : isRegistrationTemporary ? <><AlertTriangle size={20} /> Temporary</> : 'Pending'}
                        </div>
                      </div>
                    </div>

                    {/* Registration Stages Stepper Indicator (5 Stages) */}
                    <div className="bg-surface rounded-2xl border border-border p-5 shadow-2xs overflow-x-auto">
                      <div className="flex items-center justify-between min-w-[580px] max-w-4xl mx-auto relative">
                        {/* Step 1 Indicator */}
                        <div className="flex flex-col items-center gap-1.5 relative z-10">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs transition-all shadow-md ${
                            isVerificationComplete ? 'bg-success text-white ring-4 ring-[var(--success-light)]' : 'bg-sidebar text-white ring-4 ring-border-strong'
                          }`}>
                            {isVerificationComplete ? <CheckCircle size={18} strokeWidth={2.5} /> : <span>1</span>}
                          </div>
                          <span className="text-[11px] font-extrabold text-main">Stage 1</span>
                          <span className="text-[9px] font-bold text-muted-text">Mobile Verification</span>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            isVerificationComplete ? 'bg-[var(--success-light)] text-success' : 'bg-[var(--warning-light)] text-warning'
                          }`}>
                            {isVerificationComplete ? 'Completed' : 'Pending'}
                          </span>
                        </div>

                        {/* Connector 1 -> 2 */}
                        <div className="flex-1 h-1 mx-2 rounded-full overflow-hidden bg-background">
                          <div className={`h-full transition-all duration-500 ${isVerificationComplete ? 'bg-success' : 'bg-background'}`}></div>
                        </div>

                        {/* Step 2 Indicator */}
                        <div className="flex flex-col items-center gap-1.5 relative z-10">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs transition-all shadow-md ${
                            isCertComplete ? 'bg-success text-white ring-4 ring-[var(--success-light)]' : 'bg-sidebar text-white ring-4 ring-border-strong'
                          }`}>
                            {isCertComplete ? <CheckCircle size={18} strokeWidth={2.5} /> : <span>2</span>}
                          </div>
                          <span className="text-[11px] font-extrabold text-main">Stage 2</span>
                          <span className="text-[9px] font-bold text-muted-text">Certificate Status</span>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            isCertComplete ? 'bg-[var(--success-light)] text-success' : 'bg-[var(--warning-light)] text-warning'
                          }`}>
                            {isCertComplete ? 'Completed' : (isCertTemporary ? 'Temporary' : (certStatus || 'Pending'))}
                          </span>
                        </div>

                        {/* Connector 2 -> 3 */}
                        <div className="flex-1 h-1 mx-2 rounded-full overflow-hidden bg-background">
                          <div className={`h-full transition-all duration-500 ${isCertComplete && isFeeComplete ? 'bg-success' : 'bg-background'}`}></div>
                        </div>

                        {/* Step 3 Indicator */}
                        <div className="flex flex-col items-center gap-1.5 relative z-10">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs transition-all shadow-md ${
                            isFeeComplete ? 'bg-success text-white ring-4 ring-[var(--success-light)]' : 'bg-sidebar text-white ring-4 ring-border-strong'
                          }`}>
                            {isFeeComplete ? <CheckCircle size={18} strokeWidth={2.5} /> : <span>3</span>}
                          </div>
                          <span className="text-[11px] font-extrabold text-main">Stage 3</span>
                          <span className="text-[9px] font-bold text-muted-text">Fee Payment</span>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            isFeeComplete ? 'bg-[var(--success-light)] text-success' : 'bg-[var(--warning-light)] text-warning'
                          }`}>
                            {isFeeComplete ? 'Completed' : (feeStatus || 'Pending')}
                          </span>
                        </div>

                        {/* Connector 3 -> 4 */}
                        <div className="flex-1 h-1 mx-2 rounded-full overflow-hidden bg-background">
                          <div className={`h-full transition-all duration-500 ${isFeeComplete && isScholarshipComplete ? 'bg-success' : 'bg-background'}`}></div>
                        </div>

                        {/* Step 4 Indicator */}
                        <div className="flex flex-col items-center gap-1.5 relative z-10">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs transition-all shadow-md ${
                            isScholarshipComplete ? 'bg-success text-white ring-4 ring-[var(--success-light)]' : 'bg-sidebar text-white ring-4 ring-border-strong'
                          }`}>
                            {isScholarshipComplete ? <CheckCircle size={18} strokeWidth={2.5} /> : <span>4</span>}
                          </div>
                          <span className="text-[11px] font-extrabold text-main">Stage 4</span>
                          <span className="text-[9px] font-bold text-muted-text">Scholarship Status</span>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            isScholarshipComplete ? 'bg-[var(--success-light)] text-success' : 'bg-[var(--warning-light)] text-warning'
                          }`}>
                            {isScholarshipComplete ? 'Completed' : (scholarStatus || 'Pending')}
                          </span>
                        </div>

                        {/* Connector 4 -> 5 */}
                        <div className="flex-1 h-1 mx-2 rounded-full overflow-hidden bg-background">
                          <div className={`h-full transition-all duration-500 ${isScholarshipComplete && isPromotionComplete ? 'bg-success' : 'bg-background'}`}></div>
                        </div>

                        {/* Step 5 Indicator */}
                        <div className="flex flex-col items-center gap-1.5 relative z-10">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs transition-all shadow-md ${
                            isPromotionComplete ? 'bg-success text-white ring-4 ring-[var(--success-light)]' : 'bg-sidebar text-white ring-4 ring-border-strong'
                          }`}>
                            {isPromotionComplete ? <CheckCircle size={18} strokeWidth={2.5} /> : <span>5</span>}
                          </div>
                          <span className="text-[11px] font-extrabold text-main">Stage 5</span>
                          <span className="text-[9px] font-bold text-muted-text">Academic Promotion</span>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            isPromotionComplete ? 'bg-[var(--success-light)] text-success' : 'bg-[var(--warning-light)] text-warning'
                          }`}>
                            {isPromotionComplete ? 'Completed' : 'Pending'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <h4 className="text-xs font-black text-main uppercase tracking-wider">Registration Stage Details</h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {/* Stage 1: Mobile Verification */}
                      <div className="bg-surface rounded-2xl border border-border shadow-2xs p-4 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 rounded-xl shrink-0 bg-primary text-white shadow-xs">
                                <MessageSquare size={18} />
                              </div>
                              <div>
                                <span className="bg-[var(--primary-light)] text-primary text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider">Stage 1</span>
                                <h5 className="font-extrabold text-sm text-main mt-0.5">Mobile Verification</h5>
                              </div>
                            </div>
                            <StatusBadge completed={isVerificationComplete} optional={optSet.has('verification')} />
                          </div>

                          <p className="text-xs text-muted-text">Send OTP to student or parent mobile for this semester</p>

                          <div className="bg-[var(--background)]/80 p-3 rounded-xl border border-border text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Student Mobile:</span>
                              <span className={`font-bold flex items-center gap-1 ${isStudentVerified ? 'text-success' : 'text-danger'}`}>
                                {isStudentVerified ? <CheckCircle size={13} /> : <X size={13} />}
                                {studentMobile || 'No number'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Parent Mobile:</span>
                              <span className={`font-bold flex items-center gap-1 ${isParentVerified ? 'text-success' : 'text-danger'}`}>
                                {isParentVerified ? <CheckCircle size={13} /> : <X size={13} />}
                                {parentMobile || 'No number'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {canVerifyMobile && (
                          <button
                            type="button"
                            onClick={() => setShowVerificationModal(true)}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary-hover transition-colors shadow-xs active:scale-95"
                          >
                            <Shield size={14} />
                            {isVerificationComplete ? 'View / Re-verify' : 'Verify with OTP'}
                          </button>
                        )}
                      </div>

                      {/* Stage 2: Certificate Status */}
                      <div className="bg-surface rounded-2xl border border-border shadow-2xs p-4 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 rounded-xl shrink-0 bg-secondary text-white shadow-xs">
                                <FileText size={18} />
                              </div>
                              <div>
                                <span className="bg-[var(--primary-light)] text-secondary text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider">Stage 2</span>
                                <h5 className="font-extrabold text-sm text-main mt-0.5">Certificate Status</h5>
                              </div>
                            </div>
                            <StatusBadge completed={isCertComplete} optional={optSet.has('certificates')} text={isCertTemporary ? 'Temporary' : certStatus} />
                          </div>

                          <p className="text-xs text-muted-text">Verification of student certificates & credentials</p>

                          <div className="bg-[var(--background)]/80 p-3 rounded-xl border border-border text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Current Status:</span>
                              <span className="font-extrabold text-main capitalize">{certStatus || 'Pending'}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Requirement:</span>
                              <span className="font-semibold text-sub">{optSet.has('certificates') ? 'Optional' : 'Mandatory'}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Stage 3: Fee Payment */}
                      <div className="bg-surface rounded-2xl border border-border shadow-2xs p-4 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 rounded-xl shrink-0 bg-warning text-white shadow-xs">
                                <CreditCard size={18} />
                              </div>
                              <div>
                                <span className="bg-[var(--warning-light)] text-warning text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider">Stage 3</span>
                                <h5 className="font-extrabold text-sm text-main mt-0.5">Fee Payment</h5>
                              </div>
                            </div>
                            <StatusBadge completed={isFeeComplete} optional={optSet.has('fee')} text={feeStatus} />
                          </div>

                          <p className="text-xs text-muted-text">Tuition & fee payment status verification</p>

                          <div className="bg-[var(--background)]/80 p-3 rounded-xl border border-border text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Fee Clearance:</span>
                              <span className="font-extrabold text-main capitalize">{feeStatus || 'Pending'}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Requirement:</span>
                              <span className="font-semibold text-sub">{optSet.has('fee') ? 'Optional' : 'Mandatory'}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Stage 4: Scholarship Status */}
                      <div className="bg-surface rounded-2xl border border-border shadow-2xs p-4 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 rounded-xl shrink-0 bg-primary text-white shadow-xs">
                                <Award size={18} />
                              </div>
                              <div>
                                <span className="bg-[var(--primary-light)] text-primary text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider">Stage 4</span>
                                <h5 className="font-extrabold text-sm text-main mt-0.5">Scholarship Status</h5>
                              </div>
                            </div>
                            <StatusBadge completed={isScholarshipComplete} optional={isScholarshipOptional} text={scholarStatus} />
                          </div>

                          <p className="text-xs text-muted-text">Scholarship registration and entitlement verification</p>

                          <div className="bg-[var(--background)]/80 p-3 rounded-xl border border-border text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Scholarship Status:</span>
                              <span className="font-extrabold text-main capitalize">{scholarStatus || 'Pending'}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Requirement:</span>
                              <span className="font-semibold text-sub">{isScholarshipOptional ? 'Optional' : 'Mandatory'}</span>
                            </div>
                          </div>
                        </div>

                        {canViewScholarship && (
                          <button
                            type="button"
                            onClick={() => setActiveStudentTab('scholarship')}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary-hover transition-colors shadow-xs active:scale-95"
                          >
                            <Award size={14} />
                            Manage Scholarship
                          </button>
                        )}
                      </div>

                      {/* Stage 5: Academic Promotion */}
                      <div className="bg-surface rounded-2xl border border-border shadow-2xs p-4 flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 rounded-xl shrink-0 bg-primary text-white shadow-xs">
                                <GraduationCap size={18} />
                              </div>
                              <div>
                                <span className="bg-[var(--primary-light)] text-primary text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider">Stage 5</span>
                                <h5 className="font-extrabold text-sm text-main mt-0.5">Academic Promotion</h5>
                              </div>
                            </div>
                            <StatusBadge completed={isPromotionComplete} optional={optSet.has('promotion')} />
                          </div>

                          <p className="text-xs text-muted-text">Yearly academic promotion & semester transition status</p>

                          <div className="bg-[var(--background)]/80 p-3 rounded-xl border border-border text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Current Year / Sem:</span>
                              <span className="font-extrabold text-main">{currentYear} Year / {currentSem} Sem</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-muted-text font-semibold">Promotion Status:</span>
                              <span className="font-semibold text-sub">{isPromotionComplete ? 'Promoted' : 'Pending'}</span>
                            </div>
                          </div>
                        </div>

                        {canViewMeritStatus && (
                          <button
                            type="button"
                            onClick={() => setActiveStudentTab('merit_status')}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary-hover transition-colors shadow-xs active:scale-95"
                          >
                            <GraduationCap size={14} />
                            View Merit & Promotion
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {activeStudentTab === 'attendance' && (
                <StudentAttendanceTab student={selectedStudent} />
              )}

              {activeStudentTab === 'sms_tracking' && (
                <StudentSmsTab student={selectedStudent} />
              )}

              {activeStudentTab === 'scholarship' && canViewScholarship && (
                <StudentScholarshipHistoryTab
                  student={selectedStudent}
                  readOnly={!canEditScholarship}
                  canEditFeeStatus={((canEditStudents && canEditField('fee_status')) || isCashier) && (!frozenBatches[selectedStudent?.batch]?.includes("ALL") && !frozenBatches[selectedStudent?.batch]?.includes("fee_status"))}
                  registrationOptionalStages={regOptionalStages}
                  onUpdated={(data) => {
                    setScholarshipData(data);
                    const status = getCurrentScholarshipStatus(data, data?.student || selectedStudent);
                    setSelectedStudent((prev) => (prev ? {
                      ...prev,
                      scholar_status: status,
                      ...(data?.student?.caste ? { caste: data.student.caste } : {}),
                      ...(data?.student?.fee_status ? { fee_status: data.student.fee_status } : {}),
                      ...(data?.student?.permit_ending_date ? { permit_ending_date: data.student.permit_ending_date } : {}),
                      ...(data?.student?.permit_remarks ? { permit_remarks: data.student.permit_remarks } : {})
                    } : prev));
                    invalidateStudents();
                  }}
                />
              )}

              {activeStudentTab === 'transport_hostel' && (
                <StudentTransportHostelTab student={selectedStudent} />
              )}

              {activeStudentTab === 'merit_status' && canViewMeritStatus && (
                <StudentMeritStatusTab
                  student={selectedStudent}
                  readOnly={isCashier || !canEditMeritStatus}
                  onUpdated={(data) => {
                    const currentYear = Math.max(1, Number(data?.currentYear || selectedStudent?.current_year) || 1);
                    const currentMerit = data?.years?.find(entry => Number(entry.student_year) === currentYear)?.merit_status || '';
                    setSelectedStudent((prev) => (prev ? { ...prev, merit_status: currentMerit } : prev));
                    invalidateStudents();
                  }}
                />
              )}

              {activeStudentTab === 'history' && (
                <div className="bg-surface rounded-2xl border border-border shadow-sm flex flex-col flex-1 min-h-[400px] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border p-3 bg-[var(--background)]/50">
                    <div className="flex gap-2">
                      <button
                        onClick={() => setHistorySubTab('remarks')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                          historySubTab === 'remarks' ? 'bg-primary text-white shadow-md shadow-primary' : 'text-muted-text hover:bg-surface hover:text-primary'
                        }`}
                      >
                        <MessageSquare size={14} /> Remarks
                      </button>
                      <button
                        onClick={() => setHistorySubTab('audit')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                          historySubTab === 'audit' ? 'bg-primary text-white shadow-md shadow-primary' : 'text-muted-text hover:bg-surface hover:text-primary'
                        }`}
                      >
                        <History size={14} /> Edit History
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-hidden p-4">
                    {historySubTab === 'remarks' ? (
                      <StudentRemarksContent student={selectedStudent} canAddRemarks={canAddRemarks} canManageRemarks={canManageRemarks} />
                    ) : (
                      <StudentHistoryLogs student={selectedStudent} />
                    )}
                  </div>
                </div>
              )}

              {activeStudentTab === 'parent_activity' && selectedStudent?.id && (
                <ParentEngagementPanel studentId={selectedStudent.id} variant="tab" />
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      <StudentExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        filters={memoizedFilters}
        search={debouncedSearch}
        selectedAdmissionNumbers={Array.from(selectedAdmissionNumbers)}
        selectedStudents={students.filter((s) => selectedAdmissionNumbers.has(s.admission_number))}
        filterSummary={(() => {
          const parts = [];
          if (memoizedFilters.college) {
            const cMatch = colleges.find(
              (c) => String(c.id) === String(memoizedFilters.college) || c.name === memoizedFilters.college
            );
            parts.push(cMatch?.name || memoizedFilters.college);
          }
          if (memoizedFilters.level) parts.push(String(memoizedFilters.level).toUpperCase());
          if (memoizedFilters.course) {
            const pMatch = (quickFilterOptions.courses || []).find(
              (c) => String(c?.id) === String(memoizedFilters.course) || (c?.name || c) === memoizedFilters.course
            );
            parts.push(pMatch?.name || (typeof pMatch === 'string' ? pMatch : memoizedFilters.course));
          }
          if (memoizedFilters.branch) {
            const bMatch = (quickFilterOptions.branches || []).find(
              (b) => String(b?.id) === String(memoizedFilters.branch) || (b?.name || b) === memoizedFilters.branch
            );
            parts.push(bMatch?.name || (typeof bMatch === 'string' ? bMatch : memoizedFilters.branch));
          }
          if (memoizedFilters.batch) parts.push(`Batch ${memoizedFilters.batch}`);
          if (memoizedFilters.year) parts.push(`Year ${memoizedFilters.year}`);
          if (memoizedFilters.semester) parts.push(`Sem ${memoizedFilters.semester}`);
          if (memoizedFilters.section) parts.push(`Sec ${memoizedFilters.section}`);
          if (memoizedFilters.stud_type) parts.push(`Quota: ${memoizedFilters.stud_type}`);
          if (memoizedFilters.student_status) parts.push(String(memoizedFilters.student_status));
          if (debouncedSearch && debouncedSearch.trim()) parts.push(`Search: "${debouncedSearch.trim()}"`);
          return parts.length > 0 ? parts.join(' \u00B7 ') : 'All Students';
        })()}
        forms={forms}
        canViewField={(fieldKey) => (
          fieldKey === 'merit_status' ? showMeritColumn : canViewField(fieldKey)
        )}
        totalCount={totalStudents}
      />

      <BulkUploadModal
        isOpen={showBulkStudentUpload}
        onClose={() => setShowBulkStudentUpload(false)}
        forms={forms}
        isLoadingForms={loadingForms}
        onUploadComplete={() => {
          refreshStudents(1);
        }}
      />

      {/* Permit Modal */}
      {
        showPermitModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4">
            <div className="bg-surface rounded-lg shadow-xl max-w-md w-full p-6">
              <h3 className="text-lg font-semibold text-main mb-4">Permit Information</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-sub mb-1">
                    Permit Ending Date <span className="text-danger">*</span>
                  </label>
                  <input
                    type="date"
                    value={permitEndingDate}
                    onChange={(e) => setPermitEndingDate(e.target.value)}
                    className="w-full px-3 py-2 border border-border-strong rounded-lg focus:ring-2 focus:ring-secondary focus:border-transparent outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-sub mb-1">
                    Remarks
                  </label>
                  <textarea
                    value={permitRemarks}
                    onChange={(e) => setPermitRemarks(e.target.value)}
                    rows="3"
                    className="w-full px-3 py-2 border border-border-strong rounded-lg focus:ring-2 focus:ring-secondary focus:border-transparent outline-none"
                    placeholder="Enter remarks for the permit"
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => {
                    setShowPermitModal(false);
                    setPendingFeeStatusChange(null);
                    setPendingPermitAdmissionNumber(null);
                    setPermitEndingDate('');
                    setPermitRemarks('');
                  }}
                  className="flex-1 px-4 py-2 border border-border-strong text-sub rounded-lg hover:bg-background transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    if (!permitEndingDate) {
                      toast.error('Please enter permit ending date');
                      return;
                    }
                    if (!permitRemarks || !permitRemarks.trim()) {
                      toast.error('Please enter permit remarks');
                      return;
                    }

                    // If this is from inline editing, save directly using the stored admission number
                    if (pendingFeeStatusChange === 'permitted' && pendingPermitAdmissionNumber) {
                      try {
                        await api.put(`/students/${pendingPermitAdmissionNumber}/fee-status`, {
                          fee_status: 'permitted',
                          permit_ending_date: permitEndingDate,
                          permit_remarks: permitRemarks
                        });
                        toast.success('Fee status updated successfully');
                        invalidateStudents();
                      } catch (error) {
                        toast.error(error.response?.data?.message || 'Failed to update fee status');
                      }
                      setEditingCell(null);
                      setCellEditValue('');
                    } else {
                      // Otherwise, this is from full student edit modal – just set status,
                      // handleSaveEdit will call the fee-status endpoint with permit data.
                      setEditFeeStatus('permitted');
                    }

                    setShowPermitModal(false);
                    setPendingFeeStatusChange(null);
                    setPendingPermitAdmissionNumber(null);
                  }}
                  className="flex-1 px-4 py-2 bg-secondary text-white rounded-lg hover:bg-secondary transition-colors"
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        )
      }

      <ManualRollNumberModal
        isOpen={showManualRollNumber}
        onClose={() => setShowManualRollNumber(false)}
        onUpdateComplete={() => refreshStudents()}
        initialFilters={{
          college: filters.college || '',
          batch: filters.batch || '',
          course: filters.course || '',
          branch: filters.branch || '',
        }}
        colleges={colleges}
        coursesWithLevels={coursesWithLevels}
      />

      {/* Rejoin Modal */}
      <RejoinModal
        isOpen={showRejoinModal}
        onClose={() => {
          setShowRejoinModal(false);
          setRejoinStudent(null);
          // Reset the student status in editData back to original
          if (selectedStudent) {
            setEditData(prev => ({
              ...prev,
              student_status: selectedStudent.student_status
            }));
          }
        }}
        student={rejoinStudent}
        onRejoinComplete={(updatedStudent) => {
          // Refresh the student list
          invalidateStudents();
          // Close the modal
          setShowRejoinModal(false);
          setRejoinStudent(null);
          // Close the student details modal if it's open
          setShowModal(false);
          setEditMode(false);
          setSelectedStudent(null);
        }}
      />

      {/* Bulk Password Results Modal */}
      {
        bulkPasswordState.isOpen && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4">
            <div className="bg-surface rounded-xl shadow-xl max-w-lg w-full p-6 animate-fade-in">
              <h3 className="text-xl font-bold text-main mb-4 flex items-center gap-2">
                <Key size={24} className="text-primary" />
                Bulk Password Operations
              </h3>

              {bulkPasswordState.processing ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                  <p className="text-sub">Processing password resets and sending SMS...</p>
                  <p className="text-xs text-muted-text mt-2">Please do not close this window.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div className="bg-background p-3 rounded-lg">
                      <div className="text-2xl font-bold text-main">{bulkPasswordState.summary?.total}</div>
                      <div className="text-xs text-muted-text">Total</div>
                    </div>
                    <div className="bg-[var(--success-light)] p-3 rounded-lg">
                      <div className="text-2xl font-bold text-success">{bulkPasswordState.summary?.success}</div>
                      <div className="text-xs text-success">Success</div>
                    </div>
                    <div className="bg-[var(--danger-light)] p-3 rounded-lg">
                      <div className="text-2xl font-bold text-danger">{bulkPasswordState.summary?.failed}</div>
                      <div className="text-xs text-danger">Failed</div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 mt-6">
                    <button
                      onClick={downloadBulkPasswordReport}
                      className="flex items-center justify-center gap-2 w-full py-2 bg-[var(--primary-light)] text-primary hover:bg-[var(--primary-light)] rounded-lg font-medium transition-colors"
                    >
                      <FileSpreadsheet size={18} />
                      Download Detailed Report
                    </button>
                    <button
                      onClick={() => setBulkPasswordState(prev => ({ ...prev, isOpen: false }))}
                      className="w-full py-2 bg-background text-sub hover:bg-background rounded-lg font-medium transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      }

      <StudentRemarksModal
        isOpen={showRemarksHistoryModal}
        onClose={() => setShowRemarksHistoryModal(false)}
        student={selectedStudent}
        canAddRemarks={canAddRemarks}
        canManageRemarks={canManageRemarks}
      />

      <MobileVerificationModal
        isOpen={showVerificationModal}
        onClose={() => setShowVerificationModal(false)}
        student={selectedStudent}
        onVerificationComplete={handleVerificationComplete}
      />

      {/* Student Photo Full Viewer Modal */}
      {showPhotoViewer && createPortal(
        <div
          className="fixed inset-0 z-[9999999] flex items-center justify-center p-4 bg-[var(--sidebar)]/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowPhotoViewer(false)}
        >
          <div
            className="relative w-full max-w-sm bg-surface rounded-3xl shadow-2xl border border-border overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-gradient-to-r from-[var(--background)] to-[var(--primary-light)]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--primary-light)] text-primary flex items-center justify-center shadow-xs">
                  <Eye size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-main">Student Photo</h3>
                  <p className="text-xs text-muted-text font-medium truncate max-w-[200px]">
                    {editData.student_name || selectedStudent?.student_name || 'Student'}
                    {(editData.admission_number || selectedStudent?.admission_number || selectedStudent?.pin_no) && ` • ${editData.admission_number || selectedStudent?.admission_number || selectedStudent?.pin_no}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPhotoViewer(false)}
                className="p-1.5 text-muted-text hover:text-sub hover:bg-background rounded-xl transition-colors"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Photo Display */}
            <div className="p-6 flex flex-col items-center justify-center bg-[var(--sidebar)]/5">
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-2xl overflow-hidden shadow-xl border-4 border-surface bg-sidebar flex items-center justify-center">
                {editData.student_photo && editData.student_photo !== '{}' && editData.student_photo !== null && editData.student_photo !== '' ? (
                  <img
                    src={getStaticFileUrlDirect(editData.student_photo)}
                    alt={editData.student_name || 'Student Photo'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-muted-text gap-2">
                    <User size={64} />
                    <span className="text-xs font-semibold text-muted-text">No Photo Uploaded</span>
                  </div>
                )}
              </div>
            </div>

            {/* Action Footer */}
            <div className="p-4 border-t border-border bg-[var(--background)]/60 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowPhotoViewer(false)}
                className="px-5 py-2.5 rounded-xl border border-border-strong hover:bg-surface text-sub text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                Close
              </button>

              {(editMode || canEditField('student_photo')) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPhotoViewer(false);
                    setPhotoUploadTab('file');
                    setShowPhotoUploadModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-md shadow-primary/20 transition-all cursor-pointer active:scale-95"
                >
                  <Camera size={14} />
                  Change Photo
                </button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      <StudentPhotoUploadModal
        isOpen={showPhotoUploadModal}
        onClose={() => setShowPhotoUploadModal(false)}
        student={selectedStudent}
        initialTab={photoUploadTab}
        onSuccess={(photoUrl) => {
          updateEditField('student_photo', photoUrl);
          setSelectedStudent((prev) => (prev ? { ...prev, student_photo: photoUrl } : prev));
          invalidateStudents();
        }}
      />
    </div >
  );
};

export default Students;