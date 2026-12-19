'use client';

import React from 'react';
import {
  COMMISSION_STATUS_LABELS,
  COMMISSION_STATUS_TONES,
  CONSULTATION_STATUS_LABELS,
  CONSULTATION_STATUS_TONES,
  ORDER_SOURCE_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  PAYMENT_STATUS_LABELS,
  QUERY_STATUS_LABELS,
  QUERY_STATUS_TONES,
  ROLE_LABELS,
  STOCK_STATUS_LABELS,
  STOCK_STATUS_TONES,
  VISIT_STATUS_LABELS,
  type CommissionStatus,
  type ConsultationStatus,
  type OrderSource,
  type OrderStatus,
  type PaymentStatus,
  type QueryStatus,
  type Role,
  type StockStatus,
  type Tone,
  type VisitStatus,
} from '@agriconnect/shared';
import { Badge } from './ui';

/** UI-only tone maps for enums that don't carry one in shared constants. */
export const SOURCE_TONES: Record<OrderSource, Tone> = { farmer: 'green', channel_partner: 'info', agronomist: 'purple' };
export const PAYMENT_TONES: Record<PaymentStatus, Tone> = { pending: 'warning', collected: 'success' };
export const ROLE_TONES: Record<Role, Tone> = { farmer: 'green', channel_partner: 'info', agronomist: 'purple', admin: 'neutral' };
export const VISIT_TONES: Record<VisitStatus, Tone> = { planned: 'info', completed: 'success', missed: 'danger' };

export const OrderStatusPill = ({ status }: { status: OrderStatus }) => <Badge tone={ORDER_STATUS_TONES[status]} dot>{ORDER_STATUS_LABELS[status]}</Badge>;
export const PaymentPill = ({ status }: { status: PaymentStatus }) => <Badge tone={PAYMENT_TONES[status]}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
export const SourcePill = ({ source }: { source: OrderSource }) => <Badge tone={SOURCE_TONES[source]}>{ORDER_SOURCE_LABELS[source]}</Badge>;
export const RolePill = ({ role }: { role: Role }) => <Badge tone={ROLE_TONES[role]}>{ROLE_LABELS[role]}</Badge>;
export const StockPill = ({ status }: { status: StockStatus }) => <Badge tone={STOCK_STATUS_TONES[status]} dot>{STOCK_STATUS_LABELS[status]}</Badge>;
export const CommissionPill = ({ status }: { status: CommissionStatus }) => <Badge tone={COMMISSION_STATUS_TONES[status]} dot>{COMMISSION_STATUS_LABELS[status]}</Badge>;
export const VisitPill = ({ status }: { status: VisitStatus }) => <Badge tone={VISIT_TONES[status]}>{VISIT_STATUS_LABELS[status]}</Badge>;
export const QueryPill = ({ status }: { status: QueryStatus }) => <Badge tone={QUERY_STATUS_TONES[status]} dot>{QUERY_STATUS_LABELS[status]}</Badge>;
export const ConsultationPill = ({ status }: { status: ConsultationStatus }) => <Badge tone={CONSULTATION_STATUS_TONES[status]} dot>{CONSULTATION_STATUS_LABELS[status]}</Badge>;
