import os, hmac, hashlib, sqlite3, uuid, json
from datetime import datetime
from functools import wraps
from decimal import Decimal, ROUND_HALF_UP

import requests
from flask import Flask, request, jsonify, render_template, session
from dotenv import load_dotenv

load_dotenv()
app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "CHANGE_THIS_SECRET_BEFORE_DEPLOYMENT")
DB = os.getenv("DATABASE_PATH", "sportsbook.db")
RZP_KEY_ID = os.getenv("RAZORPAY_KEY_ID", "")
RZP_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET", "")
RZP_WEBHOOK_SECRET = os.getenv("RAZORPAY_WEBHOOK_SECRET", "")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "change-this-admin-password")

STADIUMS = [
    {"id": "chinnaswamy", "name": "M. Chinnaswamy Stadium", "city": "Bengaluru", "state": "Karnataka"},
    {"id": "kanteerava", "name": "Sree Kanteerava Stadium", "city": "Bengaluru", "state": "Karnataka"},
    {"id": "nehru-kochi", "name": "Jawaharlal Nehru Stadium", "city": "Kochi", "state": "Kerala"},
    {"id": "eden", "name": "Eden Gardens", "city": "Kolkata", "state": "West Bengal"},
    {"id": "nehru-chennai", "name": "Jawaharlal Nehru Stadium", "city": "Chennai", "state": "Tamil Nadu"},
]
SEAT_PRICES = {"GENERAL": 100, "PREMIUM": 200, "VIP": 350}
SNACK_PRICES = {"Popcorn": 80, "Burger": 120, "Pizza": 180, "Cold Drink": 50, "French Fries": 90}

def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con

def init_db():
    with db() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS bookings (
            id TEXT PRIMARY KEY, customer_name TEXT NOT NULL, email TEXT NOT NULL,
            phone TEXT NOT NULL, stadium_id TEXT NOT NULL, stadium TEXT NOT NULL,
            city TEXT NOT NULL, booking_date TEXT NOT NULL, slot TEXT NOT NULL,
            seat_category TEXT NOT NULL, seat_count INTEGER NOT NULL, snacks_json TEXT NOT NULL,
            total_paise INTEGER NOT NULL, payment_id TEXT, order_id TEXT,
            payment_status TEXT NOT NULL, created_at TEXT NOT NULL
        )""")
        con.execute("""CREATE TABLE IF NOT EXISTS refunds (
            id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, amount_paise INTEGER NOT NULL,
            method TEXT NOT NULL, status TEXT NOT NULL, customer_upi TEXT,
            admin_reference TEXT, razorpay_refund_id TEXT, note TEXT,
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
            FOREIGN KEY(booking_id) REFERENCES bookings(id)
        )""")

def money_paise(rupees):
    return int((Decimal(str(rupees)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

def rzp_request(method, path, payload=None):
    if not RZP_KEY_ID or not RZP_KEY_SECRET:
        raise RuntimeError("Razorpay keys are not configured. Add them to .env.")
    url = "https://api.razorpay.com/v1" + path
    response = requests.request(
        method, url, json=payload, auth=(RZP_KEY_ID, RZP_KEY_SECRET), timeout=25
    )
    if not response.ok:
        try:
            detail = response.json().get("error", {}).get("description", response.text)
        except Exception:
            detail = response.text
        raise RuntimeError(f"Razorpay error: {detail}")
    return response.json()

def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not session.get("is_admin"):
            return jsonify({"error": "Admin login required."}), 401
        return fn(*args, **kwargs)
    return wrapper

def booking_dict(row):
    d = dict(row)
    d["total_rupees"] = round(d["total_paise"] / 100, 2)
    d["snacks"] = json.loads(d.pop("snacks_json") or "[]")
    d["refund_amount_rupees"] = round((d["total_paise"] // 2) / 100, 2)
    return d

def refund_dict(row):
    d = dict(row)
    d["amount_rupees"] = round(d["amount_paise"] / 100, 2)
    return d

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/api/config")
def config():
    return jsonify({"razorpay_key_id": RZP_KEY_ID, "stadiums": STADIUMS,
                    "seat_prices": SEAT_PRICES, "snack_prices": SNACK_PRICES})

@app.post("/api/create-order")
def create_order():
    data = request.get_json(force=True)
    required = ["name", "email", "phone", "stadium_id", "date", "slot", "seat_category"]
    if any(not str(data.get(k, "")).strip() for k in required):
        return jsonify({"error": "Please complete all required booking details."}), 400
    if data["seat_category"] not in SEAT_PRICES:
        return jsonify({"error": "Invalid seat category."}), 400
    try:
        count = int(data.get("seat_count", 1))
        if not 1 <= count <= 20:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"error": "Seat count must be between 1 and 20."}), 400

    stadium = next((s for s in STADIUMS if s["id"] == data["stadium_id"]), None)
    if not stadium:
        return jsonify({"error": "Please select a valid stadium."}), 400

    snacks_in = data.get("snacks", [])
    clean_snacks, snack_total = [], 0
    if not isinstance(snacks_in, list):
        return jsonify({"error": "Invalid snack selection."}), 400
    for item in snacks_in:
        name = item.get("name")
        try:
            qty = int(item.get("quantity", 0))
        except (TypeError, ValueError):
            qty = 0
        if name not in SNACK_PRICES or qty < 0 or qty > 20:
            return jsonify({"error": "Invalid snack selection."}), 400
        if qty:
            clean_snacks.append({"name": name, "quantity": qty, "unit_price": SNACK_PRICES[name]})
            snack_total += SNACK_PRICES[name] * qty

    total_rupees = SEAT_PRICES[data["seat_category"]] * count + snack_total
    total_paise = money_paise(total_rupees)
    booking_id = "SLN-" + uuid.uuid4().hex[:10].upper()

    try:
        order = rzp_request("POST", "/orders", {
            "amount": total_paise, "currency": "INR",
            "receipt": booking_id,
            "notes": {"booking_id": booking_id, "stadium": stadium["name"]}
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 502

    with db() as con:
        con.execute("""INSERT INTO bookings
          (id,customer_name,email,phone,stadium_id,stadium,city,booking_date,slot,
           seat_category,seat_count,snacks_json,total_paise,payment_id,order_id,
           payment_status,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
          (booking_id, data["name"].strip(), data["email"].strip().lower(),
           data["phone"].strip(), stadium["id"], stadium["name"], stadium["city"],
           data["date"], data["slot"], data["seat_category"], count,
           json.dumps(clean_snacks), total_paise, None, order["id"], "PAYMENT_PENDING",
           datetime.utcnow().isoformat()))
    return jsonify({"booking_id": booking_id, "order_id": order["id"],
                    "amount": total_paise, "currency": "INR",
                    "key_id": RZP_KEY_ID, "customer": {
                        "name": data["name"], "email": data["email"], "contact": data["phone"]
                    }})

@app.post("/api/verify-payment")
def verify_payment():
    data = request.get_json(force=True)
    booking_id = data.get("booking_id", "")
    order_id = data.get("razorpay_order_id", "")
    payment_id = data.get("razorpay_payment_id", "")
    signature = data.get("razorpay_signature", "")
    if not all([booking_id, order_id, payment_id, signature]):
        return jsonify({"error": "Missing payment verification details."}), 400

    with db() as con:
        row = con.execute("SELECT * FROM bookings WHERE id=? AND order_id=?",
                          (booking_id, order_id)).fetchone()
        if not row:
            return jsonify({"error": "Booking/order not found."}), 404
        if row["payment_status"] == "PAID":
            return jsonify({"ok": True, "booking_id": booking_id, "message": "Already verified."})

    expected = hmac.new(RZP_KEY_SECRET.encode(),
                        f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        return jsonify({"error": "Payment signature verification failed."}), 400

    try:
        payment = rzp_request("GET", f"/payments/{payment_id}")
        if payment.get("order_id") != order_id or payment.get("status") != "captured":
            return jsonify({"error": "Payment is not captured for this order yet."}), 400
        if int(payment.get("amount", 0)) != int(row["total_paise"]):
            return jsonify({"error": "Payment amount does not match booking amount."}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 502

    with db() as con:
        con.execute("UPDATE bookings SET payment_id=?, payment_status='PAID' WHERE id=?",
                    (payment_id, booking_id))
    return jsonify({"ok": True, "booking_id": booking_id, "message": "Payment verified."})

@app.post("/api/refund-request")
def refund_request():
    data = request.get_json(force=True)
    booking_id = str(data.get("booking_id", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    method = data.get("method")
    upi = str(data.get("upi_id", "")).strip()
    if method not in ("razorpay", "manual_upi"):
        return jsonify({"error": "Choose a valid refund method."}), 400
    if method == "manual_upi" and (not upi or len(upi) > 100):
        return jsonify({"error": "Enter the customer's UPI ID for manual refund."}), 400

    with db() as con:
        b = con.execute("SELECT * FROM bookings WHERE id=? AND lower(email)=?",
                        (booking_id, email)).fetchone()
        if not b:
            return jsonify({"error": "Booking ID and email do not match."}), 404
        if b["payment_status"] != "PAID":
            return jsonify({"error": "Only successfully paid bookings can be refunded."}), 400
        existing = con.execute("SELECT * FROM refunds WHERE booking_id=?",
                               (booking_id,)).fetchone()
        if existing:
            return jsonify({"error": "A refund request already exists for this booking."}), 409
        amount = b["total_paise"] // 2
        if amount <= 0:
            return jsonify({"error": "Refund amount is invalid."}), 400
        rid = "RF-" + uuid.uuid4().hex[:10].upper()
        now = datetime.utcnow().isoformat()
        con.execute("""INSERT INTO refunds
          (id,booking_id,amount_paise,method,status,customer_upi,admin_reference,
           razorpay_refund_id,note,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
          (rid, booking_id, amount, method, "PENDING_ADMIN", upi if method == "manual_upi" else None,
           None, None, None, now, now))
    return jsonify({"ok": True, "refund_id": rid, "amount_rupees": round(amount/100, 2),
                    "status": "PENDING_ADMIN"})

@app.get("/api/customer-bookings")
def customer_bookings():
    email = request.args.get("email", "").strip().lower()
    if not email:
        return jsonify({"error": "Enter your booking email."}), 400
    with db() as con:
        rows = con.execute("SELECT * FROM bookings WHERE lower(email)=? ORDER BY created_at DESC",
                           (email,)).fetchall()
        result = []
        for row in rows:
            b = booking_dict(row)
            r = con.execute("SELECT * FROM refunds WHERE booking_id=?", (row["id"],)).fetchone()
            b["refund"] = refund_dict(r) if r else None
            result.append(b)
    return jsonify(result)

@app.post("/api/admin/login")
def admin_login():
    password = request.get_json(force=True).get("password", "")
    if not hmac.compare_digest(str(password), ADMIN_PASSWORD):
        return jsonify({"error": "Incorrect admin password."}), 401
    session["is_admin"] = True
    return jsonify({"ok": True})

@app.post("/api/admin/logout")
@admin_required
def admin_logout():
    session.clear()
    return jsonify({"ok": True})

@app.get("/api/admin/refunds")
@admin_required
def admin_refunds():
    with db() as con:
        rows = con.execute("""SELECT r.*, b.customer_name,b.email,b.phone,b.stadium,b.booking_date,
          b.slot,b.total_paise,b.payment_id FROM refunds r JOIN bookings b ON b.id=r.booking_id
          ORDER BY r.created_at DESC""").fetchall()
    return jsonify([refund_dict(r) for r in rows])

@app.post("/api/admin/refunds/<refund_id>/process")
@admin_required
def process_refund(refund_id):
    data = request.get_json(force=True)
    method = data.get("method")
    reference = str(data.get("reference", "")).strip()
    note = str(data.get("note", "")).strip()

    with db() as con:
        r = con.execute("""SELECT r.*,b.payment_id,b.payment_status FROM refunds r
                           JOIN bookings b ON b.id=r.booking_id WHERE r.id=?""",
                        (refund_id,)).fetchone()
        if not r:
            return jsonify({"error": "Refund not found."}), 404
        if r["status"] not in ("PENDING_ADMIN", "FAILED"):
            return jsonify({"error": "This refund is already being processed or completed."}), 409
        if method != r["method"]:
            return jsonify({"error": "Use the refund method selected by the customer."}), 400
        if method == "manual_upi":
            if len(reference) < 6:
                return jsonify({"error": "Enter a valid UPI/bank transaction reference (UTR)."}), 400
            con.execute("""UPDATE refunds SET status='PAID_MANUAL',admin_reference=?,note=?,
                           updated_at=? WHERE id=?""",
                        (reference, note, datetime.utcnow().isoformat(), refund_id))
            return jsonify({"ok": True, "message": "Manual refund marked paid. Verify the transfer in your UPI/bank app first."})

        # Mark processing before calling Razorpay to reduce accidental duplicate clicks.
        con.execute("UPDATE refunds SET status='PROCESSING',updated_at=? WHERE id=?",
                    (datetime.utcnow().isoformat(), refund_id))
        payment_id = r["payment_id"]
        amount = r["amount_paise"]

    if not payment_id:
        with db() as con:
            con.execute("UPDATE refunds SET status='FAILED',note=?,updated_at=? WHERE id=?",
                        ("No Razorpay payment ID stored.", datetime.utcnow().isoformat(), refund_id))
        return jsonify({"error": "This booking has no Razorpay payment ID."}), 400

    try:
        result = rzp_request("POST", f"/payments/{payment_id}/refund", {
            "amount": amount,
            "speed": "normal",
            "receipt": refund_id,
            "notes": {"refund_id": refund_id, "reason": "SLN SportsBook 50 percent refund"}
        })
        status = result.get("status", "pending").upper()
        final_status = "REFUNDED" if status == "PROCESSED" else "PROCESSING"
        with db() as con:
            con.execute("""UPDATE refunds SET status=?,razorpay_refund_id=?,note=?,updated_at=?
                           WHERE id=?""",
                        (final_status, result.get("id"), note,
                         datetime.utcnow().isoformat(), refund_id))
        return jsonify({"ok": True, "status": final_status,
                        "razorpay_refund_id": result.get("id"),
                        "message": "Razorpay refund submitted. Check its status in the dashboard."})
    except Exception as e:
        with db() as con:
            con.execute("UPDATE refunds SET status='FAILED',note=?,updated_at=? WHERE id=?",
                        (str(e)[:500], datetime.utcnow().isoformat(), refund_id))
        return jsonify({"error": str(e)}), 502

@app.post("/api/razorpay-webhook")
def razorpay_webhook():
    if not RZP_WEBHOOK_SECRET:
        return jsonify({"error": "Webhook secret not configured."}), 503
    raw = request.get_data()
    signature = request.headers.get("X-Razorpay-Signature", "")
    expected = hmac.new(RZP_WEBHOOK_SECRET.encode(), raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        return jsonify({"error": "Invalid webhook signature."}), 400
    event = request.get_json(silent=True) or {}
    if event.get("event") in ("refund.processed", "refund.failed"):
        entity = event.get("payload", {}).get("refund", {}).get("entity", {})
        refund_id = entity.get("id")
        status = "REFUNDED" if event["event"] == "refund.processed" else "FAILED"
        if refund_id:
            with db() as con:
                con.execute("UPDATE refunds SET status=?,updated_at=? WHERE razorpay_refund_id=?",
                            (status, datetime.utcnow().isoformat(), refund_id))
    return jsonify({"ok": True})

@app.get("/health")
def health():
    return jsonify({"status": "ok"})

init_db()
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
