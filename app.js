
const API = "";

async function api(url, options = {}) {
    const response = await fetch(API + url, {
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || data.message || "Request failed");
    }

    return data;
}

function showMessage(message, type = "success") {
    let box = document.getElementById("appMessage");

    if (!box) {
        box = document.createElement("div");
        box.id = "appMessage";
        document.body.appendChild(box);
    }

    box.className = "app-message " + type;
    box.textContent = message;
    box.style.display = "block";

    clearTimeout(window.messageTimer);
    window.messageTimer = setTimeout(() => {
        box.style.display = "none";
    }, 4000);
}

function money(amount) {
    return "₹" + (Number(amount || 0) / 100).toFixed(2);
}

function getValue(id) {
    return document.getElementById(id)?.value?.trim() || "";
}

function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
}

function setHTML(id, value) {
    const element = document.getElementById(id);
    if (element) element.innerHTML = value;
}

// ----------------------------------
// CUSTOMER BOOKING
// ----------------------------------

async function createBooking() {
    try {
        const name = getValue("customerName");
        const email = getValue("customerEmail");
        const phone = getValue("customerPhone");
        const stadium = getValue("stadium");
        const date = getValue("bookingDate");
        const slot = getValue("bookingSlot");
        const amount = Number(getValue("bookingAmount"));

        if (!name || !email || !phone || !stadium || !date || !slot) {
            showMessage("Please fill in all booking details.", "error");
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            showMessage("Enter a valid booking amount.", "error");
            return;
        }

        const result = await api("/api/create-order", {
            method: "POST",
            body: JSON.stringify({
                customer_name: name,
                customer_email: email,
                customer_phone: phone,
                stadium: stadium,
                booking_date: date,
                booking_slot: slot,
                amount: Math.round(amount * 100)
            })
        });

        if (!result.order_id || !result.key_id) {
            throw new Error("Payment gateway details are missing.");
        }

        if (typeof Razorpay === "undefined") {
            throw new Error("Razorpay checkout did not load. Refresh the page.");
        }

        const paymentOptions = {
            key: result.key_id,
            amount: result.amount,
            currency: result.currency || "INR",
            name: "SLN SportsBook",
            description: "Stadium Booking",
            order_id: result.order_id,

            handler: async function (payment) {
                try {
                    const verified = await api("/api/verify-payment", {
                        method: "POST",
                        body: JSON.stringify({
                            booking_id: result.booking_id,
                            razorpay_order_id: payment.razorpay_order_id,
                            razorpay_payment_id: payment.razorpay_payment_id,
                            razorpay_signature: payment.razorpay_signature
                        })
                    });

                    showMessage(
                        verified.message || "Payment verified successfully."
                    );

                    await loadCustomerBookings();
                } catch (error) {
                    showMessage(error.message, "error");
                }
            },

            modal: {
                ondismiss: function () {
                    showMessage("Payment window closed.", "error");
                }
            },

            prefill: {
                name: name,
                email: email,
                contact: phone
            },

            theme: {
                color: "#b7ef59"
            }
        };

        const checkout = new Razorpay(paymentOptions);

        checkout.on("payment.failed", function (event) {
            showMessage(
                event.error?.description || "Payment failed.",
                "error"
            );
        });

        checkout.open();

    } catch (error) {
        showMessage(error.message, "error");
    }
}

// ----------------------------------
// CUSTOMER BOOKING HISTORY
// ----------------------------------

async function loadCustomerBookings() {
    try {
        const email = getValue("customerLookupEmail") ||
                      getValue("customerEmail");

        if (!email) {
            showMessage("Enter your booking email.", "error");
            return;
        }

        const result = await api(
            "/api/customer-bookings?email=" + encodeURIComponent(email)
        );

        const bookings = result.bookings || [];
        const container = document.getElementById("bookingList");

        if (!container) return;

        container.innerHTML = "";

        if (!bookings.length) {
            container.textContent = "No bookings found.";
            return;
        }

        bookings.forEach(booking => {
            const card = document.createElement("div");
            card.className = "booking-card";

            const title = document.createElement("h3");
            title.textContent = booking.stadium || "Stadium booking";

            const details = document.createElement("p");
            details.textContent =
                `Booking: ${booking.id} | Date: ${booking.booking_date} | ` +
                `Amount: ${money(booking.amount)} | Status: ${booking.status}`;

            card.append(title, details);

            if (String(booking.status).toUpperCase() === "PAID") {
                const refundButton = document.createElement("button");
                refundButton.textContent = "Request 50% Refund";
                refundButton.className = "btn btn-refund";

                refundButton.addEventListener("click", () => {
                    openRefundDialog(booking.id);
                });

                card.appendChild(refundButton);
            }

            container.appendChild(card);
        });

    } catch (error) {
        showMessage(error.message, "error");
    }
}

// ----------------------------------
// REFUND REQUEST
// ----------------------------------

let selectedRefundBooking = null;

function openRefundDialog(bookingId) {
    selectedRefundBooking = bookingId;

    const dialog = document.getElementById("refundDialog");

    if (dialog && typeof dialog.showModal === "function") {
        dialog.showModal();
        return;
    }

    const method = prompt(
        "Enter refund method: razorpay or manual_upi"
    );

    if (method) {
        requestRefund(method);
    }
}

async function requestRefund(method) {
    try {
        if (!selectedRefundBooking) {
            throw new Error("Select a valid booking.");
        }

        if (!["razorpay", "manual_upi"].includes(method)) {
            throw new Error("Invalid refund method.");
        }

        const result = await api("/api/refund-request", {
            method: "POST",
            body: JSON.stringify({
                booking_id: selectedRefundBooking,
                refund_method: method
            })
        });

        showMessage(
            result.message || "50% refund request submitted successfully."
        );

        const dialog = document.getElementById("refundDialog");
        if (dialog?.open) dialog.close();

        selectedRefundBooking = null;
        await loadCustomerBookings();

    } catch (error) {
        showMessage(error.message, "error");
    }
}

// ----------------------------------
// ADMIN LOGIN
// ----------------------------------

async function adminLogin() {
    try {
        const password = getValue("adminPassword");

        if (!password) {
            showMessage("Enter admin password.", "error");
            return;
        }

        await api("/api/admin/login", {
            method: "POST",
            body: JSON.stringify({ password })
        });

        showMessage("Admin login successful.");
        await loadAdminRefunds();

    } catch (error) {
        showMessage(error.message, "error");
    }
}

// ----------------------------------
// ADMIN REFUND DASHBOARD
// ----------------------------------

async function loadAdminRefunds() {
    try {
        const result = await api("/api/admin/refunds");
        const refunds = result.refunds || [];

        const table = document.getElementById("refundTable");
        if (!table) return;

        table.innerHTML = "";

        refunds.forEach(refund => {
            const row = document.createElement("tr");

            const values = [
                refund.id,
                refund.booking_id,
                refund.customer_name,
                money(refund.refund_amount),
                refund.refund_method,
                refund.status
            ];

            values.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value ?? "";
                row.appendChild(cell);
            });

            const actionCell = document.createElement("td");

            if (refund.status === "PENDING") {
                const processButton = document.createElement("button");
                processButton.textContent =
                    refund.refund_method === "razorpay"
                        ? "Process Razorpay Refund"
                        : "Enter UTR";

                processButton.className = "btn btn-primary";

                processButton.addEventListener("click", () => {
                    processAdminRefund(refund.id, refund.refund_method);
                });

                actionCell.appendChild(processButton);
            } else {
                actionCell.textContent = "No action";
            }

            row.appendChild(actionCell);
            table.appendChild(row);
        });

        setText("pendingRefundCount",
            refunds.filter(r => r.status === "PENDING").length);

        setText("approvedRefundCount",
            refunds.filter(r =>
                ["PROCESSED", "PAID_MANUAL"].includes(r.status)
            ).length);

        setText("totalRefundAmount",
            money(refunds.reduce((sum, r) => {
                return sum + (
                    ["PROCESSED", "PAID_MANUAL"].includes(r.status)
                        ? Number(r.refund_amount || 0)
                        : 0
                );
            }, 0)));

    } catch (error) {
        showMessage(error.message, "error");
    }
}

// ----------------------------------
// ADMIN PROCESS REFUND
// ----------------------------------

async function processAdminRefund(refundId, method) {
    try {
        let endpoint = "/api/admin/process-razorpay-refund";
        let body = { refund_id: refundId };

        if (method === "manual_upi") {
            const utr = prompt(
                "Enter the UTR/reference number after completing the UPI transfer:"
            );

            if (!utr || !utr.trim()) {
                showMessage("UTR number is required.", "error");
                return;
            }

            endpoint = "/api/admin/mark-manual-refund-paid";
            body = {
                refund_id: refundId,
                utr: utr.trim()
            };
        }

        const result = await api(endpoint, {
            method: "POST",
            body: JSON.stringify(body)
        });

        showMessage(
            result.message || "Refund processing request completed."
        );

        await loadAdminRefunds();

    } catch (error) {
        showMessage(error.message, "error");
    }
}

// ----------------------------------
// BUTTON CONNECTIONS
// ----------------------------------

document.addEventListener("DOMContentLoaded", () => {
    const connect = (id, callback) => {
        const element = document.getElementById(id);
        if (element) element.addEventListener("click", callback);
    };

    connect("bookingSubmit", createBooking);
    connect("loadBookingsBtn", loadCustomerBookings);
    connect("adminLoginBtn", adminLogin);
    connect("refreshRefundsBtn", loadAdminRefunds);

    connect("razorpayRefundBtn", () => requestRefund("razorpay"));
    connect("manualUpiRefundBtn", () => requestRefund("manual_upi"));

    const closeButton = document.getElementById("closeRefundDialog");
    closeButton?.addEventListener("click", () => {
        document.getElementById("refundDialog")?.close();
    });
});
