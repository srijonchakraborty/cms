import type { FcOrderRecord, FcPayoutRecord, FcShopMemberRecord } from './fcommerce.repository.js';

export interface FcFinanceSummary {
  totalOrders: number;
  deliveredOrders: number;
  returnedOrders: number;
  inTransitOrBookedOrders: number;
  grossDeliveredSalesBdt: number;
  pendingCodBdt: number;
  courierFeesBdt: number;
  twoWayReturnLossBdt: number;
  cogsTotalBdt: number;
  estimatedNetProfitBdt: number;
  totalExpectedPayoutBdt: number;
  totalReceivedPayoutBdt: number;
  totalDiscrepancyBdt: number;
  discrepancyCount: number;
}

export interface FcModeratorStatsItem {
  userId: string;
  displayName: string;
  totalOrders: number;
  deliveredOrders: number;
  returnedOrders: number;
  deliveryRatePct: number;
  returnRatePct: number;
  redOverridesCount: number;
}

/** Computes COD pipeline, return loss, net margin, and payout discrepancies. */
export function summarizeCodFinance(
  orders: FcOrderRecord[],
  payouts: FcPayoutRecord[],
): FcFinanceSummary {
  let deliveredOrders = 0;
  let returnedOrders = 0;
  let inTransitOrBookedOrders = 0;
  let grossDeliveredSalesBdt = 0;
  let inFlightCodBdt = 0;
  let deliveredCodTotalBdt = 0;
  let courierFeesBdt = 0;
  let twoWayReturnLossBdt = 0;
  let cogsTotalBdt = 0;

  for (const order of orders) {
    if (order.status === 'delivered' || order.status === 'partial_delivered') {
      deliveredOrders += 1;
      grossDeliveredSalesBdt += order.subtotalBdt;
      deliveredCodTotalBdt += order.codAmountBdt;
      courierFeesBdt += order.courierFeeBdt + order.codFeeBdt;
      cogsTotalBdt += order.cogsBdt;
    } else if (order.status === 'returned' || order.status === 'cancelled') {
      returnedOrders += 1;
      const loss =
        order.returnFeeBdt > 0
          ? order.returnFeeBdt
          : order.deliveryChargeBdt + order.courierFeeBdt;
      twoWayReturnLossBdt += loss;
    } else if (order.status === 'booked' || order.status === 'in_transit') {
      inTransitOrBookedOrders += 1;
      inFlightCodBdt += order.codAmountBdt;
    }
  }

  let totalExpectedPayoutBdt = 0;
  let totalReceivedPayoutBdt = 0;
  let discrepancyCount = 0;

  for (const p of payouts) {
    totalExpectedPayoutBdt += p.expectedBdt;
    totalReceivedPayoutBdt += p.receivedBdt;
    if (p.discrepancyBdt !== 0) {
      discrepancyCount += 1;
    }
  }

  const unsettledDeliveredCod = Math.max(0, deliveredCodTotalBdt - totalReceivedPayoutBdt);
  const pendingCodBdt = inFlightCodBdt + unsettledDeliveredCod;
  const totalDiscrepancyBdt = totalReceivedPayoutBdt - totalExpectedPayoutBdt;
  const estimatedNetProfitBdt =
    grossDeliveredSalesBdt - cogsTotalBdt - courierFeesBdt - twoWayReturnLossBdt;

  return {
    totalOrders: orders.length,
    deliveredOrders,
    returnedOrders,
    inTransitOrBookedOrders,
    grossDeliveredSalesBdt,
    pendingCodBdt,
    courierFeesBdt,
    twoWayReturnLossBdt,
    cogsTotalBdt,
    estimatedNetProfitBdt,
    totalExpectedPayoutBdt,
    totalReceivedPayoutBdt,
    totalDiscrepancyBdt,
    discrepancyCount,
  };
}

/** Neutralizes spreadsheet formula injection triggers and quotes RFC-4180 CSV values. */
export function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/** Exports F-Commerce ledger rows safely as CSV text. */
export function buildOrdersCsv(orders: FcOrderRecord[]): string {
  const header = [
    'Invoice',
    'Status',
    'Recipient Name',
    'Phone',
    'Zone',
    'District',
    'Subtotal BDT',
    'Delivery Fee BDT',
    'Advance BDT',
    'COD Total BDT',
    'COGS BDT',
    'Courier Fee BDT',
    'Return Fee BDT',
    'Tracking Code',
    'Created At',
  ]
    .map((col) => escapeCsvCell(col))
    .join(',');

  const lines = orders.map((o) =>
    [
      o.invoiceCode,
      o.status,
      o.recipientName,
      o.recipientPhone,
      o.deliveryZone,
      o.district ?? '',
      o.subtotalBdt,
      o.deliveryChargeBdt,
      o.advancePaidBdt,
      o.codAmountBdt,
      o.cogsBdt,
      o.courierFeeBdt,
      o.returnFeeBdt,
      o.trackingCode ?? '',
      o.createdAt.toISOString(),
    ]
      .map((cell) => escapeCsvCell(cell))
      .join(','),
  );

  return [header, ...lines].join('\r\n');
}

/** Computes delivery and return KPIs per moderator/owner member. */
export function computeModeratorStats(
  orders: FcOrderRecord[],
  members: FcShopMemberRecord[],
): FcModeratorStatsItem[] {
  const memberNames = new Map<string, string>();
  for (const m of members) {
    memberNames.set(m.cmsUserId, m.displayName);
  }

  const buckets = new Map<
    string,
    {
      total: number;
      delivered: number;
      returned: number;
      overrides: number;
    }
  >();

  for (const o of orders) {
    const actor = o.createdByUserId ?? 'system';
    const b = buckets.get(actor) ?? { total: 0, delivered: 0, returned: 0, overrides: 0 };
    b.total += 1;
    if (o.status === 'delivered' || o.status === 'partial_delivered') {
      b.delivered += 1;
    } else if (o.status === 'returned' || o.status === 'cancelled') {
      b.returned += 1;
    }
    if (o.riskOverrideNote) {
      b.overrides += 1;
    }
    buckets.set(actor, b);
  }

  return [...buckets.entries()].map(([userId, stat]) => {
    const completed = stat.delivered + stat.returned;
    const deliveryRatePct =
      completed > 0 ? Math.round((stat.delivered / completed) * 1000) / 10 : 0;
    const returnRatePct =
      completed > 0 ? Math.round((stat.returned / completed) * 1000) / 10 : 0;

    return {
      userId,
      displayName: memberNames.get(userId) ?? 'Team Member',
      totalOrders: stat.total,
      deliveredOrders: stat.delivered,
      returnedOrders: stat.returned,
      deliveryRatePct,
      returnRatePct,
      redOverridesCount: stat.overrides,
    };
  });
}
