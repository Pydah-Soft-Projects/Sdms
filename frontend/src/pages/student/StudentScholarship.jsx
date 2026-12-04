import React, { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import api from '../../config/api';
import useAuthStore from '../../store/authStore';
import StudentScholarshipHistoryTab from '../../components/Students/StudentScholarshipHistoryTab';

const StudentScholarship = () => {
  const { user } = useAuthStore();
  const admissionNo = user?.admission_number || user?.admissionNumber || '';
  const [mobileSchData, setMobileSchData] = useState(null);
  const [mobileLoading, setMobileLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!admissionNo) {
        if (active) setMobileLoading(false);
        return;
      }
      try {
        const res = await api.get(`/student-scholarship/${encodeURIComponent(admissionNo)}`);
        if (active && res.data?.success) {
          setMobileSchData(res.data.data || res.data);
        }
      } catch {
        // fallback empty state
      } finally {
        if (active) setMobileLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [admissionNo]);

  return (
    <>
      {/* ================================================================= */}
      {/* MOBILE VIEW (SDMS-Mobile-App scholarship Replica)                 */}
      {/* ================================================================= */}
      <div className="md:hidden pb-24 space-y-4">
        {mobileLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-32 bg-[#E2E8F0] animate-pulse rounded-2xl" />
            ))}
          </div>
        ) : mobileSchData && Array.isArray(mobileSchData.years) && mobileSchData.years.length > 0 ? (
          <>
            {/* Overview Card */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-[#0F172A]">Jagananna Vidya Deevena (JVD)</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-extrabold">
                  {(mobileSchData.student?.scholar_status || 'ELIGIBLE').toUpperCase()}
                </span>
              </div>
              <div className="space-y-1.5 text-[12.5px]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Admission No:</span>
                  <span className="font-semibold text-[#0F172A]">{mobileSchData.student?.admission_number || admissionNo}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Student Name:</span>
                  <span className="font-semibold text-[#0F172A] truncate">{mobileSchData.student?.student_name || user?.name || user?.student_name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Admitted Quota:</span>
                  <span className="font-semibold text-[#0F172A]">{mobileSchData.student?.stud_type || user?.stud_type || 'CONV'}</span>
                </div>
                {mobileSchData.student?.caste && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Social Category:</span>
                    <span className="font-semibold text-[#0F172A]">{mobileSchData.student.caste}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Academic Year Applications */}
            {mobileSchData.years.map((year, yIdx) => {
              const status = String(year.eligible || 'PENDING').toLowerCase();
              return (
                <div
                  key={year.id || year.student_year || yIdx}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14.5px] font-bold text-[#0F172A]">
                      Year {year.student_year} ({year.academic_year_label || 'AY'})
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        status === 'eligible'
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : status === 'not_eligible'
                          ? 'bg-[#FEE2E2] text-[#B91C1C]'
                          : 'bg-[#FEF3C7] text-[#B45309]'
                      }`}
                    >
                      {(year.eligible || 'PENDING').toUpperCase()}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-[12.5px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">JVD Application ID:</span>
                      <span className="font-bold text-[#1E3A8A]">{year.application_id || 'Not Assigned'}</span>
                    </div>
                    {year.sanctioned_amount !== undefined && year.sanctioned_amount !== null && (
                      <div className="flex justify-between gap-2">
                        <span className="text-[#64748B]">Sanctioned Amount:</span>
                        <span className="font-bold text-[#059669]">
                          ₹{Number(year.sanctioned_amount).toLocaleString('en-IN')}
                        </span>
                      </div>
                    )}
                  </div>

                  {Array.isArray(year.releases) && year.releases.length > 0 && (
                    <div className="pt-2 border-t border-[#F1F5F9] space-y-2">
                      <p className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider">
                        Released Transactions
                      </p>
                      {year.releases.map((rel, rIdx) => (
                        <div key={rel.id || rIdx} className="flex items-center justify-between gap-2 bg-[#F8FAFC] rounded-xl p-2.5">
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-bold text-[#0F172A] truncate">{rel.proceeding || 'Govt Proceeding'}</p>
                            <p className="text-[11px] text-[#64748B]">
                              {rel.from_date ? `Period: ${rel.from_date} to ${rel.to_date || 'Current'}` : 'RTF Release'}
                            </p>
                          </div>
                          <span className="text-[13px] font-extrabold text-[#059669] shrink-0">
                            ₹{Number(rel.released_amount || rel.paid_amount || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {Array.isArray(year.semesters) && year.semesters.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {year.semesters.map((s, sIdx) => (
                        <span
                          key={sIdx}
                          className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] text-[#334155] text-[11px] font-bold"
                        >
                          Sem {s.student_semester}: {(s.eligible || 'Eligible').toUpperCase()}
                          {s.fee_paid ? ' • Paid' : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center shadow-xs">
            <Award className="w-8 h-8 text-[#94A3B8] mx-auto" />
            <h3 className="text-[15px] font-bold text-[#0F172A] mt-2">No Scholarship Record</h3>
            <p className="text-[12.5px] text-[#64748B] mt-1">
              No government JVD/RTF application details recorded for admission #{admissionNo || 'N/A'}.
            </p>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* DESKTOP VIEW (Preserved 100% unchanged)                           */}
      {/* ================================================================= */}
      <div className="hidden md:block max-w-6xl mx-auto space-y-3">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-[var(--primary)] tracking-tight">Student Scholarship</h1>
        </div>

        <StudentScholarshipHistoryTab
          student={{
            admission_number: user?.admission_number || user?.admissionNumber,
            student_name: user?.name || user?.student_name
          }}
          readOnly
        />
      </div>
    </>
  );
};

export default StudentScholarship;
