import React, { useEffect, useState, useCallback } from 'react';
import {
  BellRing,
  X,
  CheckCheck,
  Clock,
  Inbox,
  ChevronRight,
  ChevronDown,
  Loader2,
} from 'lucide-react';
import api from '../../config/api';

function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const diffMs = Date.now() - d.getTime();
  if (isNaN(diffMs)) return '';

  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getCategoryColor(category, type) {
  const cat = String(category || '').toLowerCase();
  if (cat.includes('urgent') || cat.includes('important') || cat.includes('alert')) {
    return { bg: '#FEE2E2', text: '#DC2626', border: '#FECACA' };
  }
  if (cat.includes('holiday') || cat.includes('leave')) {
    return { bg: '#FEF3C7', text: '#D97706', border: '#FDE68A' };
  }
  if (type === 'event' || cat.includes('event') || cat.includes('fest')) {
    return { bg: '#F3E8FF', text: '#7E22CE', border: '#E9D5FF' };
  }
  if (cat.includes('exam')) {
    return { bg: '#EDE9FE', text: '#6D28D9', border: '#DDD6FE' };
  }
  if (cat.includes('fee') || cat.includes('finance')) {
    return { bg: '#DCFCE7', text: '#15803D', border: '#BBF7D0' };
  }
  return { bg: '#EFF6FF', text: '#0047BA', border: '#DBEAFE' };
}

const isExamRelatedItem = (item) => {
  const txt = `${item?.category || ''} ${item?.event_type || ''} ${item?.title || ''}`.toLowerCase();
  return txt.includes('exam_schedule') || txt.includes('hall_ticket');
};

const MobileNotificationPopup = ({ visible, onClose, onMarkAllAsRead }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const items = [];

      const [annRes, evRes, webNotifRes] = await Promise.allSettled([
        api.get('/announcements/student?limit=25&offset=0'),
        api.get('/events/student'),
        api.get('/web-notifications?page=1&limit=25'),
      ]);

      if (annRes.status === 'fulfilled') {
        const annList = annRes.value?.data?.data || annRes.value?.data || [];
        if (Array.isArray(annList)) {
          annList.forEach((item) => {
            if (isExamRelatedItem(item)) return;
            items.push({
              id: `ann_${item.id}`,
              title: item.title || 'Campus Circular',
              body: item.content || item.description || '',
              category: item.category || 'Circular',
              type: 'announcement',
              createdAt: item.createdAt || item.created_at || new Date().toISOString(),
            });
          });
        }
      }

      if (evRes.status === 'fulfilled') {
        const evList = evRes.value?.data?.data || evRes.value?.data || [];
        if (Array.isArray(evList)) {
          evList.forEach((item) => {
            if (isExamRelatedItem(item)) return;
            const venueText = item.venue ? ` • Venue: ${item.venue}` : '';
            items.push({
              id: `event_${item.id}`,
              title: item.title || 'Campus Event',
              body: (item.description || 'Upcoming campus event') + venueText,
              category: item.event_type || 'Event',
              type: 'event',
              createdAt: item.created_at || item.createdAt || item.event_date || new Date().toISOString(),
            });
          });
        }
      }

      if (webNotifRes.status === 'fulfilled') {
        const notifList =
          webNotifRes.value?.data?.notifications ||
          webNotifRes.value?.data?.data ||
          [];
        if (Array.isArray(notifList)) {
          notifList.forEach((item) => {
            items.push({
              id: `notif_${item.id}`,
              title: item.title || item.category || 'Official Notice',
              body: item.message || item.body || '',
              category: item.category || 'Notice',
              type: 'personal',
              createdAt: item.created_at || item.sent_at || new Date().toISOString(),
            });
          });
        }
      }

      items.sort((a, b) => (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0));
      setNotifications(items.slice(0, 25));
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      loadNotifications();
    }
  }, [visible, loadNotifications]);

  if (!visible) return null;

  return (
    <div
      className="lg:hidden fixed inset-0 z-[100] bg-[#0F172A]/45 backdrop-blur-[1px] animate-fade-in"
      onClick={onClose}
    >
      <div
        className="fixed left-3 right-3 top-[62px] max-h-[74vh] min-h-[180px] bg-white rounded-[20px] border border-[#E2E8F0] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[#F1F5F9] flex items-center justify-between gap-2 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#EFF6FF] flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4 text-[#0047BA]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[14.5px] font-bold text-[#0F172A]">Notifications</h3>
                {notifications.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#0047BA] text-[10px] font-extrabold">
                    {notifications.length}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#64748B] truncate">Recent circulars &amp; updates</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notifications.length > 0 && onMarkAllAsRead && (
              <button
                type="button"
                onClick={onMarkAllAsRead}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#0047BA] text-[11px] font-bold cursor-pointer active:opacity-75"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark Read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#64748B] cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 text-[#0047BA] animate-spin" />
            <p className="text-[12px] font-medium text-[#64748B]">Loading latest notifications...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-10 px-6 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F1F5F9] flex items-center justify-center mb-2.5">
              <Inbox className="w-6 h-6 text-[#94A3B8]" />
            </div>
            <h4 className="text-[14.5px] font-bold text-[#0F172A]">All Caught Up!</h4>
            <p className="text-[12px] text-[#64748B] mt-1">
              You have no unread notifications or new circulars right now.
            </p>
          </div>
        ) : (
          <div className="overflow-y-auto p-3 space-y-2.5 bg-[#F8FAFC]">
            {notifications.map((item) => {
              const colorScheme = getCategoryColor(item.category, item.type);
              const isExpanded = expandedId === item.id;
              const relTime = formatRelativeTime(item.createdAt);
              return (
                <div
                  key={item.id}
                  onClick={() => setExpandedId((prev) => (prev === item.id ? null : item.id))}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-3.5 shadow-2xs cursor-pointer active:scale-[0.99] transition-transform"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className="px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide"
                      style={{
                        backgroundColor: colorScheme.bg,
                        color: colorScheme.text,
                        borderColor: colorScheme.border,
                      }}
                    >
                      {item.category}
                    </span>
                    {relTime && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#94A3B8]">
                        <Clock className="w-3 h-3" />
                        {relTime}
                      </span>
                    )}
                  </div>

                  <h4
                    className={`text-[13.5px] font-bold text-[#0F172A] leading-snug ${
                      isExpanded ? '' : 'line-clamp-2'
                    }`}
                  >
                    {item.title}
                  </h4>

                  {item.body && (
                    <p
                      className={`text-[12px] text-[#64748B] mt-1 leading-relaxed whitespace-pre-line ${
                        isExpanded ? '' : 'line-clamp-2'
                      }`}
                    >
                      {item.body}
                    </p>
                  )}

                  {item.body && item.body.length > 80 && (
                    <div className="mt-1.5 inline-flex items-center gap-0.5 text-[11px] font-bold text-[#0047BA]">
                      <span>{isExpanded ? 'Show less' : 'Read more'}</span>
                      {isExpanded ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default MobileNotificationPopup;
