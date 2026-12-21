import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Upload,
  Save,
  ArrowLeft,
  Building2,
  Type,
  Sparkles,
  Sliders,
  CheckCircle,
  Eye,
  AlignCenter,
  AlignLeft,
  AlignRight,
  FileText,
  Check,
  X,
  RotateCcw,
  GraduationCap,
  ChevronDown,
  AlertCircle,
} from 'lucide-react';
import api from '../../config/api';

const hasCollegeHeaderConfigured = (college) =>
  Boolean(
    college?.header_image_url ||
      (college?.metadata?.header_content && String(college.metadata.header_content).trim())
  );

const hasCollegeFooterConfigured = (college) => Boolean(college?.footer_image_url);

const CollegeConfiguration = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [colleges, setColleges] = useState([]);
  const [selectedCollege, setSelectedCollege] = useState(null);
  const [collegeCourses, setCollegeCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [courseLetterheads, setCourseLetterheads] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'configure'

  // Dynamic Header States
  const [headerContent, setHeaderContent] = useState('');
  const [headerHeight, setHeaderHeight] = useState(85);
  const [fontFamily, setFontFamily] = useState('Calibri');
  const [activePreset, setActivePreset] = useState('standard');

  // Header Image / Photo Upload
  const [headerImageFile, setHeaderImageFile] = useState(null);
  const [headerImagePreview, setHeaderImagePreview] = useState(null);
  const [removeHeaderImage, setRemoveHeaderImage] = useState(false);

  // Footer Image / Photo Upload
  const [footerImageFile, setFooterImageFile] = useState(null);
  const [footerImagePreview, setFooterImagePreview] = useState(null);
  const [removeFooterImage, setRemoveFooterImage] = useState(false);

  // Principal Signature
  const [signatureImage, setSignatureImage] = useState(null);
  const [signaturePreview, setSignaturePreview] = useState(null);
  const [removeSignature, setRemoveSignature] = useState(false);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchColleges();
  }, []);

  const fetchColleges = async (preserveCollegeId = null, preserveCourseId = null) => {
    try {
      setLoading(true);
      const response = await api.get('/colleges');
      const list = response.data.data || [];
      setColleges(list);

      if (preserveCollegeId) {
        const refreshedCollege = list.find((c) => String(c.id) === String(preserveCollegeId));
        if (refreshedCollege) {
          setSelectedCollege(refreshedCollege);
          const clList = refreshedCollege.course_letterheads || [];
          setCourseLetterheads(clList);
          if (preserveCourseId) {
            const matchedCourse = collegeCourses.find(
              (cr) => String(cr.id) === String(preserveCourseId)
            );
            if (matchedCourse) {
              applyFormStateForTarget(refreshedCollege, matchedCourse, clList);
            }
          } else {
            applyFormStateForTarget(refreshedCollege, null, clList);
          }
        }
      }
    } catch (error) {
      console.error(error);
      toast.error('Failed to load colleges');
    } finally {
      setLoading(false);
    }
  };

  const generateDefaultHeader = (college, preset = 'standard') => {
    const colName = (college?.name || 'PYDAH COLLEGE OF ENGINEERING').toUpperCase();
    const addr = college?.address || 'Kakinada - 533001, Andhra Pradesh, India';
    const phone = college?.contact || '+91 884 237 9999';
    const web = college?.website || 'www.pydah.edu.in';

    switch (preset) {
      case 'autonomous':
        return `[center][b][size:17]${colName}[/size][/b][/center]
[center][size:10]AN AUTONOMOUS INSTITUTION • ESTD. 1993[/size][/center]
[center][size:9](Approved by AICTE, Affiliated to Andhra University, Accredited by NAAC 'A+' Grade)[/size][/center]
[center][size:8.5]${addr} | Phone: ${phone} | Web: ${web}[/size][/center]
----------------------------------------`;

      case 'formal':
        return `[center][b][size:16]${colName}[/size][/b][/center]
[center][size:10]DEPARTMENT OF ACADEMIC AFFAIRS & CERTIFICATION[/size][/center]
[center][size:9]Accredited by National Board of Accreditation (NBA) & NAAC[/size][/center]
[center][size:8.5]Administrative Office: ${addr} | Email: principal@pydah.edu.in[/size][/center]
----------------------------------------`;

      case 'minimal':
        return `[center][b][size:18]${colName}[/size][/b][/center]
[center][size:9.5]${addr} • ${web}[/size][/center]
----------------------------------------`;

      case 'standard':
      default:
        return `[center][b][size:16]${colName}[/size][/b][/center]
[center][size:10](Approved by AICTE, Affiliated to Andhra University, Accredited by NAAC 'A+' Grade)[/size][/center]
[center][size:9]${addr} | Phone: ${phone} | Website: ${web}[/size][/center]
----------------------------------------`;
    }
  };

  const applyFormStateForTarget = (college, course = null, letterheadsList = []) => {
    const baseURL = (api.defaults.baseURL || 'http://localhost:5000/api').replace('/api', '');

    if (!college) {
      setHeaderContent('');
      setHeaderImagePreview(null);
      setHeaderImageFile(null);
      setRemoveHeaderImage(false);
      setFooterImagePreview(null);
      setFooterImageFile(null);
      setRemoveFooterImage(false);
      setSignaturePreview(null);
      setSignatureImage(null);
      setRemoveSignature(false);
      return;
    }

    const cacheBust = `t=${Date.now()}`;
    const withCacheBust = (pathUrl) =>
      pathUrl ? `${baseURL}${pathUrl}${pathUrl.includes('?') ? '&' : '?'}${cacheBust}` : null;

    if (course) {
      const courseCfg = (letterheadsList || []).find(
        (item) => String(item.course_id) === String(course.id)
      );
      const courseMeta = courseCfg?.metadata || {};
      const collegeMeta = college.metadata || {};
      const existingHeader = courseMeta.header_content || collegeMeta.header_content;
      const existingConfig = courseMeta.header_config || collegeMeta.header_config || {};

      if (existingHeader && existingHeader.trim()) {
        setHeaderContent(existingHeader);
        setHeaderHeight(existingConfig.header_height || 85);
        setFontFamily(existingConfig.font_family || 'Calibri');
        setActivePreset(existingConfig.preset || 'custom');
      } else {
        setHeaderContent(generateDefaultHeader(college, 'standard'));
        setHeaderHeight(85);
        setFontFamily('Calibri');
        setActivePreset('standard');
      }

      setHeaderImagePreview(withCacheBust(courseCfg?.header_image_url));
      setHeaderImageFile(null);
      setRemoveHeaderImage(false);

      setFooterImagePreview(withCacheBust(courseCfg?.footer_image_url));
      setFooterImageFile(null);
      setRemoveFooterImage(false);

      setSignaturePreview(withCacheBust(courseCfg?.principal_signature_url));
      setSignatureImage(null);
      setRemoveSignature(false);
      return;
    }

    const meta = college.metadata || {};
    const existingHeader = meta.header_content;
    const existingConfig = meta.header_config || {};

    if (existingHeader && existingHeader.trim()) {
      setHeaderContent(existingHeader);
      setHeaderHeight(existingConfig.header_height || 85);
      setFontFamily(existingConfig.font_family || 'Calibri');
      setActivePreset(existingConfig.preset || 'custom');
    } else {
      const defHeader = generateDefaultHeader(college, 'standard');
      setHeaderContent(defHeader);
      setHeaderHeight(85);
      setFontFamily('Calibri');
      setActivePreset('standard');
    }

    setHeaderImagePreview(withCacheBust(college.header_image_url));
    setHeaderImageFile(null);
    setRemoveHeaderImage(false);

    setFooterImagePreview(withCacheBust(college.footer_image_url));
    setFooterImageFile(null);
    setRemoveFooterImage(false);

    setSignaturePreview(withCacheBust(college.principal_signature_url));
    setSignatureImage(null);
    setRemoveSignature(false);
  };

  const handleCollegeSelect = async (collegeId) => {
    const college = colleges.find((c) => String(c.id) === String(collegeId));
    setSelectedCollege(college || null);
    setSelectedCourse(null);
    setCollegeCourses([]);

    if (!college) {
      setCourseLetterheads([]);
      applyFormStateForTarget(null, null, []);
      return;
    }

    const initialCL = college.course_letterheads || [];
    setCourseLetterheads(initialCL);
    applyFormStateForTarget(college, null, initialCL);

    try {
      setCoursesLoading(true);
      const [coursesRes, letterheadsRes] = await Promise.all([
        api.get(`/colleges/${college.id}/courses`),
        api.get(`/colleges/${college.id}/course-letterheads`).catch(() => ({ data: { data: initialCL } })),
      ]);
      setCollegeCourses(coursesRes.data?.data || []);
      setCourseLetterheads(letterheadsRes.data?.data || initialCL);
    } catch (err) {
      console.error('Failed to load courses for college:', err);
    } finally {
      setCoursesLoading(false);
    }
  };

  const handleCourseSelect = (courseId) => {
    if (!selectedCollege) return;
    if (!courseId) {
      setSelectedCourse(null);
      applyFormStateForTarget(selectedCollege, null, courseLetterheads);
      return;
    }
    const course = collegeCourses.find((cr) => String(cr.id) === String(courseId)) || null;
    setSelectedCourse(course);
    applyFormStateForTarget(selectedCollege, course, courseLetterheads);
  };

  const notifyLetterheadUpdated = () => {
    try {
      localStorage.setItem('college_letterhead_updated', String(Date.now()));
    } catch (_) {}
    window.dispatchEvent(new CustomEvent('college-letterhead-updated'));
  };

  const handleResetCourseOverride = async () => {
    if (!selectedCollege || !selectedCourse) return;
    try {
      setSaving(true);
      const toastId = toast.loading('Removing course override...');
      await api.delete(`/colleges/${selectedCollege.id}/courses/${selectedCourse.id}/letterhead`);
      const letterheadsRes = await api.get(`/colleges/${selectedCollege.id}/course-letterheads`).catch(() => ({ data: { data: [] } }));
      const nextCL = letterheadsRes.data?.data || [];
      setCourseLetterheads(nextCL);
      applyFormStateForTarget(selectedCollege, selectedCourse, nextCL);
      await fetchColleges(selectedCollege.id, selectedCourse.id);
      notifyLetterheadUpdated();
      toast.dismiss(toastId);
      toast.success('Course reverted to college default');
    } catch (error) {
      console.error(error);
      toast.error('Failed to remove course override');
    } finally {
      setSaving(false);
    }
  };

  const handleHeaderImageUpload = (file) => {
    if (!file) return;
    setHeaderImageFile(file);
    setHeaderImagePreview(URL.createObjectURL(file));
    setRemoveHeaderImage(false);
  };

  const handleFooterImageUpload = (file) => {
    if (!file) return;
    setFooterImageFile(file);
    setFooterImagePreview(URL.createObjectURL(file));
    setRemoveFooterImage(false);
  };

  const applyPreset = (presetKey) => {
    if (!selectedCollege) return;
    setActivePreset(presetKey);
    const newContent = generateDefaultHeader(selectedCollege, presetKey);
    setHeaderContent(newContent);
  };

  const insertTagAtCursor = (prefix, suffix = '') => {
    setHeaderContent((prev) => `${prev}\n${prefix}${suffix}`);
  };

  const handleSignatureUpload = (file) => {
    if (!file) return;
    setSignatureImage(file);
    setSignaturePreview(URL.createObjectURL(file));
    setRemoveSignature(false);
  };

  const handleSave = async () => {
    if (!selectedCollege) {
      toast.error('Please select a college');
      return;
    }

    try {
      setSaving(true);
      const toastId = toast.loading(
        selectedCourse
          ? `Saving ${selectedCourse.name} letterhead configuration...`
          : 'Saving college header configuration...'
      );

      if (selectedCourse) {
        const existingCourseCfg = courseLetterheads.find(
          (item) => String(item.course_id) === String(selectedCourse.id)
        );
        const existingCourseMeta = existingCourseCfg?.metadata || {};
        const updatedCourseMetadata = {
          ...existingCourseMeta,
          header_content: headerContent,
          header_config: {
            header_height: headerHeight,
            font_family: fontFamily,
            preset: activePreset,
            updated_at: new Date().toISOString(),
          },
        };

        const tasks = [
          api.put(
            `/colleges/${selectedCollege.id}/courses/${selectedCourse.id}/letterhead`,
            { metadata: updatedCourseMetadata }
          ),
        ];

        if (headerImageFile) {
          const formData = new FormData();
          formData.append('header', headerImageFile);
          tasks.push(
            api.post(
              `/colleges/${selectedCollege.id}/courses/${selectedCourse.id}/upload-header`,
              formData,
              { headers: { 'Content-Type': 'multipart/form-data' } }
            )
          );
        } else if (removeHeaderImage) {
          tasks.push(
            api.delete(
              `/colleges/${selectedCollege.id}/courses/${selectedCourse.id}/header-image`
            )
          );
        }

        if (footerImageFile) {
          const formData = new FormData();
          formData.append('footer', footerImageFile);
          tasks.push(
            api.post(
              `/colleges/${selectedCollege.id}/courses/${selectedCourse.id}/upload-footer`,
              formData,
              { headers: { 'Content-Type': 'multipart/form-data' } }
            )
          );
        } else if (removeFooterImage) {
          tasks.push(
            api.delete(
              `/colleges/${selectedCollege.id}/courses/${selectedCourse.id}/footer-image`
            )
          );
        }

        if (signatureImage) {
          const formData = new FormData();
          formData.append('signature', signatureImage);
          tasks.push(
            api.post(
              `/colleges/${selectedCollege.id}/courses/${selectedCourse.id}/upload-principal-signature`,
              formData,
              { headers: { 'Content-Type': 'multipart/form-data' } }
            )
          );
        } else if (removeSignature) {
          tasks.push(
            api.delete(
              `/colleges/${selectedCollege.id}/courses/${selectedCourse.id}/principal-signature`
            )
          );
        }

        await Promise.all(tasks);
        setHeaderImageFile(null);
        setRemoveHeaderImage(false);
        setFooterImageFile(null);
        setRemoveFooterImage(false);
        setSignatureImage(null);
        setRemoveSignature(false);

        toast.dismiss(toastId);
        toast.success(`Saved ${selectedCourse.name} header & footer configuration!`);
        await fetchColleges(selectedCollege.id, selectedCourse.id);
        notifyLetterheadUpdated();
        return;
      }

      // 1. Prepare updated metadata with dynamic header content
      const existingMeta = selectedCollege.metadata || {};
      const updatedMetadata = {
        ...existingMeta,
        header_content: headerContent,
        header_config: {
          header_height: headerHeight,
          font_family: fontFamily,
          preset: activePreset,
          updated_at: new Date().toISOString(),
        },
      };

      const tasks = [
        api.put(`/colleges/${selectedCollege.id}`, {
          metadata: updatedMetadata,
        }),
      ];

      // Upload or remove header image if changed
      if (headerImageFile) {
        const formData = new FormData();
        formData.append('header', headerImageFile);
        tasks.push(
          api.post(`/colleges/${selectedCollege.id}/upload-header`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
        );
      } else if (removeHeaderImage) {
        tasks.push(api.delete(`/colleges/${selectedCollege.id}/header-image`));
      }

      // Upload or remove footer image if changed
      if (footerImageFile) {
        const formData = new FormData();
        formData.append('footer', footerImageFile);
        tasks.push(
          api.post(`/colleges/${selectedCollege.id}/upload-footer`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
        );
      } else if (removeFooterImage) {
        tasks.push(api.delete(`/colleges/${selectedCollege.id}/footer-image`));
      }

      // Upload or remove signature if changed
      if (signatureImage) {
        const formData = new FormData();
        formData.append('signature', signatureImage);
        tasks.push(
          api.post(`/colleges/${selectedCollege.id}/upload-principal-signature`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
        );
      } else if (removeSignature) {
        tasks.push(api.delete(`/colleges/${selectedCollege.id}/principal-signature`));
      }

      await Promise.all(tasks);
      setHeaderImageFile(null);
      setRemoveHeaderImage(false);
      setFooterImageFile(null);
      setRemoveFooterImage(false);
      setSignatureImage(null);
      setRemoveSignature(false);

      toast.dismiss(toastId);
      toast.success('Dynamic college header saved successfully!');

      // Refresh colleges & notify all views immediately
      await fetchColleges(selectedCollege.id, null);
      notifyLetterheadUpdated();
    } catch (error) {
      console.error(error);
      toast.error('Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  // Helper to render live preview of the header
  const renderHeaderPreview = () => {
    if (!headerContent) return null;

    const lines = headerContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    return (
      <div
        className="w-full flex flex-col justify-center px-4"
        style={{
          fontFamily: fontFamily || 'Calibri, sans-serif',
          minHeight: `${headerHeight}px`,
        }}
      >
        {lines.map((line, idx) => {
          let text = line.trim();
          if (!text) return <div key={idx} className="h-2" />;

          // Divider rule
          if (/^[-=_*]{3,}$/.test(text)) {
            return (
              <div key={idx} className="my-1.5 border-b-2 border-primary w-full" />
            );
          }

          let align = 'center';
          const alignMatch = text.match(/^\s*\[(left|center|right|justify)\]([\s\S]*?)\[\/\1\]\s*$/i);
          if (alignMatch) {
            align = alignMatch[1].toLowerCase();
            text = alignMatch[2];
          }

          let isBold = false;
          const boldMatch = text.match(/\[(b|bold)\]([\s\S]*?)\[\/\1\]/i);
          if (boldMatch) {
            isBold = true;
            text = boldMatch[2];
          }

          let size = 11;
          const sizeMatch = text.match(/\[size:(\d+(?:\.\d+)?)\]([\s\S]*?)\[\/size\]/i);
          if (sizeMatch) {
            size = parseFloat(sizeMatch[1]);
            text = sizeMatch[2];
          }

          return (
            <div
              key={idx}
              style={{
                textAlign: align,
                fontSize: `${size}px`,
                fontWeight: isBold ? 700 : 400,
                color: isBold ? 'var(--primary)' : 'var(--text-primary)',
                lineHeight: 1.35,
              }}
            >
              {text}
            </div>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-sub">Loading colleges...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-6 space-y-6 animate-fade-in font-sans">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={() => (viewMode === 'configure' ? setViewMode('list') : navigate('/services/config'))}
            className="p-2 hover:bg-background rounded-lg transition"
            title={viewMode === 'configure' ? 'Back to Status List' : 'Back to Configuration'}
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-main flex items-center gap-2">
              <Building2 size={26} className="text-[var(--primary)]" />
              College Configuration
            </h1>
            <p className="text-muted-text text-sm">
              Dynamically design official letterhead headers for certificates (No photo uploads required)
            </p>
          </div>
        </div>

        {viewMode === 'list' ? (
          <button
            type="button"
            onClick={() => setViewMode('configure')}
            className="px-5 py-2.5 bg-primary text-white rounded-xl hover:bg-primary-hover flex items-center gap-2 font-bold text-sm shadow-sm transition"
          >
            <Sliders size={16} />
            Configuration
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="px-4 py-2 border border-border-strong bg-surface text-main rounded-xl hover:bg-background flex items-center gap-2 font-semibold text-sm transition"
          >
            <ArrowLeft size={16} />
            Status List
          </button>
        )}
      </div>

      {/* View 1: Colleges Header & Footer Status List (First Page) */}
      {viewMode === 'list' && (() => {
        const totalCollegesCount = colleges.length;
        const headerConfiguredCount = colleges.filter(hasCollegeHeaderConfigured).length;
        const footerConfiguredCount = colleges.filter(hasCollegeFooterConfigured).length;
        const headerMissingCount = Math.max(0, totalCollegesCount - headerConfiguredCount);
        const footerMissingCount = Math.max(0, totalCollegesCount - footerConfiguredCount);

        return (
          <div className="bg-surface rounded-2xl shadow-sm border border-border overflow-hidden">
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border bg-background/40">
              <div>
                <h2 className="text-base font-bold text-main flex items-center gap-2">
                  <CheckCircle size={18} className="text-primary" />
                  Colleges Header &amp; Footer Status ({totalCollegesCount} Colleges)
                </h2>
                <p className="text-xs text-muted-text mt-0.5">
                  Overview of configured letterhead headers and footers across all colleges. Click any college or use Configuration above to edit.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[var(--success-light)] text-success border border-[var(--success-light)]">
                  Header: {headerConfiguredCount}/{totalCollegesCount}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[var(--warning-light)] text-warning border border-[var(--warning-light)]">
                  No Header: {headerMissingCount}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[var(--primary-light)] text-primary border border-[var(--primary-light)]">
                  Footer: {footerConfiguredCount}/{totalCollegesCount}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-background text-muted-text border border-border">
                  No Footer: {footerMissingCount}
                </span>
              </div>
            </div>

            <div className="divide-y divide-border">
              {colleges.map((college) => {
                const hasHeaderImg = Boolean(college.header_image_url);
                const hasHeaderTxt = Boolean(
                  college.metadata?.header_content && String(college.metadata.header_content).trim()
                );
                const hasFooter = hasCollegeFooterConfigured(college);
                const overrides = college.course_letterheads || [];

                return (
                  <button
                    key={college.id}
                    type="button"
                    onClick={() => {
                      handleCollegeSelect(college.id);
                      setViewMode('configure');
                    }}
                    className="w-full px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-background/70 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-main truncate">
                        {college.name}
                      </div>
                      {overrides.length > 0 && (
                        <div className="text-xs text-primary font-medium mt-0.5 truncate">
                          Course overrides: {overrides.map((o) => o.course_name || `Course #${o.course_id}`).join(', ')}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {hasHeaderImg ? (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--success-light)] text-success">
                          Header Photo
                        </span>
                      ) : hasHeaderTxt ? (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--primary-light)] text-primary">
                          Dynamic Header
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--danger-light)] text-danger">
                          No Header
                        </span>
                      )}

                      {hasFooter ? (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--success-light)] text-success">
                          Footer Active
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-background text-muted-text border border-border">
                          No Footer
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
              {colleges.length === 0 && (
                <div className="p-6 text-center text-sm text-muted-text">
                  No colleges found.
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* View 2: Configuration Workspace */}
      {viewMode === 'configure' && (
        <>
          {/* College Selection */}
      <div className="bg-surface p-5 rounded-2xl shadow-sm border border-border space-y-4">
        <div>
          <label className="block text-sm font-bold text-main mb-2">
            Select College <span className="text-danger">*</span>
          </label>
          <select
            className="w-full px-4 py-2.5 border border-border-strong rounded-xl focus:ring-2 focus:ring-primary outline-none text-base bg-surface"
            value={selectedCollege?.id || ''}
            onChange={(e) => handleCollegeSelect(e.target.value)}
          >
            <option value="">-- Choose a college to design header --</option>
            {colleges.map((college) => (
              <option key={college.id} value={college.id}>
                {college.name}
              </option>
            ))}
          </select>
        </div>

        {/* Course Selection (shown after selecting a college) */}
        {selectedCollege && (
          <div className="pt-3 border-t border-border">
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="text-sm font-bold text-main flex items-center gap-1.5">
                <GraduationCap size={16} className="text-[var(--primary)]" />
                Select Course <span className="text-xs font-normal text-muted-text">(Optional — leave default for college-wide certificate header &amp; footer)</span>
              </label>
              {selectedCourse &&
                courseLetterheads.some((cl) => String(cl.course_id) === String(selectedCourse.id)) && (
                  <button
                    type="button"
                    onClick={handleResetCourseOverride}
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--danger-light)] text-danger hover:bg-[var(--danger-light)] text-xs font-semibold transition disabled:opacity-50"
                  >
                    <RotateCcw size={12} />
                    Reset to College Default
                  </button>
                )}
            </div>
            <select
              className="w-full px-4 py-2.5 border border-border-strong rounded-xl focus:ring-2 focus:ring-primary outline-none text-base bg-surface"
              value={selectedCourse?.id || ''}
              onChange={(e) => handleCourseSelect(e.target.value)}
              disabled={coursesLoading}
            >
              <option value="">
                {coursesLoading
                  ? 'Loading courses...'
                  : '-- Default (All Courses / College Header & Footer) --'}
              </option>
              {collegeCourses.map((course) => {
                const hasCustom = courseLetterheads.some(
                  (cl) => String(cl.course_id) === String(course.id)
                );
                return (
                  <option key={course.id} value={course.id}>
                    {course.name}
                    {hasCustom ? ' (Custom Header/Footer)' : ''}
                  </option>
                );
              })}
            </select>
            {selectedCourse && (
              <div className="mt-2.5 px-3.5 py-2 rounded-xl bg-[var(--primary-light)] border border-primary/20 text-xs text-primary font-semibold flex items-center gap-2">
                <AlertCircle size={14} className="shrink-0" />
                <span>
                  Editing course-specific letterhead for <strong>{selectedCollege.name}</strong> — <strong>{selectedCourse.name}</strong>. Certificates issued to students in this course will use this header &amp; footer.
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {selectedCollege && (
        <div className="space-y-6">
          {/* Official College Header Photo Banner Card */}
          <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-main flex items-center gap-2">
                  <Upload size={18} className="text-[var(--primary)]" />
                  Official Header Photo Banner (Letterhead Image)
                </h3>
                <p className="text-xs text-muted-text">
                  Upload an official graphic header image (e.g. letterhead banner with logos). If uploaded, this photo banner will be printed at the top of certificates.
                </p>
              </div>
              {headerImagePreview && (
                <span className="text-xs text-success font-semibold bg-[var(--success-light)] px-2.5 py-1 rounded-full border border-[var(--success-light)]">
                  ✓ Photo Active
                </span>
              )}
            </div>

            {headerImagePreview ? (
              <div className="relative flex items-center justify-center p-4 bg-background rounded-xl border border-border overflow-hidden">
                <img
                  src={headerImagePreview}
                  alt="College Header Banner"
                  className="max-h-36 w-full object-contain rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => {
                    setHeaderImageFile(null);
                    setHeaderImagePreview(null);
                    setRemoveHeaderImage(true);
                  }}
                  className="absolute top-2 right-2 p-1.5 bg-danger text-white rounded-full hover:bg-danger shadow-md transition"
                  title="Remove header image"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border-strong rounded-xl cursor-pointer hover:border-primary transition bg-background">
                <Upload className="text-muted-text mb-1.5" size={28} />
                <span className="text-xs text-sub font-bold">
                  Click to upload College Header Photo / Letterhead Banner
                </span>
                <span className="text-[10px] text-muted-text mt-0.5">
                  PNG, JPG, WEBP (Recommended: 800x120px to 1200x200px)
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleHeaderImageUpload(e.target.files[0])}
                />
              </label>
            )}
          </div>

          {/* Official College Footer Photo Banner Card */}
          <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-main flex items-center gap-2">
                  <Upload size={18} className="text-[var(--primary)]" />
                  Official Footer Photo Banner (Letterhead Footer Image)
                </h3>
                <p className="text-xs text-muted-text">
                  Upload an official graphic footer image (e.g. campus address strip or accreditation footer). If uploaded, this photo banner will be printed at the bottom of certificates.
                </p>
              </div>
              {footerImagePreview && (
                <span className="text-xs text-success font-semibold bg-[var(--success-light)] px-2.5 py-1 rounded-full border border-[var(--success-light)]">
                  ✓ Photo Active
                </span>
              )}
            </div>

            {footerImagePreview ? (
              <div className="relative flex items-center justify-center p-4 bg-background rounded-xl border border-border overflow-hidden">
                <img
                  src={footerImagePreview}
                  alt="College Footer Banner"
                  className="max-h-36 w-full object-contain rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => {
                    setFooterImageFile(null);
                    setFooterImagePreview(null);
                    setRemoveFooterImage(true);
                  }}
                  className="absolute top-2 right-2 p-1.5 bg-danger text-white rounded-full hover:bg-danger shadow-md transition"
                  title="Remove footer image"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border-strong rounded-xl cursor-pointer hover:border-primary transition bg-background">
                <Upload className="text-muted-text mb-1.5" size={28} />
                <span className="text-xs text-sub font-bold">
                  Click to upload College Footer Photo / Letterhead Footer Banner
                </span>
                <span className="text-[10px] text-muted-text mt-0.5">
                  PNG, JPG, WEBP (Recommended: 800x80px to 1200x150px)
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleFooterImageUpload(e.target.files[0])}
                />
              </label>
            )}
          </div>

          {/* Dynamic College Header Designer Card */}
          <div className="bg-surface rounded-2xl shadow-sm border border-border overflow-hidden">
            {/* Card Header with Word Branding */}
            <div className="bg-[var(--primary)] text-white px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 bg-surface rounded flex items-center justify-center shadow-xs">
                  <span className="text-[var(--primary)] font-black text-sm">W</span>
                </div>
                <div>
                  <h2 className="text-sm font-bold tracking-wide">
                    Dynamic College Header Designer
                  </h2>
                  <p className="text-[11px] text-primary">
                    Pure vector typography formatting (Used when no photo banner is uploaded)
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 bg-[var(--primary-light)] rounded-full text-xs text-primary font-medium">
                Vector Typography
              </span>
            </div>

            <div className="p-6 space-y-5">
              {/* Presets Row */}
              <div>
                <label className="block text-xs font-bold text-sub uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Sparkles size={14} className="text-warning" /> Header Style Presets
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { id: 'standard', label: '🎓 University Standard', desc: 'AICTE & NAAC Accredited' },
                    { id: 'autonomous', label: '🏛️ Autonomous Institute', desc: 'UGC & Autonomous tag' },
                    { id: 'formal', label: '📜 Classical Formal', desc: 'Exams & Certifications' },
                    { id: 'minimal', label: '⚡ Clean Minimalist', desc: 'Simple & Elegant' },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        activePreset === preset.id
                          ? 'border-primary bg-[var(--primary-light)] text-primary shadow-xs'
                          : 'border-border hover:border-border-strong hover:bg-background text-main'
                      }`}
                    >
                      <div className="text-xs font-bold">{preset.label}</div>
                      <div className="text-[10px] text-muted-text mt-0.5">{preset.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Toolbar Controls */}
              <div className="bg-background border border-border rounded-xl p-3 flex flex-wrap items-center gap-3 text-xs">
                {/* Font Family */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-sub">Font:</span>
                  <select
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    className="h-7 px-2 border border-border-strong rounded bg-surface text-xs font-semibold outline-none cursor-pointer"
                  >
                    <option value="Calibri">Calibri</option>
                    <option value="Arial">Arial</option>
                    <option value="'Times New Roman', serif">Times New Roman</option>
                    <option value="Georgia, serif">Georgia</option>
                  </select>
                </div>

                {/* Header Height */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-sub">Height:</span>
                  <div className="flex items-center border border-border-strong rounded bg-surface h-7 px-2">
                    <input
                      type="number"
                      min="50"
                      max="150"
                      value={headerHeight}
                      onChange={(e) => setHeaderHeight(parseInt(e.target.value) || 85)}
                      className="w-8 text-center text-xs font-bold outline-none"
                    />
                    <span className="text-[10px] text-muted-text">px</span>
                  </div>
                </div>

                {/* Quick Insert Tags */}
                <div className="flex items-center gap-1.5 ml-auto flex-wrap">
                  <button
                    type="button"
                    onClick={() => insertTagAtCursor('[center][b][size:16]COLLEGE NAME[/size][/b][/center]')}
                    className="px-2 py-1 bg-surface border border-border-strong rounded hover:bg-background text-[11px] font-semibold text-sub"
                  >
                    + Main Title
                  </button>
                  <button
                    type="button"
                    onClick={() => insertTagAtCursor("[center][size:10](Affiliated to University, NAAC 'A+' Grade)[/size][/center]")}
                    className="px-2 py-1 bg-surface border border-border-strong rounded hover:bg-background text-[11px] font-semibold text-sub"
                  >
                    + Affiliation
                  </button>
                  <button
                    type="button"
                    onClick={() => insertTagAtCursor('----------------------------------------')}
                    className="px-2 py-1 bg-surface border border-border-strong rounded hover:bg-background text-[11px] font-bold text-primary"
                  >
                    + Divider Line (---)
                  </button>
                </div>
              </div>

              {/* Dynamic Header Editor Textarea */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-bold text-main uppercase tracking-wide">
                    Header Lines & Formatting Code
                  </label>
                  <span className="text-[11px] text-muted-text">
                    Supports <code className="bg-background px-1 rounded">[b]...[/b]</code>, <code className="bg-background px-1 rounded">[size:16]...[/size]</code>, <code className="bg-background px-1 rounded">[center]...[/center]</code>, and <code className="bg-background px-1 rounded">---</code>
                  </span>
                </div>
                <textarea
                  rows={5}
                  value={headerContent}
                  onChange={(e) => setHeaderContent(e.target.value)}
                  className="w-full p-3 font-mono text-xs border border-border-strong rounded-xl focus:ring-2 focus:ring-primary outline-none leading-relaxed bg-surface"
                  placeholder="Type header text here with formatting tags..."
                />
              </div>

              {/* Live A4 Paper Header Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-main uppercase tracking-wide flex items-center gap-1.5">
                    <Eye size={14} className="text-success" /> Live Certificate Header Preview
                  </span>
                  <span className="text-[11px] text-success font-semibold bg-[var(--success-light)] px-2 py-0.5 rounded border border-[var(--success-light)]">
                    ✓ Rendered Live
                  </span>
                </div>

                {/* Simulated A4 Paper Header Top */}
                <div className="bg-[var(--primary-light)] p-4 rounded-xl border border-border-strong flex justify-center">
                  <div
                    className="bg-surface border border-border-strong shadow-md w-full max-w-2xl py-3 rounded-xs transition-all"
                    style={{ minHeight: `${headerHeight}px` }}
                  >
                    {renderHeaderPreview()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Principal Signature Card */}
          <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-main">Principal Signature</h3>
                <p className="text-xs text-muted-text">
                  Upload official signature image for certificates
                </p>
              </div>
            </div>

            {signaturePreview ? (
              <div className="relative flex items-center justify-center p-4 bg-background rounded-xl border border-border">
                <img
                  src={signaturePreview}
                  alt="Principal Signature"
                  className="max-h-24 max-w-xs object-contain"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSignatureImage(null);
                    setSignaturePreview(null);
                    setRemoveSignature(true);
                  }}
                  className="absolute top-2 right-2 p-1.5 bg-danger text-white rounded-full hover:bg-danger shadow-md"
                  title="Remove signature"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-border-strong rounded-xl cursor-pointer hover:border-primary transition bg-background">
                <Upload className="text-muted-text mb-1.5" size={26} />
                <span className="text-xs text-sub font-medium">
                  Click to upload principal signature image
                </span>
                <span className="text-[10px] text-muted-text mt-0.5">
                  PNG, JPG, WEBP with transparent or white background
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleSignatureUpload(e.target.files[0])}
                />
              </label>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex justify-between items-center bg-surface p-4 rounded-2xl border border-border shadow-sm">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="px-5 py-2.5 border border-border-strong rounded-xl hover:bg-background font-medium text-sm text-sub"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-2.5 bg-primary text-white rounded-xl hover:bg-primary-hover flex items-center gap-2 font-bold text-sm shadow-md shadow-primary disabled:opacity-50"
            >
              <Save size={16} />
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </div>
      )}

      {!selectedCollege && (
        <div className="bg-surface p-12 rounded-2xl border-2 border-dashed border-border-strong text-center shadow-xs">
          <Building2 size={48} className="text-primary mx-auto mb-3 opacity-60" />
          <h3 className="text-lg font-bold text-main">Select a College to Configure</h3>
          <p className="text-muted-text text-sm mt-1">
            Choose a college from the dropdown above to design its dynamic certificate letterhead header.
          </p>
        </div>
      )}
        </>
      )}
    </div>
  );
};

export default CollegeConfiguration;
