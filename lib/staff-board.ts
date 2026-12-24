import { completeServiceRequest } from "./retention";
import { getStaff } from "./growth";
import { staffRole } from "./staff-login";
import {
  billKey,
  clearTable,
  getAccess,
  getStore,
  publicEntity,
  requireFeature,
  StoreError,
  summarizeBill,
  updateOrderStatus,
  type Store,
} from "./store";
import type { Bill, Order, OrderStatus, ServiceRequest, Staff, StaffBoard, StaffOrder, StaffRole, StaffTable } from "./types";
import { isUnconfirmed } from "./whatsapp-order";

/*
 * What waiters and the kitchen see and do. This is all a staff login reaches on the server: every other owner route
 * refuses it (`requireOwner` in lib/auth.ts), so something new stays with the owner until it is added here.
 *
 * Kitchen: orders to cook, dine-in and takeaway, without prices, payments or customer details. It starts them and
 * marks them ready.
 * Waiter: the tables' calls, orders and bills, and their own tips. They mark calls handled and orders served, and
 * clear a table once its bill is paid.
 * Owner only: cancelling an order, confirming Whish and WhatsApp orders, handing over takeaway (it records the cash),
 * sales, other people's tips, customers, the menu and every setting.
 *
 * Each value is copied field by field, so a field added to an order or a bill later doesn't reach staff by accident.
 */

const moves: Record<StaffRole, OrderStatus[]> = { kitchen: ["preparing", "ready"], waiter: ["served"] };

/** The orders someone with this role works on, oldest first. */
function ordersFor(store: Store, role: StaffRole): Order[] {
  return store.orders
    .filter((order) => {
      if (!["new", "preparing", "ready"].includes(order.status) || isUnconfirmed(order)) {
        return false;
      }
      if (!order.pickup) {
        return true;
      }
      // The kitchen waits for a Whish takeaway order until the owner confirms the money (or starts it anyway).
      const unpaidWhish = order.payment?.method === "whish" && order.payment.status !== "confirmed";
      return role === "kitchen" && !(order.status === "new" && unpaidWhish);
    })
    .sort((first, second) => first.createdAt.localeCompare(second.createdAt));
}

const orderView = (order: Order): StaffOrder => ({
  number: order.number,
  table: order.table,
  status: order.status,
  lines: order.lines.map(({ name, modifiers, quantity, note }) => ({ name, modifiers, quantity, note })),
  createdAt: order.createdAt,
  takeaway: order.pickup ? { code: order.pickup.code, at: order.pickup.at } : undefined,
});

function billForStaff(bill: Bill): NonNullable<StaffTable["bill"]> {
  const { summary } = summarizeBill(bill);
  return {
    status: bill.status,
    lines: bill.lines.map(({ id, name, modifiers, quantity, unitPrice, guestName }) => ({ id, name, modifiers, quantity, unitPrice, guestName })),
    discount: summary.discount,
    total: summary.total,
    paid: summary.paid,
    remaining: summary.remaining,
    awaiting: summary.awaiting,
    // The waiter collects it, so they need the full amount (with the tip) and the change.
    cash: bill.payments
      .filter((payment) => payment.method === "cash")
      .map((payment) => ({ id: payment.id, total: payment.total, change: payment.cash?.changeUsd ?? 0, createdAt: payment.createdAt })),
  };
}

function memberOf(slug: string, staffId: string): Staff {
  requireFeature(slug, "ordering");
  const member = getStore(slug).staff.find((candidate) => candidate.id === staffId);
  if (!member) {
    throw new StoreError("Sign in to continue", 401);
  }
  return member;
}

function requireWaiter(member: Staff): void {
  if (staffRole(member) !== "waiter") {
    throw new StoreError("Only waiters can do this", 403);
  }
}

export function getStaffBoard(slug: string, staffId: string): StaffBoard {
  const member = memberOf(slug, staffId);
  const store = getStore(slug);
  const role = staffRole(member);
  const { name, brand } = publicEntity(slug);
  const board: StaffBoard = {
    place: { name, logo: brand.logo },
    me: { name: member.name, role },
    orders: ordersFor(store, role).map(orderView),
  };
  if (role === "waiter") {
    const tableCount = Math.min(store.entity.tableCount, getAccess(slug).maxTables);
    board.floor = {
      myTables: member.tables,
      tipsToday: getStaff(slug).find((candidate) => candidate.id === staffId)?.tipsToday ?? 0,
      lbpRate: store.entity.lbpRate,
      calls: store.serviceRequests
        .filter((request) => request.status === "open")
        .map(({ id, table, type, personName, timing, note, createdAt }) => ({ id, table, type, personName, timing, note, createdAt })),
      tables: Array.from({ length: tableCount }, (_, index) => {
        const bill = store.bills.get(billKey(slug, index + 1));
        return { table: index + 1, bill: bill ? billForStaff(bill) : null };
      }),
    };
  }
  return board;
}

/** Orders are named by their number: guest pages open a takeaway order, with its phone number, to anyone who has its id. */
export function moveStaffOrder(slug: string, staffId: string, number: number, status: unknown): { number: number; status: OrderStatus } {
  const role = staffRole(memberOf(slug, staffId));
  const order = ordersFor(getStore(slug), role).find((candidate) => candidate.number === number);
  if (!order) {
    throw new StoreError("Order not found", 404);
  }
  if (!moves[role].includes(status as OrderStatus)) {
    throw new StoreError("Only the owner can do this", 403);
  }
  return { number, status: updateOrderStatus(slug, order.id, status as OrderStatus).status };
}

export function completeStaffCall(slug: string, staffId: string, requestId: string): Pick<ServiceRequest, "id" | "status"> {
  requireWaiter(memberOf(slug, staffId));
  const { id, status } = completeServiceRequest(slug, requestId);
  return { id, status };
}

/** Clearing deletes the bill, so a waiter can only do it once everything is paid. */
export function clearPaidTable(slug: string, staffId: string, table: number): { cleared: true } {
  requireWaiter(memberOf(slug, staffId));
  if (getStore(slug).bills.get(billKey(slug, table))?.status !== "paid") {
    throw new StoreError("This table's bill is not paid yet", 403);
  }
  clearTable(slug, table);
  return { cleared: true };
}
