export const APP_NAME = 'AgriConnect';
export const TAGLINE = 'Empowering Farmers, Digitizing Agriculture.';

/** Demo authentication constants (see README → Demo credentials). */
export const MOCK_OTP = '123456';
export const ADMIN_EMAIL = 'admin@agriconnect.demo';
export const ADMIN_PASSWORD = 'Admin@123';
export const DEMO_PASSWORD = 'Demo@123';

export const MAX_VILLAGES_PER_AGRONOMIST = 6;
export const DEFAULT_LOW_STOCK_THRESHOLD = 20;
export const DISCOUNT_THRESHOLD = 5000;
export const DISCOUNT_RATE = 0.05;
export const MAX_VISIT_PHOTOS = 4;

export const ROLES = ['farmer', 'channel_partner', 'agronomist', 'admin'] as const;

export const ROLE_LABELS: Record<(typeof ROLES)[number], string> = {
  farmer: 'Farmer',
  channel_partner: 'Channel Partner',
  agronomist: 'Agronomist',
  admin: 'Branch Admin',
};

export const ORDER_STATUSES = [
  'new',
  'under_review',
  'on_hold',
  'accepted',
  'processing',
  'ready_for_delivery',
  'out_for_delivery',
  'delivered',
  'payment_pending',
  'payment_confirmed',
  'rejected',
  'cancelled',
] as const;

export const ORDER_STATUS_LABELS: Record<(typeof ORDER_STATUSES)[number], string> = {
  new: 'New / Received',
  under_review: 'Under Review',
  on_hold: 'On Hold',
  accepted: 'Accepted',
  processing: 'Processing',
  ready_for_delivery: 'Ready for Delivery',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  payment_pending: 'Payment Pending',
  payment_confirmed: 'Payment Confirmed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

/** UI tone keys mapped to colours by each design system (web + mobile). */
export type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'purple' | 'green';

export const ORDER_STATUS_TONES: Record<(typeof ORDER_STATUSES)[number], Tone> = {
  new: 'info',
  under_review: 'warning',
  on_hold: 'warning',
  accepted: 'purple',
  processing: 'purple',
  ready_for_delivery: 'info',
  out_for_delivery: 'info',
  delivered: 'success',
  payment_pending: 'danger',
  payment_confirmed: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

/** Valid order status transitions — enforced identically in the SQL RPC and the demo engine. */
export const ORDER_TRANSITIONS: Record<(typeof ORDER_STATUSES)[number], (typeof ORDER_STATUSES)[number][]> = {
  new: ['under_review', 'on_hold', 'accepted', 'rejected', 'cancelled'],
  under_review: ['on_hold', 'accepted', 'rejected', 'cancelled'],
  on_hold: ['under_review', 'accepted', 'rejected', 'cancelled'],
  accepted: ['processing', 'on_hold', 'cancelled'],
  processing: ['ready_for_delivery', 'cancelled'],
  ready_for_delivery: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'payment_pending', 'cancelled'],
  payment_pending: ['payment_confirmed', 'cancelled'],
  payment_confirmed: [],
  delivered: [],
  rejected: [],
  cancelled: [],
};

export const TERMINAL_ORDER_STATUSES = ['delivered', 'payment_confirmed', 'rejected', 'cancelled'] as const;
/** Statuses at which stock is reserved and awaiting finalisation. */
export const ACTIVE_ORDER_STATUSES = [
  'new',
  'under_review',
  'on_hold',
  'accepted',
  'processing',
  'ready_for_delivery',
  'out_for_delivery',
  'payment_pending',
] as const;
/** Statuses that finalise an order: stock deducted and commissions generated. */
export const FULFILLED_ORDER_STATUSES = ['delivered', 'payment_confirmed'] as const;

export const ORDER_SOURCES = ['farmer', 'channel_partner', 'agronomist'] as const;
export const ORDER_SOURCE_LABELS: Record<(typeof ORDER_SOURCES)[number], string> = {
  farmer: 'Farmer',
  channel_partner: 'Channel Partner',
  agronomist: 'Agronomist',
};

export const PAYMENT_STATUSES = ['pending', 'collected'] as const;
export const PAYMENT_STATUS_LABELS: Record<(typeof PAYMENT_STATUSES)[number], string> = {
  pending: 'Pending',
  collected: 'Collected',
};

export const LEDGER_TYPES = ['received', 'reserved', 'deducted', 'released', 'damaged', 'adjustment'] as const;
export const LEDGER_TYPE_LABELS: Record<(typeof LEDGER_TYPES)[number], string> = {
  received: 'Stock Received',
  reserved: 'Reserved on Order',
  deducted: 'Deducted on Delivery',
  released: 'Released on Cancel',
  damaged: 'Damaged / Written Off',
  adjustment: 'Manual Adjustment',
};

export const COMMISSION_ROLES = ['channel_partner', 'agronomist'] as const;
export const RATE_TYPES = ['percentage', 'fixed'] as const;
export const COMMISSION_STATUSES = ['pending', 'approved', 'received'] as const;
export const COMMISSION_STATUS_LABELS: Record<(typeof COMMISSION_STATUSES)[number], string> = {
  pending: 'Pending',
  approved: 'Approved',
  received: 'Received',
};
export const COMMISSION_STATUS_TONES: Record<(typeof COMMISSION_STATUSES)[number], Tone> = {
  pending: 'warning',
  approved: 'info',
  received: 'success',
};

export const VISIT_STATUSES = ['planned', 'completed', 'missed'] as const;
export const VISIT_STATUS_LABELS: Record<(typeof VISIT_STATUSES)[number], string> = {
  planned: 'Planned',
  completed: 'Completed',
  missed: 'Missed',
};

export const QUERY_STATUSES = ['open', 'in_progress', 'resolved'] as const;
export const QUERY_STATUS_LABELS: Record<(typeof QUERY_STATUSES)[number], string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
};
export const QUERY_STATUS_TONES: Record<(typeof QUERY_STATUSES)[number], Tone> = {
  open: 'danger',
  in_progress: 'warning',
  resolved: 'success',
};

export const CONSULTATION_TYPES = ['call', 'field_visit'] as const;
export const CONSULTATION_TYPE_LABELS: Record<(typeof CONSULTATION_TYPES)[number], string> = {
  call: 'Expert Call',
  field_visit: 'Field Visit',
};
export const CONSULTATION_STATUSES = ['requested', 'scheduled', 'completed', 'cancelled'] as const;
export const CONSULTATION_STATUS_LABELS: Record<(typeof CONSULTATION_STATUSES)[number], string> = {
  requested: 'Requested',
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
export const CONSULTATION_STATUS_TONES: Record<(typeof CONSULTATION_STATUSES)[number], Tone> = {
  requested: 'warning',
  scheduled: 'info',
  completed: 'success',
  cancelled: 'neutral',
};

export const SEASONS = ['Kharif', 'Rabi', 'Summer', 'Perennial'] as const;

export const STOCK_STATUSES = ['in_stock', 'low_stock', 'out_of_stock'] as const;
export const STOCK_STATUS_LABELS: Record<(typeof STOCK_STATUSES)[number], string> = {
  in_stock: 'In Stock',
  low_stock: 'Low Stock',
  out_of_stock: 'Out of Stock',
};
export const STOCK_STATUS_TONES: Record<(typeof STOCK_STATUSES)[number], Tone> = {
  in_stock: 'success',
  low_stock: 'warning',
  out_of_stock: 'danger',
};

export const NOTIFICATION_TYPES = [
  'registration',
  'order',
  'order_status',
  'delivery',
  'commission',
  'attendance',
  'visit',
  'query',
  'consultation',
  'stock',
] as const;

export const STORAGE_BUCKETS = {
  productImages: 'product-images',
  avatars: 'avatars',
  visitPhotos: 'visit-photos',
} as const;

export const REPORT_RANGES = ['weekly', 'monthly', 'quarterly', 'yearly'] as const;
export const REPORT_RANGE_LABELS: Record<(typeof REPORT_RANGES)[number], string> = {
  weekly: 'This Week',
  monthly: 'This Month',
  quarterly: 'This Quarter',
  yearly: 'This Year',
};

export const FALLBACK_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=800&q=80';
export const FALLBACK_AVATAR = 'https://ui-avatars.com/api/?background=DCFCE7&color=166534&name=';
