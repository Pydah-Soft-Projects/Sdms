import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  RefreshCw,
  ChevronRight,
  X,
  IndianRupee,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../config/api';
import useAuthStore from '../../store/authStore';
import { SkeletonBox } from '../../components/SkeletonLoader';

const formatMoney = (val) => {
  const num = Number(val ?? 0);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const isSupplyLikeExam = (exam, examType) => {
  const t = String(
    examType || exam?.openTypes?.[0] || exam?.allowedTypes?.[0] || exam?.type || '',
  ).toUpperCase();
  return t === 'SUPPLY' || t === 'IMPROVEMENT' || t === 'SPECIAL_SUPPLY';
};

const getAllowedExamTypes = (exam) => {
  const rawType = String(exam?.type || '').trim().toUpperCase();
  const openTypes = Array.isArray(exam?.openTypes)
    ? Array.from(
        new Set(
          exam.openTypes
            .map((t) => String(t || '').trim().toUpperCase())
            .filter(Boolean),
        ),
      )
    : [];
  const allowedTypes = Array.isArray(exam?.allowedTypes)
    ? Array.from(
        new Set(
          exam.allowedTypes
            .map((t) => String(t || '').trim().toUpperCase())
            .filter(Boolean),
        ),
      )
    : [];

  // EMS returns openTypes/allowedTypes as the types this student may enroll in.
  // `type` is only the exam's default and can differ from the student's eligible enrollment.
  if (openTypes.length > 0) return openTypes;
  if (allowedTypes.length > 0) return allowedTypes;
  return rawType ? [rawType] : ['REGULAR'];
};

const hasValidExamDate = (val) => {
  if (!val) return false;
  const s = String(val).trim().toUpperCase();
  if (!s || s === 'TBD' || s === 'TBA' || s === 'NULL' || s === 'UNDEFINED' || s === '—') {
    return false;
  }
  const d = new Date(val);
  return !Number.isNaN(d.getTime());
};

const hasReleasedTimetable = (exam) => {
  if (!exam) return false;
  const explicitFalse =
    exam.timetablePublished === false ||
    exam.timetableReleased === false ||
    exam.isTimetablePublished === false ||
    exam.isTimetableReleased === false ||
    String(exam.timetableStatus || '').toLowerCase() === 'draft' ||
    String(exam.timetableStatus || '').toLowerCase() === 'unpublished';
  if (explicitFalse) return false;

  const subjects = Array.isArray(exam.subjects) ? exam.subjects : [];
  return subjects.some((sub) => hasValidExamDate(sub?.examDate));
};

const getCannotApplyReason = (exam, eligibilityOverride) => {
  const explicitReason =
    exam?.applyBlockedReason ||
    exam?.cannotApplyReason ||
    exam?.eligibilityMessage ||
    exam?.reason ||
    (eligibilityOverride?.found && !eligibilityOverride.isEligible
      ? eligibilityOverride.blockedReason
      : null);
  if (explicitReason) return String(explicitReason);

  const now = Date.now();
  const start = exam?.applicationStartDate
    ? new Date(exam.applicationStartDate).getTime()
    : NaN;
  const end = exam?.applicationEndDate
    ? new Date(exam.applicationEndDate).getTime()
    : NaN;
  if (!Number.isNaN(start) && now < start) {
    return `Applications open on ${formatDate(exam.applicationStartDate)}.`;
  }
  if (!Number.isNaN(end) && now > end) {
    return `The application window closed on ${formatDate(exam.applicationEndDate)}.`;
  }
  return 'Applications are currently not open or eligible for this exam. Please check with the examination cell.';
};

const isExamPaymentConfirmed = (exam) => exam?.paymentStatus === 'PAID';

export default function StudentExamsAndFees() {
  const { user } = useAuthStore();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedExam, setSelectedExam] = useState(null);
  const [selectedTypes, setSelectedTypes] = useState({});
  const [supplySelections, setSupplySelections] = useState({});
  const [supplyPreviews, setSupplyPreviews] = useState({});
  const [previewLoadingId, setPreviewLoadingId] = useState(null);
  const [applyingId, setApplyingId] = useState(null);
  const [payingId, setPayingId] = useState(null);
  const [editingAppliedExamId, setEditingAppliedExamId] = useState(null);
  const [applyError, setApplyError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/examinations/my-exams-and-fees');
      setData(res.data);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to load exams and fees from EMS.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const paymentId = searchParams.get('paymentId');
    if (!paymentId) return;

    const paymentStatus = String(searchParams.get('status') || '').toUpperCase();
    window.history.replaceState({}, document.title, window.location.pathname);

    if (paymentStatus === 'FAILED' || paymentStatus === 'CANCELLED') {
      toast.error('Exam payment was cancelled or failed.');
      return;
    }
    if (paymentStatus && paymentStatus !== 'SUCCEEDED') {
      toast('Exam payment is awaiting gateway confirmation.');
      return;
    }

    api.post('/payments/confirm', { paymentId, paymentPurpose: 'EXAM' })
      .then(({ data: result }) => {
        if (result?.success && result?.status === 'SUCCEEDED') {
          toast.success('Exam payment confirmed.');
        } else {
          toast('Exam payment has not been confirmed yet.');
        }
      })
      .catch((err) => {
        toast.error(
          err?.response?.data?.error ||
            err?.response?.data?.message ||
            'Could not confirm exam payment.',
        );
      })
      .finally(() => {
        void loadData();
      });
  }, []);

  const openExamModal = (exam) => {
    setApplyError('');
    setEditingAppliedExamId(null);
    const allowed = getAllowedExamTypes(exam);
    const appType = String(exam.application?.examType || '').trim().toUpperCase();
    const defaultType =
      appType && allowed.includes(appType) ? appType : allowed[0] || exam.type;
    setSelectedTypes((prev) => ({
      ...prev,
      [exam.id]: defaultType,
    }));
    if (
      !supplySelections[exam.id] &&
      Array.isArray(exam.application?.selectedSubjectIds) &&
      exam.application.selectedSubjectIds.length > 0
    ) {
      setSupplySelections((prev) => ({
        ...prev,
        [exam.id]: exam.application.selectedSubjectIds,
      }));
    }
    setSelectedExam(exam);
  };

  const fetchPreview = async (examId, subjectIds, examType) => {
    if (!subjectIds || subjectIds.length === 0) {
      setSupplyPreviews((prev) => {
        const copy = { ...prev };
        delete copy[examId];
        return copy;
      });
      return;
    }
    setPreviewLoadingId(examId);
    try {
      const res = await api.get(`/examinations/my-exams/${examId}/fee-preview`, {
        params: {
          subjectIds: subjectIds.join(','),
          examType,
        },
      });
      setSupplyPreviews((prev) => ({ ...prev, [examId]: res.data }));
    } catch {
      // ignore preview error
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const getActiveExamType = (exam) => {
    const allowed = getAllowedExamTypes(exam);
    const selected = String(selectedTypes[exam.id] || '').trim().toUpperCase();
    return allowed.includes(selected) ? selected : allowed[0] || exam.type;
  };

  const handleToggleSupplySubject = async (exam, subjectId) => {
    const activeType = getActiveExamType(exam);
    const current = supplySelections[exam.id] || [];
    const next = current.includes(subjectId)
      ? current.filter((id) => id !== subjectId)
      : [...current, subjectId];
    setSupplySelections((prev) => ({ ...prev, [exam.id]: next }));
    await fetchPreview(exam.id, next, activeType);
  };

  const handleChangeExamType = async (exam, nextType) => {
    setSelectedTypes((prev) => ({ ...prev, [exam.id]: nextType }));
    const ids = supplySelections[exam.id] || [];
    if (isSupplyLikeExam(exam, nextType) && ids.length > 0) {
      await fetchPreview(exam.id, ids, nextType);
    } else {
      setSupplyPreviews((prev) => {
        const copy = { ...prev };
        delete copy[exam.id];
        return copy;
      });
    }
  };

  const getExamFeeDisplay = (exam) => {
    const fee = exam.feeSummary || {};
    const supplyPreview = supplyPreviews[exam.id];
    const activeType = getActiveExamType(exam);
    const isSupply = isSupplyLikeExam(exam, activeType);
    const hasSelected = (supplySelections[exam.id] || []).length > 0;

    if (supplyPreview) {
      return {
        baseFee: supplyPreview.baseFee,
        lateFee: supplyPreview.lateFee,
        totalPayable: supplyPreview.totalPayable,
        late: fee.lateFeeDetails || {},
        isSupply,
        hasSelected,
        startingFromFee: fee.startingFromFee,
      };
    }

    return {
      baseFee: fee.baseFee,
      lateFee: fee.lateFee,
      totalPayable: fee.totalPayable,
      late: fee.lateFeeDetails || {},
      isSupply,
      hasSelected,
      startingFromFee: fee.startingFromFee,
    };
  };

  const handleApply = async (exam) => {
    const activeType = getActiveExamType(exam);
    const isSupply = isSupplyLikeExam(exam, activeType);
    const selectedIds = supplySelections[exam.id] || [];

    if (isSupply && selectedIds.length === 0) {
      setApplyError('Please select at least one subject to apply.');
      return;
    }

    setApplyError('');
    setApplyingId(exam.id);
    try {
      await api.post(`/examinations/my-exams/${exam.id}/apply`, {
        examType: activeType,
        ...(isSupply ? { selectedSubjectIds: selectedIds } : {}),
        declarationAccepted: true,
        consentAccepted: true,
      });
      toast.success('Application submitted. Proceed to payment to confirm registration.');
      setEditingAppliedExamId(null);
      await loadData();
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to submit exam application.';
      setApplyError(msg);
      toast.error(msg);
    } finally {
      setApplyingId(null);
    }
  };

  const handlePayForExam = async (exam) => {
    const { totalPayable } = getExamFeeDisplay(exam);
    const amountNum = Number(totalPayable ?? 0);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      toast.error('Unable to determine payable exam fee right now. Please refresh.');
      return;
    }

    const studentAdmissionNo =
      user?.admission_number ||
      user?.pin_no ||
      user?.admissionNumber ||
      String(user?.id || '');
    const activeType = getActiveExamType(exam);

    setApplyError('');
    setPayingId(exam.id);
    try {
      const res = await api.post('/payments/create-order', {
        amountInRupees: amountNum,
        amount: amountNum,
        studentId: String(studentAdmissionNo),
        studentYear: exam.yearOfStudy,
        semester: exam.semester,
        remarks: `Exam Fee Payment - ${exam.name} (${activeType})`,
        description: `${exam.name} (${activeType}) Exam Fee`,
        paymentPurpose: 'EXAM',
        examId: String(exam.id),
        examType: activeType,
        collegeCode: user?.college_code || user?.college,
        courseCode: user?.course_code || exam.course,
        customerName: user?.student_name || user?.name,
        customerEmail: user?.student_email || user?.email,
        customerPhone: user?.student_mobile || user?.mobile,
        returnUrl: `${window.location.origin}/student/examinations`,
      });
      const order = res.data;
      if (order?.success && order?.checkoutUrl) {
        window.location.href = order.checkoutUrl;
      } else {
        const msg =
          order?.error ||
          order?.message ||
          'Failed to initialize exam fee payment.';
        setApplyError(msg);
        toast.error(msg);
      }
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        'Failed to start exam fee payment.';
      setApplyError(msg);
      toast.error(msg);
    } finally {
      setPayingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <SkeletonBox className="h-10 w-64" />
        <SkeletonBox className="h-20" />
        <SkeletonBox className="h-20" />
        <SkeletonBox className="h-20" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 sm:p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const exams = data?.exams || [];
  const eligibilityOverride = data?.eligibilityOverride || null;
  const releasedTimetableExams = exams.filter(hasReleasedTimetable);

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Examinations
          </h1>
          <p className="text-sm text-slate-500">
            Active examination notifications — click any exam to view subjects, apply, and pay
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* EMS Eligibility Status Banner */}
      {eligibilityOverride?.found ? (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
            eligibilityOverride.isEligible
              ? 'border-teal-200 bg-teal-50 text-teal-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {eligibilityOverride.isEligible ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-bold">
              Exam eligibility:{' '}
              {eligibilityOverride.eligibilityStatus ||
                (eligibilityOverride.isEligible ? 'Eligible' : 'Not Eligible')}
            </p>
            <p className="mt-0.5 text-xs opacity-90">
              {eligibilityOverride.isEligible
                ? eligibilityOverride.permitEndingDate
                  ? `Permitted until ${formatDate(eligibilityOverride.permitEndingDate)}.`
                  : 'You are eligible to apply and pay for open examinations.'
                : eligibilityOverride.blockedReason ||
                  'Apply and payment options are locked until cleared by EMS.'}
            </p>
          </div>
        </div>
      ) : null}

      {/* Exams List */}
      {exams.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No active examination notifications available right now.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="divide-y divide-slate-100">
            {exams.map((exam) => {
              const { lateFee, totalPayable, isSupply, startingFromFee } =
                getExamFeeDisplay(exam);
              const allowedTypes = getAllowedExamTypes(exam);
              const isPaid = isExamPaymentConfirmed(exam);
              const hasApplication =
                Boolean(exam.hasPendingApplication || exam.alreadyApplied) && !isPaid;
              const rowAmountText =
                isSupply && !isPaid && !hasApplication
                  ? startingFromFee != null
                    ? `From ${formatMoney(startingFromFee)}`
                    : totalPayable != null
                      ? formatMoney(totalPayable)
                      : '—'
                  : totalPayable != null
                    ? formatMoney(totalPayable)
                    : '—';

              return (
                <button
                  key={exam.id}
                  type="button"
                  onClick={() => openExamModal(exam)}
                  className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition hover:bg-slate-50 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold text-slate-900 sm:text-base">
                        {exam.name}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {allowedTypes.join(' / ')}
                      </span>
                      {isPaid ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Paid
                        </span>
                      ) : hasApplication ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          Applied · Pay
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Year {exam.yearOfStudy} / Sem {exam.semester} ·{' '}
                      {exam.subjects?.length || 0} Subject(s) · Apply by{' '}
                      {formatDate(exam.applicationEndDate)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <div className="text-sm font-bold text-slate-900 sm:text-base">
                        {rowAmountText}
                      </div>
                      {lateFee > 0 ? (
                        <div className="text-[11px] font-medium text-amber-700">
                          +{formatMoney(lateFee)} late fee
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400">Exam Fee</div>
                      )}
                    </div>
                    <ChevronRight className="h-5 w-5 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Released Exam Timetables (only shown after timetable is released) */}
      {releasedTimetableExams.length > 0 ? (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <span className="h-5 w-1 rounded-full bg-teal-500" />
            Released Exam Timetables
          </h2>
          {releasedTimetableExams.map((exam) => (
            <div
              key={`tt-${exam.id}`}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900">
                {exam.name}
              </div>
              <div className="divide-y divide-slate-100">
                {(exam.subjects || [])
                  .filter((sub) => hasValidExamDate(sub?.examDate))
                  .map((sub) => (
                    <div
                      key={`tt-sub-${exam.id}-${sub.subjectId}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {sub.name}
                        </p>
                        <p className="font-mono text-slate-500">
                          {sub.code}
                          {sub.session ? ` · ${sub.session}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                        {formatDate(sub.examDate)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Detailed Exam Modal */}
      {selectedExam ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSelectedExam(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const exam =
                exams.find((e) => e.id === selectedExam.id) || selectedExam;
              const allowedTypes = getAllowedExamTypes(exam);
              const activeType = getActiveExamType(exam);
              const {
                baseFee,
                lateFee,
                totalPayable,
                late,
                isSupply,
                hasSelected,
              } = getExamFeeDisplay(exam);
              const selectedIds = supplySelections[exam.id] || [];
              const isPaid = isExamPaymentConfirmed(exam);
              const isAppliedPendingPayment =
                Boolean(exam.hasPendingApplication || exam.alreadyApplied) && !isPaid;
              const isEditingSelection = editingAppliedExamId === exam.id;
              const showLiveCalc =
                !isSupply || hasSelected || isPaid || isAppliedPendingPayment;
              const canSelectSubjects =
                isSupply &&
                !isPaid &&
                (!isAppliedPendingPayment || isEditingSelection);
              const currentStep = isPaid ? 3 : isAppliedPendingPayment ? 2 : 1;
              const isPayLocked =
                exam.canPay === false ||
                (eligibilityOverride?.found && !eligibilityOverride.isEligible);

              return (
                <>
                  <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900">
                          {exam.name}
                        </h2>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {activeType}
                        </span>
                        {isPaid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Paid
                          </span>
                        ) : isAppliedPendingPayment ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            Applied · Pay
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {exam.course} · {exam.branch} · Year {exam.yearOfStudy} / Sem{' '}
                        {exam.semester}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedExam(null)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="space-y-5 p-5">
                    {/* EMS 2-step flow indicator: 1. Apply -> 2. Pay Fee -> 3. Confirmed */}
                    <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                            currentStep >= 1 ? 'bg-teal-600' : 'bg-slate-300'
                          }`}
                        >
                          {currentStep > 1 ? <Check className="h-3 w-3" /> : '1'}
                        </span>
                        <span>{isSupply ? 'Select & Apply' : 'Apply'}</span>
                      </div>
                      <div
                        className={`mx-3 h-0.5 flex-1 rounded ${
                          currentStep >= 2 ? 'bg-teal-600' : 'bg-slate-200'
                        }`}
                      />
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                            currentStep >= 2 ? 'bg-teal-600' : 'bg-slate-300'
                          }`}
                        >
                          {currentStep > 2 ? <Check className="h-3 w-3" /> : '2'}
                        </span>
                        <span>Pay Fee</span>
                      </div>
                      <div
                        className={`mx-3 h-0.5 flex-1 rounded ${
                          currentStep >= 3 ? 'bg-teal-600' : 'bg-slate-200'
                        }`}
                      />
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                            currentStep >= 3
                              ? 'bg-teal-600 text-white'
                              : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                        <span>Confirmed</span>
                      </div>
                    </div>

                    {/* Show type selector ONLY when this notification allows multiple types */}
                    {!isPaid && !isAppliedPendingPayment && allowedTypes.length > 1 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600">
                          Application Type:
                        </span>
                        {allowedTypes.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => void handleChangeExamType(exam, t)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                              activeType === t
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {/* Status banners for applied / paid */}
                    {isAppliedPendingPayment && !isEditingSelection ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div>
                          <p className="font-bold">Application submitted — Payment pending</p>
                          <p className="mt-0.5 text-amber-800">
                            {isSupply
                              ? `${selectedIds.length} subject(s) selected for ${activeType}.`
                              : `${activeType} exam application recorded.`}{' '}
                            Complete payment below to confirm registration.
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {isPaid ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-900">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                        <div>
                          <p className="font-bold">Registration Confirmed &amp; Paid</p>
                          <p className="mt-0.5 text-teal-800">
                            Your {activeType} exam application and payment are complete.
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {/* Dates & Fee Breakdown */}
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs">
                        <h3 className="font-semibold uppercase tracking-wide text-slate-500">
                          Schedule
                        </h3>
                        <div className="flex items-center gap-2 text-slate-700">
                          <Calendar className="h-4 w-4 text-slate-400" />
                          <span>
                            Application: {formatDate(exam.applicationStartDate)} –{' '}
                            {formatDate(exam.applicationEndDate)}
                          </span>
                        </div>
                        {exam.lateFeeStartDate ? (
                          <div className="flex items-center gap-2 text-amber-700">
                            <Clock className="h-4 w-4" />
                            <span>
                              Late fee starts: {formatDate(exam.lateFeeStartDate)}
                            </span>
                          </div>
                        ) : null}
                        {hasValidExamDate(exam.examinationStartDate) ? (
                          <div className="flex items-center gap-2 text-slate-700">
                            <BookOpen className="h-4 w-4 text-slate-400" />
                            <span>
                              Exam Dates: {formatDate(exam.examinationStartDate)}
                              {hasValidExamDate(exam.examinationEndDate)
                                ? ` – ${formatDate(exam.examinationEndDate)}`
                                : ''}
                            </span>
                          </div>
                        ) : null}
                      </div>

                      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs">
                        <h3 className="font-semibold uppercase tracking-wide text-slate-500">
                          Payment Summary
                        </h3>
                        <div className="flex justify-between text-slate-600">
                          <span>Base Fee</span>
                          <span className="font-semibold text-slate-900">
                            {showLiveCalc && baseFee != null
                              ? formatMoney(baseFee)
                              : 'Select subjects below'}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>
                            Late Fee{late.daysLate > 0 ? ` (${late.daysLate}d)` : ''}
                          </span>
                          <span
                            className={`font-semibold ${
                              lateFee > 0 ? 'text-amber-700' : 'text-slate-900'
                            }`}
                          >
                            {formatMoney(lateFee)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                          <span className="inline-flex items-center gap-1">
                            <IndianRupee className="h-3.5 w-3.5" />
                            Total Payable
                          </span>
                          <span>
                            {previewLoadingId === exam.id
                              ? 'Calculating…'
                              : showLiveCalc && totalPayable != null
                                ? formatMoney(totalPayable)
                                : '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Subjects (NO individual subject fee column) */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Subjects ({exam.subjects?.length || 0})
                        </h3>
                        {canSelectSubjects ? (
                          <span className="text-xs font-medium text-amber-700">
                            Select required subjects to calculate payment
                          </span>
                        ) : null}
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                              {canSelectSubjects ? (
                                <th className="px-3 py-2.5">Select</th>
                              ) : null}
                              <th className="px-3 py-2.5">Code</th>
                              <th className="px-3 py-2.5">Subject</th>
                              <th className="px-3 py-2.5">Exam Date</th>
                              <th className="px-3 py-2.5 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(exam.subjects || []).map((sub) => {
                              const checked = selectedIds.includes(sub.subjectId);
                              const ineligibleSupply =
                                activeType === 'SUPPLY' &&
                                sub.supplyStatus &&
                                sub.supplyStatus.eligible === false;
                              return (
                                <tr
                                  key={sub.subjectId}
                                  className={ineligibleSupply ? 'opacity-55' : ''}
                                >
                                  {canSelectSubjects ? (
                                    <td className="px-3 py-2.5">
                                      <input
                                        type="checkbox"
                                        disabled={ineligibleSupply}
                                        checked={checked}
                                        onChange={() =>
                                          void handleToggleSupplySubject(
                                            exam,
                                            sub.subjectId,
                                          )
                                        }
                                      />
                                    </td>
                                  ) : null}
                                  <td className="px-3 py-2.5 font-mono font-medium text-slate-700">
                                    {sub.code}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-900">
                                    {sub.name}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-600">
                                    {hasValidExamDate(sub.examDate)
                                      ? `${formatDate(sub.examDate)}${sub.session ? ` (${sub.session})` : ''}`
                                      : 'Timetable not released yet'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    {ineligibleSupply ? (
                                      <span className="rounded-md bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                        Not eligible
                                      </span>
                                    ) : isSupply && checked && !canSelectSubjects ? (
                                      <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">
                                        Selected
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Fee Records for this exam */}
                    {(exam.feeRecords || []).length > 0 ? (
                      <div>
                        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Fee Records
                        </h3>
                        <div className="space-y-2">
                          {exam.feeRecords.map((fr) => (
                            <div
                              key={fr.id}
                              className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                            >
                              <div>
                                <span className="font-semibold text-slate-900">
                                  {fr.feeType}
                                </span>
                                <span className="ml-2 text-slate-500">
                                  Base {formatMoney(fr.baseFee)} + Late{' '}
                                  {formatMoney(fr.lateFee)}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-bold text-slate-900">
                                  {formatMoney(fr.totalAmount)}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    fr.status === 'PAID'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {fr.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {applyError ? (
                      <p className="text-xs font-medium text-red-600">{applyError}</p>
                    ) : null}

                    {/* Actions following EMS flow: Apply first -> then Pay */}
                    {!isPaid && (!isAppliedPendingPayment || isEditingSelection) && exam.canApply ? (
                      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                        <button
                          type="button"
                          onClick={() =>
                            isEditingSelection
                              ? setEditingAppliedExamId(null)
                              : setSelectedExam(null)
                          }
                          className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {isEditingSelection ? 'Cancel' : 'Close'}
                        </button>
                        <button
                          type="button"
                          disabled={
                            applyingId === exam.id ||
                            (isSupply && selectedIds.length === 0)
                          }
                          onClick={() => void handleApply(exam)}
                          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {applyingId === exam.id
                            ? 'Submitting…'
                            : isEditingSelection
                              ? 'Update Exam Application'
                              : 'Apply for Exam'}
                        </button>
                      </div>
                    ) : !isPaid && !isAppliedPendingPayment && !exam.canApply ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-orange-200 bg-orange-50 p-3.5 text-xs text-orange-900">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                        <div>
                          <p className="font-bold">Cannot apply right now</p>
                          <p className="mt-0.5 text-orange-800">
                            {getCannotApplyReason(exam, eligibilityOverride)}
                          </p>
                        </div>
                      </div>
                    ) : isAppliedPendingPayment && !isEditingSelection ? (
                      isPayLocked ? (
                        <div className="flex items-start gap-2.5 rounded-xl border border-orange-200 bg-orange-50 p-3.5 text-xs text-orange-900">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                          <div>
                            <p className="font-bold">Payment locked — Not eligible</p>
                            <p className="mt-0.5 text-orange-800">
                              {getCannotApplyReason(exam, eligibilityOverride)}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
                          {isSupply && exam.canApply ? (
                            <button
                              type="button"
                              onClick={() => setEditingAppliedExamId(exam.id)}
                              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Update selected subjects
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={payingId === exam.id}
                            onClick={() => void handlePayForExam(exam)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E36] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163052] disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <CreditCard className="h-3.5 w-3.5 text-[#2DD4BF]" />
                            {payingId === exam.id
                              ? 'Starting payment…'
                              : `Proceed to Pay${totalPayable != null ? ` (${formatMoney(totalPayable)})` : ''}`}
                          </button>
                        </div>
                      )
                    ) : null}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      ) : null}
    </div>
  );
}
