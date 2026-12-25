"use client";

import { TestModeNote } from "@/features/payments/components/test-mode-note";
import { AdminState, AdminPanel, Empty, money, date, Status } from "./admin-operations-parts";
import { useAdminData } from "./use-admin-operations-data";

type BookingData = {
  bookings: Array<{
    id: string;
    bookingReference: string;
    listing: { title: string };
    customer: { name: string; email: string };
    status: string;
    startAt: string;
    endAt: string;
    totalPrice: string;
    currency: string;
    payments: Array<{ status: string; amount: string }>;
  }>;
  payments: Array<{
    id: string;
    amount: string;
    currency: string;
    status: string;
    paymentMethod: string;
    paymentType: string;
    createdAt: string;
    paidAt: string | null;
    customer: { name: string; email: string };
    booking: { bookingReference: string; listing: { title: string } } | null;
    rentalAgreement: { listing: { title: string } } | null;
    refunds: Array<{ status: string; amount: string }>;
  }>;
};
export function AdminBookings() {
  const { data, ...state } = useAdminData<BookingData>("/bookings");
  return (
    <AdminState
      authLoaded={state.authLoaded}
      signedIn={state.signedIn}
      busy={state.busy}
      error={state.error}
    >
      {data && (
        <div className="aops-stack">
          <p className="aops-hint">
            Oversight only. Booking and payment state changes must come from the booking workflow or
            verified payment processor.
          </p>
          <TestModeNote />
          <AdminPanel title="Bookings">
            {data.bookings.length ? (
              <div className="aops-table-wrap">
                <table className="aops-table">
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Listing</th>
                      <th>Customer</th>
                      <th>Dates</th>
                      <th>Status</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.bookings.map((booking) => (
                      <tr key={booking.id}>
                        <td>{booking.bookingReference}</td>
                        <td>{booking.listing.title}</td>
                        <td>
                          {booking.customer.name}
                          <small>{booking.customer.email}</small>
                        </td>
                        <td>
                          {date(booking.startAt)} – {date(booking.endAt)}
                        </td>
                        <td>
                          <Status>{booking.status}</Status>
                        </td>
                        <td>{money(booking.totalPrice, booking.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty />
            )}
          </AdminPanel>
          <AdminPanel title="Payments">
            {data.payments.length ? (
              <div className="aops-table-wrap">
                <table className="aops-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Booking / listing</th>
                      <th>Type / method</th>
                      <th>Status</th>
                      <th>Amount</th>
                      <th>Paid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>
                          {payment.customer.name}
                          <small>{payment.customer.email}</small>
                        </td>
                        <td>
                          {payment.booking?.bookingReference ??
                            payment.rentalAgreement?.listing.title ??
                            "—"}
                          <small>{payment.booking?.listing.title}</small>
                        </td>
                        <td>
                          {payment.paymentType} / {payment.paymentMethod}
                        </td>
                        <td>
                          <Status>{payment.status}</Status>
                          {payment.refunds.map((refund, index) => (
                            <small key={index}>
                              Refund {refund.status}: {money(refund.amount, payment.currency)}
                            </small>
                          ))}
                        </td>
                        <td>{money(payment.amount, payment.currency)}</td>
                        <td>{payment.paidAt ? date(payment.paidAt) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty />
            )}
          </AdminPanel>
        </div>
      )}
    </AdminState>
  );
}
