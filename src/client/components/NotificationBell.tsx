import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Wrench,
  ShieldCheck,
  ShoppingCart,
  Package,
  CheckCheck,
  RefreshCw,
  AlertCircle,
  Trash2,
  X,
} from 'lucide-react';
import { getCurrentUser, getToken, settingsApi } from '../api';
import { usePreferences } from '../i18n/preferences';

export interface StoreNotificationItem {
  id: string;
  category: 'warranty' | 'repair' | 'sales' | 'inventory' | 'finance';
  targetScreen: string;
  code: string;
  titleVi: string;
  titleEn: string;
  titleZh: string;
  descVi: string;
  descEn: string;
  descZh: string;
}

const READ_STORAGE_KEY = 'tkc_read_notifs_v1';
const DISMISSED_STORAGE_KEY = 'tkc_dismissed_notifs_v1';

function loadIdSet(storageKey: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveIdSet(storageKey: string, ids: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(Array.from(ids).slice(-300)));
  } catch {
    // Ignore quota errors
  }
}

interface NotificationBellProps {
  onNavigate?: (screenId: string) => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ onNavigate }) => {
  const { tr, formatMoney } = usePreferences();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<StoreNotificationItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => loadIdSet(READ_STORAGE_KEY));
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadIdSet(DISMISSED_STORAGE_KEY));
  const containerRef = useRef<HTMLDivElement | null>(null);

  const fetchNotifications = async () => {
    if (typeof window === 'undefined' || (!getCurrentUser() && !getToken())) return;
    setLoading(true);
    try {
      const summary = await settingsApi.getNotifications();
      const next: StoreNotificationItem[] = [];

      // 1. Active Warranty Claims
      for (const c of (summary.openClaims || []).slice(0, 3)) {
        const model = c.device_model || c.model_name || 'iPhone';
        next.push({
          id: `bh-${c.claim_code || c.id}`,
          category: 'warranty',
          targetScreen: 'warranties',
          code: c.claim_code || `BH-${c.id}`,
          titleVi: `Bảo hành ${model} (${c.claim_code})`,
          titleEn: `Warranty ${model} (${c.claim_code})`,
          titleZh: `保固案件 ${model} (${c.claim_code})`,
          descVi: c.reported_fault || 'Đang chờ kỹ thuật kiểm tra & xử lý bảo hành',
          descEn: c.reported_fault || 'Pending warranty inspection & resolution',
          descZh: '待門市技師檢測與處理保固項目',
        });
      }

      // 2. Repairs waiting quote approval or pickup
      for (const t of (summary.actionableRepairs || []).slice(0, 3)) {
        const model = `${t.device_brand || t.brand || ''} ${t.device_model || t.model_name || 'iPhone'}`.trim();
        const isPickup = t.status === 'WAITING_CUSTOMER_PICKUP';
        const isQuote = t.status === 'WAITING_QUOTE_APPROVAL';
        next.push({
          id: `sc-${t.ticket_code || t.id}-${t.status}`,
          category: 'repair',
          targetScreen: 'repairs',
          code: t.ticket_code || `SC-${t.id}`,
          titleVi: isPickup
            ? `Máy sửa xong chờ giao (${t.ticket_code})`
            : isQuote
              ? `Chờ khách duyệt báo giá (${t.ticket_code})`
              : `Phiếu sửa đang xử lý (${t.ticket_code})`,
          titleEn: isPickup
            ? `Repair ready for pickup (${t.ticket_code})`
            : isQuote
              ? `Awaiting quote approval (${t.ticket_code})`
              : `Repair in progress (${t.ticket_code})`,
          titleZh: isPickup
            ? `完修待客戶取機 (${t.ticket_code})`
            : isQuote
              ? `待客戶確認報價 (${t.ticket_code})`
              : `維修處理中 (${t.ticket_code})`,
          descVi: `${model} • ${t.contact_name || t.customer_name || 'Khách sửa máy'}`,
          descEn: `${model} • ${t.contact_name || t.customer_name || 'Customer'}`,
          descZh: `${model} • ${t.contact_name || t.customer_name || '送修客戶'}`,
        });
      }

      // 3. Deposit orders awaiting delivery
      for (const o of (summary.depositOrders || []).slice(0, 2)) {
        const rem = Number(o.remaining_debt || 0);
        next.push({
          id: `dh-${o.order_code || o.id}`,
          category: 'sales',
          targetScreen: 'sales',
          code: o.order_code,
          titleVi: `Đơn đặt cọc chờ giao (${o.order_code})`,
          titleEn: `Deposit order pending handover (${o.order_code})`,
          titleZh: `訂金單待交機 (${o.order_code})`,
          descVi: `${o.customer_name || 'Khách mua'} • Còn thu: ${formatMoney(rem)}`,
          descEn: `${o.customer_name || 'Customer'} • Balance: ${formatMoney(rem)}`,
          descZh: `${o.customer_name || '購機客戶'} • 待收尾款：${formatMoney(rem)}`,
        });
      }

      // 4. Low stock parts
      if (summary.lowStockCount > 0 && summary.firstLowStock) {
        const first = summary.firstLowStock;
        next.push({
          id: `inv-low-${summary.lowStockCount}`,
          category: 'inventory',
          targetScreen: 'inventory',
          code: `${summary.lowStockCount}`,
          titleVi: `${summary.lowStockCount} linh kiện chạm mức tồn tối thiểu`,
          titleEn: `${summary.lowStockCount} spare parts at low stock`,
          titleZh: `${summary.lowStockCount} 項維修零件低於安全庫存`,
          descVi: `Ví dụ: ${first.name} (còn ${first.stock_quantity ?? 0})`,
          descEn: `e.g. ${first.name} (${first.stock_quantity ?? 0} left)`,
          descZh: `例如：${first.item_code}（剩餘 ${first.stock_quantity ?? 0}）`,
        });
      }

      // 5. Open debts summary
      if (summary.openDebtCount > 0) {
        next.push({
          id: `fin-debt-${summary.openDebtCount}`,
          category: 'finance',
          targetScreen: 'finance',
          code: `${summary.openDebtCount}`,
          titleVi: `${summary.openDebtCount} đối tác đang có công nợ tồn`,
          titleEn: `${summary.openDebtCount} partners with open balances`,
          titleZh: `${summary.openDebtCount} 位往來對象尚有未結帳款`,
          descVi: 'Nhấn để mở Sổ nợ phải thu & phải trả đối soát',
          descEn: 'Click to review Receivables & Payables ledger',
          descZh: '點擊前往應收與應付帳款明細核對',
        });
      }

      setItems(next);
    } catch {
      // Fail quietly when session expires or network is offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchNotifications();
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const visibleItems = items.filter((it) => !dismissedIds.has(it.id));
  const unreadCount = visibleItems.filter((it) => !readIds.has(it.id)).length;

  const markAllRead = () => {
    const next = new Set(readIds);
    visibleItems.forEach((it) => next.add(it.id));
    setReadIds(next);
    saveIdSet(READ_STORAGE_KEY, next);
  };

  const deleteOne = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const next = new Set(dismissedIds);
    next.add(id);
    setDismissedIds(next);
    saveIdSet(DISMISSED_STORAGE_KEY, next);
  };

  const deleteAll = () => {
    const next = new Set(dismissedIds);
    visibleItems.forEach((it) => next.add(it.id));
    setDismissedIds(next);
    saveIdSet(DISMISSED_STORAGE_KEY, next);
  };

  const restoreAll = () => {
    const empty = new Set<string>();
    setDismissedIds(empty);
    saveIdSet(DISMISSED_STORAGE_KEY, empty);
    void fetchNotifications();
  };

  const handleSelectItem = (item: StoreNotificationItem) => {
    const next = new Set(readIds);
    next.add(item.id);
    setReadIds(next);
    saveIdSet(READ_STORAGE_KEY, next);
    setOpen(false);
    if (onNavigate) onNavigate(item.targetScreen);
  };

  const renderCategoryIcon = (cat: StoreNotificationItem['category']) => {
    switch (cat) {
      case 'warranty':
        return <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />;
      case 'repair':
        return <Wrench className="w-4 h-4 text-amber-500 shrink-0" />;
      case 'sales':
        return <ShoppingCart className="w-4 h-4 text-blue-600 shrink-0" />;
      case 'inventory':
        return <Package className="w-4 h-4 text-rose-500 shrink-0" />;
      default:
        return <AlertCircle className="w-4 h-4 text-indigo-500 shrink-0" />;
    }
  };

  return (
    <div ref={containerRef} data-no-i18n className="relative">
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) void fetchNotifications();
        }}
        aria-expanded={open}
        aria-label={tr('Thông báo cửa hàng', 'Store notifications', '門市通知')}
        title={tr('Thông báo cửa hàng', 'Store notifications', '門市通知')}
        className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-all cursor-pointer relative"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="notif-badge absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[10px] font-extrabold rounded-full flex items-center justify-center border-2 border-white leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200/90 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-extrabold text-slate-900 truncate">
                {tr('Thông báo vận hành', 'Store Notifications', '門市營運通知')}
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 shrink-0">
                  {unreadCount} {tr('mới', 'new', '新')}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void fetchNotifications()}
                title={tr('Làm mới', 'Refresh', '重新整理')}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  title={tr('Đánh dấu đã đọc hết', 'Mark all read', '全部標為已讀')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tr('Đã đọc', 'Read', '已讀')}</span>
                </button>
              )}
              {visibleItems.length > 0 && (
                <button
                  type="button"
                  onClick={deleteAll}
                  title={tr('Xóa tất cả thông báo', 'Clear all notifications', '清除全部通知')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr('Xóa hết', 'Clear', '清除')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {visibleItems.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-400 font-medium space-y-2">
                <p>
                  {loading
                    ? tr('Đang tải thông báo...', 'Loading notifications...', '正在載入通知...')
                    : tr(
                        'Không có thông báo nào.',
                        'No notifications.',
                        '目前沒有通知。'
                      )}
                </p>
                {!loading && dismissedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={restoreAll}
                    className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    {tr('Khôi phục thông báo đã xóa', 'Restore cleared alerts', '復原已清除通知')}
                  </button>
                )}
              </div>
            ) : (
              visibleItems.map((item) => {
                const isUnread = !readIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    onClick={() => handleSelectItem(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') handleSelectItem(item);
                    }}
                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition flex items-start gap-3 cursor-pointer group ${
                      isUnread ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <div className="mt-0.5 p-1.5 rounded-xl bg-slate-100">
                      {renderCategoryIcon(item.category)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {tr(item.titleVi, item.titleEn, item.titleZh)}
                        </p>
                        {isUnread && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {tr(item.descVi, item.descEn, item.descZh)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => deleteOne(e, item.id)}
                      title={tr('Xóa thông báo này', 'Delete notification', '刪除此通知')}
                      aria-label={tr('Xóa thông báo này', 'Delete notification', '刪除此通知')}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
