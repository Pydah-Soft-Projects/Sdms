import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { LogIn, Loader2, Eye, EyeOff, Users, Home, Clock, User, ArrowRight, Phone, ShieldCheck, Lock, AlertCircle, Languages, ChevronDown, Check, ChevronRight } from 'lucide-react';
import useAuthStore from '../store/authStore';
import toast from 'react-hot-toast';
import api, { CRM_BACKEND_URL, CRM_FRONTEND_URL } from '../config/api';

<<<<<<< HEAD
const normalizeForgotContact = (contact, isPin = false) => {
  const trimmedContact = contact.trim();
  if (isPin) {
    return trimmedContact ? `pin:${trimmedContact.toLowerCase()}` : '';
=======
const normalizeForgotContact = (contact, userType = 'student') => {
  const trimmedContact = contact.trim();
  if (!trimmedContact) return '';
  if (userType === 'student') {
    return `pin:${trimmedContact.toLowerCase()}`;
>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
  }
  return trimmedContact.includes('@')
    ? trimmedContact.toLowerCase()
    : trimmedContact.replace(/\D/g, '');
};

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    login,
    loginFromSSO,
    isAuthenticated,
    userType,
    sendParentOtp,
    verifyParentOtp,
    selectParentStudent
  } = useAuthStore();
  const [formData, setFormData] = useState({
    username: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  const getTabFromPath = () => {
    if (location.pathname.startsWith('/parent/login')) return 'parent';
    if (location.pathname.startsWith('/student/login')) return 'student';
    return 'staff';
  };

  const [activeTab, setActiveTab] = useState(() => getTabFromPath());
  const isStudentLogin = activeTab === 'student';
  const isParentLogin = activeTab === 'parent';

  const [parentMobile, setParentMobile] = useState('');
  const [parentOtp, setParentOtp] = useState('');
  const [parentStep, setParentStep] = useState('mobile');
  const [parentLoading, setParentLoading] = useState(false);
  const [selectionToken, setSelectionToken] = useState(null);
  const [linkedStudents, setLinkedStudents] = useState([]);
  const [mobileLang, setMobileLang] = useState('en');
  const [mobileLangOpen, setMobileLangOpen] = useState(false);

  const mobileStrings = mobileLang === 'te' ? {
    welcomeTitle: 'మళ్ళీ స్వాగతం',
    parentPortalTitle: 'పేరెంట్ పోర్టల్',
    studentTab: 'విద్యార్థి',
    parentTab: 'తల్లిదండ్రులు',
    staffTab: 'సిబ్బంది',
    identifierLabel: 'రోల్ నంబర్ / పిన్ / ఇమెయిల్',
    identifierPlaceholder: 'ఉదా. 246T1A0301 లేదా పిన్',
    passwordLabel: 'పాస్‌వర్డ్',
    passwordPlaceholder: 'మీ పాస్‌వర్డ్ ఎంటర్ చేయండి',
    forgotPasswordLink: 'పాస్‌వర్డ్ మర్చిపోయారా?',
    signInStudentBtn: 'విద్యార్థిగా లాగిన్ అవ్వండి',
    signInStaffBtn: 'సిబ్బందిగా లాగిన్ అవ్వండి',
    parentMobileLabel: 'నమోదైన మొబైల్ నంబర్',
    parentMobilePlaceholder: 'ఉదా. 9876543210',
    parentNotice: 'మీ విద్యార్థి కళాశాల రికార్డులలో నమోదైన మొబైల్ నంబర్‌కు వన్-టైమ్ పాస్‌వర్డ్ (OTP) పంపబడుతుంది.',
    sendOtpBtn: 'OTP పంపండి',
    otpSentToPrefix: 'OTP +91 కు పంపబడింది',
    editBtn: 'మార్చండి',
    otpLabel: '6-అంకెల వెరిఫికేషన్ కోడ్',
    otpPlaceholder: 'ఉదా. 123456',
    resendOtpLink: 'మళ్ళీ OTP పంపండి',
    verifySignInBtn: 'వెరిఫై & సైన్ ఇన్',
    selectWardHeading: 'విద్యార్థిని ఎంచుకోండి',
    selectWardSub: 'ఈ నంబర్‌కు ఒకటి కంటే ఎక్కువ మంది విద్యార్థులు అనుసంధానించబడి ఉన్నారు:',
    securedByText: 'కాంపో యూనిఫైడ్ అథెంటికేషన్ ద్వారా సురక్షితం',
    supportText: 'సహాయం కావాలా? మీ క్యాంపస్ అడ్మినిస్ట్రేషన్‌ను సంప్రదించండి',
  } : {
    welcomeTitle: 'Welcome Back Buddy',
    parentPortalTitle: 'Parent Portal',
    studentTab: 'Student',
    parentTab: 'Parent',
    staffTab: 'Staff',
    identifierLabel: 'Roll Number / PIN / Email',
    identifierPlaceholder: 'e.g. 246T1A0301 or PIN',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    forgotPasswordLink: 'Forgot Password?',
    signInStudentBtn: 'Sign In as Student',
    signInStaffBtn: 'Sign In as Staff',
    parentMobileLabel: 'Registered Mobile Number',
    parentMobilePlaceholder: 'e.g. 9876543210',
    parentNotice: "We will send a one-time password (OTP) to the mobile number registered in your ward's college records.",
    sendOtpBtn: 'Send OTP',
    otpSentToPrefix: 'OTP sent to +91',
    editBtn: 'Edit',
    otpLabel: '6-Digit Verification Code',
    otpPlaceholder: 'e.g. 123456',
    resendOtpLink: 'Resend OTP',
    verifySignInBtn: 'Verify & Sign In',
    selectWardHeading: 'Select Ward Profile',
    selectWardSub: 'Multiple students are linked to this number. Select which ward to sign into:',
    securedByText: 'Secured by Campo Unified Authentication',
    supportText: 'Need assistance? Reach out to your Campus Administration',
  };
  const mt = isParentLogin ? mobileStrings : {
    welcomeTitle: 'Welcome Back Buddy',
    parentPortalTitle: 'Parent Portal',
    studentTab: 'Student',
    parentTab: 'Parent',
    staffTab: 'Staff',
    identifierLabel: 'Roll Number / PIN / Email',
    identifierPlaceholder: 'e.g. 246T1A0301 or PIN',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    forgotPasswordLink: 'Forgot Password?',
    signInStudentBtn: 'Sign In as Student',
    signInStaffBtn: 'Sign In as Staff',
    parentMobileLabel: 'Registered Mobile Number',
    parentMobilePlaceholder: 'e.g. 9876543210',
    parentNotice: "We will send a one-time password (OTP) to the mobile number registered in your ward's college records.",
    sendOtpBtn: 'Send OTP',
    otpSentToPrefix: 'OTP sent to +91',
    editBtn: 'Edit',
    otpLabel: '6-Digit Verification Code',
    otpPlaceholder: 'e.g. 123456',
    resendOtpLink: 'Resend OTP',
    verifySignInBtn: 'Verify & Sign In',
    selectWardHeading: 'Select Ward Profile',
    selectWardSub: 'Multiple students are linked to this number. Select which ward to sign into:',
    securedByText: 'Secured by Campo Unified Authentication',
    supportText: 'Need assistance? Reach out to your Campus Administration',
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  // SSO state
  const [isVerifying, setIsVerifying] = useState(() => !!searchParams.get('token'));
  const [ssoError, setSsoError] = useState(null);
  const [showLoginForm, setShowLoginForm] = useState(() => !searchParams.get('token'));

  // Preload portal-switcher.js early if an incoming SSO token is present in the URL (staff only)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isStudent = isStudentLogin || window.location.pathname.includes('/student') || params.get('role') === 'student';
    if (!isStudent && params.get('token')) {
      const SCRIPT_ID = 'pydah-portal-switcher-cdn';
      if (!document.getElementById(SCRIPT_ID)) {
        const script = document.createElement('script');
        script.id = SCRIPT_ID;
        script.src = 'https://crm.pydah.edu.in/portal-switcher.js';
        script.async = true;
        document.body.appendChild(script);
      }
    }
  }, [isStudentLogin]);

  // Forgot Password State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotContact, setForgotContact] = useState('');
  const [forgotPreview, setForgotPreview] = useState(null);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotAttemptsRemaining, setForgotAttemptsRemaining] = useState(null);
  const [forgotLockedUntil, setForgotLockedUntil] = useState(null);
  const [forgotLimitContact, setForgotLimitContact] = useState('');
<<<<<<< HEAD
  const [userTypeReset, setUserTypeReset] = useState('student');
  const [verifiedForgotStudent, setVerifiedForgotStudent] = useState(null);

  const updateForgotPasswordLimit = (data, contact, isPin = false) => {
    if (Number.isInteger(data?.attemptsRemaining)) {
      setForgotAttemptsRemaining(data.attemptsRemaining);
      setForgotLimitContact(normalizeForgotContact(contact, isPin));
=======

  const closeForgotModal = () => {
    setShowForgotModal(false);
    setForgotPreview(null);
    setForgotContact('');
  };

  const updateForgotPasswordLimit = (data, contact, targetUserType = 'student') => {
    if (Number.isInteger(data?.attemptsRemaining)) {
      setForgotAttemptsRemaining(data.attemptsRemaining);
      setForgotLimitContact(normalizeForgotContact(contact, targetUserType));
>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
    }
    if (Number.isFinite(data?.retryAfterMs) && data.retryAfterMs > 0) {
      setForgotLockedUntil(Date.now() + data.retryAfterMs);
    } else if (data && Number.isInteger(data.attemptsRemaining)) {
      setForgotLockedUntil(null);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    const contact = (forgotPreview?.pinNumber || forgotContact).trim();
    if (!contact) return;

    // Step 1: Lookup student details by PIN number before sending OTP/password
    if (!forgotPreview) {
      setForgotLoading(true);
      try {
        const response = await api.post('/students/forgot-password/lookup', {
          pinNumber: contact
        });
        if (response.data.success && response.data.data) {
          setForgotPreview(response.data.data);
        } else {
          toast.error(response.data.message || 'No student found with this PIN number');
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'No student found with this PIN number');
      } finally {
        setForgotLoading(false);
      }
      return;
    }

    // Step 2: Send new password / OTP via SMS to registered mobile number
    if (forgotLockedUntil && Date.now() < forgotLockedUntil) return;

    const targetUserType = isStudentLogin ? 'student' : userTypeReset;
    const isPinReset = targetUserType === 'student';

    // Step 1 for students: verify PIN & show Full Name + PIN before sending password SMS
    if (isPinReset && !verifiedForgotStudent) {
      setForgotLoading(true);
      try {
        const lookupRes = await api.post('/students/forgot-password/lookup', {
          pinNumber: contact
        });
        if (lookupRes.data?.success && lookupRes.data?.data) {
          setVerifiedForgotStudent(lookupRes.data.data);
        } else {
          toast.error(lookupRes.data?.message || 'Student not found with this PIN number.');
        }
      } catch (error) {
        toast.error(error.response?.data?.message || 'Could not find a student with this PIN number.');
      } finally {
        setForgotLoading(false);
      }
      return;
    }

    setForgotLoading(true);
    try {
<<<<<<< HEAD
      const endpoint = targetUserType === 'staff' ? '/auth/rbac/forgot-password' : '/students/forgot-password';
      const targetPin = verifiedForgotStudent?.pinNumber || contact;

      const payload =
        targetUserType === 'staff'
          ? contact.includes('@')
            ? { email: contact }
            : { mobileNumber: contact }
          : { pinNumber: targetPin };

      const response = await api.post(endpoint, payload);
      updateForgotPasswordLimit(response.data, targetPin, isPinReset);
=======
      const response = await api.post('/students/forgot-password', {
        pinNumber: contact
      });
      updateForgotPasswordLimit(response.data, contact, 'student');
>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
      if (response.data.success) {
        const remainingMessage = Number.isInteger(response.data.attemptsRemaining)
          ? ` You have ${response.data.attemptsRemaining} attempts left today.`
          : '';
        const lockoutMessage = response.data.retryAfterMs > 0
          ? response.data.attemptsRemaining === 0
            ? ' Please try again when your 24-hour limit resets.'
            : ' Please try again after one hour.'
          : '';
        toast.success(`${response.data.message}${remainingMessage}${lockoutMessage}`);
<<<<<<< HEAD
        setShowForgotModal(false);
        setForgotContact('');
        setVerifiedForgotStudent(null);
=======
        closeForgotModal();
>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
      } else {
        const remainingMessage = Number.isInteger(response.data.attemptsRemaining)
          && !response.data.message?.includes('attempts left')
          ? ` You have ${response.data.attemptsRemaining} attempts left today.`
          : '';
        toast.error(`${response.data.message || 'Failed to send OTP'}${remainingMessage}`);
      }
    } catch (error) {
      const responseData = error.response?.data;
<<<<<<< HEAD
      const targetPin = verifiedForgotStudent?.pinNumber || contact;
      updateForgotPasswordLimit(responseData, targetPin, isPinReset);
=======
      updateForgotPasswordLimit(responseData, contact, 'student');
>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
      const remainingMessage = Number.isInteger(responseData?.attemptsRemaining)
        && !responseData.message?.includes('attempts left')
        ? ` You have ${responseData.attemptsRemaining} attempts left today.`
        : '';
      toast.error(`${responseData?.message || 'Failed to send OTP. Try again.'}${remainingMessage}`);
    } finally {
      setForgotLoading(false);
    }
  };

  const isStudentPinReset = isStudentLogin || userTypeReset === 'student';
  const hasCurrentForgotPasswordLimit = Boolean(
<<<<<<< HEAD
    forgotLimitContact && forgotLimitContact === normalizeForgotContact(forgotContact, isStudentPinReset)
=======
    forgotLimitContact && forgotLimitContact === normalizeForgotContact(forgotContact, 'student')
>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
  );

  useEffect(() => {
    setActiveTab(getTabFromPath());
  }, [location.pathname]);

  const getRedirectDestination = (defaultPath) => {
    if (location.state?.from) {
      const from = location.state.from;
      const fullPath = typeof from === 'string' ? from : (from.pathname + (from.search || ''));
      if (fullPath && fullPath.startsWith('/') && !fullPath.startsWith('//')) {
        return fullPath;
      }
    }
    const redirectParam = searchParams.get('redirect');
    if (redirectParam) {
      try {
        const decoded = decodeURIComponent(redirectParam);
        if (decoded && decoded.startsWith('/') && !decoded.startsWith('//')) {
          return decoded;
        }
      } catch {
        if (redirectParam.startsWith('/') && !redirectParam.startsWith('//')) {
          return redirectParam;
        }
      }
    }
    return defaultPath;
  };

  const switchTab = (tab) => {
    setActiveTab(tab);
    setParentStep('mobile');
    setParentOtp('');
    setSelectionToken(null);
    setLinkedStudents([]);
    const currentRedirect = searchParams.get('redirect');
    const redirectQuery = currentRedirect ? `?redirect=${encodeURIComponent(currentRedirect)}` : '';
    if (tab === 'parent') navigate(`/parent/login${redirectQuery}`, { replace: true, state: location.state });
    else if (tab === 'student') navigate(`/student/login${redirectQuery}`, { replace: true, state: location.state });
    else navigate(`/login${redirectQuery}`, { replace: true, state: location.state });
  };

  const handleSSOLogin = useCallback(async (encryptedToken) => {
    setIsVerifying(true);
    setSsoError(null);
    localStorage.removeItem('accessToken');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('isSSO');
    sessionStorage.clear();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const verifyRes = await fetch(`${CRM_BACKEND_URL}/auth/verify-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ encryptedToken }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const text = await verifyRes.text();
      if (!text || !text.trim()) {
        throw new Error(`CRM verify-token returned empty response`);
      }
      let verifyResult;
      try {
        verifyResult = JSON.parse(text);
      } catch (parseErr) {
        throw new Error(`CRM verify-token returned invalid JSON`);
      }

      if (!verifyResult.success || !verifyResult.valid) {
        throw new Error(verifyResult.message || 'Token validation failed');
      }

      const { userId, role, portalId, expiresAt } = verifyResult.data || {};
      if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
        throw new Error('Token has expired');
      }

      const sessionRes = await api.post('/auth/sso-session', {
        userId,
        role,
        portalId,
        ssoToken: encryptedToken,
      });

      if (!sessionRes.data?.success || !sessionRes.data?.token || !sessionRes.data?.user) {
        throw new Error('Failed to create local session');
      }

      const { token, user } = sessionRes.data;
      const crmReturnUrl = searchParams.get('crm_url') || searchParams.get('return_url') || CRM_FRONTEND_URL;
      const result = loginFromSSO(token, user, crmReturnUrl);
      toast.success('Login successful!');
      navigate(getRedirectDestination(result.redirectPath), { replace: true });
    } catch (err) {
      console.error('SSO login error:', err);
      const msg = err.response?.data?.message || err.message || 'SSO login failed';
      setSsoError(msg);
      setShowLoginForm(true);
      toast.error(msg);
      setSearchParams({});
    } finally {
      clearTimeout(timeoutId);
      setIsVerifying(false);
    }
  }, [navigate, loginFromSSO, setSearchParams]);

  useEffect(() => {
    const token = searchParams.get('token');
    if (token) {
      handleSSOLogin(token);
    } else {
      setShowLoginForm(true);
    }
  }, [handleSSOLogin]);

  useEffect(() => {
    if (isAuthenticated && !isVerifying) {
      if (userType === 'parent') {
        navigate(getRedirectDestination('/parent/dashboard'), { replace: true });
      } else if (userType === 'student') {
        navigate(getRedirectDestination('/student/dashboard'), { replace: true });
      } else {
        navigate(getRedirectDestination('/'), { replace: true });
      }
    }
  }, [isAuthenticated, navigate, userType, isVerifying, location.state, searchParams]);

  const handleParentSendOtp = async (e) => {
    e.preventDefault();
    if (!parentMobile.trim()) {
      toast.error('Enter your registered mobile number');
      return;
    }
    setParentLoading(true);
    try {
      const result = await sendParentOtp(parentMobile.trim());
      if (result.success) {
        toast.success(result.message || 'OTP sent');
        setParentStep('otp');
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error('Request timed out or failed. Please try again.');
    } finally {
      setParentLoading(false);
    }
  };

  const handleParentVerifyOtp = async (e) => {
    e.preventDefault();
    if (!parentOtp.trim()) {
      toast.error('Enter the OTP');
      return;
    }
    setParentLoading(true);
    try {
      const result = await verifyParentOtp(parentMobile.trim(), parentOtp.trim());
      if (!result.success) {
        toast.error(result.message);
        return;
      }
      if (result.requiresSelection) {
        setSelectionToken(result.selectionToken);
        setLinkedStudents(result.students || []);
        setParentStep('select');
        toast.success('Select your child to continue');
        return;
      }
      toast.success('Login successful!');
      navigate(getRedirectDestination(result.redirectPath), { replace: true });
    } catch {
      toast.error('Verification failed. Please try again.');
    } finally {
      setParentLoading(false);
    }
  };

  const handleParentSelectStudent = async (studentId) => {
    setParentLoading(true);
    try {
      const result = await selectParentStudent(selectionToken, studentId);
      if (result.success) {
        toast.success('Login successful!');
        navigate(getRedirectDestination(result.redirectPath), { replace: true });
      } else {
        toast.error(result.message);
      }
    } catch {
      toast.error('Could not complete login. Please try again.');
    } finally {
      setParentLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.username || !formData.password) {
      toast.error('Please fill in all fields');
      return;
    }
    setLoading(true);
    const expectedRole = isStudentLogin ? 'student' : (isParentLogin ? 'parent' : 'staff');
    const result = await login(formData.username, formData.password, expectedRole);
    setLoading(false);
    if (result.success) {
      toast.success('Login successful!');
      navigate(getRedirectDestination(result.redirectPath), { replace: true });
    } else {
      toast.error(result.message);
    }
  };

  if (isVerifying || !showLoginForm) {
    return <pydah-sso-loader />;
  }

  return (
    <>
      {/* Mobile View: Exact SDMS-Mobile-App Login Screen Replica */}
      <div
        className="md:hidden min-h-screen w-full relative flex flex-col justify-center px-6 pt-11 pb-10 bg-[#F0F6FF] bg-cover bg-center overflow-x-hidden"
        style={{
          backgroundImage: "url('/mobile-screen-dashbaord-pngs/Campo-Login-BG.webp')",
          backgroundSize: '100% 100%',
        }}
      >
        {/* Parent-Only Language Dropdown placed in top-right */}
        {isParentLogin && (
          <div className="fixed top-5 right-5 z-50">
            <div className="relative">
              <button
                type="button"
                onClick={() => setMobileLangOpen(!mobileLangOpen)}
                className="flex items-center gap-[5px] bg-white/95 rounded-[18px] px-2.5 py-[5px] border border-[#CBD5E1]/95 shadow-sm text-[12px] font-bold text-[#1E3A8A]"
              >
                <Languages size={14} color="#1E3A8A" />
                <span>{mobileLang === 'te' ? 'తెలుగు' : 'English'}</span>
                <ChevronDown size={13} color="#1E3A8A" />
              </button>
              {mobileLangOpen && (
                <div className="absolute right-0 mt-1.5 w-28 bg-white rounded-xl border border-[#E2E8F0] shadow-lg overflow-hidden py-1">
                  {[
                    { code: 'en', label: 'English' },
                    { code: 'te', label: 'తెలుగు' },
                  ].map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        setMobileLang(opt.code);
                        setMobileLangOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-[12px] font-semibold ${
                        mobileLang === opt.code ? 'bg-[#EFF6FF] text-[#1E3A8A] font-bold' : 'text-[#334155]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {mobileLang === opt.code && <Check size={12} color="#1E3A8A" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="w-full max-w-sm mx-auto">
          {/* Branding & Welcome Header */}
          <div className="flex flex-col items-center mb-[26px]">
            <img
              src="/mobile-screen-dashbaord-pngs/campo-logo.png"
              alt="CAMPO"
              className="w-[200px] h-[58px] object-contain mb-4"
            />
            <h1 className="text-[24px] font-bold text-[#0F172A] text-center tracking-[-0.3px] mb-1.5">
              {isParentLogin ? mt.parentPortalTitle : mt.welcomeTitle}
            </h1>
          </div>

          {/* Role Switcher Segmented Control */}
          <div className="flex bg-white/85 rounded-[28px] p-1 mb-5 border border-[#E2E8F0]/80">
            {[
              { id: 'student', label: mt.studentTab, icon: User },
              { id: 'parent', label: mt.parentTab, icon: Users },
              { id: 'staff', label: mt.staffTab, icon: ShieldCheck },
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-[24px] text-[13px] font-bold transition-all ${
                    isSelected ? 'bg-[#1E3A8A] text-white' : 'bg-transparent text-[#64748B]'
                  }`}
                >
                  <Icon size={15} color={isSelected ? '#FFFFFF' : '#64748B'} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* SSO error banner */}
          {ssoError && (
            <div className="mb-4 bg-[#FEF2F2] border border-[#FCA5A5] rounded-[14px] px-3 py-2.5 flex items-center gap-2">
              <AlertCircle size={18} color="#B91C1C" className="shrink-0" />
              <p className="text-[12.5px] font-semibold text-[#B91C1C]">{ssoError}</p>
            </div>
          )}

          {/* TAB 1: STUDENT / STAFF LOGIN */}
          {!isParentLogin ? (
            <form onSubmit={handleSubmit}>
              <div className="mb-[18px]">
                <label className="block text-[13px] font-semibold text-[#334155] mb-[7px] tracking-[0.2px]">
                  {isStudentLogin ? mt.identifierLabel : 'Username / Email'}
                </label>
                <div className="flex items-center bg-white border-[1.5px] border-[#E2E8F0] rounded-[28px] px-[18px] h-[50px] focus-within:border-[#1D4ED8]">
                  <User size={19} color="#64748B" className="mr-3 shrink-0" />
                  <input
                    type="text"
                    name="username"
                    required
                    placeholder={isStudentLogin ? mt.identifierPlaceholder : 'Enter your username or email'}
                    value={formData.username}
                    onChange={handleChange}
                    className="w-full bg-transparent text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="mb-[18px]">
                <label className="block text-[13px] font-semibold text-[#334155] mb-[7px] tracking-[0.2px]">
                  {mt.passwordLabel}
                </label>
                <div className="flex items-center bg-white border-[1.5px] border-[#E2E8F0] rounded-[28px] px-[18px] h-[50px] focus-within:border-[#1D4ED8]">
                  <Lock size={19} color="#64748B" className="mr-3 shrink-0" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    required
                    placeholder={mt.passwordPlaceholder}
                    value={formData.password}
                    onChange={handleChange}
                    className="w-full bg-transparent text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="ml-2 text-[#64748B] shrink-0"
                  >
                    {showPassword ? <EyeOff size={19} color="#64748B" /> : <Eye size={19} color="#64748B" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end -mt-1 mb-5">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-[13px] font-semibold text-[#1E3A8A]"
                >
                  {mt.forgotPasswordLink}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-[52px] bg-[#1E3A8A] text-white rounded-[28px] font-bold text-[15px] flex items-center justify-center gap-2 shadow-sm active:opacity-90 disabled:opacity-70"
              >
                {loading ? (
                  <Loader2 className="animate-spin" size={20} color="#FFFFFF" />
                ) : (
                  <>
                    <span>{isStudentLogin ? mt.signInStudentBtn : mt.signInStaffBtn}</span>
                    <ArrowRight size={18} color="#FFFFFF" />
                  </>
                )}
              </button>
            </form>
          ) : (
            /* TAB 2: PARENT PORTAL OTP LOGIN */
            <div>
              {parentStep === 'mobile' && (
                <form onSubmit={handleParentSendOtp}>
                  <div className="mb-[18px]">
                    <label className="block text-[13px] font-semibold text-[#334155] mb-[7px] tracking-[0.2px]">
                      {mt.parentMobileLabel}
                    </label>
                    <div className="flex items-center bg-white border-[1.5px] border-[#E2E8F0] rounded-[28px] px-[18px] h-[50px] focus-within:border-[#1D4ED8]">
                      <Phone size={19} color="#64748B" className="mr-3 shrink-0" />
                      <input
                        type="tel"
                        required
                        maxLength={10}
                        placeholder={mt.parentMobilePlaceholder}
                        value={parentMobile}
                        onChange={(e) => setParentMobile(e.target.value)}
                        className="w-full bg-transparent text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                      />
                    </div>
                  </div>
                  <p className="text-[12px] text-[#64748B] leading-[17px] -mt-1 mb-4 px-1">
                    {mt.parentNotice}
                  </p>
                  <button
                    type="submit"
                    disabled={parentLoading}
                    className="w-full h-[52px] bg-[#1E3A8A] text-white rounded-[28px] font-bold text-[15px] flex items-center justify-center gap-2 active:opacity-90 disabled:opacity-70"
                  >
                    {parentLoading ? (
                      <Loader2 className="animate-spin" size={20} color="#FFFFFF" />
                    ) : (
                      <>
                        <span>{mt.sendOtpBtn}</span>
                        <ArrowRight size={18} color="#FFFFFF" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {parentStep === 'otp' && (
                <form onSubmit={handleParentVerifyOtp}>
                  <div className="flex items-center justify-between bg-[#EFF6FF] border border-[#DBEAFE] rounded-[14px] px-3.5 py-2.5 mb-3.5">
                    <span className="text-[12.5px] font-bold text-[#1E3A8A]">
                      {mt.otpSentToPrefix} {parentMobile}
                    </span>
                    <button
                      type="button"
                      onClick={() => setParentStep('mobile')}
                      className="text-[12.5px] font-bold text-[#1E3A8A] underline"
                    >
                      {mt.editBtn}
                    </button>
                  </div>
                  <div className="mb-[18px]">
                    <label className="block text-[13px] font-semibold text-[#334155] mb-[7px] tracking-[0.2px]">
                      {mt.otpLabel}
                    </label>
                    <div className="flex items-center bg-white border-[1.5px] border-[#E2E8F0] rounded-[28px] px-[18px] h-[50px] focus-within:border-[#1D4ED8]">
                      <ShieldCheck size={19} color="#64748B" className="mr-3 shrink-0" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        placeholder={mt.otpPlaceholder}
                        value={parentOtp}
                        onChange={(e) => setParentOtp(e.target.value.replace(/\D/g, ''))}
                        className="w-full bg-transparent text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none tracking-widest"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end -mt-1 mb-5">
                    <button
                      type="button"
                      onClick={handleParentSendOtp}
                      disabled={parentLoading}
                      className="text-[13px] font-semibold text-[#1E3A8A]"
                    >
                      {mt.resendOtpLink}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={parentLoading}
                    className="w-full h-[52px] bg-[#1E3A8A] text-white rounded-[28px] font-bold text-[15px] flex items-center justify-center gap-2 active:opacity-90 disabled:opacity-70"
                  >
                    {parentLoading ? (
                      <Loader2 className="animate-spin" size={20} color="#FFFFFF" />
                    ) : (
                      <>
                        <span>{mt.verifySignInBtn}</span>
                        <ArrowRight size={18} color="#FFFFFF" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {parentStep === 'select' && (
                <div className="space-y-2.5 mb-2.5">
                  <h2 className="text-[16px] font-bold text-[#0F172A]">{mt.selectWardHeading}</h2>
                  <p className="text-[12.5px] text-[#64748B] leading-[17px]">{mt.selectWardSub}</p>
                  <div className="space-y-2 mt-1.5">
                    {linkedStudents.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={parentLoading}
                        onClick={() => handleParentSelectStudent(s.id)}
                        className="w-full flex items-center gap-3 bg-white border border-[#E2E8F0] rounded-[16px] p-3.5 text-left shadow-xs active:opacity-85 disabled:opacity-60"
                      >
                        <div className="w-10 h-10 rounded-full bg-[#EFF6FF] flex items-center justify-center shrink-0">
                          <User size={20} color="#0047BA" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[14px] font-bold text-[#0F172A] truncate">{s.student_name}</p>
                          <p className="text-[11.5px] text-[#64748B] font-semibold mt-0.5">Adm: {s.admission_number}</p>
                          <p className="text-[11px] text-[#1E3A8A] font-bold mt-0.5">{s.course} • {s.branch}</p>
                        </div>
                        <ChevronRight size={18} color="#64748B" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer / Support Notice */}
          <div className="flex flex-col items-center mt-7 px-4 gap-1.5">
            <div className="flex items-center gap-1.5">
              <ShieldCheck size={14} color="#64748B" />
              <span className="text-[12px] text-[#64748B] font-medium">{mt.securedByText}</span>
            </div>
            <p className="text-[11.5px] text-[#94A3B8] text-center">{mt.supportText}</p>
          </div>
        </div>
      </div>

      {/* Desktop View (Unchanged) */}
      <div
        className="hidden md:flex min-h-screen items-center justify-center p-2 sm:p-4 animate-fade-in overflow-x-hidden relative login-stars-optimized"
      style={{
        '--primary': '#0284C7',
        '--primary-hover': '#0369A1',
        '--primary-dark': '#0369A1',
        '--primary-light': '#E0F2FE',
        '--secondary': '#0284C7',
        '--accent': '#0284C7',
        '--surface': '#FFFFFF',
        '--background': '#F8FAFC',
        '--border': '#E2E8F0',
        '--border-strong': '#CBD5E1',
        '--text-primary': '#0F172A',
        '--text-secondary': '#475569',
        '--text-muted': '#94A3B8',
        '--success': '#16A34A',
        '--warning': '#D97706',
        '--danger': '#DC2626',
        '--info': '#0284C7',
        backgroundImage: "url('/images/login_background.png')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundColor: '#11180F'
      }}
    >
      {/* Home Button - Mobile Only */}
      <button
        onClick={() => navigate('/', { replace: true })}
        className="lg:hidden absolute top-6 left-6 z-[100] flex items-center justify-center w-11 h-11 bg-surface rounded-xl text-primary shadow-lg border border-primary/10 hover:bg-primary hover:text-white transition-all active:scale-90 cursor-pointer"
        title="Go to Home"
      >
        <Home size={22} />
      </button>

      {/* Main Card Container */}
      <div className="w-full max-w-4xl bg-white/95 backdrop-blur-sm rounded-[2rem] shadow-2xl overflow-hidden flex flex-col lg:flex-row lg:min-h-[750px] animate-fade-in-up border border-white/20">

        {/* Left Side - Illustration Panel (Seamless White Integration) */}
        <div className="hidden lg:flex lg:w-1/2 bg-white/50 flex-col justify-center relative overflow-visible z-20">
          {/* Top Content: Home Button */}
          <div className="absolute top-12 left-12 z-[50]">
            <button
              onClick={() => navigate('/', { replace: true })}
              className="w-12 h-12 bg-white/80 backdrop-blur-md shadow-sm border border-slate-200 rounded-xl flex items-center justify-center cursor-pointer hover:bg-surface hover:scale-110 active:scale-95 transition-all group relative overflow-visible"
              title="Return Home"
            >
              <Home size={22} className="text-primary group-hover:rotate-[-10deg] transition-transform" />
            </button>
          </div>

          {/* Bottom-Aligned Illustration: Dynamic Image & Clock */}
          <div className="absolute inset-0 flex items-end justify-center px-0 pb-0">
            <div className="relative w-full h-full flex items-center justify-center transform translate-x-[5%]">
              {/* Main Illustration - Maximized (v5) */}
              <div className="relative w-full h-full pointer-events-none">
                <img
                  src="/images/login_illustration_v5.png"
                  alt="Login Illustration"
                  className="w-full h-full object-contain object-bottom opacity-100 scale-[1.5] origin-bottom transition-all duration-700 hover:scale-[1.55]"
                />
              </div>

              {/* Dynamic HUD Clock - Higher and more to the left */}
              <div className="absolute top-[47.5%] left-[37.8%] transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none group hover:scale-110 transition-all duration-700 z-30">
                <div className="flex flex-col items-center justify-center text-center p-4">
                  <div className="flex flex-col items-center">
                    <span className="text-[28px] sm:text-[32px] font-black text-white tracking-tighter leading-none drop-shadow-[0_0_15px_rgba(255,255,255,0.4)]">
                      {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }).split(' ')[0]}
                    </span>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-[10px] font-black text-muted-text uppercase tracking-[0.15em]">
                        {currentTime.toLocaleTimeString([], { second: '2-digit', hour12: true }).split(' ')[0]} {currentTime.toLocaleTimeString([], { hour12: true }).split(' ')[1]}
                      </span>
                    </div>
                  </div>
                  <div className="h-[1px] w-8 bg-gradient-to-r from-transparent via-surface to-transparent my-2 shadow-[0_0_10px_rgba(255,255,255,0.4)]" />
                  <span className="text-[9px] font-bold text-muted-text uppercase tracking-[0.35em] drop-shadow-md">
                    {currentTime.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side - Login Form (With higher z-index for 3D depth) */}
        <div className="w-full lg:w-1/2 p-8 sm:p-12 md:p-16 flex flex-col justify-center relative bg-surface lg:bg-transparent">
          {/* SSO error banner */}
          {ssoError && (
            <div className="mb-6 bg-[var(--warning-light)] border border-[var(--warning-light)] rounded-lg px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 relative z-50">
              <p className="text-sm text-warning">{ssoError}</p>
              <a href={CRM_FRONTEND_URL} className="text-sm font-medium text-primary hover:text-primary-dark">Return to CRM Portal</a>
            </div>
          )}

          {/* Form Content Wrapper - Stays above the overlapping illustration - Z-40 */}
          <div className="relative z-40 w-full max-w-sm mx-auto">
            <div className="text-center lg:text-left mb-10">

              <h1 className="text-3xl font-black text-main mb-2 tracking-tight">
                Welcome Back
              </h1>
              <p className="text-muted-text font-medium text-sm tracking-wide">
                Signin to access your portal
              </p>
            </div>

            <div className="flex p-1 bg-background rounded-xl mb-6">
              {[
                { id: 'staff', label: 'Staff' },
                { id: 'student', label: 'Student' },
                { id: 'parent', label: 'Parent' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`flex-1 py-2.5 text-xs font-black rounded-lg transition-all ${activeTab === tab.id
                      ? 'bg-surface text-primary shadow-sm'
                      : 'text-muted-text hover:text-main'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {isParentLogin ? (
              <div className="space-y-6">
                {parentStep === 'mobile' && (
                  <form onSubmit={handleParentSendOtp} className="space-y-5">
                    <div className="group">
                      <label className="block text-sm font-bold text-sub mb-2">Parent Mobile Number</label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                          <Phone size={18} className="text-muted-text" />
                        </div>
                        <input
                          type="tel"
                          required
                          placeholder="10-digit mobile number"
                          className="block w-full pl-11 pr-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium"
                          value={parentMobile}
                          onChange={(e) => setParentMobile(e.target.value)}
                        />
                      </div>
                      <p className="text-xs text-muted-text mt-2">Use the mobile number registered as parent contact</p>
                    </div>
                    <button
                      type="submit"
                      disabled={parentLoading}
                      className="w-full h-12 bg-primary text-white rounded-xl font-black flex items-center justify-center gap-2 disabled:opacity-70"
                    >
                      {parentLoading ? <Loader2 className="animate-spin" size={20} /> : <>Send OTP <ArrowRight size={18} /></>}
                    </button>
                  </form>
                )}

                {parentStep === 'otp' && (
                  <form onSubmit={handleParentVerifyOtp} className="space-y-5">
                    <div className="group">
                      <label className="block text-sm font-bold text-sub mb-2">Enter OTP</label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                          <ShieldCheck size={18} className="text-muted-text" />
                        </div>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          placeholder="6-digit OTP"
                          className="block w-full pl-11 pr-4 py-3 bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium tracking-widest"
                          value={parentOtp}
                          onChange={(e) => setParentOtp(e.target.value.replace(/\D/g, ''))}
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={parentLoading}
                      className="w-full h-12 bg-primary text-white rounded-xl font-black flex items-center justify-center gap-2 disabled:opacity-70"
                    >
                      {parentLoading ? <Loader2 className="animate-spin" size={20} /> : <>Verify & Login <ArrowRight size={18} /></>}
                    </button>
                    <button
                      type="button"
                      onClick={() => setParentStep('mobile')}
                      className="w-full text-sm font-bold text-muted-text hover:text-primary"
                    >
                      Change mobile number
                    </button>
                  </form>
                )}

                {parentStep === 'select' && (
                  <div className="space-y-4">
                    <p className="text-sm font-bold text-sub">Select student</p>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {linkedStudents.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          disabled={parentLoading}
                          onClick={() => handleParentSelectStudent(s.id)}
                          className="w-full text-left p-4 rounded-xl border border-border hover:border-primary hover:bg-primary/5 transition-all disabled:opacity-60"
                        >
                          <p className="font-bold text-main">{s.student_name}</p>
                          <p className="text-xs text-muted-text mt-1">{s.admission_number} · {s.course} · {s.branch}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-[10px] text-muted-text font-bold uppercase tracking-widest text-center">
                  Parent session stays active for 15 days
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-5">
                  <div className="group">
                    <label className="block text-sm font-bold text-sub mb-2 group-focus-within:text-primary transition-colors">
                      Username / Admission No
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Users size={18} className="text-muted-text group-focus-within:text-primary transition-colors" />
                      </div>
                      <input
                        type="text"
                        name="username"
                        required
                        placeholder="Enter your id"
                        className="block w-full pl-11 pr-4 py-3 bg-background border border-border rounded-xl text-main placeholder:text-muted-text focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                        value={formData.username}
                        onChange={handleChange}
                      />
                    </div>
                  </div>

                  <div className="group">
                    <label className="block text-sm font-bold text-sub mb-2 group-focus-within:text-primary transition-colors">
                      Password
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <LogIn size={18} className="text-muted-text group-focus-within:text-primary transition-colors" />
                      </div>
                      <input
                        type={showPassword ? "text" : "password"}
                        name="password"
                        required
                        placeholder="••••••••"
                        className="block w-full pl-11 pr-12 py-3 bg-background border border-border rounded-xl text-main placeholder:text-muted-text focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-medium"
                        value={formData.password}
                        onChange={handleChange}
                      />
                      <button
                        type="button"
                        className="absolute inset-y-0 right-0 pr-4 flex items-center"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff size={18} className="text-muted-text" /> : <Eye size={18} className="text-muted-text" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 bg-primary text-white rounded-xl font-black text-base hover:bg-primary-dark hover:scale-[1.02] active:scale-[0.98] transition-all shadow-lg flex items-center justify-center gap-3 disabled:opacity-70 group"
                  >
                    {loading ? (
                      <Loader2 className="animate-spin" size={20} />
                    ) : (
                      <>
                        <span>Sign In</span>
                        <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-col items-center gap-4 mt-8">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-sm font-bold text-sub hover:text-primary transition-colors"
                  >
                    Forgot Password?
                  </button>
                  <p className="text-[10px] text-muted-text font-bold uppercase tracking-widest">
                    © {new Date().getFullYear()} Student Management System
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-xl shadow-xl max-w-sm w-full p-6 relative animate-in fade-in zoom-in duration-200">
            <button
<<<<<<< HEAD
              onClick={() => {
                setShowForgotModal(false);
                setVerifiedForgotStudent(null);
              }}
=======
              onClick={closeForgotModal}
>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
              className="absolute top-4 right-4 text-muted-text hover:text-sub text-xl font-bold"
            >
              &times;
            </button>
            <h3 className="text-xl font-bold text-main mb-2">Reset Password</h3>
            <p className="text-sm text-muted-text mb-4">
<<<<<<< HEAD
              {(!isStudentLogin && userTypeReset === 'staff')
                ? "Enter your registered email or mobile number. We'll send a new password to your email (and SMS if available)."
                : verifiedForgotStudent
                ? "Confirm your student details below, then send the new password via SMS."
                : "Enter your PIN number to verify your account details before sending a new password via SMS."}
            </p>

            {!isStudentLogin && (
              <div className="flex gap-4 mb-4">
                {['student', 'staff'].map(type => (
                  <label key={type} className="flex items-center cursor-pointer">
                    <input
                      type="radio"
                      name="userTypeReset"
                      checked={userTypeReset === type}
                      onChange={() => {
                        setUserTypeReset(type);
                        setForgotContact('');
                        setVerifiedForgotStudent(null);
                      }}
                      className="mr-2"
                    />
                    <span className="text-sm font-medium text-sub capitalize">{type === 'staff' ? 'Staff / Admin' : type}</span>
                  </label>
                ))}
              </div>
            )}

=======
              {forgotPreview
                ? 'Confirm your details below, then click Send OTP to receive your new password via SMS.'
                : 'Enter your PIN number to verify your account details.'}
            </p>

>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
            <form onSubmit={handleForgotSubmit}>
              {hasCurrentForgotPasswordLimit && Number.isInteger(forgotAttemptsRemaining) && (
                <p className="mb-4 text-sm text-sub" role="status">
                  You have {forgotAttemptsRemaining} forgot password {forgotAttemptsRemaining === 1 ? 'attempt' : 'attempts'} left today.
                  {forgotLockedUntil && currentTime.getTime() < forgotLockedUntil && (
                    <span className="block mt-1 text-danger">
                      Try again in {Math.ceil((forgotLockedUntil - currentTime.getTime()) / 60000)} minute(s).
                    </span>
                  )}
                  {forgotAttemptsRemaining === 0 && (
                    <span className="block mt-1 text-danger">
                      The daily limit has been reached. Try again when your 24-hour limit resets.
                    </span>
                  )}
                </p>
              )}

<<<<<<< HEAD
              {isStudentPinReset && verifiedForgotStudent ? (
                <div className="mb-4 p-4 rounded-xl border border-border bg-background space-y-2 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-text">Full Name:</span>
                    <span className="font-bold text-main text-right">{verifiedForgotStudent.studentName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-text">PIN Number:</span>
                    <span className="font-bold text-main">{verifiedForgotStudent.pinNumber}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-text">Registered Mobile:</span>
                    <span className="font-semibold text-main">{verifiedForgotStudent.maskedMobile}</span>
                  </div>
                  <div className="pt-2 border-t border-border text-right">
                    <button
                      type="button"
                      onClick={() => setVerifiedForgotStudent(null)}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Change PIN Number
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-sub mb-1">
                    {(!isStudentLogin && userTypeReset === 'staff') ? 'Email or Mobile Number' : 'PIN Number'}
                  </label>
                  <input
                    type="text"
                    value={forgotContact}
                    onChange={(e) => {
                      setForgotContact(e.target.value);
                      if (verifiedForgotStudent) setVerifiedForgotStudent(null);
                    }}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none"
                    placeholder={
                      (!isStudentLogin && userTypeReset === 'staff')
                        ? 'Enter email or mobile number'
                        : 'Enter your PIN number (e.g. 24A91A0501)'
                    }
                    required
                  />
                  {isStudentPinReset && (
                    <p className="mt-1.5 text-xs text-muted-text">
                      Your full name and PIN will be shown for confirmation before sending the SMS.
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={forgotLoading || (
                  hasCurrentForgotPasswordLimit && (
                    Boolean(forgotLockedUntil && currentTime.getTime() < forgotLockedUntil)
                    || forgotAttemptsRemaining === 0
                  )
                )}
                className="w-full bg-primary text-white py-2 rounded-lg font-medium hover:bg-primary-dark disabled:opacity-50 flex justify-center items-center gap-2"
              >
                {forgotLoading && <Loader2 className="animate-spin" size={16} />}
                {forgotLoading
                  ? (isStudentPinReset && !verifiedForgotStudent ? 'Verifying...' : 'Sending...')
                  : (isStudentPinReset && !verifiedForgotStudent ? 'Verify PIN' : 'Send New Password')}
              </button>
=======
              {!forgotPreview ? (
                <>
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-sub mb-1">
                      PIN Number
                    </label>
                    <input
                      type="text"
                      value={forgotContact}
                      onChange={(e) => setForgotContact(e.target.value)}
                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-primary focus:outline-none"
                      placeholder="Enter your PIN number"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="w-full bg-primary text-white py-2 rounded-lg font-medium hover:bg-primary-dark disabled:opacity-50 flex justify-center items-center gap-2"
                  >
                    {forgotLoading && <Loader2 className="animate-spin" size={16} />}
                    {forgotLoading ? 'Checking...' : 'Continue'}
                  </button>
                </>
              ) : (
                <>
                  <div className="mb-4 rounded-xl border border-border bg-background/60 p-3.5 space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-text">Name</span>
                      <span className="font-semibold text-main text-right">{forgotPreview.studentName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-text">PIN Number</span>
                      <span className="font-semibold text-main font-mono">{forgotPreview.pinNumber}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-text">Phone Number</span>
                      <span className="font-semibold text-main font-mono">{forgotPreview.maskedMobile}</span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setForgotPreview(null)}
                      disabled={forgotLoading}
                      className="w-1/3 border border-border text-sub py-2 rounded-lg font-medium hover:bg-background disabled:opacity-50"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={forgotLoading || (
                        hasCurrentForgotPasswordLimit && (
                          Boolean(forgotLockedUntil && currentTime.getTime() < forgotLockedUntil)
                          || forgotAttemptsRemaining === 0
                        )
                      )}
                      className="w-2/3 bg-primary text-white py-2 rounded-lg font-medium hover:bg-primary-dark disabled:opacity-50 flex justify-center items-center gap-2"
                    >
                      {forgotLoading && <Loader2 className="animate-spin" size={16} />}
                      {forgotLoading ? 'Sending...' : 'Send OTP'}
                    </button>
                  </div>
                </>
              )}
>>>>>>> f747ac3d77085a12aadd9529c9cc13479b105e52
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default Login;
