import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../config/api';
import { Award, ArrowLeft, Loader2, BarChart2, CheckCircle, AlertCircle, FileText } from 'lucide-react';

const StudentInternalMarks = () => {
  const navigate = useNavigate();
  const [marksData, setMarksData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSem, setSelectedSem] = useState('all');

  useEffect(() => {
    const fetchMarks = async () => {
      try {
        const res = await api.get('/internal-marks/student/me');
        if (res.data?.success && Array.isArray(res.data.data)) {
          setMarksData(res.data.data);
        }
      } catch (err) {
        console.error('Failed to load internal marks:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchMarks();
  }, []);

  const semesters = useMemo(() => {
    const set = new Set();
    marksData.forEach((item) => {
      if (item.semester) set.add(String(item.semester));
    });
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [marksData]);

  const filteredMarks = useMemo(() => {
    if (selectedSem === 'all') return marksData;
    return marksData.filter((item) => String(item.semester) === selectedSem);
  }, [marksData, selectedSem]);

  // Group by Subject
  const groupedBySubject = useMemo(() => {
    const groups = {};
    filteredMarks.forEach((m) => {
      const sub = m.subject_name || 'General Subject';
      if (!groups[sub]) groups[sub] = [];
      groups[sub].push(m);
    });
    return groups;
  }, [filteredMarks]);

  return (
    <>
      {/* ================================================================= */}
      {/* MOBILE VIEW (SDMS-Mobile-App internal-marks Replica)              */}
      {/* ================================================================= */}
      <div className="md:hidden pb-24 space-y-4">
        {semesters.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              onClick={() => setSelectedSem('all')}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap border ${
                selectedSem === 'all'
                  ? 'bg-[#0047BA] border-[#0047BA] text-white'
                  : 'bg-white border-[#E2E8F0] text-[#475569]'
              }`}
            >
              All Semesters
            </button>
            {semesters.map((sem) => (
              <button
                key={sem}
                onClick={() => setSelectedSem(sem)}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap border ${
                  selectedSem === sem
                    ? 'bg-[#0047BA] border-[#0047BA] text-white'
                    : 'bg-white border-[#E2E8F0] text-[#475569]'
                }`}
              >
                Sem {sem}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center">
            <Loader2 className="w-7 h-7 text-[#0047BA] animate-spin mx-auto mb-2" />
            <p className="text-[12.5px] font-semibold text-[#64748B]">Loading internal marks...</p>
          </div>
        ) : filteredMarks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center mx-auto mb-3">
              <FileText className="w-6 h-6 text-[#94A3B8]" />
            </div>
            <h3 className="text-[15px] font-bold text-[#0F172A]">No Internal Marks Found</h3>
            <p className="text-[12.5px] text-[#64748B] mt-1">
              Examination marks have not been published for this semester yet.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3.5 shadow-xs">
                <span className="text-[11px] font-semibold text-[#64748B] block">Exams Recorded</span>
                <p className="text-[22px] font-extrabold text-[#0F172A] mt-0.5">{filteredMarks.length}</p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3.5 shadow-xs">
                <span className="text-[11px] font-semibold text-[#64748B] block">Assessment Mode</span>
                <p className="text-[16px] font-extrabold text-[#0284C7] mt-1.5">CIE &amp; Internal</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-[12px] font-extrabold text-[#64748B] uppercase tracking-wider px-0.5">
                Assessment Marks List
              </h3>
              {filteredMarks.map((mark, idx) => {
                const obtained = Number(mark.marks_obtained ?? mark.marks ?? 0);
                const max = Number(mark.max_marks ?? mark.total_marks ?? 100);
                const pct = max > 0 ? Math.round((obtained / max) * 100) : 0;
                const isPass = pct >= 40;
                return (
                  <div
                    key={mark.id || idx}
                    className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-[14px] font-bold text-[#0F172A] leading-snug flex-1">
                        {mark.subject_name || mark.subject || 'Subject Assessment'}
                      </h4>
                      <span
                        className={`text-[15px] font-extrabold shrink-0 ${
                          isPass ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {obtained} / {max}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] text-[#64748B] font-medium">
                        {mark.exam_type || mark.marks_type || mark.exam_name || 'CIE Assessment'}
                        {mark.semester ? ` • Sem ${mark.semester}` : ''}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          isPass ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEE2E2] text-[#DC2626]'
                        }`}
                      >
                        {pct}% Score
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* ================================================================= */}
      {/* DESKTOP VIEW (Preserved 100% unchanged)                           */}
      {/* ================================================================= */}
      <div className="hidden md:block max-w-5xl mx-auto space-y-4 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-surface p-4 sm:p-5 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/student/dashboard')}
            className="p-2 rounded-xl text-muted-text hover:text-main hover:bg-background transition-colors cursor-pointer"
            title="Back to Dashboard"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-main tracking-tight flex items-center gap-2">
              <Award className="text-info w-5 h-5" />
              Internal Marks & Results
            </h1>
            <p className="text-xs text-muted-text font-medium mt-0.5">
              Review your mid-term, assignment, and internal evaluation marks.
            </p>
          </div>
        </div>

        {/* Semester Filter */}
        {semesters.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setSelectedSem('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                selectedSem === 'all'
                  ? 'bg-info text-white shadow-xs'
                  : 'bg-surface text-sub border border-border hover:bg-background'
              }`}
            >
              All Semesters
            </button>
            {semesters.map((sem) => (
              <button
                key={sem}
                onClick={() => setSelectedSem(sem)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  selectedSem === sem
                    ? 'bg-info text-white shadow-xs'
                    : 'bg-surface text-sub border border-border hover:bg-background'
                }`}
              >
                Semester {sem}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Marks Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center p-16 bg-surface rounded-2xl border border-border">
          <Loader2 className="w-8 h-8 text-info animate-spin mb-2" />
          <p className="text-xs font-semibold text-muted-text">Loading internal marks...</p>
        </div>
      ) : Object.keys(groupedBySubject).length === 0 ? (
        <div className="flex flex-col items-center justify-center p-16 bg-surface rounded-2xl border border-border text-center">
          <div className="w-14 h-14 rounded-2xl bg-[var(--primary-light)] text-info flex items-center justify-center mb-3">
            <BarChart2 size={26} />
          </div>
          <h3 className="text-base font-bold text-main">No marks posted yet</h3>
          <p className="text-xs text-muted-text mt-1 max-w-sm">
            Internal evaluation scores and exam results will appear here as soon as they are published by your faculty.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(groupedBySubject).map(([subject, marksList]) => (
            <div key={subject} className="bg-surface rounded-2xl border border-border p-4 sm:p-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
                <h3 className="text-sm font-extrabold text-main">{subject}</h3>
                <span className="text-xs font-semibold text-muted-text">{marksList.length} Evaluation{marksList.length > 1 ? 's' : ''}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {marksList.map((m, idx) => {
                  const pct = m.max_marks ? Math.round((Number(m.marks) / Number(m.max_marks)) * 100) : null;
                  const isGood = pct != null && pct >= 60;
                  return (
                    <div key={idx} className="p-3 rounded-xl bg-background border border-border flex flex-col justify-between">
                      <span className="text-[10px] font-bold text-muted-text uppercase tracking-wide truncate">
                        {m.marks_type}
                      </span>
                      <div className="my-1.5 flex items-baseline gap-1">
                        <span className="text-lg font-black text-main">{m.marks}</span>
                        {m.max_marks && (
                          <span className="text-xs text-muted-text font-semibold">/ {m.max_marks}</span>
                        )}
                      </div>
                      {pct != null && (
                        <div className="flex items-center gap-1 text-[10px] font-bold">
                          {isGood ? (
                            <span className="text-success flex items-center gap-0.5">
                              <CheckCircle size={10} /> {pct}%
                            </span>
                          ) : (
                            <span className="text-danger flex items-center gap-0.5">
                              <AlertCircle size={10} /> {pct}%
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </>
  );
};

export default StudentInternalMarks;
