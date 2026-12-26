import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  COMMISSION_STATUS_LABELS,
  COMMISSION_STATUS_TONES,
  CONSULTATION_STATUS_LABELS,
  CONSULTATION_STATUS_TONES,
  ORDER_SOURCE_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  ROLE_LABELS,
  QUERY_STATUS_LABELS,
  QUERY_STATUS_TONES,
  STOCK_STATUS_LABELS,
  STOCK_STATUS_TONES,
  VISIT_STATUS_LABELS,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatTime,
  timeAgo,
  toDateKey,
  type AppNotification,
  type Attendance,
  type CommissionEntryView,
  type CommissionRule,
  type CommissionSummary,
  type FarmerListItem,
  type OrderSource,
  type OrderStatus,
  type OrderStatusHistory,
  type OrderWithRelations,
  type PaymentStatus,
  type ProductListItem,
  type QueryRow,
  type StockStatus,
  type VisitReportRow,
  type VisitScheduleRow,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import { useApiMutation } from './hooks';
import {
  colors,
  radius,
  shadow,
  shadowSoft,
  spacing,
  toneColors,
  typography,
  useThemeStyles,
  defineStyles
} from './theme';
import { Avatar, Badge, Button, Card, RemoteImage, SectionTitle, useToast, type IconName } from './ui';

/* ─────────────────────────── Status badges ─────────────────────────── */

export function OrderStatusBadge({ status, size = 'md' }: { status: OrderStatus; size?: 'sm' | 'md' }) {
  return <Badge label={ORDER_STATUS_LABELS[status]} tone={ORDER_STATUS_TONES[status]} size={size} />;
}

export function PaymentBadge({ status, size = 'md' }: { status: PaymentStatus; size?: 'sm' | 'md' }) {
  return (
    <Badge
      label={status === 'pending' ? 'COD Pending' : 'COD Collected'}
      tone={status === 'pending' ? 'warning' : 'success'}
      icon={status === 'pending' ? 'cash-outline' : 'checkmark-done'}
      size={size}
    />
  );
}

export function SourceBadge({ source, size = 'sm' }: { source: OrderSource; size?: 'sm' | 'md' }) {
  const map: Record<OrderSource, { icon: IconName; tone: 'green' | 'purple' | 'info' }> = {
    farmer: { icon: 'person', tone: 'green' },
    channel_partner: { icon: 'people', tone: 'info' },
    agronomist: { icon: 'medkit', tone: 'purple' },
  };
  return <Badge label={ORDER_SOURCE_LABELS[source]} tone={map[source].tone} icon={map[source].icon} size={size} />;
}

export function StockBadge({ status, size = 'md' }: { status: StockStatus; size?: 'sm' | 'md' }) {
  return <Badge label={STOCK_STATUS_LABELS[status]} tone={STOCK_STATUS_TONES[status]} size={size} />;
}

/* ─────────────────────────── Product card ─────────────────────────── */

export function ProductCard({
  product,
  onPress,
  onAdd,
  qty = 0,
  maxQty,
  onIncrement,
  onDecrement,
}: {
  product: ProductListItem;
  onPress: () => void;
  onAdd?: () => void;
  qty?: number;
  /** Stock limit for the variant controlled by + / − (defaults to total variant stock). */
  maxQty?: number;
  onIncrement?: () => void;
  onDecrement?: () => void;
}) {
  const styles = useThemeStyles(makeStyles);
  const availableQty = maxQty ?? product.variants.reduce((sum, v) => sum + (v.in_stock ? v.available_qty : 0), 0);
  const canIncrement = product.in_stock && availableQty > 0 && qty < availableQty;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.productCard, pressed && { opacity: 0.92, transform: [{ scale: 0.99 }] }]}>
      <View>
        <RemoteImage uri={product.images[0]} height={128} radius={radius.md} />
        {product.variants.length > 0 ? (
          <View style={styles.packTag}>
            <Text style={styles.packTagText}>{product.variants.length} pack{product.variants.length > 1 ? 's' : ''}</Text>
          </View>
        ) : null}
        {!product.in_stock ? (
          <View style={styles.outOverlay}>
            <Text style={styles.outText}>Out of stock</Text>
          </View>
        ) : null}
      </View>
      <View style={{ paddingTop: 9, flex: 1, justifyContent: 'space-between' }}>
        <View>
          <Text style={styles.productBrand} numberOfLines={1}>
            {product.brand?.name ?? product.category?.name ?? 'Agri Connect'}
          </Text>
          <Text style={styles.productName} numberOfLines={2}>
            {product.name}
          </Text>
          <Text style={[styles.productPriceLabel, { marginTop: 4, color: product.in_stock ? colors.muted : colors.danger }]}>
            {product.in_stock ? `Available: ${availableQty}` : 'Out of stock'}
          </Text>
          {qty > 0 ? (
            <Text style={[styles.productPriceLabel, { marginTop: 2, color: colors.primaryDark, fontWeight: '800' }]}>
              In cart: {qty}
            </Text>
          ) : null}
        </View>
        <View style={[styles.rowBetween, { marginTop: 9 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.productPriceLabel}>{product.min_price === product.max_price ? 'Price' : 'From'}</Text>
            <Text style={styles.productPrice}>{formatCurrency(product.min_price)}</Text>
          </View>
          {onIncrement && onDecrement ? (
            <View style={styles.qtyStepper}>
              <Pressable
                onPress={(e) => { e.stopPropagation(); onDecrement(); }}
                disabled={qty <= 0}
                hitSlop={4}
                accessibilityLabel={`Remove one ${product.name}`}
                style={[styles.qtyStepperBtn, qty <= 0 && { opacity: 0.4 }]}
              >
                <Ionicons name="remove" size={15} color={colors.onPrimary} />
              </Pressable>
              <Text style={styles.qtyStepperValue}>{qty}</Text>
              <Pressable
                onPress={(e) => { e.stopPropagation(); onIncrement(); }}
                disabled={!canIncrement}
                hitSlop={4}
                accessibilityLabel={`Add one ${product.name}`}
                style={[styles.qtyStepperBtn, !canIncrement && { opacity: 0.4 }]}
              >
                <Ionicons name="add" size={15} color={colors.onPrimary} />
              </Pressable>
            </View>
          ) : onAdd ? (
            <Pressable
              onPress={onAdd}
              disabled={!product.in_stock}
              hitSlop={6}
              style={({ pressed }) => [styles.addBtn, !product.in_stock && { backgroundColor: colors.neutralLight, shadowOpacity: 0, elevation: 0 }, pressed && { opacity: 0.85 }]}
              accessibilityLabel={`Add ${product.name} to cart`}
            >
              <Ionicons name="add" size={21} color={product.in_stock ? colors.white : colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Order summary's first tile: thumbnails, pack/qty and line totals in a structured list. */
export function OrderItemsCard({ items }: { items: { productName: string; packSize: string; price: number; qty: number; imageUrl?: string | null }[] }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Card padded={false} style={{ overflow: 'hidden', paddingHorizontal: 0 }}>
      {items.map((i, index) => (
        <View
          key={`${i.productName}-${i.packSize}-${index}`}
          style={[styles.summaryRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
        >
          <RemoteImage uri={i.imageUrl} height={48} radius={radius.sm} style={{ width: 48 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryName} numberOfLines={2}>{i.productName}</Text>
            <Text style={typography.small}>{i.packSize} × {i.qty}</Text>
          </View>
          <Text style={styles.summaryPrice}>{formatCurrency(i.price * i.qty)}</Text>
        </View>
      ))}
    </Card>
  );
}

/* ─────────────────────────── Order card & timeline ─────────────────────────── */

export function OrderCard({
  order,
  onPress,
  showFarmer = false,
  onInvoice,
}: {
  order: OrderWithRelations;
  onPress?: () => void;
  showFarmer?: boolean;
  onInvoice?: (order: OrderWithRelations) => void;
}) {
  const styles = useThemeStyles(makeStyles);
  const qty = order.items.reduce((s, i) => s + i.qty, 0);
  const first = order.items[0];
  const more = order.items.length - 1;
  return (
    <Card onPress={onPress} style={{ marginBottom: spacing.md }}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.orderNo} numberOfLines={1}>
            {order.order_no}
          </Text>
          <Text style={typography.small}>
            {formatDate(order.created_at)} · {order.items.length} item{order.items.length === 1 ? '' : 's'} · {qty} pack{qty === 1 ? '' : 's'}
          </Text>
        </View>
        <OrderStatusBadge status={order.status} />
      </View>
      {showFarmer ? (
        <View style={[styles.rowCenter, { marginTop: 10, gap: 8 }]}>
          <Avatar name={order.farmer_name} size={28} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }} numberOfLines={1}>
              {order.farmer_name}
            </Text>
            <Text style={typography.small} numberOfLines={1}>
              {order.village_name ?? '—'} · {order.farmer_phone}
            </Text>
          </View>
        </View>
      ) : null}
      <View style={[styles.orderItemsBox, { marginTop: 10 }]}>
        <RemoteImage uri={first?.image_url} height={44} radius={10} style={{ width: 44 }} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.text }} numberOfLines={1}>
            {first ? `${first.product_name} · ${first.pack_size}` : 'No items'}
          </Text>
          {more > 0 ? (
            <Text style={typography.small} numberOfLines={1}>
              +{more} more item{more > 1 ? 's' : ''}
            </Text>
          ) : (
            <Text style={typography.small}>Qty {first?.qty ?? 0}</Text>
          )}
        </View>
        <Text style={styles.orderTotal}>{formatCurrency(order.total)}</Text>
      </View>
      <View style={[styles.rowCenter, { marginTop: 10, gap: 6, flexWrap: 'wrap' }]}>
        <SourceBadge source={order.source} />
        <PaymentBadge status={order.payment_status} size="sm" />
        {order.is_on_hold ? <Badge label="On Hold" tone="warning" size="sm" /> : null}
        {onInvoice ? (
          <Pressable
            onPress={(e) => { e.stopPropagation(); onInvoice(order); }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Invoice for ${order.order_no}`}
            style={({ pressed }) => [styles.invoiceBtn, pressed && { opacity: 0.75 }]}
          >
            <Ionicons name="print-outline" size={15} color={colors.primary} />
            <Text style={styles.invoiceBtnText}>Invoice</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

export function OrderTimeline({ history }: { history: OrderStatusHistory[] }) {
  const styles = useThemeStyles(makeStyles);
  if (!history.length) return <Text style={typography.small}>No status history recorded yet.</Text>;
  return (
    <View>
      {history.map((h, idx) => {
        const tone = toneColors[ORDER_STATUS_TONES[h.status]];
        const last = idx === history.length - 1;
        return (
          <View key={h.id} style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ alignItems: 'center', width: 18 }}>
              <View style={[styles.timelineDot, { backgroundColor: last ? tone.fg : colors.card, borderColor: tone.fg }]} />
              {!last ? <View style={styles.timelineLine} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 14 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }}>{ORDER_STATUS_LABELS[h.status]}</Text>
              <Text style={typography.small}>{formatDateTime(h.created_at)}</Text>
              {h.note ? <Text style={[typography.small, { color: colors.textSoft, marginTop: 2 }]}>{h.note}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/* ─────────────────────────── Commissions ─────────────────────────── */

export function CommissionSummaryCard({ summary, title = 'Commission earned', rangeLabel }: { summary: CommissionSummary; title?: string; rangeLabel?: string }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={styles.commissionCard}>
      <View style={[styles.rowBetween]}>
        <Text style={{ color: 'rgba(255,255,255,0.82)', fontSize: 13, fontWeight: '600' }}>{title}</Text>
        {rangeLabel ? (
          <View style={styles.rangePill}>
            <Text style={{ color: colors.white, fontSize: 11, fontWeight: '700' }}>{rangeLabel}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.commissionBig}>{formatCurrency(summary.earned)}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <View style={styles.commissionMini}>
          <Text style={styles.commissionMiniLabel}>Received</Text>
          <Text style={styles.commissionMiniValue}>{formatCurrency(summary.received)}</Text>
        </View>
        <View style={styles.commissionMini}>
          <Text style={styles.commissionMiniLabel}>Pending</Text>
          <Text style={styles.commissionMiniValue}>{formatCurrency(summary.pending)}</Text>
        </View>
        <View style={styles.commissionMini}>
          <Text style={styles.commissionMiniLabel}>Approved</Text>
          <Text style={styles.commissionMiniValue}>{formatCurrency(summary.approved)}</Text>
        </View>
      </View>
      <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 12, marginTop: 10 }}>
        Balance to settle: <Text style={{ fontWeight: '800', color: colors.white }}>{formatCurrency(summary.balance)}</Text>
      </Text>
    </View>
  );
}

export function CommissionEntryRow({ entry, showProfile = false }: { entry: CommissionEntryView; showProfile?: boolean }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <View style={styles.commissionRow}>
      <View style={[styles.commissionIcon, { backgroundColor: entry.role === 'channel_partner' ? colors.infoLight : colors.purpleLight }]}>
        <Ionicons name={entry.role === 'channel_partner' ? 'people' : 'medkit'} size={16} color={entry.role === 'channel_partner' ? colors.info : colors.purple} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }} numberOfLines={1}>
          {showProfile ? entry.profile_name : entry.order_no}
        </Text>
        <Text style={typography.small} numberOfLines={2}>
          {showProfile ? `${entry.order_no} · ` : ''}
          {entry.product_name} ({entry.pack_size}) × {entry.qty}
        </Text>
        <Text style={[typography.small, { marginTop: 1 }]}>
          {formatDate(entry.created_at)} · {formatCurrency(entry.line_total)} order value
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.primaryDark }}>{formatCurrency(entry.amount)}</Text>
        <Badge label={COMMISSION_STATUS_LABELS[entry.status]} tone={COMMISSION_STATUS_TONES[entry.status]} size="sm" />
        {entry.settled_at ? <Text style={{ fontSize: 10.5, color: colors.muted }}>Settled {formatDate(entry.settled_at, false)}</Text> : null}
      </View>
    </View>
  );
}

export function CommissionRuleRow({ rule, productName, categoryName }: { rule: CommissionRule; productName?: string; categoryName?: string }) {
  const styles = useThemeStyles(makeStyles);
  const scope = rule.product_id ? productName ?? 'Product' : rule.category_id ? categoryName ?? 'Category' : 'All products (global)';
  return (
    <View style={styles.commissionRow}>
      <View style={[styles.commissionIcon, { backgroundColor: rule.role === 'channel_partner' ? colors.infoLight : colors.purpleLight }]}>
        <Ionicons name={rule.role === 'channel_partner' ? 'people' : 'medkit'} size={16} color={rule.role === 'channel_partner' ? colors.info : colors.purple} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.text }} numberOfLines={1}>
          {scope}
        </Text>
        <Text style={typography.small}>
          {rule.role === 'channel_partner' ? 'Channel Partner' : 'Agronomist'} · {rule.rate_type === 'percentage' ? 'Percentage of line total' : 'Fixed per pack'}
        </Text>
      </View>
      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.primaryDark }}>
        {rule.rate_type === 'percentage' ? `${rule.rate_value}%` : `${formatCurrency(rule.rate_value)}/pack`}
      </Text>
    </View>
  );
}

/* ─────────────────────────── Farmers ─────────────────────────── */

export function FarmerListCard({ farmer, onPress }: { farmer: FarmerListItem; onPress?: () => void }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Card onPress={onPress} style={{ marginBottom: spacing.md }}>
      <View style={[styles.rowCenter, { gap: 10 }]}>
        <Avatar name={farmer.profile.full_name} uri={farmer.profile.avatar_url ?? farmer.photo_url} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }} numberOfLines={1}>
            {farmer.profile.full_name}
          </Text>
          <Text style={typography.small} numberOfLines={1}>
            {farmer.profile.phone} · {farmer.village?.name ?? '—'}
          </Text>
        </View>
        <Badge
          label={!farmer.is_active || !farmer.profile.is_active ? 'Inactive' : farmer.ordered_this_season ? 'Active buyer' : farmer.total_orders > 0 ? 'Idle this season' : 'Never purchased'}
          tone={!farmer.is_active || !farmer.profile.is_active ? 'neutral' : farmer.ordered_this_season ? 'success' : 'warning'}
          size="sm"
        />
      </View>
      <View style={[styles.rowBetween, { marginTop: 10 }]}>
        <Text style={typography.small}>
          {farmer.total_orders} order{farmer.total_orders === 1 ? '' : 's'} · {formatCurrency(farmer.total_spent)} spent
        </Text>
        <Text style={typography.small}>
          {farmer.last_order_at ? `Last: ${formatDate(farmer.last_order_at, false)}` : 'No orders yet'}
        </Text>
      </View>
      {farmer.crops.length ? (
        <Text style={[typography.small, { marginTop: 4, color: colors.primaryDark, fontWeight: '600' }]} numberOfLines={1}>
          Crops: {farmer.crops.join(', ')}
        </Text>
      ) : null}
    </Card>
  );
}

/* ─────────────────────────── Queries / consultations ─────────────────────────── */

export function QueryCard({ query, onPress, showFarmer = false }: { query: QueryRow; onPress?: () => void; showFarmer?: boolean }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Card onPress={onPress} style={{ marginBottom: spacing.md }}>
      <View style={styles.rowBetween}>
        <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text, flex: 1, paddingRight: 8 }} numberOfLines={2}>
          {query.subject}
        </Text>
        <Badge label={QUERY_STATUS_LABELS[query.status]} tone={QUERY_STATUS_TONES[query.status]} size="sm" />
      </View>
      <Text style={[typography.body, { marginTop: 6, color: colors.textSoft }]} numberOfLines={2}>
        {query.description}
      </Text>
      <Text style={[typography.small, { marginTop: 8 }]} numberOfLines={1}>
        {showFarmer ? `${query.farmer_name} · ${query.village_name ?? '—'} · ` : ''}
        {timeAgo(query.created_at)}
      </Text>
      {query.resolution_note || query.resolved_by_name ? (
        <View style={styles.resolutionBox}>
          <View style={[styles.rowCenter, { gap: 6 }]}>
            <Ionicons name="checkmark-circle" size={15} color={colors.primary} />
            <Text style={styles.resolvedBy}>Resolved by {query.resolved_by_name ?? 'Support team'}</Text>
          </View>
          {query.resolved_by_role ? (
            <View style={styles.resolvedRolePill}>
              <Text style={styles.resolvedRoleText}>{ROLE_LABELS[query.resolved_by_role]}</Text>
            </View>
          ) : null}
          {query.resolution_note ? (
            <Text style={[typography.small, { color: colors.textSoft, marginTop: 6 }]} numberOfLines={3}>
              {query.resolution_note}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/* ─────────────────────────── Visits ─────────────────────────── */

export function ScheduleCard({ schedule, onPress, onComplete }: { schedule: VisitScheduleRow; onPress?: () => void; onComplete?: () => void }) {
  const styles = useThemeStyles(makeStyles);
  const today = toDateKey();
  const isToday = schedule.scheduled_date === today;
  const tone = schedule.status === 'completed' ? 'success' : schedule.status === 'missed' ? 'danger' : isToday ? 'info' : 'neutral';
  const statusLabel = schedule.status === 'planned' && isToday ? 'Today' : VISIT_STATUS_LABELS[schedule.status];
  return (
    <Card onPress={onPress} style={[{ marginBottom: spacing.md }, isToday && schedule.status === 'planned' ? { borderColor: colors.primary, borderWidth: 1.5 } : null]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <View style={styles.rowCenter}>
            <Ionicons name="location" size={15} color={colors.primary} style={{ marginRight: 4 }} />
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text, flex: 1 }} numberOfLines={1}>
              {schedule.village?.name ?? 'Village'}
            </Text>
          </View>
          <Text style={[typography.small, { marginTop: 2 }]}>
            {formatDate(schedule.scheduled_date)} · {schedule.village?.taluka}, {schedule.village?.district}
          </Text>
          {schedule.profile_name ? <Text style={[typography.small, { marginTop: 1 }]}>{schedule.profile_name}</Text> : null}
        </View>
        <Badge label={statusLabel} tone={tone} />
      </View>
      {onComplete && schedule.status !== 'completed' ? (
        <Button title="Complete visit & add report" icon="document-text-outline" size="sm" variant="secondary" onPress={onComplete} style={{ marginTop: 10 }} />
      ) : null}
    </Card>
  );
}

export function VisitReportCard({ report }: { report: VisitReportRow }) {
  const styles = useThemeStyles(makeStyles);
  return (
    <Card style={{ marginBottom: spacing.md }}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text }} numberOfLines={1}>
            {report.village_name}
          </Text>
          <Text style={typography.small}>
            {formatDate(report.visit_date)} · {report.profile_name}
          </Text>
        </View>
        <Badge label={`${report.farmers_contacted} farmers`} tone="green" size="sm" icon="people" />
      </View>
      <View style={{ flexDirection: 'row', marginTop: 10, gap: 8 }}>
        <ReportMetric label="Contacted" value={report.farmers_contacted} />
        <ReportMetric label="Registered" value={report.new_registrations} />
        <ReportMetric label="Orders" value={report.orders_generated} />
        <ReportMetric label="Photos" value={report.photo_urls.length} />
      </View>
      {report.product_discussions ? (
        <Text style={[typography.small, { marginTop: 8, color: colors.textSoft }]} numberOfLines={3}>
          <Text style={{ fontWeight: '700' }}>Discussed: </Text>
          {report.product_discussions}
        </Text>
      ) : null}
      {report.issues ? (
        <Text style={[typography.small, { marginTop: 4, color: colors.danger }]} numberOfLines={2}>
          <Text style={{ fontWeight: '700' }}>Issues: </Text>
          {report.issues}
        </Text>
      ) : null}
    </Card>
  );
}

function ReportMetric({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgAlt, borderRadius: radius.sm, paddingVertical: 7, alignItems: 'center' }}>
      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{value}</Text>
      <Text style={{ fontSize: 10.5, color: colors.muted, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

/* ─────────────────────────── Notifications ─────────────────────────── */

export function NotificationItem({ notification, onPress }: { notification: AppNotification; onPress?: () => void }) {
  const styles = useThemeStyles(makeStyles);
  const iconMap: Record<string, IconName> = {
    registration: 'person-add',
    order: 'cart',
    order_status: 'swap-horizontal',
    delivery: 'car',
    commission: 'cash',
    attendance: 'time',
    visit: 'navigate',
    query: 'help-buoy',
    consultation: 'chatbubbles',
    stock: 'cube',
    general: 'notifications',
  };
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.notifRow, !notification.is_read && { backgroundColor: colors.unreadRow }, pressed && { opacity: 0.85 }]}>
      <View style={[styles.notifIcon, { backgroundColor: notification.is_read ? colors.neutralLight : colors.primaryLight }]}>
        <Ionicons name={iconMap[notification.type] ?? 'notifications'} size={18} color={notification.is_read ? colors.muted : colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.rowBetween}>
          <Text style={{ fontSize: 14, fontWeight: notification.is_read ? '600' : '800', color: colors.text, flex: 1 }} numberOfLines={1}>
            {notification.title}
          </Text>
          <Text style={{ fontSize: 11, color: colors.muted, marginLeft: 8 }}>{timeAgo(notification.created_at)}</Text>
        </View>
        <Text style={[typography.small, { marginTop: 2 }]} numberOfLines={3}>
          {notification.body}
        </Text>
      </View>
      {!notification.is_read ? <View style={styles.unreadDot} /> : null}
    </Pressable>
  );
}

/* ─────────────────────────── Attendance panel ─────────────────────────── */

export function AttendancePanel({
  profileId,
  attendance,
  onPickPhoto,
}: {
  profileId: string;
  attendance: Attendance | null | undefined;
  onPickPhoto?: () => Promise<string | null>;
}) {
  const styles = useThemeStyles(makeStyles);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const checkIn = useApiMutation(() => getApi().attendance.recordAttendanceCheckIn({ profileId, note: 'Field duty check-in' }));
  const checkOut = useApiMutation(() => getApi().attendance.recordAttendanceCheckOutByProfileId(profileId));
  const checkedIn = !!attendance?.check_in_at;
  const checkedOut = !!attendance?.check_out_at;
  void onPickPhoto;

  const statusText = checkedOut
    ? `Checked out at ${formatTime(attendance?.check_out_at)}`
    : checkedIn
      ? `Checked in at ${formatTime(attendance?.check_in_at)}`
      : 'You have not marked attendance today';

  return (
    <Card>
      <View style={[styles.rowCenter, { gap: 10 }]}>
        <View style={[styles.attendanceIcon, { backgroundColor: checkedIn ? colors.primaryLight : colors.warningLight }]}>
          <Ionicons name={checkedIn ? 'checkmark-done' : 'time'} size={20} color={checkedIn ? colors.primary : colors.warning} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text }}>Today's attendance</Text>
          <Text style={typography.small}>{statusText}</Text>
        </View>
      </View>
      {!checkedIn ? (
        <Button
          title="Mark Check In"
          icon="log-in-outline"
          loading={busy || checkIn.isPending}
          onPress={async () => {
            try {
              setBusy(true);
              await checkIn.mutateAsync(undefined);
              toast('Checked in. Have a productive day!', 'success');
            } catch (e) {
              toast(e instanceof Error ? e.message : 'Check-in failed', 'error');
            } finally {
              setBusy(false);
            }
          }}
          style={{ marginTop: 12 }}
        />
      ) : !checkedOut ? (
        <Button
          title="Mark Check Out"
          icon="log-out-outline"
          variant="outline"
          loading={busy || checkOut.isPending}
          onPress={async () => {
            try {
              setBusy(true);
              await checkOut.mutateAsync(undefined);
              toast('Checked out. See you tomorrow!', 'success');
            } catch (e) {
              toast(e instanceof Error ? e.message : 'Check-out failed', 'error');
            } finally {
              setBusy(false);
            }
          }}
          style={{ marginTop: 12 }}
        />
      ) : (
        <Text style={[typography.small, { marginTop: 10, color: colors.primaryDark, fontWeight: '600' }]}>
          Attendance complete for today. {attendance?.check_in_at && attendance.check_out_at ? `Worked ${Math.max(0, Math.round((new Date(attendance.check_out_at).getTime() - new Date(attendance.check_in_at).getTime()) / 60000))} min.` : ''}
        </Text>
      )}
    </Card>
  );
}

/* ─────────────────────────── Misc ─────────────────────────── */

export function SectionNote({ children }: { children: React.ReactNode }) {
  return <Text style={[typography.small, { marginBottom: spacing.sm }]}>{children}</Text>;
}

export function ScreenTitleBlock({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ marginBottom: spacing.sm }}>
      <Text style={typography.h1}>{title}</Text>
      {subtitle ? <Text style={[typography.small, { marginTop: 3 }]}>{subtitle}</Text> : null}
    </View>
  );
}

export { SectionTitle, spacing };

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: spacing.lg },
  summaryName: { fontSize: 13.5, fontWeight: '700', color: c.text, lineHeight: 19 },
  summaryPrice: { fontSize: 14, fontWeight: '800', color: c.primaryDark },
  invoiceBtn: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.primaryLight, borderWidth: 1, borderColor: c.primaryMid },
  invoiceBtnText: { fontSize: 12, fontWeight: '700', color: c.primaryDark },
  productCard: {
    width: '48.2%',
    backgroundColor: c.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.border,
    padding: 10,
    marginBottom: 13,
    ...shadow,
  },
  packTag: { position: 'absolute', top: 8, left: 8, backgroundColor: c.packTagBg, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full },
  packTagText: { color: c.white, fontSize: 10, fontWeight: '700' },
  outOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.outOverlay, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  outText: { backgroundColor: c.danger, color: c.white, fontSize: 11, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.full, overflow: 'hidden' },
  productBrand: { fontSize: 10.5, fontWeight: '800', color: c.muted, letterSpacing: 0.55, textTransform: 'uppercase' },
  productName: { fontSize: 14.5, fontWeight: '800', color: c.text, lineHeight: 19, marginTop: 3, letterSpacing: -0.15 },
  productPriceLabel: { fontSize: 10.5, fontWeight: '600', color: c.muted, marginBottom: 1 },
  productPrice: { fontSize: 16.5, fontWeight: '800', color: c.primaryDark, letterSpacing: -0.3 },
  addBtn: { width: 36, height: 36, borderRadius: radius.sm + 3, backgroundColor: c.primaryButton, alignItems: 'center', justifyContent: 'center', shadowColor: c.ctaShadow, shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  qtyStepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.full, backgroundColor: c.primaryButton, overflow: 'hidden' },
  qtyStepperBtn: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center' },
  qtyStepperValue: { minWidth: 18, textAlign: 'center', fontSize: 13, fontWeight: '800', color: c.onPrimary },
  orderNo: { fontSize: 14.5, fontWeight: '800', color: c.primaryDark, letterSpacing: 0.1 },
  orderItemsBox: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: c.bgAlt, borderRadius: radius.md, padding: 9, borderWidth: 1, borderColor: c.border },
  orderTotal: { fontSize: 16, fontWeight: '800', color: c.text, letterSpacing: -0.3 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2.5, marginTop: 3 },
  timelineLine: { width: 2, flex: 1, backgroundColor: c.border, marginTop: 2, marginBottom: -8 },
  commissionCard: { backgroundColor: c.primaryButton, borderRadius: radius.lg, padding: spacing.lg, ...shadow },
  rangePill: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.full },
  commissionBig: { color: c.white, fontSize: 30, fontWeight: '800', marginTop: 6, letterSpacing: -0.5 },
  commissionMini: { flex: 1, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 8 },
  commissionMiniLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 10.5, fontWeight: '600' },
  commissionMiniValue: { color: c.white, fontSize: 14.5, fontWeight: '800', marginTop: 2 },
  commissionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  commissionIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  resolutionBox: { marginTop: 8, backgroundColor: c.primaryLight, borderRadius: radius.sm, padding: 10, borderWidth: 1, borderColor: c.primaryMid },
  resolvedBy: { fontSize: 13, fontWeight: '800', color: c.primaryDark },
  resolvedRolePill: { alignSelf: 'flex-start', marginTop: 5, backgroundColor: c.card, borderRadius: radius.full, borderWidth: 1, borderColor: c.primaryMid, paddingHorizontal: 8, paddingVertical: 2 },
  resolvedRoleText: { fontSize: 10.5, fontWeight: '800', color: c.primaryDark },
  notifRow: { flexDirection: 'row', gap: 12, padding: 13, borderRadius: radius.lg, marginBottom: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, ...shadowSoft },
  notifIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary, marginTop: 6 },
  attendanceIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
}));
