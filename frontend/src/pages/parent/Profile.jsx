import React, { useEffect, useState } from 'react';
import api, { getStaticFileUrlDirect } from '../../config/api';
import { User, LogOut } from 'lucide-react';
import { SkeletonBox } from '../../components/SkeletonLoader';
import useAuthStore from '../../store/authStore';
import { toast } from 'react-hot-toast';
import ProfileDetailsView from '../../components/parent/ProfileDetailsView';
import { buildParentDisplayData } from '../../utils/parentProfileHelpers';
import LogoutConfirmModal from '../../components/LogoutConfirmModal';

const ParentProfile = () => {
  const { user } = useAuthStore();
  const [display, setDisplay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await api.get('/parent/profile');
        if (response.data.success) {
          const merged = buildParentDisplayData({
            ...response.data.data,
            parent_mobile: response.data.data.parent_mobile || user?.parent_mobile,
          });
          setDisplay(merged);
          api.post('/parent/view-log', { page: 'profile' }).catch(() => {});
        }
      } catch (error) {
        console.error('Error fetching parent profile:', error);
        toast.error('Failed to load student profile');
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [user?.parent_mobile]);

  const photoUrl = display?.student_photo
    ? (display.student_photo.startsWith('http') || display.student_photo.startsWith('data:')
      ? display.student_photo
      : getStaticFileUrlDirect(display.student_photo))
    : null;

  if (loading) {
    return (
      <div className="w-full max-w-7xl mx-auto min-h-full space-y-4 p-4 sm:p-6 lg:p-8">
        <SkeletonBox className="h-36 w-full rounded-2xl" />
        <SkeletonBox className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto min-h-full flex flex-col space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="w-full bg-surface border-y border-border shadow-sm overflow-hidden sm:rounded-2xl sm:border">
        <div className="bg-gradient-to-r from-primary to-primary-dark px-3 pt-4 pb-14 sm:px-8 sm:py-7 text-white relative overflow-hidden">
          <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">Student Profile</p>
          <h1 className="text-lg sm:text-2xl font-black mt-1 break-words">{display?.student_name || '—'}</h1>
          <p className="text-xs sm:text-sm opacity-90 mt-1 break-words">
            {display?.admission_number}
            {display?.pin_no ? ` · PIN ${display.pin_no}` : ''}
          </p>
        </div>
        <div className="px-3 pb-4 sm:p-6 flex flex-row items-start gap-2.5 sm:gap-5 -mt-11 sm:mt-0 relative z-10 border-b border-border">
          <div className="shrink-0">
            <div className="w-[88px] h-[88px] sm:w-28 sm:h-28 rounded-xl sm:rounded-2xl overflow-hidden bg-background border-[3px] sm:border-2 border-surface shadow-lg ring-1 ring-border-strong">
              {photoUrl ? (
                <img src={photoUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <User size={32} className="text-muted-text" />
                </div>
              )}
            </div>
          </div>
          <div className="flex-1 min-w-0 pt-0 sm:pt-1 text-left">
            <p className="text-xs sm:text-sm text-sub break-words">
              <span className="font-bold text-main">{display?.college}</span>
              {display?.course && ` · ${display.course}`}
              {display?.branch && ` · ${display.branch}`}
            </p>
            <p className="text-[11px] sm:text-xs text-muted-text mt-1.5">
              Year {display?.current_year || '—'} · Sem {display?.current_semester || '—'} · Batch {display?.batch || '—'}
            </p>
          </div>
        </div>
      </div>

      <div className="w-full px-0 sm:px-0">
        <ProfileDetailsView data={display} />
      </div>

      {/* Bottom Sign Out Button */}
      <div className="pt-2 pb-6 flex justify-center">
        <button
          type="button"
          onClick={() => setShowLogoutModal(true)}
          className="w-full sm:max-w-md flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-2xl bg-danger hover:bg-danger text-white font-extrabold text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-danger/80 hover:shadow-xl hover:-translate-y-0.5 active:scale-95 transition-all cursor-pointer group"
        >
          <LogOut size={18} className="transition-transform group-hover:-translate-x-0.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Logout Confirmation Modal */}
      <LogoutConfirmModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
      />
    </div>
  );
};

export default ParentProfile;
