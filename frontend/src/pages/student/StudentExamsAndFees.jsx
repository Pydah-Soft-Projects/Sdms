import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ChevronRight,
  X,
  IndianRupee,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../config/api';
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
  const t = String(examType || exam?.openTypes?.[0] || exam?.allowedTypes?.[0] || exam?.type || '').toUpperCase();
  return t === 'SUPPLY' || t === 'IMPROVEMENT' || t === 'SPECIAL_SUPPLY';
};

export default function StudentExamsAndFees() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedExam, setSelectedExam] = useState(null);
  const [selectedTypes, setSelectedTypes] = useState({});
  const [supplySelections, setSupplySelections] = useState({});
  const [supplyPreviews, setSupplyPreviews] = useState({});
  const [previewLoadingId, setPreviewLoadingId] = useState(null);
  const [applyingId, setApplyingId] = useState(null);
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

  const openExamModal = (exam) => {
    setApplyError('');
    const defaultType =
      exam.application?.examType ||
      exam.openTypes?.[0] ||
      exam.allowedTypes?.[0] ||
      exam.type;
    setSelectedTypes((prev) => ({
      ...prev,
      [exam.id]: prev[exam.id] || defaultType,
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

  const handleToggleSupplySubject = async (exam, subjectId) => {
    const activeType =
      selectedTypes[exam.id] ||
      exam.openTypes?.[0] ||
      exam.allowedTypes?.[0] ||
      exam.type;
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

  const handleApply = async (exam) => {
    const activeType =
      selectedTypes[exam.id] ||
      exam.openTypes?.[0] ||
      exam.allowedTypes?.[0] ||
      exam.type;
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
      toast.success('Exam application submitted successfully.');
      await loadData();
      setSelectedExam(null);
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

  const getExamFeeDisplay = (exam) => {
    const fee = exam.feeSummary || {};
    const supplyPreview = supplyPreviews[exam.id];
    const activeType =
      selectedTypes[exam.id] ||
      exam.openTypes?.[0] ||
      exam.allowedTypes?.[0] ||
      exam.type;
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

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Examinations
          </h1>
          <p className="text-sm text-slate-500">
            Active examination notifications — click any exam to view subjects, calculate fees, and apply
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
              const rowAmountText =
                isSupply && !exam.alreadyApplied && !exam.hasPendingApplication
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
                        {exam.type}
                      </span>
                      {exam.alreadyApplied ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Paid
                        </span>
                      ) : exam.hasPendingApplication ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          Applied (Pending Payment)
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
              const activeType =
                selectedTypes[exam.id] ||
                exam.openTypes?.[0] ||
                exam.allowedTypes?.[0] ||
                exam.type;
              const { baseFee, lateFee, totalPayable, late, isSupply, hasSelected } =
                getExamFeeDisplay(exam);
              const selectedIds = supplySelections[exam.id] || [];
              const showLiveCalc = !isSupply || hasSelected || exam.alreadyApplied || exam.hasPendingApplication;

              return (
                <>
                  <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900">
                          {exam.name}
                        </h2>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {exam.type}
                        </span>
                        {exam.alreadyApplied ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Paid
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
                    {/* Exam Type Selector if multiple openTypes */}
                    {!exam.alreadyApplied && (exam.openTypes || []).length > 1 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600">
                          Application Type:
                        </span>
                        {exam.openTypes.map((t) => (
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
                        {exam.examinationStartDate ? (
                          <div className="flex items-center gap-2 text-slate-700">
                            <BookOpen className="h-4 w-4 text-slate-400" />
                            <span>
                              Exam Dates: {formatDate(exam.examinationStartDate)} –{' '}
                              {formatDate(exam.examinationEndDate)}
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

                    {/* Subjects */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Subjects ({exam.subjects?.length || 0})
                        </h3>
                        {isSupply && !exam.alreadyApplied ? (
                          <span className="text-xs font-medium text-amber-700">
                            Select the required subjects to calculate payment
                          </span>
                        ) : null}
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                              {isSupply && !exam.alreadyApplied ? (
                                <th className="px-3 py-2.5">Select</th>
                              ) : null}
                              <th className="px-3 py-2.5">Code</th>
                              <th className="px-3 py-2.5">Subject</th>
                              <th className="px-3 py-2.5">Exam Date</th>
                              <th className="px-3 py-2.5 text-right">Fee</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(exam.subjects || []).map((sub) => {
                              const ineligibleSupply =
                                activeType === 'SUPPLY' &&
                                sub.supplyStatus &&
                                sub.supplyStatus.eligible === false;
                              return (
                                <tr
                                  key={sub.subjectId}
                                  className={ineligibleSupply ? 'opacity-50' : ''}
                                >
                                  {isSupply && !exam.alreadyApplied ? (
                                    <td className="px-3 py-2.5">
                                      <input
                                        type="checkbox"
                                        disabled={ineligibleSupply}
                                        checked={selectedIds.includes(sub.subjectId)}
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
                                    {formatDate(sub.examDate)}
                                    {sub.session ? ` (${sub.session})` : ''}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-medium text-slate-800">
                                    {formatMoney(sub.fee)}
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

                    {/* Apply Action */}
                    {applyError ? (
                      <p className="text-xs font-medium text-red-600">
                        {applyError}
                      </p>
                    ) : null}

                    {!exam.alreadyApplied && exam.canApply ? (
                      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                        <button
                          type="button"
                          onClick={() => setSelectedExam(null)}
                          className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Close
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
                            : exam.hasPendingApplication
                              ? 'Update Exam Application'
                              : 'Apply for Exam'}
                        </button>
                      </div>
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
